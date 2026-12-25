import type { Selection } from '@/types/store';
export function browse(filter: Selection, changes: Selection = {}) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries({ ...filter, page: undefined, ...changes })) {
    if (value && typeof value === 'string') query.set(name, value);
  }
  return `/?${query.toString()}`;
}
