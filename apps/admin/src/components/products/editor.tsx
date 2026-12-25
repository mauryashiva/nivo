import { friendlyError } from '@nivo/api-client';
import {
  gallery,
  type Product,
  type ProductDocument,
  type ProductSetup,
  productDocument,
  publishProblem,
} from '@nivo/types';
import { Button, Dialog, discount, Gallery, money, VariantChoices } from '@nivo/ui';
import { ArrowLeft, Eye, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { previewUrl, productsApi } from '@/api/products.api';
import { Media } from '@/components/products/media';
import { Variants } from '@/components/products/variants';
import { describe } from '@/lib/products';
import { type EditorProps, type Tab, tabs } from '@/types/products';

function Preview({ document: p, close }: { document: ProductDocument; close: () => void }) {
  const [index, select] = useState(0);
  const product: Product = {
    ...p,
    media: p.media.map((m) => ({ ...m, src: previewUrl(m.src) })),
    variants: p.variants.map((v) => ({ ...v, image: previewUrl(gallery(p, v)[0]?.src ?? '') })),
  };
  const v = product.variants[index];
  return (
    <Dialog title="Storefront preview" onClose={close}>
      {v && (
        <div className="preview-body">
          <Gallery product={product} variant={v} />
          <div className="grid gap-4">
            <b className="text-accent">{p.brand}</b>
            <h2>{p.name}</h2>
            <div className="flex items-center gap-3">
              <strong className="text-2xl">{money(v.price)}</strong>
              {v.mrp > v.price && (
                <>
                  <s>{money(v.mrp)}</s>
                  <b className="text-positive">{discount(v.price, v.mrp)}% off</b>
                </>
              )}
            </div>
            <p>{p.description}</p>
            <VariantChoices
              product={product}
              variant={v}
              change={(next) => select(product.variants.indexOf(next))}
            />
            <p>
              {v.stock ? `${v.stock} available` : 'Out of stock'} · SKU {v.sku}
            </p>
            {Object.entries({ Brand: p.brand, ...v.specs, ...v.options }).map(([key, val]) => (
              <p key={key}>
                <b>{key}</b> · {val}
              </p>
            ))}
          </div>
        </div>
      )}
    </Dialog>
  );
}
function Specs({ product, update }: EditorProps) {
  const [which, setWhich] = useState('all');
  const [error, fail] = useState('');
  const item = product.variants.find((v) => v.id === which);
  const shared = Object.fromEntries(
    Object.entries(product.variants[0]?.specs ?? {}).filter(([key, value]) =>
      product.variants.every((v) => v.specs[key] === value),
    ),
  );
  function patch(name: string, value?: string) {
    if (name === 'Brand' || product.dimensions.some((d) => d.name === name)) {
      fail('This field already comes from product options.');
      return;
    }
    fail('');
    update({
      variants: product.variants.map((v) => {
        if (item && item.id !== v.id) return v;
        const specs = { ...v.specs };
        if (value === undefined) delete specs[name];
        else specs[name] = value;
        return { ...v, specs };
      }),
    });
  }
  return (
    <div className="grid gap-5">
      <p className="muted">
        Brand and selected options appear automatically. Add shared details or select a specific SKU.
      </p>
      <label>
        Apply to
        <select value={which} onChange={(e) => setWhich(e.target.value)}>
          <option value="all">All variants</option>
          {product.variants.map((v) => (
            <option key={v.id} value={v.id}>
              {v.sku} · {describe(v)}
            </option>
          ))}
        </select>
      </label>
      {Object.entries(item?.specs ?? shared).map(([name, value]) => (
        <div className="flex items-end gap-2" key={name}>
          <label className="flex-1">
            {name}
            <input maxLength={500} value={value} onChange={(e) => patch(name, e.target.value)} />
          </label>
          <button
            type="button"
            className="icon"
            aria-label={`Remove ${name}`}
            onClick={() => patch(name)}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <form
        className="flex flex-wrap gap-3 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const key = String(data.get('label')).trim();
          if (!key || ['__proto__', 'prototype', 'constructor'].includes(key) || key.includes('=')) {
            fail('Choose a valid label.');
            return;
          }
          patch(key, String(data.get('value')));
          e.currentTarget.reset();
        }}
      >
        <label>
          Label
          <input name="label" placeholder="Warranty" required maxLength={60} />
        </label>
        <label>
          Value
          <input name="value" placeholder="1 year" required maxLength={500} />
        </label>
        <Button type="submit" className="ghost">
          <Plus size={16} />
          Add specification
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function ProductEditor({
  initial,
  setup,
  start,
  finish,
}: {
  initial: ProductDocument;
  setup: ProductSetup;
  start?: string;
  finish: (message: string) => void;
}) {
  const [product, setProduct] = useState(initial);
  const [tab, setTab] = useState<Tab>(tabs.find((t) => t === start) ?? 'General');
  const [error, fail] = useState('');
  const [preview, show] = useState(false);
  const [saving, busy] = useState(false);
  const [uploading, upload] = useState(false);
  const [scope, showImages] = useState<string>();
  const { name, category, brand, description, seo } = product;
  function update(patch: Partial<ProductDocument>) {
    setProduct((old) => ({ ...old, ...patch }));
    fail('');
  }
  const dirty = product !== initial;
  useEffect(() => {
    if (!dirty || saving) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    function leave(e: MouseEvent) {
      if (
        e.target instanceof Element &&
        e.target.closest('a[href^="#"]') &&
        !window.confirm('Discard unsaved product changes?')
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', leave, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', leave, true);
    };
  }, [dirty, saving]);
  async function save(publish: boolean) {
    const result = productDocument.safeParse(product);
    if (!result.success) {
      const issue = result.error.issues[0];
      fail(`Check ${issue?.path.join(' › ')}. ${issue?.message}`);
      return;
    }
    const problem = publish && publishProblem(result.data);
    if (problem) {
      fail(problem);
      return;
    }
    busy(true);
    try {
      await productsApi.save(result.data, publish);
      finish(publish ? 'Product published.' : 'Draft saved.');
    } catch (e) {
      fail(friendlyError(e));
      busy(false);
    }
  }
  const props = { product, update };
  return (
    <div className="product-form">
      <a href="#Products" className="link">
        <ArrowLeft size={16} />
        All products
      </a>
      <div className="page-title">
        <h1>{initial.revision ? 'Edit product' : 'Add product'}</h1>
        <Button className="ghost" disabled={uploading || saving} onClick={() => show(true)}>
          <Eye size={17} />
          Preview
        </Button>
      </div>
      <section className="panel">
        <div className="product-tabs">
          {tabs.map((label) => (
            <button
              key={label}
              type="button"
              disabled={uploading || saving}
              aria-pressed={tab === label}
              onClick={() => {
                setTab(label);
                showImages(undefined);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <fieldset disabled={saving} className="editor-body">
          {tab === 'General' && (
            <div className="general-fields">
              <label className="col-span-full">
                Product name
                <input
                  placeholder="Enter product name"
                  maxLength={160}
                  value={name}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <label>
                Category
                <select value={category} onChange={(e) => update({ category: e.target.value })}>
                  {setup.categories.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Brand
                <input
                  list="known-brands"
                  placeholder="Select or enter a brand"
                  maxLength={90}
                  value={brand}
                  onChange={(e) => update({ brand: e.target.value })}
                />
              </label>
              <datalist id="known-brands">
                {setup.brands.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
              <label className="col-span-full">
                Description
                <textarea
                  rows={5}
                  value={description}
                  maxLength={10000}
                  placeholder="What should customers know?"
                  onChange={(e) => update({ description: e.target.value })}
                />
              </label>
              <div className="col-span-full product-hint">
                <span>
                  {product.media.length} gallery images · {product.variants.length} variants
                </span>
                <button type="button" className="link" onClick={() => setTab('Variants')}>
                  Edit pricing and stock
                </button>
              </div>
            </div>
          )}
          {tab === 'Media' && <Media {...props} initial={scope} busy={uploading} uploading={upload} />}
          {tab === 'Variants' && (
            <Variants
              {...props}
              setup={setup}
              images={(scope) => {
                showImages(scope);
                setTab('Media');
              }}
            />
          )}
          {tab === 'Specifications' && <Specs {...props} />}
          {tab === 'SEO' && (
            <div className="grid gap-5">
              <label>
                Page title
                <input
                  placeholder={name}
                  maxLength={100}
                  value={seo.title}
                  onChange={(e) => update({ seo: { ...seo, title: e.target.value } })}
                />
              </label>
              <label>
                Search description
                <textarea
                  placeholder={description}
                  maxLength={300}
                  value={seo.description}
                  onChange={(e) => update({ seo: { ...seo, description: e.target.value } })}
                />
              </label>
              <div className="panel p-5">
                <p className="text-accent font-bold">{seo.title || name}</p>
                <p className="muted">{seo.description || description}</p>
              </div>
            </div>
          )}
        </fieldset>
      </section>
      <div className="save-bar">
        {error && <p role="alert">{error}</p>}
        <Button disabled={uploading || saving} className="ghost" onClick={() => save(false)}>
          Save draft
        </Button>
        <Button disabled={uploading || saving} onClick={() => save(true)}>
          {saving ? 'Saving…' : 'Publish'}
        </Button>
      </div>
      {preview && <Preview document={product} close={() => show(false)} />}
    </div>
  );
}
