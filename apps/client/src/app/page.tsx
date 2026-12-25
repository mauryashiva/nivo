import { listing } from '@/api/catalog.api';
import { Store } from '@/components/store';
import type { Selection } from '@/types/store';
export default async function Page({ searchParams }: { searchParams: Promise<Selection> }) {
  const filter = await searchParams;
  return <Store filter={filter} catalog={await listing(filter)} />;
}
