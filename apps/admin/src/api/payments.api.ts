import type { Methods, Order, RefundInput, Transaction } from '@nivo/types';
import { adminRequest } from '@/api/admin.api';
export const paymentsApi = {
  methods: () => adminRequest<Methods>('payments/methods'),
  save: (cod: boolean, online: boolean) =>
    adminRequest<Methods>('payments/methods', 'POST', { cod, online }),
  list: (page: number, refunds: boolean) =>
    adminRequest<Transaction[]>(`payments?page=${page}&refunds=${refunds}`),
  refund: (input: RefundInput) => adminRequest('payments/refund', 'POST', input),
  advance: (order: Order) =>
    adminRequest(`payments/${order.id}/advance`, 'POST', { from: order.fulfillment }),
};
