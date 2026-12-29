import { ApiError, request } from '@nivo/api-client';
import type { AdminDirectory, AdminSession, AdminSummary, AdminUser, Order } from '@nivo/types';

// This module only runs in the admin tab. Retain setup and aggregate counts briefly.
// Session, order, user and payment reads never enter the cache.
const pending = new Map<string, { expires: number; value: Promise<unknown> }>();
export function clearAdminCache() {
  pending.clear();
}
export function adminRequest<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  timeoutMs?: number,
): Promise<T> {
  if (method !== 'GET') {
    clearAdminCache();
    return send<T>(path, method, body, timeoutMs).finally(clearAdminCache);
  }
  const ttl = path === 'products/setup' ? 60000 : path === 'summary' ? 10000 : 0;
  if (!ttl) return send<T>(path, method, body, timeoutMs);
  const cached = pending.get(path);
  if (cached && cached.expires > Date.now()) return cached.value as Promise<T>;
  const value = send<T>(path, method, body, timeoutMs).catch((error) => {
    if (pending.get(path)?.value === value) pending.delete(path);
    throw error;
  });
  pending.set(path, { expires: Date.now() + ttl, value });
  return value;
}
async function send<T>(path: string, method = 'GET', body?: unknown, timeoutMs?: number) {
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
