import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { type Address, type AddressInput, deliverySnapshot, type OrderRequest } from '@nivo/types';
import type { Database, Query } from '@/adapters/database/postgres/connection';
import { MissingRecord } from '@/common/errors';
import type { AddressChange, AddressRepository } from '@/modules/addresses/address.port';

const scope = (tx: Query, owner: string) =>
  tx.rows("select set_config('commerce.customer_id',$1,true)", [owner]);
type Row = Pick<Address, 'id' | 'isDefault' | 'revision'> & { details: Omit<AddressInput, 'isDefault'> };
async function entries(tx: Query, owner: string) {
  const rows = await tx.rows<Row>(
    `select id,details,is_default as "isDefault",revision
 from commerce.addresses where account_id=$1 order by is_default desc,created,id`,
    [owner],
  );
  return rows.map(({ details, ...row }) => ({ ...details, ...row }));
}

export async function orderAddress(tx: Query, owner: string, ref: OrderRequest['address']) {
  await scope(tx, owner);
  const [row] = await tx.rows<Row>(
    'select details,is_default as "isDefault" from commerce.addresses where account_id=$1 and id=$2 and revision=$3',
    [owner, ref.id, ref.revision],
  );
  if (!row) throw new ConflictException('Delivery address changed. Refresh and select it again.');
  return deliverySnapshot({ ...row.details, isDefault: row.isDefault });
}

export class Addresses implements AddressRepository {
  constructor(private readonly db: Database) {}
  list(owner: string) {
    return this.db.transaction(async (tx) => {
      await scope(tx, owner);
      return entries(tx, owner);
    });
  }
  change(owner: string, change: AddressChange) {
    return this.db.transaction(async (tx) => {
      // Use the same per-account lock as order placement to serialize default changes and snapshots.
      await tx.rows('select pg_advisory_xact_lock(hashtext($1))', [owner]);
      await scope(tx, owner);
      const before = await entries(tx, owner);
      const id = change.kind === 'add' ? randomUUID() : change.id;
      const current = before.find((a) => a.id === id);
      if (change.kind !== 'add' && !current) throw new MissingRecord();
      if (change.kind === 'edit' && change.revision !== current?.revision)
        throw new ConflictException('Address changed. Refresh before editing it again.');
      if (change.kind === 'add' && before.length >= 20)
        throw new ConflictException('You can save up to 20 addresses. Remove one to add another.');
      if (change.kind === 'remove') {
        await tx.rows('delete from commerce.addresses where account_id=$1 and id=$2', [owner, id]);
        if (current?.isDefault && before[1])
          await tx.rows('update commerce.addresses set is_default=true where account_id=$1 and id=$2', [
            owner,
            before[1].id,
          ]);
      } else {
        const makeDefault =
          change.kind === 'default' || !before.length || change.data.isDefault || !!current?.isDefault;
        if (makeDefault && !current?.isDefault)
          await tx.rows(
            'update commerce.addresses set is_default=false where account_id=$1 and is_default',
            [owner],
          );
        if (change.kind === 'default') {
          await tx.rows('update commerce.addresses set is_default=true where account_id=$1 and id=$2', [
            owner,
            id,
          ]);
        } else {
          const { isDefault: _, ...details } = change.data;
          const params = [owner, id, JSON.stringify(details), makeDefault];
          if (change.kind === 'add')
            await tx.rows(
              'insert into commerce.addresses(account_id,id,details,is_default) values($1,$2,$3,$4)',
              params,
            );
          else
            await tx.rows(
              'update commerce.addresses set details=$3,is_default=$4,revision=revision+1 where account_id=$1 and id=$2',
              params,
            );
        }
      }
      return { id, entries: await entries(tx, owner) };
    });
  }
}
