import { friendlyError } from '@nivo/api-client';
import type { Catalog } from '@nivo/types';
import { Button, LoadingRows, money, Photo, useVersions } from '@nivo/ui';
import { ArrowLeft, ArrowRight, Boxes, Layers, PackageSearch, Pencil, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { inventoryApi } from '@/api/inventory.api';
import { Editor } from '@/components/inventory/editor';
import type { Selection } from '@/types/inventory';

export function Inventory() {
  const [catalog, setCatalog] = useState<Catalog>();
  const [q, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [selected, select] = useState<Selection>();
  const [version, refresh] = useState(0);
  const [low, setLow] = useState(false);
  const revision = useVersions()?.catalog;
  // biome-ignore lint/correctness/useExhaustiveDependencies: version reloads the current page after a mutation
  useEffect(() => {
    let active = true;
    setError('');
    const timer = setTimeout(
      () => {
        inventoryApi
          .list(q, page)
          .then((data) => {
            if (active) setCatalog(data);
          })
          .catch((e) => {
            if (active) setError(friendlyError(e));
          });
      },
      q ? 180 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, page, version, revision]);
  const variants = catalog?.products.flatMap((p) => p.variants) ?? [];
  const lowCount = variants.filter((v) => v.stock <= 5).length;
  return (
    <section>
      <div className="page-title">
        <h1>Inventory</h1>
        <a className="link" href="#Products">
          All products
        </a>
      </div>
      <div className="metrics">
        <div className="panel">
          <Layers />
          <span>Matching products</span>
          <b>{catalog?.total ?? '…'}</b>
        </div>
        <div className="panel">
          <Boxes />
          <span>Variants on page</span>
          <b>{variants.length}</b>
        </div>
        <div className="panel">
          <PackageSearch />
          <span>Low stock on page</span>
          <b>{lowCount}</b>
        </div>
      </div>
      <section className="panel mt-7 overflow-hidden">
        <div className="toolbar">
          <label>
            <Search size={18} />
            <input
              aria-label="Search inventory"
              placeholder="Search by product or SKU"
              value={q}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <Button className={low ? '' : 'ghost'} aria-pressed={low} onClick={() => setLow(!low)}>
            5 or fewer units
          </Button>
        </div>
        {error && (
          <p className="p-5" role="alert">
            {error}
          </p>
        )}
        {!catalog && !error && <LoadingRows />}
        {catalog && (!catalog.total || (low && !lowCount)) && (
          <p className="p-6">No matching variants on this page.</p>
        )}
        {catalog?.products.map((product) => {
          const visible = product.variants.filter((v) => !low || v.stock <= 5);
          if (!visible.length) return null;
          return (
            <details key={product.id} className="group-product" open={low || !!q || undefined}>
              <summary>
                <div className="art size-14 p-2">
                  <Photo src={visible[0]?.image ?? ''} />
                </div>
                <div className="flex-1">
                  <h3>{product.name}</h3>
                  <span className="muted">
                    {product.brand} · {visible.length} {visible.length === 1 ? 'variant' : 'variants'}
                  </span>
                </div>
                <b>{visible.reduce((sum, item) => sum + item.stock, 0)} units</b>
              </summary>
              {visible.map((variant) => (
                <div className="variant" key={variant.id}>
                  <div>
                    <b>{variant.sku}</b>
                    <p className="muted">{Object.values(variant.options).join(' · ')}</p>
                  </div>
                  <strong>{money(variant.price)}</strong>
                  <span className={variant.stock <= 5 ? 'text-negative' : 'text-positive'}>
                    {variant.stock} left
                  </span>
                  <button
                    type="button"
                    className="icon"
                    aria-label={`Edit ${variant.sku}`}
                    onClick={() => select({ product, variant })}
                  >
                    <Pencil size={18} />
                  </button>
                </div>
              ))}
            </details>
          );
        })}
        {catalog && catalog.total > 20 && (
          <div className="flex gap-4 justify-center items-center py-4">
            <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
              <ArrowLeft />
            </Button>
            {page}
            <Button disabled={page * 20 >= catalog.total} onClick={() => setPage(page + 1)}>
              <ArrowRight />
            </Button>
          </div>
        )}
      </section>
      {selected && (
        <Editor
          selected={selected}
          close={() => select(undefined)}
          refresh={(saved) => {
            if (!saved) return refresh((n) => n + 1);
            setCatalog(
              (current) =>
                current && {
                  ...current,
                  products: current.products.map((product) =>
                    product.id !== selected.product.id
                      ? product
                      : {
                          ...product,
                          variants: product.variants.map((v) => (v.id === saved.id ? saved : v)),
                        },
                  ),
                },
            );
          }}
        />
      )}
    </section>
  );
}
