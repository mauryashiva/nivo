import { ApiError, catalogApi } from '@nivo/api-client';
import type { Adjustment, Asset, UploadPlan } from '@nivo/types';
import { adminRequest } from '@/api/admin.api';
export const inventoryApi = {
  list: (q: string, page: number) =>
    catalogApi.list(new URLSearchParams({ q, page: String(page), limit: '20' }).toString()),
  adjust: (id: string, input: Adjustment) => adminRequest(`variants/${id}`, 'PATCH', input),
  async upload(image: File) {
    if (image.size > 4 * 1024 * 1024) {
      const plan = await adminRequest<UploadPlan>('files/uploads', 'POST', { size: image.size });
      if (plan.direct) {
        const result = await fetch(plan.url, {
          method: 'PUT',
          body: image,
          credentials: 'omit',
          redirect: 'error',
          headers: { 'content-type': image.type || 'application/octet-stream' },
          signal: AbortSignal.timeout(120000),
        });
        if (!result.ok)
          throw new ApiError(result.status, 'Upload failed. Check the image size and try again.');
        return adminRequest<Asset>(`files/uploads/${plan.id}`, 'POST', {}, 120000);
      }
    }
    return adminRequest<Asset>('files', 'POST', image);
  },
  discard: (id: string) => adminRequest(`files/${id}`, 'DELETE'),
};
