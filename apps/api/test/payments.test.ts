import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { PaymentSession, Product, Transaction } from '@nivo/types';
import { parse } from 'dotenv';
import { createApp } from '@/app';
import { validate } from '@/config/environment';
import { PaymentRepository } from '@/modules/payments/payments.port';
import { PaymentsService } from '@/modules/payments/payments.service';
import { home, savedHome } from './address-fixture';

test('online checkout authenticates captures, handles replay, late payments, refunds and disabled methods', async (t) => {
  const secret = randomUUID(),
    hook = randomUUID();
  const config = {
    ...parse(readFileSync('.env.demo')),
    NODE_ENV: 'test',
    ONLINE_PAYMENT_ENABLED: 'true',
    PAYMENT_PROVIDER: 'razorpay',
    PAYMENT_MODE: 'test',
    RAZORPAY_KEY_ID: 'rzp_test_fixture',
    RAZORPAY_KEY_SECRET: secret,
    RAZORPAY_WEBHOOK_SECRET: hook,
  };
  assert.throws(() => validate({ ...config, PAYMENT_MODE: 'live' }, true));
  const app = await createApp(validate(config, true));
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const origin = await app.getUrl();
  const http = globalThis.fetch;
  let state = 'failed',
    amount = 0,
    sequence = 0;
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    assert.ok(path.startsWith('https://api.razorpay.com/v1/'));
    const body = JSON.parse(String(init.body ?? '{}'));
    if (path.endsWith('/orders')) return Response.json({ ...body, id: `order_${++sequence}` });
    if (state === 'unreachable') throw new Error('Gateway unavailable');
    if (path.endsWith('/refund'))
      return Response.json({
        ...body,
        payment_id: 'pay_1',
        id: `rfnd_${body.receipt}`,
        status: 'processed',
      });
    return Response.json({
      items: [
        { id: `pay_${sequence}`, order_id: `order_${sequence}`, amount, status: state, currency: 'INR' },
      ],
    });
  });
  const sign = (s: string, key: string) => createHmac('sha256', key).update(s).digest('hex');
  const call = (path: string, data?: unknown, cookie = '') =>
    http(`${origin}/api/${path}`, {
      method: data ? 'POST' : 'GET',
      headers: {
        cookie,
        origin: path.startsWith('admin/') ? 'http://localhost:3001' : 'http://localhost:3000',
        'x-nivo-request': '1',
        'content-type': 'application/json',
      },
      body: JSON.stringify(data),
    });
  const login = async (path: string, body: unknown) =>
    (await call(path, body)).headers.get('set-cookie')?.split(';')[0] ?? '';
  const buyer = await login('auth/login', { email: 'shopper@example.test', password: randomUUID() });
  const admin = await login('admin/auth/login', { identifier: 'admin', password: 'demo-only-admin' });
  const product = async () => ((await (await call('catalog/phone')).json()) as Product).variants[0];
  const v = await product();
  assert.ok(v);
  const input = {
    key: randomUUID(),
    address: await savedHome(call('addresses', home, buyer)),
    items: [{ variantId: v.id, price: v.price, quantity: 1 }],
  };
  const start = async () => {
    const res = await call('payments/start', input, buyer);
    assert.equal(res.status, 201);
    return (await res.json()) as PaymentSession;
  };
  const first = await start();
  assert.equal(first.checkout?.reference, 'order_1');
  const id = first.order.id;
  const verify = () =>
    call(
      `payments/${id}/verify`,
      { paymentId: 'pay_1', signature: sign('order_1|pay_1', secret) },
      buyer,
    );
  assert.equal(
    (
      await call(
        `payments/${id}/resume`,
        {},
        await login('auth/login', { email: 'admin@example.test', password: randomUUID() }),
      )
    ).status,
    404,
  );
  assert.equal(
    (await call(`payments/${id}/verify`, { paymentId: 'pay_1', signature: 'invalid' }, buyer)).status,
    401,
  );
  amount = v.price - 1;
  assert.equal((await verify()).status, 409);
  amount = v.price;
  assert.equal((await start()).order.id, id);
  assert.equal((await product())?.stock, v.stock - 1);
  state = 'authorized';
  assert.equal((await start()).checkout, undefined);
  assert.equal((await (await verify()).json()).order.status, 'pending');
  state = 'captured';
  const send = (valid = true) => {
    const body = JSON.stringify(
      { event: 'payment.captured', payload: { payment: { entity: { order_id: `order_${sequence}` } } } },
      null,
      2,
    );
    return http(`${origin}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-event-id': `evt_${sequence}`,
        'x-razorpay-signature': valid ? sign(body, hook) : 'invalid',
      },
      body,
    });
  };
  assert.equal((await send(false)).status, 401);
  const buyerVersion = async () => (await (await call('live', undefined, buyer)).json()).versions.orders;
  const beforeCapture = await buyerVersion();
  assert.equal((await send()).status, 201);
  const captured = await buyerVersion();
  assert.notEqual(captured, beforeCapture);
  assert.equal((await send()).status, 201);
  assert.equal(await buyerVersion(), captured);
  assert.equal((await (await verify()).json()).order.status, 'paid');
  const refund = { id: randomUUID(), paymentId: 'pay_1', amount: 500 };
  assert.equal((await call('admin/payments/refund', refund, buyer)).status, 401);
  assert.equal((await call('admin/payments/refund', refund, admin)).status, 201);
  assert.equal((await call('admin/payments/refund', refund, admin)).status, 201);
  assert.equal(
    (await call('admin/payments/refund', { ...refund, id: randomUUID(), amount }, admin)).status,
    409,
  );
  const list = (await (await call('admin/payments?page=1', undefined, admin)).json()) as Transaction[];
  assert.equal(list[0]?.refunds.length, 1);
  assert.equal(list[0]?.refunds[0]?.status, 'processed');
  input.key = randomUUID();
  const late = await start();
  const repo = app.get(PaymentRepository);
  const time = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: time });
  t.mock.timers.tick(16 * 60000);
  const payments = app.get(PaymentsService);
  state = 'unreachable';
  await payments.sweep(Infinity);
  assert.equal((await repo.find(late.order.id)).status, 'pending');
  state = 'failed';
  await payments.sweep(Infinity);
  state = 'captured';
  t.mock.timers.reset();
  assert.equal((await product())?.stock, v.stock - 1);
  await send();
  assert.equal((await repo.find(late.order.id)).status, 'review');
  assert.equal((await call('admin/payments/methods', { cod: false, online: false }, admin)).status, 400);
  await call('admin/payments/methods', { cod: true, online: false }, admin);
  assert.equal((await call('payments/start', input, buyer)).status, 409);
});
