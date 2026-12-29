import type { Category, Product, ProductCard, Variant } from '@nivo/types';
import { Button, discount, Gallery, money, Photo, VariantChoices } from '@nivo/ui';
import { ChevronRight, Heart, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function Categories({ categories, full = false }: { categories: Category[]; full?: boolean }) {
  return (
    <div className={full ? 'category-grid' : 'category-row'}>
      {categories.map((cat) => (
        <Link key={cat.id} href={`/?category=${cat.id}`} className="category">
          <div className="art">
            <Photo src={cat.image} />
          </div>
          <span>{cat.name}</span>
        </Link>
      ))}
    </div>
  );
}
type Actions = { saved: boolean; save: () => void };
function Favorite({ saved, save }: Actions) {
  return (
    <button
      type="button"
      className="icon favorite"
      onClick={save}
      aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}
      aria-pressed={saved}
    >
      <Heart size={19} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}
function Price({ variant: v }: { variant: Pick<Variant, 'price' | 'mrp'> }) {
  return (
    <div className="price">
      <strong>{money(v.price)}</strong>
      {v.mrp > v.price && <s>{money(v.mrp)}</s>}
    </div>
  );
}
export function Card({ product, saved, save }: { product: ProductCard } & Actions) {
  const router = useRouter();
  const href = `/products/${product.id}`;
  const prefetch = () => router.prefetch(href);
  const off = discount(product.price, product.mrp);
  return (
    <article className="card">
      <Link
        href={href}
        prefetch={false}
        onMouseEnter={prefetch}
        onFocus={prefetch}
        onTouchStart={prefetch}
      >
        <div className="art">
          {off > 0 && <span className="deal">{off}% off</span>}
          <Photo src={product.image} alt={product.name} size="card" />
        </div>
        <p className="muted">{product.brand}</p>
        <h3>{product.name}</h3>
        <Price variant={product} />
      </Link>
      <Favorite saved={saved} save={save} />
    </article>
  );
}
export function Details({
  product,
  variant,
  category,
  save,
  saved,
  add,
  buy,
}: {
  buy: (v: Variant) => void;
  product: Product;
  variant?: string;
  category?: Category;
  add: (v: Variant) => void;
} & Actions) {
  const [selected, select] = useState(variant);
  const v = product.variants.find((x) => x.id === selected) ?? product.variants[0];
  if (!v) return null;
  function change(next: Variant) {
    select(next.id);
    window.history.replaceState(null, '', `?variant=${next.id}`);
  }
  return (
    <>
      <nav className="crumb">
        <Link href="/">Home</Link>
        <ChevronRight size={14} />
        <Link href={`/?category=${product.category}`}>{category?.name}</Link>
        <ChevronRight size={14} />
        {product.brand}
      </nav>
      <div className="detail">
        <Gallery product={product} variant={v}>
          <Favorite saved={saved} save={save} />
        </Gallery>
        <div className="space-y-5">
          <div>
            <p className="text-accent font-bold mb-1">{product.brand}</p>
            <h1>{product.name}</h1>
          </div>
          <div className="flex items-center flex-wrap gap-4">
            <Price variant={v} />
            {v.mrp > v.price && <b className="text-positive">{discount(v.price, v.mrp)}% off</b>}
          </div>
          <p className="muted">{product.description}</p>
          <VariantChoices product={product} variant={v} change={change} />
          <p aria-live="polite" className="flex gap-4 justify-between flex-wrap">
            <b className={v.stock ? 'text-positive' : 'text-negative'}>
              {v.stock ? `In stock · ${v.stock} available` : 'Out of stock'}
            </b>
            <span className="muted">SKU {v.sku}</span>
          </p>
          <div className="buy flex gap-2 flex-wrap">
            <Button disabled={!v.stock} className="grow" onClick={() => add(v)}>
              <ShoppingBag size={18} />
              Add to bag · {money(v.price)}
            </Button>
            <Button disabled={!v.stock} className="ghost grow" onClick={() => buy(v)}>
              Buy now
            </Button>
          </div>
          <details className="border-t border-line pt-4">
            <summary className="cursor-pointer font-bold">Specifications</summary>
            {Object.entries(v.specs).map(([name, value]) => (
              <div key={name} className="flex justify-between py-2">
                <span>{name}</span>
                <b>{value}</b>
              </div>
            ))}
          </details>
        </div>
      </div>
    </>
  );
}
