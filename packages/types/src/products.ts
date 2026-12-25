import { z } from 'zod';

const key = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[^=\u0000-\u001f]+$/)
  .refine((s) => !['__proto__', 'constructor', 'prototype'].includes(s));
const choice = z.string().trim().min(1).max(80);
const unique = (xs: string[]) => new Set(xs.map((s) => s.toLowerCase())).size === xs.length;
const slug = z.string().regex(/^[a-z0-9-]{1,90}$/);
export const dimension = z.strictObject({
  name: key,
  values: z.array(choice).min(1).max(100).refine(unique, 'Use unique option values.'),
  display: z.enum(['Buttons', 'Dropdown', 'Swatches']),
  visual: z.boolean(),
  colours: z.record(choice, z.string().regex(/^#[0-9a-f]{6}$/i)).default({}),
});
export const attributeDefinition = dimension.extend({
  categories: z.array(slug).max(100).refine(unique),
});
export type Dimension = z.infer<typeof dimension>;
export type AttributeDefinition = z.infer<typeof attributeDefinition>;
export const filePrefix = '/api/files/';
const media = z.strictObject({
  src: z.union([
    z.string().regex(/^\/api\/art\/[a-z0-9-]+\.webp$/),
    z
      .string()
      .startsWith(filePrefix)
      .refine((s) => z.uuid().safeParse(s.slice(filePrefix.length)).success),
  ]),
  alt: z.string().trim().max(180),
  scope: z.string().min(1).max(160),
});
const specs = z.record(key, z.string().trim().max(500));
export const maxVariants = 500;
const item = z.strictObject({
  id: slug,
  sku: z.string().trim().max(90),
  stock: z.number().int().min(0).max(1000000),
  price: z.number().int().min(0).max(2000000000),
  mrp: z.number().int().min(0).max(2000000000),
  options: z.record(key, choice),
  specs,
});
export const productDocument = z.strictObject({
  id: slug,
  revision: z.number().int().nonnegative(),
  name: z.string().trim().min(1, 'Enter a product name.').max(160),
  brand: z.string().trim().max(90),
  category: slug,
  description: z.string().trim().max(10000),
  seo: z.strictObject({ title: z.string().max(100), description: z.string().max(300) }),
  dimensions: z.array(dimension).max(12),
  variants: z.array(item).max(maxVariants),
  media: z.array(media).max(500),
  baseline: z.record(slug, z.number().int().nonnegative()),
});
export type ProductDocument = z.infer<typeof productDocument>;
export type ProductMedia = z.infer<typeof media>;
export type EditableVariant = z.infer<typeof item>;
export type Publication = 'active' | 'draft' | 'archived';
export type ProductEdit = { document: ProductDocument; status: Publication; hasDraft: boolean };
export type ProductRow = {
  id: string;
  name: string;
  brand: string;
  category: string;
  status: Publication;
  revision: number;
  hasDraft: boolean;
  image: string | null;
  price: number;
  stock: number;
  count: number;
};
export type ProductPage = { rows: ProductRow[]; total: number };
export type ProductSetup = {
  categories: { id: string; name: string }[];
  brands: string[];
  attributes: AttributeDefinition[];
};
export const productFilter = z.strictObject({
  q: z.string().trim().max(100).default(''),
  category: slug.optional(),
  status: z.enum(['active', 'draft', 'archived', 'sold']).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
export type ProductFilter = z.infer<typeof productFilter>;
export const productWrite = z.strictObject({ document: productDocument, publish: z.boolean() });
export const productAction = z.strictObject({
  action: z.enum(['archive', 'delete', 'discard']),
  revision: z.number().int().positive(),
});
export type ProductAction = z.infer<typeof productAction>;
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
export function optionKey(options: Record<string, string>) {
  return JSON.stringify(Object.entries(options).sort(([a], [b]) => a.localeCompare(b)));
}
export function publishProblem(p: ProductDocument) {
  if (!p.brand) return 'Enter a brand.';
  if (!p.variants.length) return 'Create at least one variant.';
  const names = p.dimensions.map((d) => d.name);
  if (!unique(names)) return 'Each attribute must be unique.';
  if (!unique(p.variants.map((v) => v.sku))) return 'Each SKU must be unique.';
  if (!unique(p.variants.map((v) => optionKey(v.options)))) return 'Duplicate variant combination.';
  if (!unique(p.variants.map((v) => v.id))) return 'Duplicate variant identifier.';
  const scopes = new Set([
    'all',
    ...p.variants.map((v) => variantScope(v.id)),
    ...p.dimensions
      .filter((d) => d.visual)
      .flatMap((d) => d.values.map((value) => optionScope(d.name, value))),
  ]);
  if (p.media.some((m) => !scopes.has(m.scope)))
    return 'Reassign images from removed options before publishing.';
  for (const v of p.variants) {
    if (!v.sku.trim()) return 'Enter an SKU for every variant.';
    if (!v.price || v.mrp < v.price) return `Check the price and MRP for ${v.sku}.`;
    if (
      names.length !== Object.keys(v.options).length ||
      p.dimensions.some((d) => !d.values.includes(v.options[d.name] ?? ''))
    )
      return 'Generate variants for the current options.';
    if (!gallery(p, v).length) return `Add a product image or assign images to ${v.sku}.`;
  }
}
