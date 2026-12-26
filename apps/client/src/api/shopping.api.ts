import { ApiError, catalogApi } from '@nivo/api-client';
import type { Product } from '@nivo/types';

// Check a saved list in small batches, requesting each product only once.
export async function refreshProducts(ids: string[], cancelled: () => boolean) {
  const current = new Map<string, Product | null>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length && !cancelled(); i += 4) {
    await Promise.all(
      unique.slice(i, i + 4).map(async (id) => {
        try {
          current.set(id, await catalogApi.detail(id));
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 404)) throw e;
          current.set(id, null);
        }
      }),
    );
  }
  return current;
}
