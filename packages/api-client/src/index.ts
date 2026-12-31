import type { Catalog, Credentials, Order, OrderRequest, Product, Session, User } from '@nivo/types';

export { watchVersions } from './live';
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  origin = '',
  timeoutMs = 15000,
): Promise<T> {
  const binary = body instanceof Blob;
  const response = await fetch(`${origin}/api/${path}`, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'x-nivo-request': '1',
      ...(body ? { 'content-type': binary ? 'application/octet-stream' : 'application/json' } : {}),
    },
    body: binary ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      problem?.message ?? 'The store is unavailable. Try again later.',
    );
  }
  return response.json() as Promise<T>;
}
export const accountApi = {
  session: () => request<Session>('auth/session'),
  login: (input: Credentials) => request<User>('auth/login', 'POST', input),
  register: (input: Credentials) => request('auth/register', 'POST', input),
  logout: () => request('auth/logout', 'POST'),
};
export const catalogApi = {
  version: (origin?: string) =>
    request<{ version: string }>('catalog/changes/version', 'GET', undefined, origin),
  categories: () => request<import('@nivo/types').Category[]>('catalog/browse/categories'),
  list: (query: string, origin?: string) =>
    request<Catalog>(`catalog?${query}`, 'GET', undefined, origin),
  detail: (slug: string, origin?: string) =>
    request<Product>(`catalog/${encodeURIComponent(slug)}`, 'GET', undefined, origin),
};
export const ordersApi = {
  create: (input: OrderRequest) => request<Order>('orders', 'POST', input),
  history: () => request<Order[]>('orders'),
};
export function friendlyError(error: unknown) {
  return error instanceof ApiError ? error.message : 'Could not reach the store. Please try again.';
}
