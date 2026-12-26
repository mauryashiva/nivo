import { expect, test } from '@playwright/test';

test('admin dropdowns open below the field, show four rows and support search and keyboard selection', async ({
  page,
  request,
}) => {
  const admin = 'http://127.0.0.1:3001';
  expect((await (await request.get(`${admin}/api/auth/session`)).json()).demo).toBe(true);
  await page.goto(admin);
  await page.getByText('Continue as demo admin').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Products', exact: true }).click();
  await page.mouse.move(420, 100);
  const field = (name: string) => page.getByRole('combobox', { name, exact: true });
  const options = page.getByRole('listbox');
  const search = page.getByRole('searchbox', { name: 'Search category' });
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 780 });
    const category = field('Category');
    await category.click();
    await expect(search).toBeFocused();
    const box = await category.boundingBox();
    const list = await options.boundingBox();
    expect(box && list && list.y > box.y + box.height).toBeTruthy();
    await expect(options).toBeInViewport({ ratio: 1 });
    expect(
      await options.evaluate((el) => el.clientHeight / (el.firstElementChild?.clientHeight || 1)),
    ).toBe(4);
    await page.screenshot({ path: `.local/dropdown-${width}.png` });
    await options.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    expect(await options.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await search.fill('missing-option');
    await expect(page.getByText('No results found')).toBeVisible();
    await search.fill('MOBI');
    await expect(options.getByRole('option', { name: 'Mobiles' })).toBeVisible();
    await search.press('ArrowDown');
    await search.press('Enter');
    await expect(category).toContainText('Mobiles');
    await category.click();
    await page.getByRole('option', { name: 'All categories' }).click();
    await expect(category).toContainText('All categories');
  }
  await page.getByText('S1 Pro 5G', { exact: true }).click();
  await page.getByRole('button', { name: 'Media', exact: true }).click();
  const gallery = field('Gallery');
  await gallery.click();
  await page.getByRole('searchbox', { name: 'Search gallery' }).fill('PHONE-27');
  await options.getByRole('option', { name: /PHONE-27/ }).click();
  await expect(gallery).toContainText('PHONE-27');
  await gallery.click();
  await page.keyboard.press('Escape');
  await expect(gallery).toBeFocused();
  await page.getByRole('button', { name: 'Variants', exact: true }).click();
  await page.getByRole('button', { name: 'Add attribute' }).click();
  await field('Customer display').click();
  await options.getByRole('option', { name: 'Swatches' }).click();
  await expect(field('Customer display')).toContainText('Swatches');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
});
