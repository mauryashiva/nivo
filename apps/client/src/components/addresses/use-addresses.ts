import { friendlyError } from '@nivo/api-client';
import type { Address } from '@nivo/types';
import { useEffect, useState } from 'react';
import { addressesApi } from '@/api/addresses.api';

type Book = { owner: string; entries: Address[]; selected?: string; error?: string };
export function useAddresses(owner?: string) {
  const [book, setBook] = useState<Book>();
  const [attempt, retry] = useState(0);
  const key = `delivery:${owner}`;
  useEffect(() => {
    if (!owner || attempt) setBook(undefined);
    if (!owner) return;
    let current = true;
    addressesApi
      .list()
      .then((entries) => {
        if (current) setBook({ owner, entries, selected: sessionStorage.getItem(key) ?? undefined });
      })
      .catch((e) => {
        if (current) setBook({ owner, entries: [], error: friendlyError(e) });
      });
    return () => {
      current = false;
    };
  }, [owner, key, attempt]);
  const active = book?.owner === owner ? book : undefined;
  const entries = active?.entries ?? [];
  const selected = entries.find((a) => a.id === active?.selected) ?? entries[0];
  function select(id: string, rows = entries) {
    if (!owner) return;
    const address = rows.find((a) => a.id === id) ?? rows[0];
    if (address) sessionStorage.setItem(key, address.id);
    else sessionStorage.removeItem(key);
    setBook({ owner, entries: rows, selected: address?.id });
  }
  return {
    entries,
    selected,
    select,
    loading: !active,
    error: active?.error,
    reload: () => retry((n) => n + 1),
  };
}
export type AddressBookState = ReturnType<typeof useAddresses>;
