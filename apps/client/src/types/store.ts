import type { Product, Storefront, Variant } from '@nivo/types';
export type Line = { productId: string; name: string; variant: Variant; quantity: number };
export type Saved = { id: string; name: string; image: string; price: number };
export type Panel =
  | 'addresses'
  | 'categories'
  | 'account'
  | 'bag'
  | 'wishlist'
  | 'checkout'
  | 'location'
  | 'receipt'
  | 'payment';
export type Selection = {
  q?: string;
  category?: string;
  deals?: string;
  sort?: string;
  page?: string;
  all?: string;
};
export type StoreProps = { catalog: Storefront; filter: Selection; product?: Product; variant?: string };
export type Shopping = { bag: Line[]; saved: Saved[]; pin: string };
