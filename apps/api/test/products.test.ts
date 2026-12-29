import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  gallery,
  optionScope,
  type Product,
  type ProductEdit,
  type ProductSetup,
  variantScope,
} from '@nivo/types';
import { parse } from 'dotenv';
import { embedded } from '@/adapters/database/postgres/embedded';
import { Products } from '@/adapters/database/postgres/products.repository';
import { Assets } from '@/adapters/database/postgres/repositories';
import { createApp } from '@/app';
import { validate } from '@/config/environment';
import { home, savedHome } from './address-fixture';

test('gallery publishing, shared files, draft isolation, stale edits and checkout visibility', async (t) => {
  const app = await createApp(validate({ ...parse(readFileSync('.env.demo')), NODE_ENV: 'test' }, true));
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const base = await app.getUrl();
  let admin = '';
  let customer = '';
  async function call(path: string, body?: unknown, method = body ? 'POST' : 'GET') {
    const adminRoute = path.startsWith('admin/');
    const binary = Buffer.isBuffer(body);
    return fetch(`${base}/api/${path}`, {
      method,
      headers: {
        origin: adminRoute ? 'http://localhost:3001' : 'http://localhost:3000',
        cookie: adminRoute ? admin : customer,
        'x-nivo-request': '1',
        'content-type': binary ? 'application/octet-stream' : 'application/json',
      },
      body: binary ? new Uint8Array(body) : JSON.stringify(body),
    });
  }
  const cookie = (r: Response) => r.headers.get('set-cookie')?.split(';')[0] ?? '';
  const path = 'admin/products';
  assert.equal((await call(path)).status, 401);
  admin = cookie(await call('admin/auth/login', { identifier: 'admin', password: 'demo-only-admin' }));
  customer = cookie(await call('auth/login', { email: 'shopper@example.test', password: randomUUID() }));
  const edit = async (id: string) => (await (await call(`${path}/${id}`)).json()) as ProductEdit;
  const live = async (id: string) => (await (await call(`catalog/${id}`)).json()) as Product;
  const upload = async (image: string) => {
    const r = await call('admin/files', readFileSync(`public/art/${image}.webp`));
    assert.equal(r.status, 201);
    return (await r.json()).id as string;
  };
  const first = await upload('phone');
  const thumbnail = `files/${first}?width=128`;
  assert.equal((await call(thumbnail)).status, 404);
  const preview = await call(`admin/${thumbnail}`);
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get('cache-control') ?? '', /no-store/);
  const second = await upload('black-phone');
  const doc = (await edit('phone')).document;
  assert.equal(doc.variants.length, 27);
  assert.equal(doc.media.length, 3);
  const item = doc.variants[0];
  assert.ok(item);
  const scope = optionScope('Colour', 'White');
  const url = `/api/files/${first}`;
  doc.media = [
    { scope, alt: 'Side', src: url },
    ...doc.media,
    { scope: variantScope(item.id), alt: 'Exact', src: `/api/files/${second}` },
  ];
  doc.name = 'Changed';
  item.stock += 10;
  const save = async (document: typeof doc, publish: boolean) => call(path, { document, publish });
  assert.equal((await save(doc, false)).status, 201);
  assert.equal((await live('phone')).name, 'S1 Pro 5G');
  assert.equal((await call(`files/${first}`)).status, 404);
  assert.equal((await call(`admin/files/${first}`, undefined, 'DELETE')).status, 409);
  assert.equal((await save(doc, true)).status, 409);
  const address = await savedHome(call('addresses', home));
  const order = () =>
    call('orders', {
      key: randomUUID(),
      address,
      items: [{ variantId: item.id, quantity: 1, price: item.price }],
    });
  assert.equal((await order()).status, 201);
  const draft = await edit('phone');
  assert.equal(draft.document.variants[0]?.stock, item.stock - 1);
  assert.equal((await save(draft.document, true)).status, 201);
  const phone = await live('phone');
  assert.equal(phone.name, 'Changed');
  assert.equal(phone.variants[0]?.image, `/api/files/${second}`);
  assert.equal(phone.variants[1]?.image, url);
  assert.equal((await call(`files/${first}`)).status, 200);
  const small = await call(thumbnail);
  assert.equal(small.status, 200);
  assert.equal(small.headers.get('content-type'), 'image/webp');
  assert.match(small.headers.get('cache-control') ?? '', /public/);
  assert.equal((await call(`${thumbnail}9`)).status, 400);
  const next = (await edit('phone')).document;
  next.media = next.media.filter((m) => m.src !== url);
  assert.equal((await save({ ...next, media: [] }, true)).status, 400);
  assert.equal((await save(next, true)).status, 201);
  assert.equal((await call(`files/${first}`)).status, 404);
  assert.equal((await live('phone')).variants[1]?.image, '/api/art/phone.webp');
  assert.equal((await call(thumbnail)).status, 404);
  const setup = (await (await call(`${path}/setup`)).json()) as ProductSetup;
  assert.ok(setup.attributes.some((a) => a.name === 'Colour'));
  assert.equal(
    (
      await call(`${path}/attributes`, {
        name: 'Finish',
        display: 'Swatches',
        values: ['Gold'],
        categories: ['mobiles'],
        visual: true,
        colours: { Gold: '#f4d450' },
      })
    ).status,
    201,
  );
  assert.equal((await call(`${path}/phone/action`, { revision: 4, action: 'archive' })).status, 201);
  assert.equal((await call('catalog/phone')).status, 404);
  assert.equal((await order()).status, 409);
  const copy = {
    ...next,
    id: randomUUID(),
    revision: 0,
    variants: [{ ...item, id: randomUUID(), sku: 'UNIQUE-X', options: {} }],
    dimensions: [],
    media: [{ scope: 'all', src: `/api/files/${second}`, alt: 'Front' }],
  };
  assert.equal((await save(copy, true)).status, 201);
  assert.equal((await call(`${path}/phone/action`, { revision: 5, action: 'delete' })).status, 201);
  assert.equal((await call(`files/${second}`)).status, 200);
  assert.equal((await call(`admin/files/${second}`, undefined, 'DELETE')).status, 409);
  assert.equal(gallery(copy, item).length, 1);
  assert.equal((await (await call('orders')).json()).length, 1);
});

test('expired uploads are queued only after the last reference and retried until acknowledged', async (t) => {
  const db = await embedded();
  t.after(() => db.onModuleDestroy());
  const products = new Products(db);
  const assets = new Assets(db);
  const [admin] = await db.rows<{ id: string }>('select id from commerce.admin_users limit 1');
  assert.ok(admin);
  const id = randomUUID();
  await assets.add({ id, owner: admin.id, kind: 'product', mime: 'image/webp', size: 150 });
  assert.deepEqual(await products.claimCleanup(), []);
  const { document } = await products.get('phone');
  document.media.push({ scope: 'all', src: `/api/files/${id}`, alt: '' });
  await products.save(document, false);
  const expire = () => db.exec("update commerce.media_expiry set due=now()-interval '1 hour'");
  await expire();
  assert.deepEqual(await products.claimCleanup(), []);
  assert.ok(await assets.find(id, true));
  await products.action('phone', { action: 'discard', revision: 2 });
  assert.deepEqual(await products.claimCleanup(), []);
  await expire();
  assert.deepEqual(await products.claimCleanup(), [id]);
  assert.equal(await assets.find(id, true), null);
  assert.deepEqual(await products.claimCleanup(), []);
  await db.exec("update commerce.file_cleanup set retry_at=now()-interval '1 minute'");
  assert.deepEqual(await products.claimCleanup(), [id]);
  await products.cleaned(id);
  assert.deepEqual(await db.rows('select * from commerce.file_cleanup'), []);
});
