import type { ProductDocument } from '@nivo/types';
export const tabs = ['General', 'Media', 'Variants', 'Specifications', 'SEO'] as const;
export type Tab = (typeof tabs)[number];
export type EditorProps = {
  product: ProductDocument;
  update: (patch: Partial<ProductDocument>) => void;
};
export const productPages = [
  ['All products', '#Products'],
  ['Add product', '#Products/new'],
  ['Inventory', '#Products/inventory'],
  ['Attributes', '#Products/attributes'],
] as const;
