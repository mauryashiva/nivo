import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type {
  Adjustment,
  Asset,
  CardPage,
  CatalogQuery,
  Category,
  Catalog as FullCatalog,
  Order,
  OrderRequest,
  Product,
  User,
} from '@nivo/types';
import { variantScope } from '@nivo/types';
import { orderAddress } from '@/adapters/database/postgres/addresses.repository';
import type { Database } from '@/adapters/database/postgres/connection';
import {
  catalogProjection,
  changed,
  expireMedia,
  productProjection,
} from '@/adapters/database/postgres/product-queries';
import { AssetInUse, InventoryConflict, ProviderFailure, StaleVariant } from '@/common/errors';
import type {
  AccountRepository,
  AssetRepository,
  CatalogRepository,
  Hold,
  Identity,
  OrderRepository,
} from '@/modules/ports';

export class Accounts implements AccountRepository {
  constructor(private readonly db: Database) {}
  issue(identity: Identity, hash: string, expires: Date) {
    return this.db.transaction(async (tx) => {
      const { issuer, subject, email } = identity;
      await tx.rows('select pg_advisory_xact_lock(hashtext($1))', [`${issuer}:${subject}`]);
      let [user] = await tx.rows<User>(
        `select a.* from commerce.accounts a join commerce.identities i on i.account_id=a.id where i.issuer=$1 and i.subject=$2`,
        [issuer, subject],
      );
      if (!user) {
        user = { id: randomUUID(), email, role: 'customer' };
        await tx.rows('insert into commerce.accounts(id,email) values($1,$2)', [user.id, email]);
        await tx.rows('insert into commerce.identities values($1,$2,$3)', [issuer, subject, user.id]);
      }
      await tx.rows('delete from commerce.sessions where expires<=now()');
      await tx.rows('insert into commerce.sessions values($1,$2,$3)', [
        hash,
        user.id,
        expires.toISOString(),
      ]);
      return user;
    });
  }
  async find(hash: string) {
    return (
      (
        await this.db.rows<User>(
          'select a.* from commerce.accounts a join commerce.sessions s on s.account_id=a.id where s.hash=$1 and s.expires>now()',
          [hash],
        )
      )[0] ?? null
    );
  }
  async revoke(hash: string) {
    await this.db.rows('delete from commerce.sessions where hash=$1', [hash]);
  }
}
export class Assets implements AssetRepository {
  constructor(private readonly db: Database) {}
  async add(a: Asset) {
    await this.db.rows(
      a.kind === 'product'
        ? "with uploaded as (insert into commerce.assets(id,admin_owner,kind,mime,size) values($1,$2,$3,$4,$5) returning id) insert into commerce.media_expiry select id,now()+interval '24 hours' from uploaded"
        : 'insert into commerce.assets(id,owner,kind,mime,size) values($1,$2,$3,$4,$5)',
      [a.id, a.owner, a.kind, a.mime, a.size],
    );
  }
  async find(id: string, admin = false) {
    return (
      (
        await this.db.rows<Asset>(
          "select id,coalesce(owner,admin_owner) as owner,kind,mime,size from commerce.assets where id=$1 and (kind<>'product' or $2 or exists(select from commerce.variants v join commerce.products p on p.id=v.product where v.asset=$1 and p.status='active') or exists(select from commerce.product_media m join commerce.products p on p.id=m.product where m.asset=$1 and not m.draft and p.status='active'))",
          [id, admin],
        )
      )[0] ?? null
    );
  }
  async remove(id: string) {
    try {
      await this.db.rows('delete from commerce.assets where id=$1', [id]);
    } catch (error) {
      if ((error as { code?: string }).code === '23503') throw new AssetInUse();
      throw error;
    }
  }
}

const categoryQuery = 'select id,name,image,parent from commerce.categories order by position';
export class Catalog implements CatalogRepository {
  constructor(private readonly db: Database) {}
  // Retry only idempotent reads on a dropped pool connection. Never replay a transaction.
  private async read<T>(sql: string, values: unknown[] = []) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.rows<T>(sql, values);
      } catch (error) {
        const { code, message } = error as { code?: string; message?: string };
        if (
          !['ECONNRESET', 'EPIPE', '08003', '08006', '57P01'].includes(code ?? '') &&
          !message?.includes('Connection terminated unexpectedly')
        )
          throw error;
        if (attempt) throw new ProviderFailure();
      }
    }
  }
  categories() {
    return this.read<Category>(categoryQuery);
  }
  cards(f: CatalogQuery) {
    return this.page<CardPage>(f, true);
  }
  list(f: CatalogQuery) {
    return this.page<FullCatalog>(f, false);
  }
  private async page<T extends CardPage | FullCatalog>(f: CatalogQuery, compact: boolean) {
    const order = { low: 'price asc', high: 'price desc', featured: 'position' }[f.sort];
    // Count once and paginate before building any variant JSON. The first variant is
    // always the cover, even when a different SKU matched the search or deal.
    const projection = compact
      ? `select p.id,p.name,p.brand,cover.image,cover.price,cover.mrp,
      exists(select 1 from commerce.variants v where v.product=p.id and v.price<v.mrp) deal
      from commerce.products p cross join lateral (
        select coalesce('/api/files/'||v.asset::text,v.image) image,v.price,v.mrp
        from commerce.variants v where v.product=p.id order by v.position limit 1
      ) cover where p.id=page.id`
      : `${catalogProjection} where p.id=page.id group by p.id`;
    const [result] = await this.read<T>(
      `with recursive tree as (
      select id from commerce.categories where id=$1
      union select c.id from commerce.categories c join tree t on c.parent=t.id
    ), matches as (
      select p.id,p.position,min(v.price) price
      from commerce.products p join commerce.variants v on v.product=p.id
      where p.status='active' and ($1::text is null or p.category in (select id from tree))
      and ($2::text='' or strpos(lower(p.brand||' '||p.name||' '||p.category||' '||v.sku),lower($2))>0)
      and (not $3::boolean or v.price<v.mrp) group by p.id
    ), page as (
      select * from matches order by ${order},id limit $4 offset $5
    )
    select (select count(*)::int from matches) total,
      (select version::text from commerce.catalog_version) version,
      ${compact ? '' : `(select jsonb_agg(c) from (${categoryQuery}) c) categories,`}
      coalesce((select jsonb_agg((select to_jsonb(item) from (${projection}) item)
        order by ${order},id) from page), '[]'::jsonb) products`,
      [f.category ?? null, f.q, !!f.deals, f.limit, (f.page - 1) * f.limit],
    );
    if (!result) throw new ProviderFailure();
    return result;
  }
  async product(id: string) {
    return (
      (
        await this.read<Product>(
          `${productProjection} where p.id=$1 and p.status='active' group by p.id`,
          [id],
        )
      )[0] ?? null
    );
  }
  async version() {
    return (
      (await this.read<{ version: string }>('select version::text from commerce.catalog_version'))[0]
        ?.version ?? ''
    );
  }
  async adjust(id: string, a: Adjustment) {
    return this.db.transaction(async (tx) => {
      const [product] = await tx.rows<{ id: string; draft: boolean }>(
        "select p.id,p.draft is not null draft from commerce.products p join commerce.variants v on v.product=p.id where v.id=$1 and p.status='active' for update of p",
        [id],
      );
      if (!product) throw new StaleVariant();
      if (product.draft)
        throw new ConflictException('Publish or discard this product’s draft before a quick edit.');
      if (a.fileId) await expireMedia(tx, product.id);
      const { stock, price, mrp, image } = a.previous;
      const result = await tx.rows(
        `update commerce.variants set price=$2,mrp=$3,stock=$4,asset=coalesce($5::uuid,asset)
       where id=$1 and ($5::uuid is null or exists(select 1 from commerce.assets where id=$5 and kind='product'))
       and stock=$6 and price=$7 and mrp=$8 and coalesce('/api/files/'||asset::text,image)=$9 returning id`,
        [id, a.price, a.mrp, a.stock, a.fileId ?? null, stock, price, mrp, image],
      );
      if (!result.length) throw new StaleVariant();
      if (a.fileId) {
        const scope = variantScope(id);
        await tx.rows(
          `with first as (select min(position) as position from commerce.product_media where product=$1 and not draft and scope=$2)
   update commerce.product_media set asset=$3,art=null where product=$1 and not draft and position=(select position from first)`,
          [product.id, scope, a.fileId],
        );
        await tx.rows(
          `insert into commerce.product_media(product,draft,position,scope,alt,asset)
   select $1,false,max(position)+1,$2,'',$3 from commerce.product_media where product=$1 and not draft having count(*)>0 and count(*) filter(where scope=$2)=0`,
          [product.id, scope, a.fileId],
        );
      }
      await tx.rows('update commerce.products set revision=revision+1 where id=$1', [product.id]);
      await changed(tx);
    });
  }
}

export const receipt = `id,total::float8 as total,created::text as created,items,status,mode,expires::text as expires,fulfillment`;
export class Orders implements OrderRepository {
  constructor(private readonly db: Database) {}
  place(userId: string, order: OrderRequest, hold?: Hold) {
    return this.db.transaction(async (tx) => {
      const { key, items } = order;
      await tx.rows('select pg_advisory_xact_lock(hashtext($1))', [userId]);
      const address = await orderAddress(tx, userId, order.address);
      const [existing] = await tx.rows<Order & { matches: boolean }>(
        `select ${receipt},(items=$3::jsonb and address=$4) matches from commerce.orders where account_id=$1 and request_key=$2`,
        [userId, key, JSON.stringify(items), address],
      );
      if (existing) {
        const { matches, ...saved } = existing;
        if (!matches || !!hold !== (saved.status !== 'cod'))
          throw new ConflictException('Checkout changed. Start a new checkout.');
        return saved;
      }
      if (
        hold &&
        (
          await tx.rows(
            "select id from commerce.orders where account_id=$1 and status='pending' limit 1 offset 2",
            [userId],
          )
        ).length
      )
        throw new ConflictException('Complete your pending payments in Your account first.');
      let total = 0;
      // Lock variants in a stable order. A failed line rolls the entire order back.
      for (const item of [...items].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
        const [row] = await tx.rows<{ price: number }>(
          "update commerce.variants v set stock=stock-$2 where id=$1 and stock>=$2 and price=$3 and exists(select from commerce.products p where p.id=v.product and p.status='active') returning price",
          [item.variantId, item.quantity, item.price],
        );
        if (!row) throw new InventoryConflict();
        total += row.price * item.quantity;
      }
      const [placed] = await tx.rows<Order>(
        `insert into commerce.orders(id,account_id,request_key,items,address,total,status,provider,mode,expires)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,now()+$10::int*interval '1 minute') returning ${receipt}`,
        [
          randomUUID(),
          userId,
          key,
          JSON.stringify(items),
          address,
          total,
          hold ? 'pending' : 'cod',
          hold?.provider ?? null,
          hold?.mode ?? null,
          hold?.minutes ?? null,
        ],
      );
      await changed(tx);
      if (!placed) throw new Error('Missing order receipt');
      return placed;
    });
  }
  history(userId: string) {
    return this.db.rows<Order>(
      `select ${receipt} from commerce.orders where account_id=$1 order by created desc limit 50`,
      [userId],
    );
  }
}
