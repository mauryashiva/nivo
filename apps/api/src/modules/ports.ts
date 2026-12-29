import type { Readable } from 'node:stream';
import type {
  Adjustment,
  Asset,
  CardPage,
  Catalog,
  CatalogQuery,
  Category,
  Credentials,
  Order,
  OrderRequest,
  Product,
  User,
} from '@nivo/types';
export type Identity = { issuer: string; subject: string; email: string };
export abstract class IdentityProvider {
  abstract signIn(input: Credentials): Promise<Identity>;
  abstract register(input: Credentials): Promise<void>;
}
export abstract class ObjectStorage {
  signedUpload?(key: string): Promise<string>;
  stream?(key: string): Promise<Readable>;
  abstract put(key: string, bytes: Buffer, mime: string): Promise<void>;
  abstract get(key: string, maxBytes?: number): Promise<Buffer>;
  abstract delete(key: string): Promise<void>;
}
export abstract class AccountRepository {
  abstract issue(identity: Identity, hash: string, expires: Date): Promise<User>;
  abstract find(hash: string): Promise<User | null>;
  abstract revoke(hash: string): Promise<void>;
}
export abstract class AssetRepository {
  abstract add(asset: Asset): Promise<void>;
  abstract find(id: string, admin?: boolean): Promise<Asset | null>;
  abstract remove(id: string): Promise<void>;
}
export abstract class CatalogRepository {
  abstract cards(filter: CatalogQuery): Promise<CardPage>;
  abstract categories(): Promise<Category[]>;
  abstract version(): Promise<string>;
  abstract list(filter: CatalogQuery): Promise<Catalog>;
  abstract product(id: string): Promise<Product | null>;
  abstract adjust(id: string, adjustment: Adjustment): Promise<void>;
}
export type Hold = { provider: string; mode: 'test' | 'live'; minutes: number };
export abstract class OrderRepository {
  abstract place(userId: string, order: OrderRequest, hold?: Hold): Promise<Order>;
  abstract history(userId: string): Promise<Order[]>;
}
