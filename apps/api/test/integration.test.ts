import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { artVersion, type Catalog, deliverySnapshot, type Product, streetLine } from '@nivo/types';
import { parse } from 'dotenv';
import type { Database } from '@/adapters/database/postgres/connection';
import { Catalog as CatalogReader } from '@/adapters/database/postgres/repositories';
import { authProvider, storageProvider } from '@/adapters/providers.module';
import { createApp } from '@/app';
import { ProviderFailure } from '@/common/errors';
import { validate } from '@/config/environment';
import { home, savedHome } from './address-fixture';

test('catalog reads retry a lost connection once and surface other failures immediately', async () => {
  let calls = 0;
  let fault = 'ECONNRESET';
  const reader = new CatalogReader({
    async rows<T>() {
      ++calls;
      if (calls !== 2) throw Object.assign(new Error('read failed'), { code: fault });
      return [{ version: '42' }] as T[];
    },
    async exec() {
      throw new Error('Unexpected write');
    },
    async transaction() {
      throw new Error('Unexpected transaction');
    },
    async onModuleDestroy() {},
  } satisfies Database);
  assert.equal(await reader.version(), '42');
  assert.equal(calls, 2);
  await assert.rejects(reader.version(), ProviderFailure);
  assert.equal(calls, 4);
  fault = '42P01';
  await assert.rejects(reader.version(), /read failed/);
  assert.equal(calls, 5);
});

const env = parse(readFileSync('.env.demo'));
test('provider settings fail closed, secrets are never included in error text', () => {
  const settings = {
    ...env,
    DATABASE_PROVIDER: 'postgres',
    ADMIN_JWT_SECRET: 'x'.repeat(64),
    DATABASE_URL: 'postgresql://localhost/shop',
    DATABASE_TLS: 'false',
    DATABASE_POOL_SIZE: '4',
    AUTH_PROVIDER: 'supabase',
    STORAGE_PROVIDER: 'supabase',
    SUPABASE_PUBLISHABLE_KEY: 'test-public',
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_SECRET_KEY: 'not-a-real-key',
    SUPABASE_STORAGE_BUCKET: 'products',
  };
  assert.throws(() => validate(env));
  assert.throws(() => validate({ ...env, NODE_ENV: 'production' }, true));
  assert.throws(() => validate({ ...settings, AUTH_PROVIDER: 'unsupported' }), /AUTH_PROVIDER/);
  assert.throws(() => validate({ ...settings, ADMIN_AUTH_PROVIDER: 'supabase' }), /ADMIN_AUTH_PROVIDER/);
  assert.throws(() => validate({ ...settings, ADMIN_JWT_SECRET: 'short' }), /ADMIN_JWT_SECRET/);
  assert.throws(
    () => validate({ ...settings, SUPABASE_SECRET_KEY: '' }),
    /STORAGE_PROVIDER|SUPABASE_SECRET_KEY/,
  );
  assert.throws(() => validate({ ...settings, DATABASE_PROVIDER: 'mysql' }), /DATABASE_PROVIDER/);
  assert.throws(
    () => validate({ ...settings, DATABASE_CONNECT_TIMEOUT_MS: '0' }),
    /DATABASE_CONNECT_TIMEOUT_MS/,
  );
  const custom = validate({ ...settings, DATABASE_CONNECT_TIMEOUT_MS: '9000' });
  assert.ok(custom.db.DATABASE_PROVIDER !== 'embedded');
  assert.equal(custom.db.DATABASE_CONNECT_TIMEOUT_MS, 9000);
  assert.throws(
    () => validate({ ...settings, DATABASE_URL: 'sensitive' }),
    (err) => !String(err).includes('sensitive'),
  );
  for (const provider of ['supabase', 'postgres']) {
    const conf = validate({ ...settings, DATABASE_PROVIDER: provider });
    assert.ok(authProvider(conf));
    assert.ok(storageProvider(conf));
  }
});
test('Nest with real PostgreSQL schema, scoped sessions, files and atomic orders', async (t) => {
  const settings = validate({ ...env, NODE_ENV: 'test' }, true);
  const app = await createApp(settings);
  await app.listen(0, '127.0.0.1');
  t.after(async () => {
    await app.close();
  });
  const origin = await app.getUrl();
  const call = (path: string, method = 'GET', cookie = '', body?: unknown) =>
    fetch(`${origin}/api/${path}`, {
      method,
      headers: {
        cookie,
        origin: path.startsWith('admin/') ? 'http://localhost:3001' : 'http://localhost:3000',
        'x-nivo-request': '1',
        'content-type': Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json',
      },
      body: Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body),
    });
  const login = async (email: string) => {
    const result = await call('auth/login', 'POST', '', { email, password: randomUUID() });
    assert.equal(result.status, 201);
    const cookie = result.headers.get('set-cookie');
    assert.match(cookie ?? '', /HttpOnly/);
    return cookie?.split(';')[0] ?? '';
  };
  const catalog = (await (await call('catalog')).json()) as Catalog;
  assert.ok(catalog.categories.length >= 14);
  assert.equal(catalog.products[0]?.variants.length, 27);
  assert.equal(((await (await call('catalog?category=fashion')).json()) as Catalog).total, 4);
  const cards = (await (await call('catalog/browse/cards')).json()) as import('@nivo/types').CardPage;
  assert.equal(cards.version, catalog.version);
  assert.equal(cards.total, catalog.total);
  assert.deepEqual(
    cards.products,
    catalog.products.map(({ id, brand, name, variants }) => ({
      id,
      brand,
      name,
      price: variants[0]?.price,
      mrp: variants[0]?.mrp,
      image: variants[0]?.image,
      deal: variants.some((v) => v.price < v.mrp),
    })),
  );
  assert.deepEqual(await (await call('catalog/browse/categories')).json(), catalog.categories);
  for (const params of [
    'category=fashion&sort=high&limit=2&page=2',
    'q=PHONE-2',
    'deals=yes&sort=low',
  ]) {
    const full = (await (await call(`catalog?${params}`)).json()) as Catalog;
    const compact = (await (await call(`catalog/browse/cards?${params}`)).json()) as typeof cards;
    assert.ok(full.products.length);
    assert.equal(compact.total, full.total);
    assert.deepEqual(
      compact.products.map((p) => p.id),
      full.products.map((p) => p.id),
    );
  }
  const empty = (await (await call('catalog/browse/cards?page=900&sort=low')).json()) as typeof cards;
  assert.deepEqual(empty.products, []);
  assert.equal(empty.total, catalog.total);
  const art = await call('art/phone.webp');
  assert.equal(art.headers.get('content-type'), 'image/webp');
  assert.match(art.headers.get('cache-control') ?? '', /public/);
  const versioned = await call(`art/phone.webp?v=${artVersion}`);
  assert.match(versioned.headers.get('cache-control') ?? '', /immutable/);
  const buyer = await login('shopper@example.test');
  const other = await login('admin@example.test');
  assert.equal((await call('addresses')).status, 401);
  assert.equal((await call('addresses/pin/999999')).status, 400);
  assert.ok((await (await call('addresses/pin/401209')).json())[0].areas.includes('Achole'));
  const legacy = { ...home, street: 'Sample Street', area: 'Mira Road' };
  assert.equal(streetLine(legacy), home.street);
  assert.equal(streetLine({ ...home, area: 'Mira Road' }), home.street);
  assert.equal(deliverySnapshot(legacy), deliverySnapshot(home));
  for (const fields of [
    { phone: '999' },
    { pin: '40110' },
    { state: 'Delhi' },
    { area: 'Missing' },
    { street: '  ' },
    { district: 'Mumbai' },
  ]) {
    assert.equal((await call('addresses', 'POST', buyer, { ...home, ...fields })).status, 400);
  }
  const address = await savedHome(call('addresses', 'POST', buyer, home));
  const path = `addresses/${address.id}`;
  assert.deepEqual(await (await call('addresses', 'GET', other)).json(), []);
  assert.equal((await call(path, 'DELETE', other)).status, 404);
  assert.equal((await call(path, 'PATCH', other, { ...home, revision: 1 })).status, 404);
  assert.equal((await call(`${path}/default`, 'PATCH', other)).status, 404);
  const office = await savedHome(
    call('addresses', 'POST', buyer, { ...home, kind: 'Office', isDefault: true }),
  );
  const list = async () =>
    (await (await call('addresses', 'GET', buyer)).json()) as { id: string; isDefault: boolean }[];
  assert.deepEqual(
    (await list()).filter((a) => a.isDefault).map((a) => a.id),
    [office.id],
  );
  assert.equal((await call(`${path}/default`, 'PATCH', buyer)).status, 200);
  assert.equal((await list())[0]?.id, address.id);
  const signed = await call('admin/auth/login', 'POST', '', {
    identifier: 'admin',
    password: 'demo-only-admin',
  });
  assert.equal(signed.status, 201);
  const admin = signed.headers.get('set-cookie')?.split(';')[0] ?? '';
  const revisions = async (cookie: string) =>
    (await (await call(cookie === admin ? 'admin/live' : 'live', 'GET', cookie)).json()).versions;
  assert.equal((await call('admin/live', 'GET', buyer)).status, 401);
  assert.deepEqual(Object.keys(await revisions('')).sort(), ['catalog', 'methods']);
  assert.equal((await revisions(buyer)).staff, undefined);
  assert.equal((await revisions(admin)).orders, '0');
  assert.match(admin, /^nivo-admin=.+\..+\..+$/);
  assert.equal(
    (await fetch(`${origin}/api/auth/logout`, { method: 'POST', headers: { cookie: admin } })).status,
    403,
  );
  const original = catalog.products[0]?.variants[0];
  assert.ok(original);
  const { stock, price, mrp, image } = original;
  const change = { stock: 1, price: 120000, mrp: 180000, previous: { stock, price, mrp, image } };
  const route = 'admin/variants/phone-1';
  assert.equal((await call(route, 'PATCH', buyer, change)).status, 401);
  assert.equal((await call(route, 'PATCH', admin, change)).status, 200);
  assert.equal((await call(route, 'PATCH', admin, change)).status, 409);
  const order = {
    key: randomUUID(),
    address,
    items: [{ variantId: 'phone-1', price: 120000, quantity: 1 }],
  };
  const invalid = { ...order, items: [...order.items, { variantId: 'shirt-1', quantity: 1, price: 1 }] };
  assert.equal((await call('orders', 'POST', other, order)).status, 409);
  assert.equal((await call('orders', 'POST', buyer, invalid)).status, 409);
  assert.equal((await revisions(buyer)).orders, '0');
  const pair = [order, { ...order, key: randomUUID() }];
  const race = await Promise.all(pair.map((body) => call('orders', 'POST', buyer, body)));
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  const again = await call('orders', 'POST', buyer, pair[race.findIndex((r) => r.status === 201)]);
  assert.equal(again.status, 201);
  assert.equal((await revisions(admin)).orders, '1');
  assert.equal((await revisions(buyer)).orders, '1');
  assert.equal((await revisions(other)).orders, '0');
  assert.equal(
    (await call(path, 'PATCH', buyer, { ...home, house: 'Flat 5', revision: 1 })).status,
    200,
  );
  assert.equal((await call(path, 'PATCH', buyer, { ...home, revision: 1 })).status, 409);
  assert.equal((await call(path, 'DELETE', buyer)).status, 200);
  assert.equal((await list())[0]?.isDefault, true);
  assert.match(
    (await (await call('admin/orders', 'GET', admin)).json())[0].address,
    /Flat 3.*Mira Road.*401107.*9876543210/,
  );
  assert.equal((await (await call('orders', 'GET', buyer)).json()).length, 1);
  assert.equal((await call('orders', 'GET', admin)).status, 401);
  assert.equal((await (await call('admin/orders', 'GET', admin)).json()).length, 1);
  assert.equal(((await (await call('catalog/phone')).json()) as Product).variants[0]?.stock, 0);
  const file = readFileSync('public/art/phone.webp');
  const upload = await call('admin/files', 'POST', admin, file);
  assert.equal(upload.status, 201);
  const product = await upload.json();
  assert.equal((await call(`files/${product.id}`)).status, 404);
  assert.equal((await call(`admin/files/${product.id}`, 'GET', admin)).status, 200);
  assert.equal((await call(`files/${product.id}`, 'DELETE', buyer)).status, 404);
  assert.equal((await call(`admin/files/${product.id}`, 'DELETE', admin)).status, 200);
  assert.equal((await call('files?kind=product', 'POST', buyer, file)).status, 403);
  assert.equal((await call('files?kind=avatar', 'POST', buyer, Buffer.from('invalid'))).status, 415);
  const { id } = await (await call('files?kind=avatar', 'POST', buyer, file)).json();
  assert.equal((await call(`files/${id}`)).status, 404);
  assert.equal((await call(`files/${id}?width=128`, 'GET', buyer)).status, 404);
  assert.deepEqual(Buffer.from(await (await call(`files/${id}`, 'GET', buyer)).arrayBuffer()), file);
  assert.equal((await call(`files/${id}`, 'DELETE', buyer)).status, 200);
  assert.equal((await call(`files/${id}`, 'GET', buyer)).status, 404);
  await call('auth/logout', 'POST', buyer);
  assert.equal((await call('orders', 'GET', buyer)).status, 401);
});
