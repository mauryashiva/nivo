import { Global, Module } from '@nestjs/common';
import { AdminJwt } from '@/adapters/auth/admin-jwt';
import { SupabaseIdentity } from '@/adapters/auth/supabase';
import { Addresses } from '@/adapters/database/postgres/addresses.repository';
import { Admins } from '@/adapters/database/postgres/admin.repository';
import { connect } from '@/adapters/database/postgres/connection';
import { Operations } from '@/adapters/database/postgres/operations.repository';
import { Payments } from '@/adapters/database/postgres/payments.repository';
import { Products } from '@/adapters/database/postgres/products.repository';
import { Accounts, Assets, Catalog, Orders } from '@/adapters/database/postgres/repositories';
import { Versions } from '@/adapters/database/postgres/versions.repository';
import { DemoIdentity, MemoryStorage } from '@/adapters/demo';
import { RazorpayGateway } from '@/adapters/payments/razorpay';
import { LocalStorage } from '@/adapters/storage/local';
import { SupabaseStorage } from '@/adapters/storage/supabase';
import { SETTINGS, type Settings } from '@/config/environment';
import { AddressRepository } from '@/modules/addresses/address.port';
import { AdminRepository, AdminTokens } from '@/modules/admin/admin.ports';
import { ProductRepository } from '@/modules/catalog/products.port';
import { JobLeases, UploadTickets } from '@/modules/jobs/jobs.port';
import { VersionRepository } from '@/modules/live/live.port';
import { PaymentGateway, PaymentRepository } from '@/modules/payments/payments.port';
import {
  AccountRepository,
  AssetRepository,
  CatalogRepository,
  IdentityProvider,
  ObjectStorage,
  OrderRepository,
} from '@/modules/ports';

const DRIVER = Symbol('managed database');
async function database({ db, vercel, serverless }: Settings) {
  const attach = vercel ? (await import('@vercel/functions')).attachDatabasePool : undefined;
  const connection =
    db.DATABASE_PROVIDER === 'embedded'
      ? await (await import('@/adapters/database/postgres/embedded.js')).embedded()
      : connect(db, attach);
  // Serverless requests can serve static artwork and guest sessions without opening a database socket.
  if (!serverless) {
    try {
      await connection.rows('select id from commerce.products limit 1');
    } catch {
      await connection.onModuleDestroy();
      throw new Error('Database unavailable. Check connection, grants and migrations.');
    }
  }
  return Object.assign(connection, {
    products: new Products(connection),
    versions: new Versions(connection),
    admins: new Admins(connection),
    accounts: new Accounts(connection),
    addresses: new Addresses(connection),
    operations: new Operations(connection),
    catalog: new Catalog(connection),
    assets: new Assets(connection),
    orders: new Orders(connection),
    payments: new Payments(connection),
  });
}
type Repositories = Awaited<ReturnType<typeof database>>;
export function adminProvider({ admin }: Settings) {
  switch (admin.ADMIN_AUTH_PROVIDER) {
    case 'custom-jwt':
      return new AdminJwt(admin.ADMIN_JWT_SECRET);
  }
}
export function authProvider({ identity, CLIENT_URL }: Settings) {
  switch (identity.AUTH_PROVIDER) {
    case 'supabase':
      return new SupabaseIdentity(identity.SUPABASE_URL, identity.SUPABASE_PUBLISHABLE_KEY, CLIENT_URL);
    case 'demo':
      return new DemoIdentity();
  }
}
export function storageProvider({ files }: Settings) {
  switch (files.STORAGE_PROVIDER) {
    case 'supabase':
      return new SupabaseStorage(
        files.SUPABASE_URL,
        files.SUPABASE_SECRET_KEY,
        files.SUPABASE_STORAGE_BUCKET,
      );
    case 'memory':
      return new MemoryStorage();
    case 'local':
      return new LocalStorage(files.LOCAL_STORAGE_PATH);
  }
}
@Global()
@Module({})
// biome-ignore lint/complexity/noStaticOnlyClass: NestJS dynamic module
export class ProvidersModule {
  static register(settings: Settings) {
    return {
      module: ProvidersModule,
      providers: [
        { provide: SETTINGS, useValue: settings },
        {
          provide: PaymentGateway,
          useFactory: ({ gateway }: Settings) => (gateway ? new RazorpayGateway(gateway) : null),
          inject: [SETTINGS],
        },
        { provide: PaymentRepository, useFactory: (db: Repositories) => db.payments, inject: [DRIVER] },
        { provide: DRIVER, useFactory: database, inject: [SETTINGS] },
        { provide: VersionRepository, useFactory: (db: Repositories) => db.versions, inject: [DRIVER] },
        { provide: JobLeases, useFactory: (db: Repositories) => db.operations, inject: [DRIVER] },
        { provide: UploadTickets, useFactory: (db: Repositories) => db.operations, inject: [DRIVER] },
        { provide: AdminTokens, useFactory: adminProvider, inject: [SETTINGS] },
        { provide: AdminRepository, useFactory: (db: Repositories) => db.admins, inject: [DRIVER] },
        { provide: IdentityProvider, useFactory: authProvider, inject: [SETTINGS] },
        { provide: ObjectStorage, useFactory: storageProvider, inject: [SETTINGS] },
        { provide: AccountRepository, useFactory: (db: Repositories) => db.accounts, inject: [DRIVER] },
        { provide: AddressRepository, useFactory: (db: Repositories) => db.addresses, inject: [DRIVER] },
        { provide: AssetRepository, useFactory: (db: Repositories) => db.assets, inject: [DRIVER] },
        { provide: ProductRepository, useFactory: (db: Repositories) => db.products, inject: [DRIVER] },
        { provide: CatalogRepository, useFactory: (db: Repositories) => db.catalog, inject: [DRIVER] },
        { provide: OrderRepository, useFactory: (db: Repositories) => db.orders, inject: [DRIVER] },
      ],
      exports: [
        VersionRepository,
        JobLeases,
        UploadTickets,
        PaymentGateway,
        PaymentRepository,
        ProductRepository,
        AdminTokens,
        AdminRepository,
        SETTINGS,
        IdentityProvider,
        ObjectStorage,
        AccountRepository,
        AddressRepository,
        AssetRepository,
        CatalogRepository,
        OrderRepository,
      ],
    };
  }
}
