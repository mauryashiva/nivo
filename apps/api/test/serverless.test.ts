import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'dotenv';
import { createApp } from '@/app';
import { validate } from '@/config/environment';
import { JobLeases } from '@/modules/jobs/jobs.port';
import { ObjectStorage } from '@/modules/ports';

const env = parse(readFileSync('.env.demo'));
const secret = randomUUID();
const deployment = JSON.parse(readFileSync('vercel.json', 'utf8'));

test('Vercel can discover NestJS before the build creates dist', () => {
  assert.equal(deployment.framework, 'nestjs');
  for (const pattern of Object.keys(deployment.functions ?? {})) {
    assert.ok(!pattern.startsWith('dist/'), `Generated function pattern: ${pattern}`);
  }
});

test('Vercel selects serverless automatically and requires secure production settings', () => {
  const config = {
    ...env,
    VERCEL: '1',
    NODE_ENV: 'production',
    WEB_ORIGINS: 'https://admin.example.test',
    ADMIN_ORIGINS: 'https://admin.example.test',
    ADMIN_JWT_SECRET: 'a'.repeat(48),
    DATABASE_PROVIDER: 'supabase',
    DATABASE_TLS: 'true',
    DATABASE_URL: 'postgres://localhost/store',
    DATABASE_POOL_SIZE: '3',
    STORAGE_PROVIDER: 'supabase',
    AUTH_PROVIDER: 'supabase',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'test',
    SUPABASE_SECRET_KEY: 'test',
    SUPABASE_STORAGE_BUCKET: 'products',
    CRON_SECRET: secret,
  };
  assert.equal(validate(config).serverless, true);
  const shop = 'https://shop.example.test';
  const branded = 'https://brand.example.test';
  const storefront = { ...config, WEB_ORIGINS: `${config.ADMIN_ORIGINS},${shop},${branded}` };
  assert.equal(validate(storefront).CLIENT_URL, shop);
  assert.equal(validate({ ...storefront, CLIENT_URL: branded }).CLIENT_URL, branded);
  for (const target of [
    config.ADMIN_ORIGINS,
    'https://other.example.test',
    `${shop}/login`,
    'http://localhost:3000',
  ]) {
    assert.throws(() => validate({ ...storefront, CLIENT_URL: target }), /CLIENT_URL/);
  }
  const loopback = 'https://127.0.0.1:3000';
  assert.throws(
    () =>
      validate({
        ...storefront,
        WEB_ORIGINS: `${storefront.WEB_ORIGINS},${loopback}`,
        CLIENT_URL: loopback,
      }),
    /CLIENT_URL/,
  );
  const session =
    'postgres://app.example:encoded%40pass@aws-1-eu-west-1.pooler.supabase.com:5432/postgres';
  const transaction = session.replace(':5432', ':6543');
  function runtimeUrl(url: string, changes: Record<string, string> = {}) {
    const { db } = validate({ ...config, DATABASE_URL: url, ...changes });
    assert.ok(db.DATABASE_PROVIDER !== 'embedded');
    return db.DATABASE_URL;
  }
  assert.equal(runtimeUrl(session), transaction);
  assert.equal(runtimeUrl(transaction), transaction);
  assert.equal(runtimeUrl(session, { SUPABASE_POOL_MODE: 'session' }), session);
  assert.equal(runtimeUrl(session, { DATABASE_PROVIDER: 'postgres' }), session);
  assert.equal(runtimeUrl(session, { VERCEL: '0', API_RUNTIME: 'server' }), session);
  assert.equal(runtimeUrl(config.DATABASE_URL), config.DATABASE_URL);
  assert.throws(() => runtimeUrl(session, { SUPABASE_POOL_MODE: 'bad' }), /SUPABASE_POOL_MODE/);
  for (const name of ['DATABASE_URL', 'SUPABASE_URL', 'ADMIN_ORIGINS', 'WEB_ORIGINS']) {
    assert.throws(
      () => validate({ ...config, [name]: 'private-malformed-value' }),
      (error) => String(error).includes(name) && !String(error).includes('private-malformed-value'),
    );
  }
  assert.throws(() => validate({ ...config, CRON_SECRET: '' }), /CRON_SECRET/);
  assert.throws(() => validate({ ...config, API_RUNTIME: 'server' }), /Vercel/);
  assert.throws(() => validate({ ...config, NODE_ENV: 'development' }), /production/);
  assert.throws(
    () => validate({ ...config, STORAGE_PROVIDER: 'local', LOCAL_STORAGE_PATH: process.cwd() }),
    /serverless/,
  );
  assert.equal(validate(env, true).serverless, false);
});

test('cron authentication, cross-instance leases and staged uploads with disposable Postgres', async (t) => {
  const app = await createApp({
    ...validate({ ...env, NODE_ENV: 'test' }, true),
    serverless: true,
    cronSecret: secret,
  });
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const base = `${await app.getUrl()}/api/`;
  const run = (job: string, token = secret) =>
    fetch(`${base}jobs/${job}`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal((await fetch(`${base}jobs/payments`)).status, 401);
  assert.equal((await run('payments', randomUUID())).status, 401);
  assert.equal((await run('other')).status, 404);
  const leases = app.get(JobLeases);
  const owner = randomUUID();
  assert.ok(await leases.acquire('payments', owner));
  await leases.release('payments', randomUUID());
  assert.deepEqual(await (await run('payments')).json(), { skipped: true });
  await leases.release('payments', owner);
  assert.ok(!('crons' in deployment));
  for (const job of ['payments', 'cleanup']) {
    const { path, requestMethod } = deployment.schedules[job];
    assert.equal(path, `/api/jobs/${job}`);
    assert.equal(requestMethod, 'GET');
    const response = await fetch(new URL(path, base), {
      method: requestMethod,
      headers: { authorization: `Bearer ${secret}` },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { skipped: false });
  }
  const post = (path: string, body: unknown, cookie = '') =>
    fetch(base + path, {
      method: 'POST',
      headers: {
        cookie,
        origin: path.startsWith('admin/') ? 'http://localhost:3001' : 'http://localhost:3000',
        'x-nivo-request': '1',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  const login = async (path: string, body: unknown) => {
    const r = await post(path, body);
    assert.equal(r.status, 201);
    return r.headers.get('set-cookie')?.split(';')[0] ?? '';
  };
  const admin = await login('admin/auth/login', { identifier: 'admin', password: 'demo-only-admin' });
  const customer = await login('auth/login', { email: 'shopper@example.test', password: randomUUID() });
  const storage = app.get(ObjectStorage);
  storage.signedUpload = async (key) => `https://example.test/${key}`;
  const path = 'admin/files/uploads';
  assert.equal((await post(path, { size: 32 })).status, 401);
  assert.equal((await post(path, { size: 0 }, admin)).status, 400);
  assert.equal((await post(path, { size: 12000000 }, admin)).status, 413);
  const reserve = async (size: number) => {
    const response = await post(path, { size }, admin);
    assert.equal(response.status, 201);
    const { direct, id, url } = await response.json();
    assert.equal(direct, true);
    assert.equal(url, `https://example.test/staging/${id}`);
    return id;
  };
  const image = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(5 * 1024 * 1024)]);
  const id = await reserve(image.length);
  await storage.put(`staging/${id}`, image, 'image/png');
  assert.equal((await post(`files/uploads/${id}`, {}, customer)).status, 404);
  const result = await post(`${path}/${id}`, {}, admin);
  assert.equal(result.status, 201);
  const file = await result.json();
  assert.notEqual(file.id, id);
  assert.equal(file.size, image.length);
  assert.equal((await post(`${path}/${id}`, {}, admin)).status, 404);
  const preview = await fetch(`${base}admin/files/${file.id}`, {
    headers: { cookie: admin, 'x-nivo-request': '1' },
  });
  assert.equal(preview.status, 200);
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()), image);
  const bad = await reserve(3);
  await storage.put(`staging/${bad}`, Buffer.from('bad'), 'image/png');
  assert.equal((await post(`${path}/${bad}`, {}, admin)).status, 415);
  const short = await reserve(4);
  await storage.put(`staging/${short}`, Buffer.from('bad'), 'image/png');
  assert.equal((await post(`${path}/${short}`, {}, admin)).status, 400);
});
