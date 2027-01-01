import { listing } from '@/api/catalog.api';
import { Store } from '@/components/store';
import { pageMetadata } from '@/config/metadata';
import { browse } from '@/lib/shop';
import type { Selection } from '@/types/store';

type Props = { searchParams: Promise<Selection> };

export async function generateMetadata({ searchParams }: Props) {
  const { category, deals, all, q, sort, page } = await searchParams;
  const path = browse({ category, deals, all, q, sort }, { page });
  return pageMetadata(path === '/?' ? '/' : path);
}

export default async function Page({ searchParams }: Props) {
  const filter = await searchParams;
  return <Store filter={filter} catalog={await listing(filter)} />;
}
