import type { Confirmation, Methods, Order, Refund, RefundInput, Transaction } from '@nivo/types';
export type RemotePayment = {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  refunded: number;
};
export type RemoteRefund = {
  id: string;
  paymentId: string;
  amount: number;
  status: 'pending' | 'processed' | 'failed';
  receipt?: string | null;
};
export type Notice = { id: string; reference?: string; paymentId?: string; refundId?: string };
export abstract class PaymentGateway {
  abstract readonly provider: string;
  abstract readonly mode: 'test' | 'live';
  abstract readonly key: string;
  abstract create(order: Order): Promise<string>;
  abstract check(reference: string, proof: Confirmation): void;
  abstract payments(reference: string): Promise<RemotePayment[]>;
  abstract notice(body: Buffer, headers: NodeJS.Dict<string | string[]>): Notice | null;
  abstract refund(input: RefundInput): Promise<RemoteRefund>;
  abstract refundStatus(id: string): Promise<RemoteRefund>;
}
export type Stored = Order & { gateway_order: string | null; provider: string | null };
export type Switches = Pick<Methods, 'cod' | 'online'>;
export abstract class PaymentRepository {
  abstract settings(input?: Switches): Promise<Switches>;
  abstract find(id: string, user?: string): Promise<Stored>;
  abstract byReference(reference: string): Promise<Stored | undefined>;
  abstract attach(id: string, reference: string): Promise<Stored>;
  abstract reconcile(id: string, payments: RemotePayment[], event?: string): Promise<Stored>;
  abstract due(): Promise<Stored[]>;
  abstract release(id: string, force?: boolean): Promise<void>;
  abstract ledger(page: number, refunds: boolean): Promise<Transaction[]>;
  abstract requestRefund(input: RefundInput, mode: string): Promise<Refund>;
  abstract updateRefund(remote: RemoteRefund): Promise<void>;
  abstract pendingRefunds(mode: string): Promise<Refund[]>;
  abstract advance(id: string, from: string): Promise<void>;
}
