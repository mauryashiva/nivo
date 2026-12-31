export * from './addresses';
export * from './admin';
export * from './display';
export * from './live';
export * from './products';

import { z } from 'zod';
import type { Dimension, ProductMedia } from './products';
export const credentials = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(8).max(128),
});
export type Credentials = z.infer<typeof credentials>;
export type User = { id: string; email: string; role: 'admin' | 'customer' };
export type Session = { user: User | null; demo: boolean };
export type Category = { id: string; name: string; image: string; parent: string | null };
export type Attributes = Record<string, string>;
export type Variant = {
  id: string;
  sku: string;
  price: number;
  mrp: number;
  stock: number;
  image: string;
  options: Attributes;
  specs: Attributes;
};
export type Product = {
  media?: ProductMedia[];
  dimensions?: Dimension[];
  seo?: { title?: string; description?: string };
  id: string;
  name: string;
  brand: string;
  category: string;
  description: string;
  variants: Variant[];
};
export type Catalog = { categories: Category[]; products: Product[]; total: number; version?: string };
export type ProductCard = Pick<Product, 'id' | 'name' | 'brand'> &
  Pick<Variant, 'image' | 'price' | 'mrp'> & { deal: boolean };
export type CardPage = { products: ProductCard[]; total: number; version: string };
export type Storefront = CardPage & { categories: Category[] };
export const id = z.string().regex(/^[a-z0-9-]{1,90}$/);
export const catalogQuery = z.object({
  q: z.string().trim().max(80).default(''),
  category: id.optional(),
  sort: z.enum(['featured', 'low', 'high']).default('featured'),
  deals: z.enum(['yes']).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});
export type CatalogQuery = z.infer<typeof catalogQuery>;
const inventoryFields = {
  stock: z.number().int().min(0).max(1000000),
  price: z.number().int().positive().max(2000000000),
  mrp: z.number().int().positive().max(2000000000),
};
export const adjustment = z
  .strictObject({
    ...inventoryFields,
    previous: z.strictObject({ ...inventoryFields, image: z.string().max(500) }),
    fileId: z.uuid().optional(),
  })
  .refine((x) => x.price <= x.mrp);
export type Adjustment = z.infer<typeof adjustment>;
export const fileKind = z.enum(['product', 'avatar', 'document', 'video']);
export type FileKind = z.infer<typeof fileKind>;
export type UploadPlan = { direct: false } | { direct: true; id: string; url: string };
export type Asset = { id: string; owner: string; kind: FileKind; mime: string; size: number };
export const orderRequest = z
  .strictObject({
    key: z.uuid(),
    items: z
      .array(
        z.strictObject({
          variantId: id,
          quantity: z.number().int().min(1).max(99),
          price: z.number().int().positive(),
        }),
      )
      .min(1)
      .max(50),
    address: z.strictObject({ id: z.uuid(), revision: z.number().int().positive() }),
  })
  .refine((x) => new Set(x.items.map((i) => i.variantId)).size === x.items.length);
export type OrderRequest = z.infer<typeof orderRequest>;
export * from './payments';
export type Order = {
  id: string;
  address?: string;
  total: number;
  created: string;
  items: OrderRequest['items'];
  status: 'cod' | 'pending' | 'paid' | 'expired' | 'review' | 'refunded';
  mode: 'test' | 'live' | null;
  expires: string | null;
  fulfillment: 'received' | 'processing' | 'shipped' | 'delivered';
};
