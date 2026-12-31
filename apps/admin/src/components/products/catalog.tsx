import { friendlyError } from '@nivo/api-client';
import type { ProductAction, ProductPage, ProductRow, ProductSetup } from '@nivo/types';
import { Button, Dialog, LoadingRows, money, Photo, SearchSelect, useVersions } from '@nivo/ui';
import {
  Archive,
  Copy,
  Ellipsis,
  ExternalLink,
  ImageIcon,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { previewUrl, productsApi, storefrontUrl } from '@/api/products.api';
import { Pager } from '@/components/shared/pager';
import { productPages } from '@/types/products';

export function CatalogList({ setup }: { setup: ProductSetup }) {
  const [q, search] = useState('');
  const [category, filter] = useState('');
  const [page, setPage] = useState(1);
  const [status, view] = useState('');
  const [data, setData] = useState<ProductPage>();
  const [error, fail] = useState('');
  const [menu, show] = useState<ProductRow>();
  const [action, ask] = useState<ProductAction['action']>();
  const [busy, setBusy] = useState(false);
  const [version, reload] = useState(0);
  const revision = useVersions()?.catalog;
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh after a write
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () => {
        const query = new URLSearchParams({ q, page: String(page) });
        if (category) query.set('category', category);
        if (status) query.set('status', status);
        productsApi
          .list(query)
          .then((data) => {
            if (active) {
              setData(data);
              fail('');
            }
          })
          .catch((e) => {
            if (active) fail(friendlyError(e));
          });
      },
      q ? 160 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, category, status, page, version, revision]);
  function close() {
    show(undefined);
    ask(undefined);
    fail('');
  }
  async function confirm() {
    if (!menu || !action) return;
    setBusy(true);
    try {
      await productsApi.action(menu.id, { action, revision: menu.revision });
      close();
      setPage(1);
      reload((n) => n + 1);
    } catch (e) {
      fail(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-title">
        <h1>Products</h1>
        <a className="btn" href="#Products/new">
          <Plus size={18} />
          Add product
        </a>
      </div>
      <div className="catalog-shortcuts">
        {productPages.slice(2).map(([name, url]) => (
          <a className="link" href={url} key={url}>
            {name}
          </a>
        ))}
      </div>
      <section className="panel overflow-hidden">
        <div className="toolbar">
          <label>
            <Search size={18} />
            <input
              type="search"
              placeholder="Search products or SKU"
              aria-label="Search products"
              maxLength={100}
              value={q}
              onChange={(e) => {
                search(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <SearchSelect
            compact
            label="Category"
            value={category}
            options={[
              { value: '', label: 'All categories' },
              ...setup.categories.map((c) => ({ value: c.id, label: c.name })),
            ]}
            onChange={(id) => {
              filter(id);
              setPage(1);
            }}
          />
        </div>
        <div className="product-tabs">
          {Object.entries({
            '': 'All products',
            active: 'Active',
            draft: 'Drafts',
            sold: 'Out of stock',
            archived: 'Archived',
          }).map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={status === id}
              onClick={() => {
                view(id);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="product-line headings">
          <span>Product</span>
          <span>Category</span>
          <span>Price</span>
          <span>Stock</span>
          <span>Status</span>
        </div>
        {!data && !error && <LoadingRows />}
        {error && !menu && (
          <p role="alert" className="p-6">
            {error}
          </p>
        )}
        {data && !data.rows.length && <p className="p-6">No matching products.</p>}
        {data?.rows.map((row) => (
          <div key={row.id} className="product-line">
            <a className="product-name" href={`#Products/edit/${row.id}`}>
              <div className="art size-14 shrink-0 p-1">
                {row.image ? <Photo src={previewUrl(row.image)} /> : <ImageIcon size={20} />}
              </div>
              <div>
                <b>{row.name}</b>
                <p className="muted">
                  {row.brand} · {row.count} {row.count === 1 ? 'variant' : 'variants'}
                </p>
              </div>
            </a>
            <span className="product-category">
              {setup.categories.find((c) => c.id === row.category)?.name}
            </span>
            <b>{row.price ? money(row.price) : '—'}</b>
            <span>{row.stock} units</span>
            <div>
              <strong
                className={`status ${row.status === 'active' ? (row.stock ? 'text-positive' : 'text-negative') : 'muted'}`}
              >
                {row.status === 'active' && !row.stock ? 'Sold out' : row.status}
              </strong>
              {row.hasDraft && row.status !== 'draft' && (
                <small className="block mt-1">Draft changes</small>
              )}
            </div>
            <button
              type="button"
              aria-label={`Actions for ${row.name}`}
              className="icon"
              onClick={() => show(row)}
            >
              <Ellipsis size={20} />
            </button>
          </div>
        ))}
        <Pager page={page} setPage={setPage} total={data?.total ?? 0} />
      </section>
      {menu && (
        <Dialog title={menu.name} onClose={close}>
          {action ? (
            <div className="grid gap-5">
              <p>
                {action === 'archive'
                  ? 'Hide this product from the storefront? You can publish it again.'
                  : action === 'discard'
                    ? 'Discard all draft changes and keep the last published version?'
                    : 'Permanently delete this product and its variants? Previous orders will be kept.'}
              </p>
              {error && <p role="alert">{error}</p>}
              <div className="flex justify-end gap-3">
                <Button className="ghost" disabled={busy} onClick={close}>
                  Cancel
                </Button>
                <Button disabled={busy} onClick={confirm}>
                  {action === 'archive'
                    ? 'Archive product'
                    : action === 'discard'
                      ? 'Discard draft'
                      : 'Delete product'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="product-menu">
              {menu.status === 'active' && storefrontUrl(menu.id) && (
                <a href={storefrontUrl(menu.id)} target="_blank" rel="noreferrer">
                  <ExternalLink />
                  View on storefront
                </a>
              )}
              <a href={`#Products/edit/${menu.id}`}>
                <Pencil />
                Edit product
              </a>
              <a href={`#Products/edit/${menu.id}/Media`}>
                <ImageIcon />
                Manage images
              </a>
              <a href={`#Products/edit/${menu.id}/Variants`}>
                <Layers />
                Manage variants
              </a>
              <a href={`#Products/copy/${menu.id}`}>
                <Copy />
                Duplicate product
              </a>
              {menu.hasDraft && menu.status !== 'draft' && (
                <button type="button" onClick={() => ask('discard')}>
                  <Undo2 />
                  Discard draft
                </button>
              )}
              {menu.status === 'active' && (
                <button type="button" onClick={() => ask('archive')}>
                  <Archive />
                  Archive product
                </button>
              )}
              <button type="button" className="text-negative" onClick={() => ask('delete')}>
                <Trash2 />
                Delete product
              </button>
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
