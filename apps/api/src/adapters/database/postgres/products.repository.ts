import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  type AttributeDefinition,
  adminPageSize,
  gallery,
  optionKey,
  type Product,
  type ProductAction,
  type ProductDocument,
  type ProductEdit,
  type ProductFilter,
  type ProductRow,
  type ProductSetup,
  type Publication,
} from '@nivo/types';
import type { Database, Query } from '@/adapters/database/postgres/connection';
import {
  changed,
  expireMedia,
  productProjection,
  source,
  writeMedia,
} from '@/adapters/database/postgres/product-queries';
import { MissingRecord } from '@/common/errors';
import { editable } from '@/modules/catalog/product-document';
import type { ProductRepository } from '@/modules/catalog/products.port';

type State = { revision: number; status: Publication; draft: ProductDocument | null };
const stale = () =>
  new ConflictException('This product changed. Reopen it to review the latest inventory.');
async function locked(tx: Query, id: string, revision: number) {
  const [row] = await tx.rows<State>(
    'select revision,status,draft from commerce.products where id=$1 for update',
    [id],
  );
  if (!row || row.revision !== revision) throw stale();
  return row;
}

export class Products implements ProductRepository {
  constructor(private readonly db: Database) {}
  async setup(): Promise<ProductSetup> {
    const [categories, brands, attributes] = await Promise.all([
      this.db.rows<ProductSetup['categories'][number]>(
        'select id,name from commerce.categories order by position',
      ),
      this.db.rows<{ brand: string }>(
        "select distinct brand from commerce.products where brand<>'' order by brand",
      ),
      this.db.rows<AttributeDefinition>(`with defaults as (
    select p.category,opt.key as name,opt.value from commerce.variants v join commerce.products p on p.id=v.product
    cross join lateral jsonb_each_text(v.options) opt where not exists(select from commerce.attributes a where a.name=opt.key))
    select name,'Buttons' display,false visual,'{}'::jsonb colours,array_agg(distinct category) categories,array_agg(distinct value order by value) as values from defaults group by name
    union all
    select a.name,a.display,a.visual,coalesce(jsonb_object_agg(v.value,v.tint) filter(where v.tint is not null),'{}'::jsonb),
    array(select category from commerce.category_attributes where attribute=a.name),array_agg(v.value order by v.position)
    from commerce.attributes a join commerce.attribute_values v on v.attribute=a.name group by a.name order by name`),
    ]);
    return { categories, brands: brands.map((b) => b.brand), attributes };
  }
  async define(a: AttributeDefinition) {
    await this.db.transaction(async (tx) => {
      await tx.rows(
        `insert into commerce.attributes values($1,$2,$3) on conflict(name) do update set display=excluded.display,visual=excluded.visual`,
        [a.name, a.display, a.visual],
      );
      await tx.rows('delete from commerce.attribute_values where attribute=$1', [a.name]);
      await tx.rows('delete from commerce.category_attributes where attribute=$1', [a.name]);
      await tx.rows(
        `insert into commerce.attribute_values select $1,v.value,$3::jsonb->>v.value,v.ord::int from unnest($2::text[]) with ordinality as v(value,ord)`,
        [a.name, a.values, JSON.stringify(a.colours)],
      );
      await tx.rows('insert into commerce.category_attributes select unnest($1::text[]),$2', [
        a.categories,
        a.name,
      ]);
    });
  }
  async list(f: ProductFilter) {
    const query = `with inventory as (
    select p.id,p.revision,p.status,p.draft is not null as "hasDraft",coalesce(p.draft->>'name',p.name) as name,
    coalesce(p.draft->>'brand',p.brand) as brand,coalesce(p.draft->>'category',p.category) as category,
    coalesce(p.draft->'media'->0->>'src',(array_agg(coalesce('/api/files/'||v.asset::text,v.image) order by v.position))[1]) as image,
    coalesce((p.draft->'variants'->0->>'price')::int,min(v.price),0) as price,
    coalesce((select sum((i->>'stock')::int) from jsonb_array_elements(p.draft->'variants') i),sum(v.stock),0)::int as stock,
    coalesce(jsonb_array_length(p.draft->'variants'),count(v.id))::int as count,
    concat_ws(' ',string_agg(v.sku,' '),jsonb_path_query_array(p.draft,'$.variants[*].sku')::text,p.name) skus,p.position
    from commerce.products p left join commerce.variants v on v.product=p.id group by p.id)
    select id,revision,status,"hasDraft",name,brand,category,image,price,stock,count,count(*) over()::int total
    from inventory where ($1::text is null or category=$1)
    and ($2::text is null or status=$2 or ($2='draft' and "hasDraft") or ($2='sold' and stock=0 and status='active'))
    and strpos(lower(concat_ws(' ',name,brand,skus)),lower($3))>0
    order by position,id limit $4 offset $5`;
    const rows = await this.db.rows<ProductRow & { total: number }>(query, [
      f.category ?? null,
      f.status ?? null,
      f.q,
      adminPageSize,
      (f.page - 1) * adminPageSize,
    ]);
    return { rows, total: rows[0]?.total ?? 0 };
  }
  async get(id: string): Promise<ProductEdit> {
    const [row] = await this.db.rows<State & { live: Product | null }>(
      `select revision,status,draft,
    (select to_jsonb(data) from (${productProjection} where p.id=$1 group by p.id) data) live
    from commerce.products where id=$1`,
      [id],
    );
    if (!row || (!row.draft && !row.live)) throw new MissingRecord();
    const document = row.draft ?? editable(row.live as Product, row.revision);
    document.revision = row.revision;
    // Orders can arrive during a private edit. Rebase untouched stock from the live catalog.
    if (row.draft && row.live) {
      for (const current of row.live.variants) {
        const item = document.variants.find((v) => v.id === current.id);
        // Apply sales since the draft was saved to its planned inventory.
        const previous = document.baseline[current.id];
        if (item && previous !== undefined)
          item.stock = Math.max(0, item.stock + current.stock - previous);
        document.baseline[current.id] = current.stock;
      }
    }
    return { document, status: row.status, hasDraft: !!row.draft };
  }
  async save(p: ProductDocument, publish: boolean) {
    try {
      await this.db.transaction(async (tx) => {
        if (p.revision === 0) {
          const inserted = await tx.rows(
            `insert into commerce.products(id,name,brand,category,description,position,status,revision)
       values($1,$2,$3,$4,$5,(select coalesce(min(position),0)-1 from commerce.products),'draft',0)
       on conflict(id) do nothing returning id`,
            [p.id, p.name, p.brand, p.category, p.description],
          );
          if (!inserted.length) throw stale();
        }
        await locked(tx, p.id, p.revision);
        const live = await tx.rows<{ id: string; stock: number; options: Record<string, string> }>(
          `select id,stock,options from commerce.variants where product=$1 order by id for update`,
          [p.id],
        );
        const items = new Map(p.variants.map((v) => [v.id, v]));
        if (publish)
          await protectHolds(
            tx,
            live.filter((v) => !items.has(v.id)).map((v) => v.id),
          );
        for (const old of live) {
          const next = items.get(old.id);
          if (next && optionKey(next.options) !== optionKey(old.options))
            throw new BadRequestException('Generate a new SKU for a changed option combination.');
          if (next && p.baseline[old.id] !== old.stock) {
            if (next.stock !== p.baseline[old.id]) throw stale();
            next.stock = old.stock;
          }
        }
        p.baseline = Object.fromEntries(live.map((v) => [v.id, v.stock]));
        await expireMedia(tx, p.id);
        await tx.rows('delete from commerce.product_media where product=$1 and (draft or $2)', [
          p.id,
          publish,
        ]);
        if (!(await writeMedia(tx, p.id, p.media, !publish)))
          throw new BadRequestException('An image is missing. Upload it again.');
        if (!publish) {
          await tx.rows('update commerce.products set revision=revision+1,draft=$2 where id=$1', [
            p.id,
            JSON.stringify(p),
          ]);
          return;
        }
        await tx.rows(
          `update commerce.products set revision=revision+1,draft=null,name=$2,brand=$3,category=$4,description=$5,
     status='active',dimensions=$6,seo=$7 where id=$1`,
          [
            p.id,
            p.name,
            p.brand,
            p.category,
            p.description,
            JSON.stringify(p.dimensions),
            JSON.stringify(p.seo),
          ],
        );
        const rows = p.variants.map((v, position) => {
          const main = gallery(p, v)[0];
          if (!main) throw new BadRequestException('Missing variant image.');
          return {
            ...v,
            ...source(main.src),
            position,
            specs: { Brand: p.brand, ...v.specs, ...v.options },
          };
        });
        // Replace only this product's projection inside the transaction. Keep stable IDs and order receipts.
        await tx.rows('delete from commerce.variants where product=$1', [p.id]);
        await tx.rows(
          `insert into commerce.variants(id,product,sku,price,mrp,stock,image,asset,options,specs,position)
     select id,$1,sku,price,mrp,stock,coalesce(art,''),asset,options,specs,position from jsonb_to_recordset($2::jsonb)
     as v(id text,sku text,price int,mrp int,stock int,art text,asset uuid,options jsonb,specs jsonb,position int)`,
          [p.id, JSON.stringify(rows)],
        );
        await changed(tx);
      });
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === '23505')
        throw new ConflictException('That SKU or variant already exists. Use a unique SKU.');
      if (code === '23503')
        throw new ConflictException('A category or image is unavailable. Refresh and try again.');
      throw e;
    }
  }
  async action(id: string, { action, revision }: ProductAction) {
    await this.db.transaction(async (tx) => {
      const state = await locked(tx, id, revision);
      if (action === 'archive') {
        if (state.status !== 'active') throw stale();
        await tx.rows("update commerce.products set status='archived',revision=revision+1 where id=$1", [
          id,
        ]);
      } else {
        await expireMedia(tx, id);
        if (action === 'discard' && state.status !== 'draft') {
          await tx.rows('delete from commerce.product_media where product=$1 and draft', [id]);
          await tx.rows('update commerce.products set draft=null,revision=revision+1 where id=$1', [id]);
        } else {
          const variants = await tx.rows<{ id: string }>(
            'select id from commerce.variants where product=$1 order by id for update',
            [id],
          );
          await protectHolds(
            tx,
            variants.map((v) => v.id),
          );
          await tx.rows('delete from commerce.variants where product=$1', [id]);
          await tx.rows('delete from commerce.products where id=$1', [id]);
        }
      }
      await changed(tx);
    });
  }
  async claimCleanup() {
    return this.db.transaction(async (tx) => {
      const files = await tx.rows<{ asset: string }>(
        `select asset from commerce.media_expiry where due<=now() order by due limit 20 for update skip locked`,
      );
      if (files.length) {
        const ids = files.map((f) => f.asset);
        await tx.rows(
          `with removed as (delete from commerce.assets a where a.kind='product' and a.id=any($1::uuid[])
      and not exists(select from commerce.product_media m where m.asset=a.id)
      and not exists(select from commerce.variants v where v.asset=a.id) returning a.id)
      insert into commerce.file_cleanup(asset) select id from removed`,
          [ids],
        );
        await tx.rows('delete from commerce.media_expiry where asset=any($1::uuid[])', [ids]);
      }
      return (
        await tx.rows<{
          asset: string;
        }>(`update commerce.file_cleanup set retry_at=now()+interval '15 minutes'
     where asset in (select asset from commerce.file_cleanup where retry_at<=now() limit 20 for update skip locked) returning asset`)
      ).map((r) => r.asset);
    });
  }
  async cleaned(id: string) {
    await this.db.rows('delete from commerce.file_cleanup where asset=$1', [id]);
  }
}
async function protectHolds(tx: Query, ids: string[]) {
  if (
    ids.length &&
    (
      await tx.rows(
        `select 1 from commerce.orders o cross join lateral jsonb_array_elements(o.items) i
 where status='pending' and i->>'variantId'=any($1::text[]) limit 1`,
        [ids],
      )
    ).length
  )
    throw new ConflictException(
      'These variants are reserved for an online payment. Try again after checkout.',
    );
}
