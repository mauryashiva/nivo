import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { checkoutAddress } from './delivery';

const client = 'http://localhost:3000';
const admin = 'http://localhost:3001';
test.beforeEach(async ({ request }) => {
  for (const host of [client, admin]) {
    const session = await request.get(`${host}/api/auth/session`);
    expect((await session.json()).demo, 'Tests require pnpm demo').toBe(true);
  }
});
test('mobile shopper selects a configuration and places a demo order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(client);
  await page.getByRole('link', { name: 'Mobiles', exact: true }).last().click();
  await page.getByText('S1 Pro 5G').first().click();
  await page.getByRole('button', { name: 'Black', exact: true }).click();
  await page.getByRole('button', { name: '12 GB', exact: true }).click();
  await page.getByRole('button', { name: '512 GB', exact: true }).click();
  await expect(page.getByText('Out of stock')).toBeVisible();
  await page.getByRole('button', { name: 'Blue', exact: true }).click();
  await expect(page.getByText('SKU PHONE-18')).toBeVisible();
  await page.screenshot({ path: '.local/phone.png', fullPage: true });
  await page.getByRole('button', { name: /Add to bag/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Blue');
  await dialog.getByText(/Checkout/).click();
  await dialog.getByText('Continue as demo shopper').click();
  await checkoutAddress(dialog);
  const policies = dialog.getByRole('navigation', { name: /Shopping policies/ });
  await expect(policies.getByRole('link')).toHaveCount(4);
  const [policy] = await Promise.all([
    page.waitForEvent('popup'),
    policies.getByRole('link', { name: /Cancellations/ }).click(),
  ]);
  await expect(policy.getByRole('heading', { level: 1 })).toHaveText('Cancellation and refunds');
  await policy.close();
  await expect(dialog).toContainText('Blue');
  await dialog.getByText(/Place order/).click();
  await expect(dialog).toContainText('Thanks for your order!');
});
test('admin can change the price and image shown to a shopper', async ({ page }) => {
  const shopper = await page.context().newPage();
  await shopper.goto(`${client}/products/phone`);
  await expect(shopper.getByAltText('S1 Pro 5G')).toBeVisible();
  await page.goto(admin);
  await page.getByText('Continue as demo admin').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Products' }).click();
  await page.mouse.move(300, 90);
  await page.getByRole('main').getByRole('link', { name: 'Inventory' }).click();
  await page.getByText('S1 Pro 5G').click();
  await page.getByRole('button', { name: 'Edit PHONE-1', exact: true }).click();
  await page.getByLabel('Price (₹)').fill('24567');
  await page.getByLabel('Replace product image').setInputFiles('apps/api/public/art/phone.webp');
  await page.getByText('Save changes').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('₹24,567').first()).toBeVisible();
  await page.screenshot({ path: '.local/inventory.png' });
  await expect(shopper.getByText('₹24,567', { exact: true }).first()).toBeVisible({ timeout: 15000 });
  await expect(shopper.getByAltText('S1 Pro 5G')).toHaveAttribute('src', /api\/files/);
});
test('search, theme persistence and no page-level horizontal overflow', async ({ page }) => {
  await page.goto(client);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'Default');
  for (const width of [320, 390, 600, 768, 1024, 1240, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await expect(page.locator('footer')).toHaveCount(0);
  const header = page.getByRole('banner');
  const button = (name: string) => header.getByRole('button', { name, exact: true });
  await button('Mode, Default').click();
  await button('Dark').click();
  await page.setViewportSize({ width: 320, height: 720 });
  await button('Brand colour, Indigo').click();
  await expect(header.getByRole('group')).toBeInViewport({ ratio: 1 });
  await button('Plum').click();
  await page.getByRole('searchbox').fill('Sonic');
  await page.getByRole('searchbox').press('Enter');
  await page.waitForURL('**/?q=Sonic');
  await expect(page.getByText('Air Pro Wireless Headphones', { exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'Dark');
  await expect(page.locator('html')).toHaveAttribute('data-brand', 'Plum');
});

test('admin adds a user who can sign in independently on mobile', async ({ page }) => {
  const username = `mobile${randomUUID().slice(0, 8)}`;
  const password = randomUUID();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto(admin);
  await button('Continue as demo admin').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Users' }).click();
  await button('Add user').click();
  const dialog = page.getByRole('dialog');
  for (const [key, value] of Object.entries({
    firstName: 'Demo',
    lastName: 'User',
    username,
    phone: `9${Date.now().toString().slice(-9)}`,
    email: `${username}@example.test`,
    password,
    confirmPassword: password,
  })) {
    await dialog.locator(`[name="${key}"]`).fill(value);
  }
  await button('Save user').click();
  await expect(page.getByText(`@${username}`)).toBeVisible();
  await button('Sign out').click();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByLabel('Username or email').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button('Sign in').click();
  await button('Open menu').click();
  await page.getByRole('dialog').getByText('Users').click();
  await expect(page.getByText(`@${username}`)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await expect(button(`Deactivate ${username}`)).toHaveCount(0);
});
