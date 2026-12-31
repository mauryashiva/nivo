import { expect, test } from '@playwright/test';
import { checkoutAddress } from './delivery';

const client = 'http://localhost:3000';
const admin = 'http://localhost:3001';

test('live orders flow both ways and recover when sockets are unavailable', async ({
  page,
  context,
  request,
}) => {
  test.setTimeout(75000);
  for (const origin of [client, admin]) {
    expect((await (await request.get(`${origin}/api/auth/session`)).json()).demo).toBe(true);
  }
  const dashboard = await context.newPage();
  const frames: string[] = [];
  dashboard.on('websocket', (socket) => {
    if (socket.url().endsWith('/api/live/socket'))
      socket.on('framereceived', ({ payload }) => frames.push(String(payload)));
  });
  await dashboard.goto(admin);
  await dashboard.getByText('Continue as demo admin').click();
  await expect(dashboard.getByRole('heading', { name: 'Recent orders' })).toBeVisible();
  await expect.poll(() => frames.length, { timeout: 10000 }).toBeGreaterThan(0);
  const before = JSON.parse(frames[0] ?? '{}').orders;
  expect(before).toBeDefined();

  await page.goto(`${client}/products/phone`);
  await page.getByRole('button', { name: /Add to bag/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText(/Checkout/).click();
  await dialog.getByText('Continue as demo shopper').click();
  await checkoutAddress(dialog);
  await dialog.getByText(/Place order/).click();
  await expect(dialog).toContainText('Thanks for your order!');
  const id = (await dialog.innerText()).match(/#[a-f0-9]{8}/)?.[0];
  if (!id) throw Error('Missing order reference');
  const receipt = dashboard.locator('details.receipt').filter({ hasText: id });
  await expect(receipt).toBeVisible({ timeout: 10000 });
  expect(JSON.parse(frames.at(-1) ?? '{}').orders).not.toBe(before);
  expect(frames.join('')).not.toContain(id.slice(1));
  await dialog.getByRole('button', { name: 'Continue shopping' }).click();
  await page.getByRole('button', { name: 'Account', exact: true }).first().click();
  const line = dialog.locator('.line').filter({ hasText: id });
  await expect(line).toBeVisible();
  await receipt.locator('summary').click();
  dashboard.on('dialog', (confirm) => confirm.accept());
  await receipt.getByRole('button', { name: 'Start processing' }).click();
  await expect(line).toContainText('processing', { timeout: 10000 });

  // Break only the upgrade. Keep the real HTTP snapshot and order endpoints.
  let attempts = 0;
  let recovered = false;
  await page.routeWebSocket('**/api/live/socket', (ws) => {
    attempts++;
    if (attempts === 1) return void ws.close();
    const server = ws.connectToServer();
    server.onMessage((message) => {
      recovered = true;
      ws.send(message);
    });
  });
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => attempts).toBeGreaterThan(0);
  const poll = page.waitForResponse((r) => r.url().endsWith('/api/live') && r.ok(), { timeout: 17000 });
  await receipt.getByRole('button', { name: 'Mark shipped' }).click();
  await poll;
  await expect(line).toContainText('shipped', { timeout: 16000 });
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => recovered, { timeout: 25000 }).toBe(true);
});
