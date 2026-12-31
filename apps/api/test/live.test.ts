import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'dotenv';
import { WebSocket } from 'ws';
import { embedded } from '@/adapters/database/postgres/embedded';
import { Versions } from '@/adapters/database/postgres/versions.repository';
import { createApp } from '@/app';
import { validate } from '@/config/environment';
import { LiveService } from '@/modules/live/live.service';

const env = parse(readFileSync('.env.demo'));
test('revisions follow a transaction and are visible to a second repository only after commit', async (t) => {
  const db = await embedded();
  t.after(() => db.onModuleDestroy());
  const replica = new Versions(db);
  const snapshot = async () => (await replica.snapshot(['admin']))('admin');
  const initial = await snapshot();
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.rows('update commerce.payment_settings set online=true');
      throw Error('deliberate rollback');
    }),
    /deliberate rollback/,
  );
  assert.deepEqual(await snapshot(), initial);
  await db.rows('update commerce.payment_settings set online=true');
  assert.notEqual((await snapshot()).methods, initial.methods);
  const polling = new LiveService(validate({ ...env, REALTIME_PROVIDER: 'polling' }, true), replica);
  assert.equal((await polling.read('admin', true)).ticket, undefined);
  assert.throws(() => validate({ ...env, REALTIME_PROVIDER: 'invalid' }, true), /REALTIME_PROVIDER/);
});

test('live subscriptions enforce tickets, origins and customer isolation', async (t) => {
  const settings = validate({ ...env, NODE_ENV: 'test' }, true);
  const app = await createApp(settings);
  await app.listen(0, '127.0.0.1');
  const url = `${(await app.getUrl()).replace('http:', 'ws:')}/api/live/socket`;
  const service = app.get(LiveService);
  const clients: WebSocket[] = [];
  t.after(async () => {
    for (const ws of clients) ws.terminate();
    await app.close();
  });
  async function connect(ticket: string, origin = 'http://localhost:3000') {
    const ws = new WebSocket(url, { origin });
    clients.push(ws);
    await once(ws, 'open');
    ws.send(ticket);
    return ws;
  }
  const denied = new WebSocket(url, { origin: 'https://invalid.example' });
  await once(denied, 'error');
  const admin = await service.read('admin', true);
  assert.ok(admin.ticket);
  for (const ticket of [admin.ticket, 'invalid']) {
    const ws = await connect(ticket);
    const [code] = await once(ws, 'close', { signal: AbortSignal.timeout(5000) });
    assert.equal(code, 1008);
  }
  const buyer = await service.read({ customer: randomUUID() }, true);
  assert.ok(buyer.ticket);
  const ws = await connect(buyer.ticket);
  const [data] = await once(ws, 'message', { signal: AbortSignal.timeout(5000) });
  const received = JSON.parse(data.toString());
  assert.deepEqual(received, buyer.versions);
  assert.deepEqual(Object.keys(received).sort(), ['catalog', 'methods', 'orders']);
});
