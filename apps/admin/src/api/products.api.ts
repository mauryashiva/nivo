import {
  type AttributeDefinition,
  filePrefix,
  type ProductAction,
  type ProductDocument,
  type ProductEdit,
  type ProductPage,
  type ProductSetup,
} from '@nivo/types';
import { adminRequest } from '@/api/admin.api';
export const productsApi = {
  setup: () => adminRequest<ProductSetup>('products/setup'),
  define: (attribute: AttributeDefinition) => adminRequest('products/attributes', 'POST', attribute),
  list: (query: URLSearchParams) => adminRequest<ProductPage>(`products?${query}`),
  get: (id: string) => adminRequest<ProductEdit>(`products/${id}`),
  save: (document: ProductDocument, publish: boolean) =>
    adminRequest('products', 'POST', { document, publish }),
  action: (id: string, input: ProductAction) => adminRequest(`products/${id}/action`, 'POST', input),
};
export const previewUrl = (src: string) =>
  src.startsWith(filePrefix) ? src.replace(filePrefix, '/api/admin/files/') : src;
export function storefrontUrl(id: string) {
  const origin = process.env.NEXT_PUBLIC_STOREFRONT_URL;
  return origin ? new URL(`/products/${id}`, origin).href : undefined;
}
