import { catalogApi } from '@nivo/api-client';
import type { Adjustment, Asset } from '@nivo/types';
import { adminRequest } from '@/api/admin.api';
export const inventoryApi = {
  list: (q: string, page: number) =>
    catalogApi.list(new URLSearchParams({ q, page: String(page), limit: '20' }).toString()),
  adjust: (id: string, input: Adjustment) => adminRequest(`variants/${id}`, 'PATCH', input),
  upload: (image: File) => adminRequest<Asset>('files', 'POST', image),
  discard: (id: string) => adminRequest(`files/${id}`, 'DELETE'),
};
