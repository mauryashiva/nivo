import { listing, productById } from '@/api/catalog.api';
import { Store } from '@/components/store';
import { pageMetadata } from '@/config/metadata';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ variant?: string }> };
export async function generateMetadata({ params }: Props) {
  const product = await productById((await params).id);
  return pageMetadata(
    `/products/${encodeURIComponent(product.id)}`,
    product.seo?.title || `${product.brand} ${product.name}`,
    product.seo?.description || product.description,
  );
}
export default async function Page({ params, searchParams }: Props) {
  const [product, catalog] = await Promise.all([productById((await params).id), listing({})]);
  return (
    <Store
      key={product.id}
      filter={{}}
      catalog={catalog}
      product={product}
      variant={(await searchParams).variant}
    />
  );
}
