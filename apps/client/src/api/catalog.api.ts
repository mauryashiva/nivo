import { ApiError, catalogApi } from '@nivo/api-client';
import type { CardPage, Category, Product, Storefront } from '@nivo/types';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { Selection } from '@/types/store';

const origin = process.env.API_ORIGIN;
// One live revision per server render, including metadata. Writes advance it in
// the same transaction as the price, stock or publishing change.
const revision = cache(async () => (await catalogApi.version(origin)).version);
async function publicCatalog<T>(path: string, query = new URLSearchParams(), seconds = 30) {
  const version = await revision();
  query.set('revision', version);
  const response = await fetch(`${origin}/api/catalog/${path}?${query}`, {
    credentials: 'omit',
    signal: AbortSignal.timeout(15000),
    // Do not fill the shared cache with arbitrary shopper search terms.
    next: { revalidate: query.has('q') || !version ? 0 : seconds },
  });
  if (!response.ok) throw new ApiError(response.status, 'Catalog unavailable. Please try again.');
  return response.json() as Promise<T>;
}
export const productById = cache(async (id: string) => {
  try {
    return await publicCatalog<Product>(encodeURIComponent(id));
  } catch (error) {
    if (error instanceof ApiError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
});
export async function listing(filter: Selection): Promise<Storefront> {
  const query = new URLSearchParams();
  for (const key of ['q', 'category', 'deals', 'sort', 'page'] as const) {
    const value = filter[key];
    if (typeof value === 'string' && value) query.set(key, value);
  }
  const [page, categories, version] = await Promise.all([
    publicCatalog<CardPage>('browse/cards', query),
    publicCatalog<Category[]>('browse/categories', undefined, 3600),
    revision(),
  ]);
  return { ...page, categories, version };
}
