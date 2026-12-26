import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

const client = 'http://127.0.0.1:3000';
const admin = 'http://127.0.0.1:3001';

test('admin manages a multi-image product and a customer can shop its published variants', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  for (const host of [client, admin]) {
    const session = await request.get(`${host}/api/auth/session`);
    expect((await session.json()).demo, 'Tests require pnpm demo').toBe(true);
  }
  const name = `Ocean Cotton ${randomUUID().slice(0, 6)}`;
  const main = page.getByRole('main');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog');
  async function layout(file: string) {
    for (const width of [320, 390, 768, 1366]) {
      await page.setViewportSize({ width, height: 860 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), file).toBe(width);
      if (width === 390 || width === 1366)
        await page.screenshot({ path: `.local/${file}-${width}.png` });
    }
  }
  page.on('dialog', (d) => d.accept());
  await page.goto(admin);
  await button('Continue as demo admin').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Products', exact: true }).click();
  await page.mouse.move(300, 90);
  await main.getByText('S1 Pro 5G', { exact: true }).waitFor();
  await layout('catalog');
  await main.getByText('S1 Pro 5G', { exact: true }).click();
  await button('Media').click();
  await expect(page.getByRole('combobox', { name: 'Gallery', exact: true })).toContainText('Colour');
  await expect(button('Remove image')).toHaveCount(1);
  await button('Variants').click();
  await expect(page.getByText('Select all (27)')).toBeVisible();
  await main.getByRole('link', { name: 'All products' }).click();
  await main.getByRole('link', { name: 'Add product' }).click();
  await page.getByLabel('Product name').fill(name);
  await page.getByLabel('Brand', { exact: true }).fill('Ray');
  await button('Media').click();
  await page
    .locator('input[type=file]')
    .setInputFiles([
      'apps/api/public/art/shirt.webp',
      'apps/api/public/art/phone.webp',
      'apps/api/public/art/bag.webp',
    ]);
  await expect(button('Remove image')).toHaveCount(3, { timeout: 15000 });
  await button('Set as main').last().click();
  await button('Remove image').nth(1).click();
  await dialog.getByRole('button', { name: 'Remove image' }).click();
  await expect(button('Remove image')).toHaveCount(2);
  await page.getByLabel('Alternative text').first().fill('Ocean cover');
  await expect(button('Preview image 1').locator('img')).toHaveJSProperty('complete', true);
  await expect
    .poll(() =>
      button('Preview image 1')
        .locator('img')
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await layout('media');
  await button('Variants').click();
  await button('Add attribute').click();
  await dialog.getByLabel('Attribute name').fill('Size');
  await dialog.getByLabel(/Values/).fill('Small, Large');
  await button('Save attribute').click();
  await button('Generate variants').click();
  await page.getByText('Select all (2)').click();
  await button('Bulk edit (2)').click();
  await dialog.getByLabel(/Price/).fill('450');
  await dialog.getByLabel(/MRP/).fill('500');
  await dialog.getByLabel('Stock').fill('11');
  await button('Apply changes').click();
  await layout('variants');
  await button('Preview').click();
  await dialog.getByRole('button', { name: 'Large' }).click();
  await expect(dialog).toContainText('11 available');
  await page.screenshot({ path: '.local/preview.png' });
  await button('Close').click();
  await button('Save draft').click();
  await page.getByText('Draft saved.').waitFor();
  await main.getByText(name, { exact: true }).click();
  const id = page.url().split('/').at(-1);
  await button('Publish').click();
  await page.getByText('Product published.').waitFor();
  await page.goto(`${client}/products/${id}`);
  await expect(page.getByAltText('Ocean cover')).toBeVisible();
  await button('Large').click();
  await expect(button('Large')).toHaveAttribute('aria-pressed', 'true');
  await button('Image 2 of 2').click();
  await button('Zoom product image').click();
  await button('Previous image').click();
  await button('Close image').click();
  await expect(page.getByAltText('Ocean cover')).toBeVisible();
  await layout('published');
  await button('Buy now').click();
  await dialog.getByText('Continue as demo shopper').click();
  await expect(dialog.getByRole('button', { name: /Place order/ })).toContainText('450');
  await button('Close').click();
  await button('Add to wishlist').first().click();
  await page.getByRole('button', { name: /Add to bag/ }).click();
  await expect(dialog).toContainText('Large');
  await button('Close').click();
  await page.goto(`${admin}/#Products`);
  await main.getByText(name, { exact: true }).click();
  await button('Variants').click();
  await page.getByText('Select all (2)').click();
  await button('Bulk edit (2)').click();
  await dialog.getByLabel(/Price/).fill('475');
  await button('Apply changes').click();
  await button('Media').click();
  await button('Set as main').last().click();
  await page.getByLabel('Alternative text').first().fill('Replacement cover');
  await button('Publish').click();
  await page.getByText('Product published.').waitFor();
  await page.goto(`${client}/products/${id}`);
  const cover = page.getByAltText('Replacement cover');
  await expect(cover).toBeVisible();
  const source = await cover.getAttribute('src');
  await button('Bag with 1 items').click();
  await expect(dialog).toContainText('475');
  await expect(dialog.locator('img')).toHaveAttribute('src', source ?? '');
  await button('Close').click();
  await button('Wishlist').first().click();
  await expect(dialog).toContainText('475');
  await expect(dialog.locator('img')).toHaveAttribute('src', source ?? '');
  await button('Close').click();
  await page.goto(`${admin}/#Products`);
  await button(`Actions for ${name}`).click();
  await button('Delete product').click();
  await button('Delete product').click();
  await expect(dialog).toHaveCount(0);
  await expect(main.getByText(name, { exact: true })).toHaveCount(0);
});
