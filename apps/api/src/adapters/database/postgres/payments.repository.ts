import { ConflictException } from '@nestjs/common';
import type { Refund, RefundInput, Transaction } from '@nivo/types';
import type { Database, Query } from '@/adapters/database/postgres/connection';
import { changed } from '@/adapters/database/postgres/product-queries';
import { receipt } from '@/adapters/database/postgres/repositories';
import { MissingRecord } from '@/common/errors';
import type {
  PaymentRepository,
  RemotePayment,
  RemoteRefund,
  Stored,
  Switches,
} from '@/modules/payments/payments.port';

const fields = `${receipt},provider,gateway_order`;
const refundFields =
  'id,payment_id as "paymentId",amount::float8 amount,status,gateway_refund as reference';
const conflict = () => new ConflictException('Payment details changed. Refresh and check the order.');
async function lock(tx: Query, id: string) {
  const [row] = await tx.rows<Stored>(`select ${fields} from commerce.orders where id=$1 for update`, [
    id,
  ]);
  if (!row) throw new MissingRecord();
  return row;
}
export class Payments implements PaymentRepository {
  constructor(private readonly db: Database) {}
  async settings(input?: Switches) {
    const [data] = await this.db.rows<Switches>(
      input
        ? 'update commerce.payment_settings set cod=$1,online=$2 returning cod,online'
        : 'select cod,online from commerce.payment_settings',
      input ? [input.cod, input.online] : [],
    );
    if (!data) throw new MissingRecord();
    return data;
  }
  async find(id: string, user?: string) {
    const [order] = await this.db.rows<Stored>(
      `select ${fields} from commerce.orders where id=$1 and ($2::uuid is null or account_id=$2)`,
      [id, user ?? null],
    );
    if (!order) throw new MissingRecord();
    return order;
  }
  async byReference(reference: string) {
    return (
      await this.db.rows<Stored>(`select ${fields} from commerce.orders where gateway_order=$1`, [
        reference,
      ])
    )[0];
  }
  async attach(id: string, reference: string) {
    const [row] = await this.db.rows<Stored>(
      `update commerce.orders set gateway_order=coalesce(gateway_order,$2) where id=$1 and status='pending' and expires>now() returning ${fields}`,
      [id, reference],
    );
    if (!row) throw conflict();
    return row;
  }
  async reconcile(id: string, payments: RemotePayment[], event?: string) {
    return this.db.transaction(async (tx) => {
      const order = await lock(tx, id);
      if (
        event &&
        !(
          await tx.rows(
            'insert into commerce.payment_events(id,order_id) values($1,$2) on conflict do nothing returning id',
            [event, id],
          )
        ).length
      )
        return order;
      for (const p of payments) {
        if (
          !order.gateway_order ||
          p.reference !== order.gateway_order ||
          p.currency !== 'INR' ||
          p.amount !== order.total
        )
          throw conflict();
        const result = await tx.rows(
          `insert into commerce.payments as prev(id,order_id,amount,status) values($1,$2,$3,$4)
 on conflict(id) do update set status=case when prev.status='refunded' or (prev.status='captured' and excluded.status<>'refunded') then prev.status else excluded.status end,updated=now()
 where prev.order_id=excluded.order_id returning id`,
          [p.id, id, p.amount, p.status],
        );
        if (!result.length) throw conflict();
        if (p.status === 'refunded' || p.refunded === p.amount) order.status = 'refunded';
        else if (p.status === 'captured' && order.status === 'pending') order.status = 'paid';
        else if (p.status === 'captured' && order.status === 'expired') order.status = 'review';
      }
      await tx.rows('update commerce.orders set status=$2 where id=$1', [id, order.status]);
      return order;
    });
  }
  due() {
    return this.db.rows<Stored>(
      `select ${fields} from commerce.orders where status='pending' and expires<=now() order by expires limit 50`,
    );
  }
  release(id: string, force = false) {
    return this.db.transaction(async (tx) => {
      const order = await lock(tx, id);
      if (order.status !== 'pending' || (force && order.gateway_order)) return;
      const released = await tx.rows(
        "update commerce.orders set status='expired' where id=$1 and ($2 or expires<=now()) returning id",
        [id, force],
      );
      if (!released.length) return;
      for (const item of [...order.items].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
        await tx.rows('update commerce.variants set stock=stock+$2 where id=$1', [
          item.variantId,
          item.quantity,
        ]);
      }
      await changed(tx);
    });
  }
  ledger(page: number, refunds: boolean) {
    return this.db.rows<Transaction>(
      `select p.id,p.order_id "orderId",p.amount::float8 amount,p.status,o.created::text created,o.mode,o.status "orderStatus",
 coalesce((select jsonb_agg(data order by data.id) from (select ${refundFields} from commerce.refunds where payment_id=p.id) data),'[]') refunds
 from commerce.payments p join commerce.orders o on p.order_id=o.id
 where not $1 or exists(select from commerce.refunds where payment_id=p.id)
 order by o.created desc,p.id limit 20 offset $2`,
      [refunds, (page - 1) * 20],
    );
  }
  requestRefund(input: RefundInput, mode: string) {
    return this.db.transaction(async (tx) => {
      const { paymentId, id, amount } = input;
      const [payment] = await tx.rows<{ amount: number }>(
        `select p.amount::float8 amount from commerce.payments p join commerce.orders o on o.id=p.order_id
 where p.id=$1 and p.status='captured' and o.status in ('paid','review') and o.mode=$2 for update of p`,
        [paymentId, mode],
      );
      if (!payment) throw conflict();
      const existing = await tx.rows<Refund>(
        `select ${refundFields} from commerce.refunds where payment_id=$1`,
        [paymentId],
      );
      const prior = existing.find((r) => r.id === id);
      if (prior) {
        if (prior.amount !== amount) throw conflict();
        return prior;
      }
      const reserved = existing.reduce((n, r) => (r.status === 'failed' ? n : n + r.amount), 0);
      if (amount + reserved > payment.amount)
        throw new ConflictException('Refund exceeds the remaining amount.');
      const [row] = await tx.rows<Refund>(
        `insert into commerce.refunds(id,payment_id,amount,status) values($1,$2,$3,'requested') returning ${refundFields}`,
        [id, paymentId, amount],
      );
      if (!row) throw conflict();
      return row;
    });
  }
  updateRefund(r: RemoteRefund) {
    return this.db.transaction(async (tx) => {
      const [payment] = await tx.rows<{ order_id: string; amount: number }>(
        'select order_id,amount::float8 amount from commerce.payments where id=$1',
        [r.paymentId],
      );
      if (!payment) return;
      await lock(tx, payment.order_id);
      await tx.rows('select id from commerce.payments where id=$1 for update', [r.paymentId]);
      const found = await tx.rows(
        `update commerce.refunds set gateway_refund=$1,status=case when status='processed' then status else $2 end
 where (gateway_refund=$1 or (gateway_refund is null and id::text=$3)) and payment_id=$4 and amount=$5 returning id`,
        [r.id, r.status, r.receipt ?? null, r.paymentId, r.amount],
      );
      if (!found.length) return;
      await tx.rows(
        `update commerce.orders set status='refunded' where id=$1 and total=(select sum(amount) from commerce.refunds where payment_id=$2 and status='processed')`,
        [payment.order_id, r.paymentId],
      );
    });
  }
  pendingRefunds(mode: string) {
    return this.db.rows<Refund>(
      `select ${refundFields} from commerce.refunds where status in ('requested','pending') and payment_id in(select p.id from commerce.payments p join commerce.orders o on p.order_id=o.id where o.mode=$1) order by created limit 30`,
      [mode],
    );
  }
  async advance(id: string, from: string) {
    const result = await this.db.rows(
      `update commerce.orders set fulfillment=case fulfillment when 'received' then 'processing' when 'processing' then 'shipped' else 'delivered' end
 where id=$1 and status in ('paid','cod') and fulfillment=$2 and fulfillment<>'delivered' and mode is distinct from 'test' returning id`,
      [id, from],
    );
    if (!result.length) throw conflict();
  }
}
