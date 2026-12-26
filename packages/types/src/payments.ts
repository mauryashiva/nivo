import { z } from 'zod';
import type { Order } from './index';
export const methodSettings = z.strictObject({ cod: z.boolean(), online: z.boolean() });
export type Methods = z.infer<typeof methodSettings> & {
  mode: 'test' | 'live' | null;
  codAvailable: boolean;
  onlineAvailable: boolean;
};
export const confirmation = z.strictObject({
  paymentId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
  signature: z.string().min(1).max(256),
});
export type Confirmation = z.infer<typeof confirmation>;
export type PaymentSession = {
  order: Order;
  checkout?: { provider: string; key: string; reference: string };
};
export const refundInput = z.strictObject({
  id: z.uuid(),
  paymentId: confirmation.shape.paymentId,
  amount: z.number().int().positive(),
});
export type RefundInput = z.infer<typeof refundInput>;
export type Refund = RefundInput & {
  status: 'requested' | 'pending' | 'processed' | 'failed';
  reference: string | null;
};
export type Transaction = {
  id: string;
  orderId: string;
  amount: number;
  status: string;
  created: string;
  mode: string;
  orderStatus: Order['status'];
  refunds: Refund[];
};
export const paymentLabel = {
  cod: 'Cash on delivery',
  pending: 'Payment pending',
  paid: 'Paid',
  review: 'Payment needs review',
  expired: 'Payment expired',
  refunded: 'Refunded',
} as const;
