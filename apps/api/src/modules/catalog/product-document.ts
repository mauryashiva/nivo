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
    const images = new Set(variants.map((v) => v.image));
    const visual =
      images.size > 1
        ? dimensions.find(
            (d) =>
              d.values.length > 1 &&
              d.values.every(
                (value) =>
                  new Set(variants.filter((v) => v.options[d.name] === value).map((v) => v.image))
                    .size === 1,
              ),
          )
        : undefined;
    if (visual) {
      visual.visual = true;
      for (const value of visual.values) {
        const variant = variants.find((v) => v.options[visual.name] === value);
        if (variant) media.push({ scope: optionScope(visual.name, value), src: variant.image, alt: '' });
      }
    } else media.push({ scope: 'all', src: first.image, alt: '' });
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
