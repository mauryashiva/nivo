import {
  type Attributes,
  type Dimension,
  type EditableVariant,
  maxVariants,
  optionKey,
  optionScope,
  type ProductDocument,
  variantScope,
} from '@nivo/types';
export function newProduct(category: string): ProductDocument {
  const id = crypto.randomUUID();
  return {
    id,
    revision: 0,
    name: '',
    brand: '',
    description: '',
    category,
    dimensions: [],
    seo: { title: '', description: '' },
    media: [],
    baseline: {},
    variants: [
      {
        id: crypto.randomUUID(),
        sku: `${id.slice(0, 8).toUpperCase()}-1`,
        options: {},
        price: 0,
        mrp: 0,
        stock: 0,
        specs: {},
      },
    ],
  };
}
export function duplicate(old: ProductDocument): ProductDocument {
  const id = crypto.randomUUID();
  const scopes = new Map<string, string>();
  const variants = old.variants.map((v, i) => {
    const key = crypto.randomUUID();
    scopes.set(variantScope(v.id), variantScope(key));
    return { ...v, id: key, sku: `${id.slice(0, 8).toUpperCase()}-${i + 1}`, stock: 0 };
  });
  return {
    ...old,
    id,
    revision: 0,
    name: `${old.name} (copy)`,
    baseline: {},
    variants,
    media: old.media.map((m) => ({ ...m, scope: scopes.get(m.scope) ?? m.scope })),
  };
}
export function sharedSpecs(p: ProductDocument) {
  return Object.fromEntries(
    Object.entries(p.variants[0]?.specs ?? {}).filter(([key, value]) =>
      p.variants.every((v) => v.specs[key] === value),
    ),
  );
}
export function generate(p: ProductDocument, dimensions: Dimension[]) {
  const count = dimensions.reduce((total, d) => total * d.values.length, 1);
  if (count > maxVariants)
    throw new Error(`Choose fewer options. The maximum is ${maxVariants} variants per product.`);
  const options = dimensions.reduce<Attributes[]>(
    (rows, d) => rows.flatMap((row) => d.values.map((v) => ({ ...row, [d.name]: v }))),
    [{}],
  );
  const byKey = new Map(p.variants.map((v) => [optionKey(v.options), v]));
  const used = new Set(p.variants.map((v) => v.sku));
  const base = p.variants[0];
  const shared = sharedSpecs(p);
  let n = 0;
  const variants = options.map((options): EditableVariant => {
    const existing = byKey.get(optionKey(options));
    if (existing) return existing;
    let sku: string;
    do {
      sku = `${p.id.slice(0, 8).toUpperCase()}-${++n}`;
    } while (used.has(sku));
    used.add(sku);
    return {
      id: crypto.randomUUID(),
      options,
      sku,
      price: base?.price ?? 0,
      mrp: base?.mrp ?? 0,
      stock: 0,
      specs: { ...shared },
    };
  });
  return variants;
}
export function scopes(p: ProductDocument) {
  const result = new Map([['all', 'All variants · Default']]);
  for (const d of p.dimensions.filter((d) => d.visual))
    for (const v of d.values) result.set(optionScope(d.name, v), `${d.name} · ${v}`);
  for (const v of p.variants)
    result.set(
      variantScope(v.id),
      `${v.sku} · ${Object.values(v.options).join(' / ') || 'Base variant'}`,
    );
  return result;
}
export const describe = (v: EditableVariant) => Object.values(v.options).join(' · ') || 'Standard';
