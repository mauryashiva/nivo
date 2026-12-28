import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { Confirmation, Order, RefundInput } from '@nivo/types';
import { z } from 'zod';
import { ProviderFailure } from '@/common/errors';
import type { Settings } from '@/config/environment';
import type { Notice, PaymentGateway, RemoteRefund } from '@/modules/payments/payments.port';

const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const payment = z.object({
  id: identifier,
  order_id: identifier,
  amount: z.number().int(),
  currency: z.string(),
  status: z.string(),
  amount_refunded: z.number().int().default(0),
});
const refund = z.object({
  id: identifier,
  payment_id: identifier,
  amount: z.number().int(),
  status: z.enum(['pending', 'processed', 'failed']),
  receipt: z.string().nullish(),
});
function verify(bytes: Buffer | string, provided: unknown, secret: string) {
  const expected = createHmac('sha256', secret).update(bytes).digest();
  if (
    typeof provided !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(provided) ||
    !timingSafeEqual(expected, Buffer.from(provided, 'hex'))
  )
    throw new UnauthorizedException('Invalid payment signature.');
}
export class RazorpayGateway implements PaymentGateway {
  readonly provider = 'razorpay';
  readonly mode;
  readonly key;
  constructor(private readonly config: NonNullable<Settings['gateway']>) {
    this.mode = config.PAYMENT_MODE;
    this.key = config.RAZORPAY_KEY_ID;
  }
  private async call<T>(
    path: string,
    schema: z.ZodType<T>,
    body?: unknown,
    retryKey?: string,
  ): Promise<T> {
    try {
      const res = await fetch(`https://api.razorpay.com/v1/${path}`, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(7000),
        headers: {
          authorization: `Basic ${Buffer.from(`${this.key}:${this.config.RAZORPAY_KEY_SECRET}`).toString('base64')}`,
          'content-type': 'application/json',
          ...(retryKey ? { 'X-Refund-Idempotency': retryKey } : {}),
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new ProviderFailure();
      return schema.parse(await res.json());
    } catch {
      throw new ProviderFailure();
    }
  }
  async create(order: Order) {
    const data = await this.call(
      'orders',
      z.object({ id: identifier, amount: z.literal(order.total), currency: z.literal('INR') }),
      { amount: order.total, currency: 'INR', receipt: order.id },
    );
    return data.id;
  }
  check(reference: string, proof: Confirmation) {
    verify(`${reference}|${proof.paymentId}`, proof.signature, this.config.RAZORPAY_KEY_SECRET);
  }
  async payments(reference: string) {
    const data = await this.call(
      `orders/${identifier.parse(reference)}/payments`,
      z.object({ items: z.array(payment) }),
    );
    return data.items.map((p) => ({
      id: p.id,
      reference: p.order_id,
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      refunded: p.amount_refunded,
    }));
  }
  notice(body: Buffer, headers: NodeJS.Dict<string | string[]>): Notice | null {
    if (!Buffer.isBuffer(body)) throw new BadRequestException();
    verify(body, headers['x-razorpay-signature'], this.config.RAZORPAY_WEBHOOK_SECRET);
    const id = identifier.parse(headers['x-razorpay-event-id']);
    let data: unknown;
    try {
      data = JSON.parse(body.toString('utf8'));
    } catch {
      throw new BadRequestException();
    }
    const event = z
      .object({
        event: z.string(),
        payload: z.object({
          payment: z.object({ entity: z.object({ order_id: identifier.nullish() }) }).optional(),
          refund: z.object({ entity: z.object({ id: identifier, payment_id: identifier }) }).optional(),
        }),
      })
      .parse(data);
    const item = event.payload.refund?.entity;
    if (item) return { id, refundId: item.id, paymentId: item.payment_id };
    const reference = event.payload.payment?.entity.order_id;
    return reference ? { id, reference } : null;
  }
  private mapRefund(data: z.infer<typeof refund>): RemoteRefund {
    return {
      id: data.id,
      paymentId: data.payment_id,
      amount: data.amount,
      status: data.status,
      receipt: data.receipt,
    };
  }
  async refund(input: RefundInput) {
    return this.mapRefund(
      await this.call(
        `payments/${identifier.parse(input.paymentId)}/refund`,
        refund,
        { amount: input.amount, receipt: input.id, speed: 'normal' },
        input.id,
      ),
    );
  }
  async refundStatus(id: string) {
    return this.mapRefund(await this.call(`refunds/${identifier.parse(id)}`, refund));
  }
}
