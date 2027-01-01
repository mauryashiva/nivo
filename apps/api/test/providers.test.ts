import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'dotenv';
import { authProvider, storageProvider } from '@/adapters/providers.module';
import { validate } from '@/config/environment';
import type { ObjectStorage } from '@/modules/ports';

async function roundTrip(storage: ObjectStorage) {
  const key = `product/${randomUUID()}`;
  const data = Buffer.from('example');
  await storage.put(key, data, 'image/png');
  assert.deepEqual(await storage.get(key), data);
  if (storage.stream) await assert.rejects(storage.get(key, data.length - 1));
  await storage.delete(key);
  await assert.rejects(storage.get(key));
}
test('local disk and Supabase storage use the same contract, auth uses only the publishable key', async (t) => {
  const files = new Map<string, Buffer>();
  const redirects: (string | null)[] = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    const url = new URL(req.url ?? '/', 'http://localhost');
    const secret = req.headers.apikey;
    res.setHeader('content-type', 'application/json');
    if (url.pathname.startsWith('/auth/v1/') && secret === 'public-test') {
      if (url.pathname === '/auth/v1/signup') {
        redirects.push(url.searchParams.get('redirect_to'));
        res.end(JSON.stringify({ id: 'new-shopper', email: 'shopper@example.test' }));
        return;
      }
      if (url.pathname === '/auth/v1/logout') {
        res.writeHead(204);
        res.end();
        return;
      }
      res.end(
        JSON.stringify({
          access_token: 'header.test.signature',
          token_type: 'bearer',
          expires_in: 3600,
          refresh_token: 'test',
          user: { email: 'shopper@example.test', id: 'auth-subject' },
        }),
      );
      return;
    }
    if (
      secret === 'server-test' &&
      url.pathname === '/storage/v1/object/upload/sign/products/staging/test'
    ) {
      res.end(JSON.stringify({ url: '/object/upload/sign/products/staging/test?token=temporary' }));
      return;
    }
    const prefix = '/storage/v1/object/products';
    if (secret !== 'server-test' || !url.pathname.startsWith(prefix)) {
      res.writeHead(403);
      res.end('{}');
      return;
    }
    const key = url.pathname.slice(prefix.length + 1);
    if (req.method === 'POST') {
      files.set(key, bytes);
      res.end(JSON.stringify({ Key: key }));
      return;
    }
    if (req.method === 'DELETE') {
      for (const id of JSON.parse(bytes.toString()).prefixes) files.delete(id);
      res.end('[]');
      return;
    }
    const file = files.get(key);
    if (file) {
      res.setHeader('content-type', 'image/png');
      res.end(file);
      return;
    }
    res.writeHead(404);
    res.end('{"message":"missing"}');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const env = {
    ...parse(readFileSync('.env.demo')),
    DATABASE_PROVIDER: 'supabase',
    ADMIN_JWT_SECRET: 'x'.repeat(64),
    DATABASE_URL: 'postgres://localhost/shop',
    DATABASE_POOL_SIZE: '2',
    DATABASE_TLS: 'true',
    AUTH_PROVIDER: 'supabase',
    STORAGE_PROVIDER: 'supabase',
    SUPABASE_URL: `http://127.0.0.1:${address.port}`,
    SUPABASE_PUBLISHABLE_KEY: 'public-test',
    SUPABASE_SECRET_KEY: 'server-test',
    SUPABASE_STORAGE_BUCKET: 'products',
  };
  const settings = validate(env);
  const signup = { email: 'shopper@example.test', password: randomUUID() };
  const localStore = 'http://127.0.0.1:3000';
  const shop = 'https://shop.example.test';
  const origins = {
    WEB_ORIGINS: `https://admin.example.test,${shop}`,
    ADMIN_ORIGINS: 'https://admin.example.test',
  };
  await authProvider(validate({ ...env, CLIENT_URL: localStore })).register(signup);
  await authProvider(validate({ ...env, ...origins })).register(signup);
  assert.deepEqual(redirects, [localStore, shop]);
  const user = await authProvider(settings).signIn({
    email: 'shopper@example.test',
    password: randomUUID(),
  });
  assert.equal(user.subject, 'auth-subject');
  const remote: ObjectStorage = storageProvider(settings);
  assert.equal(
    await remote.signedUpload?.('staging/test'),
    `${env.SUPABASE_URL}/storage/v1/object/upload/sign/products/staging/test?token=temporary`,
  );
  await roundTrip(remote);
  const path = await mkdtemp(join(tmpdir(), 'nivo-'));
  t.after(() => rmdir(path));
  const local = storageProvider(
    validate({
      ...env,
      STORAGE_PROVIDER: 'local',
      LOCAL_STORAGE_PATH: path,
      SUPABASE_STORAGE_BUCKET: '',
      SUPABASE_SECRET_KEY: '',
    }),
  );
  await roundTrip(local);
  await assert.rejects(local.get('../bad-path'));
});
