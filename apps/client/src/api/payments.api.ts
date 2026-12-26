import { request } from '@nivo/api-client';
import type { Confirmation, Methods, OrderRequest, PaymentSession } from '@nivo/types';
export const paymentsApi = {
  methods: () => request<Pick<Methods, 'cod' | 'online' | 'mode'>>('payments/methods'),
  start: (order: OrderRequest) => request<PaymentSession>('payments/start', 'POST', order),
  resume: (id: string) => request<PaymentSession>(`payments/${id}/resume`, 'POST', {}),
  verify: (id: string, proof: Confirmation) =>
    request<PaymentSession>(`payments/${id}/verify`, 'POST', proof),
};
