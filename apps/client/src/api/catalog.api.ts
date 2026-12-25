import { ApiError, catalogApi } from '@nivo/api-client';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { Selection } from '@/types/store';

const origin = process.env.API_ORIGIN;
export const productById = cache(async (id: string) => {
  try {
    return await catalogApi.detail(id, origin);
  } catch (error) {
    if (error instanceof ApiError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
});
export function listing(filter: Selection) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filter))
    if (typeof value === 'string' && value && ['q', 'category', 'deals', 'sort', 'page'].includes(key))
      query.set(key, value);
  return catalogApi.list(query.toString(), origin);
}
