// Keep the first render independent of validation schemas.
import type { EditableVariant, ProductDocument } from './products';

// Bump when replacing bundled art under an existing filename.
export const artVersion = '1';
export const imageWidths = [128, 384, 768, 1280] as const;
export const adminPageSize = 12;

export const paymentLabel = {
  cod: 'Cash on delivery',
  pending: 'Payment pending',
  paid: 'Paid',
  review: 'Payment needs review',
  expired: 'Payment expired',
  refunded: 'Refunded',
} as const;

export const variantScope = (id: string) => `variant:${id}`;
export const optionScope = (name: string, value: string) => `option:${name}=${value}`;
export function gallery(
  product: Pick<ProductDocument, 'dimensions' | 'media'>,
  variant: Pick<EditableVariant, 'id' | 'options'>,
) {
  const scopes = [
    variantScope(variant.id),
    ...product.dimensions
      .filter((d) => d.visual)
      .map((d) => optionScope(d.name, variant.options[d.name] ?? '')),
    'all',
  ];
  for (const scope of scopes) {
    const images = product.media.filter((m) => m.scope === scope);
    if (images.length) return images;
  }
  return [];
}
