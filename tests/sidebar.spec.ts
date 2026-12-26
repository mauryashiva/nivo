import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // This layout check uses a local fixture and never signs in to a store.
  await page.route('**/api/admin/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = path.endsWith('/session')
      ? { user: { firstName: 'Demo', lastName: 'Admin' }, signup: false, initial: false, demo: true }
      : path.endsWith('/summary')
        ? { products: 15, categories: 15, orders: 0, users: 1 }
        : [];
    return route.fulfill({ json });
  });
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto('http://127.0.0.1:3001');
});

test('admin header separates theme settings and keeps selections on mobile', async ({ page }) => {
  const header = page.getByRole('banner');
  const button = (name: string) => header.getByRole('button', { name, exact: true });
  await button('Mode, Default').click();
  await header.getByRole('searchbox', { name: 'Search mode' }).fill('dar');
  await expect(button('Light')).toHaveCount(0);
  await button('Dark').click();
  await button('Brand colour, Indigo').click();
  await button('Plum').click();
  await page.setViewportSize({ width: 320, height: 720 });
  await page.reload();
  await expect(button('Mode, Dark')).toBeVisible();
  await button('Brand colour, Plum').click();
  await button('Custom').click();
  await header.getByLabel('Custom colour').fill('#116050');
  await page.keyboard.press('Escape');
  await expect(button('Brand colour, Custom')).toBeFocused();
  await expect(header.getByRole('group')).toHaveCount(0);
  await button('Mode, Dark').click();
  await expect(header.getByRole('group')).toBeInViewport({ ratio: 1 });
  await page.getByRole('main').click();
  await expect(header.getByRole('group')).toHaveCount(0);
});

test('admin sidebar previews, pins across reloads and closes on a second click', async ({ page }) => {
  const sidebar = page.getByRole('complementary');
  const pin = page.getByRole('button', { name: 'Pin Nivo sidebar' });
  const heading = page.getByRole('heading', { name: 'Dashboard' });
  const label = sidebar.getByText('Products', { exact: true });
  await expect(label).toHaveCSS('opacity', '0');
  const left = () => heading.evaluate((el) => el.getBoundingClientRect().left);
  const start = await left();
  await sidebar.hover();
  await expect(label).toHaveCSS('opacity', '1');
  expect(await left()).toBe(start);
  await page.mouse.move(800, 400);
  await expect(label).toHaveCSS('opacity', '0');
  await pin.click();
  await page.mouse.move(800, 400);
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(label).toHaveCSS('opacity', '1');
  await expect.poll(left).toBeGreaterThan(start);
  await page.reload();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(label).toHaveCSS('opacity', '1');
  await pin.click({ position: { x: 25, y: 35 } });
  await expect(label).toHaveCSS('opacity', '0');
  await expect.poll(left).toBe(start);
  await page.mouse.move(800, 400);
  await sidebar.hover();
  await expect(label).toHaveCSS('opacity', '1');
  await page.mouse.move(800, 400);
  await page.keyboard.press('Tab');
  await expect(label).toHaveCSS('opacity', '1');
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(sidebar).toBeHidden();
  await page.getByRole('button', { name: 'Open menu' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText('Products')).toBeVisible();
  await drawer.getByRole('button', { name: 'Close menu' }).click();
  await expect(drawer).toBeHidden();
});
