import { request } from '@nivo/api-client';
import type { Address, AddressInput, PostalDistrict } from '@nivo/types';

type Saved = { id: string; entries: Address[] };
export const addressesApi = {
  lookup: (pin: string) => request<PostalDistrict[]>(`addresses/pin/${encodeURIComponent(pin)}`),
  list: () => request<Address[]>('addresses'),
  save: (input: AddressInput, current?: Address) =>
    current
      ? request<Saved>(`addresses/${current.id}`, 'PATCH', { ...input, revision: current.revision })
      : request<Saved>('addresses', 'POST', input),
  makeDefault: (id: string) => request<Saved>(`addresses/${id}/default`, 'PATCH'),
  remove: (id: string) => request<Saved>(`addresses/${id}`, 'DELETE'),
};
