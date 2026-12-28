import { ApiError, request } from '@nivo/api-client';
import type { AdminDirectory, AdminSession, AdminSummary, AdminUser, Order } from '@nivo/types';

export async function adminRequest<T>(path: string, method = 'GET', body?: unknown, timeoutMs?: number) {
  try {
    return await request<T>(`admin/${path}`, method, body, '', timeoutMs);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && path !== 'auth/login')
      window.dispatchEvent(new Event('admin-expired'));
    throw error;
  }
}
export const adminApi = {
  session: () => adminRequest<AdminSession>('auth/session'),
  login: (input: unknown) => adminRequest<AdminUser>('auth/login', 'POST', input),
  logout: () => adminRequest('auth/logout', 'POST'),
  signup: (input: unknown) => adminRequest('auth/signup', 'POST', input),
  change: (input: unknown) => adminRequest('password', 'PATCH', input),
  directory: (q: string, page: number) =>
    adminRequest<AdminDirectory>(`users?${new URLSearchParams({ q, page: String(page) })}`),
  save: (input: unknown, id?: string) =>
    adminRequest<AdminUser>(id ? `users/${id}` : 'users', id ? 'PATCH' : 'POST', input),
  status: (id: string, active: boolean) => adminRequest(`users/${id}/status`, 'PATCH', { active }),
  reset: (id: string, input: unknown) => adminRequest(`users/${id}/password`, 'PATCH', input),
  toggle: (enabled: boolean) => adminRequest('signup', 'PATCH', { enabled }),
  invite: () => adminRequest<{ code: string }>('invitations', 'POST'),
  summary: () => adminRequest<AdminSummary>('summary'),
  orders: (page: number) => adminRequest<Order[]>(`orders?page=${page}`),
};
