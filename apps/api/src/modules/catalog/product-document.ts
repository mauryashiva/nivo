import {
  type Dimension,
  gallery,
  optionScope,
  type Product,
  type ProductDocument,
  type ProductMedia,
  variantScope,
} from '@nivo/types';

// Existing catalogs may only have a single image per SKU. Group those images
// by the option that best explains the variation without changing any SKU.
export function editable(product: Product, revision: number): ProductDocument {
  const variants = product.variants;
  const first = variants[0];
  const media: ProductMedia[] = [...(product.media ?? [])];
  const dimensions: Dimension[] = product.dimensions?.length
    ? product.dimensions
    : Object.keys(first?.options ?? {}).map((name) => ({
        name,
        values: [...new Set(variants.map((v) => v.options[name] ?? ''))],
        display: 'Buttons',
        visual: false,
        colours: {},
      }));
  if (!media.length && first) {
    // A quick edit may have replaced the photo of just one SKU. Keep that
    // exception separate without exploding the other galleries into SKU copies.
    const common = (rows: typeof variants) => {
      const counts = new Map<string, number>();
      for (const v of rows) counts.set(v.image, (counts.get(v.image) ?? 0) + 1);
      return [...counts].sort((a, b) => b[1] - a[1])[0];
    };
    const [src, count] = common(variants) ?? [first.image, 1];
    let best = count;
    let visual: Dimension | undefined;
    let groups: ProductMedia[] = [{ scope: 'all', src, alt: '' }];
    for (const dimension of dimensions) {
      const next: ProductMedia[] = [];
      let matches = 0;
      for (const value of dimension.values) {
        const photo = common(variants.filter((v) => v.options[dimension.name] === value));
        if (!photo) continue;
        matches += photo[1];
        next.push({ scope: optionScope(dimension.name, value), src: photo[0], alt: '' });
      }
      if (matches > best) {
        best = matches;
        visual = dimension;
        groups = next;
      }
    }
    if (visual) visual.visual = true;
    media.push(...groups);
  }
  for (const v of variants) {
    const current = gallery({ dimensions, media }, v)[0];
    if (current?.src === v.image) continue;
    const scope = variantScope(v.id);
    if (current?.scope === scope) current.src = v.image;
    else media.push({ scope, src: v.image, alt: '' });
  }
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    description: product.description,
    category: product.category,
    revision,
    dimensions,
    media,
    seo: { title: product.seo?.title ?? '', description: product.seo?.description ?? '' },
    baseline: Object.fromEntries(variants.map((v) => [v.id, v.stock])),
    variants: variants.map(({ id, sku, options, price, mrp, stock, specs }) => ({
      id,
      sku,
      options,
      price,
      mrp,
      stock,
      specs: Object.fromEntries(
        Object.entries(specs).filter(
          ([k, val]) => val !== options[k] && !(k === 'Brand' && val === product.brand),
        ),
      ),
    })),
  };
}
