import { friendlyError } from '@nivo/api-client';
import type { ProductDocument, ProductSetup } from '@nivo/types';
import { LoadingRows } from '@nivo/ui';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { productsApi } from '@/api/products.api';
import { CatalogList } from '@/components/products/catalog';
import { duplicate, newProduct } from '@/lib/products';

const ProductEditor = dynamic(
  () => import('@/components/products/editor').then((m) => m.ProductEditor),
  { loading: LoadingRows },
);
const Inventory = dynamic(() => import('@/components/inventory/inventory').then((m) => m.Inventory), {
  loading: LoadingRows,
});
const Attributes = dynamic(() => import('@/components/products/attributes').then((m) => m.Attributes), {
  loading: LoadingRows,
});

export function ProductWorkspace() {
  const [path, route] = useState(window.location.hash);
  const [setup, setSetup] = useState<ProductSetup>();
  const [document, load] = useState<ProductDocument>();
  const [error, fail] = useState('');
  const [message, notice] = useState('');
  const [version, refresh] = useState(0);
  const [, section, id, tab] = path.split('/');
  useEffect(() => {
    function change() {
      route(window.location.hash);
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh setup after edits
  useEffect(() => {
    let active = true;
    productsApi
      .setup()
      .then((data) => {
        if (active) setSetup(data);
      })
      .catch((e) => fail(friendlyError(e)));
    return () => {
      active = false;
    };
  }, [version]);
  useEffect(() => {
    if (!setup) return;
    load(undefined);
    let active = true;
    fail('');
    if (section) notice('');
    if (section === 'new') load(newProduct(setup.categories[0]?.id ?? ''));
    if (id && (section === 'edit' || section === 'copy')) {
      productsApi
        .get(id)
        .then((data) => {
          if (active) load(section === 'copy' ? duplicate(data.document) : data.document);
        })
        .catch((e) => {
          if (active) fail(friendlyError(e));
        });
    }
    return () => {
      active = false;
    };
  }, [id, section, setup]);
  if (error) return <p role="alert">{error}</p>;
  if (section === 'inventory') return <Inventory />;
  if (!setup) return <LoadingRows />;
  if (section === 'attributes') return <Attributes setup={setup} reload={() => refresh((n) => n + 1)} />;
  if (section === 'new' || section === 'edit' || section === 'copy')
    return document ? (
      <ProductEditor
        key={path}
        setup={setup}
        start={tab}
        initial={document}
        finish={(text) => {
          notice(text);
          window.location.hash = 'Products';
          refresh((n) => n + 1);
        }}
      />
    ) : (
      <LoadingRows />
    );
  return (
    <>
      {message && (
        <p className="text-positive mb-3" role="status">
          {message}
        </p>
      )}
      <CatalogList setup={setup} />
    </>
  );
}
