import { expect, test } from '@playwright/test';
import { fillAddress } from './delivery';

const client = 'http://127.0.0.1:3000';
test('customer manages delivery addresses, selects a PIN and reviews checkout', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  expect((await (await request.get(`${client}/api/auth/session`)).json()).demo).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${client}/products/sneaker`);
  const dialog = page.getByRole('dialog');
  const button = (name: string) => dialog.getByRole('button', { name, exact: true });
  const header = page.getByRole('banner');
  const account = header.getByRole('button', { name: 'Account' });
  await account.click();
  await button('Continue as demo shopper').click();
  await button('My addresses').click();
  async function add() {
    const start = button('Add address');
    const first = dialog.getByLabel('First name');
    await expect(start.or(first)).toBeVisible();
    if (await start.isVisible()) await start.click();
  }
  await add();
  await expect(
    dialog
      .locator('.delivery-form label')
      .filter({ has: page.locator('input:not([type=radio],[type=checkbox])') }),
  ).toHaveText([
    'First name',
    'Last name',
    /Mobile number/,
    'Flat, House no., Building, Company, Apartment',
    'Area, Street, Sector, Village',
    'Landmark',
    'PIN code',
    'City / District',
    'State',
  ]);
  await dialog.getByLabel('PIN code').fill('999999');
  await expect(dialog.getByRole('alert')).toContainText('PIN code not found');
  await dialog.getByLabel('PIN code').fill('110009');
  const district = dialog.getByRole('combobox', { name: 'City / District' });
  await expect(dialog.getByLabel('State', { exact: true })).toHaveValue('Delhi');
  await expect(button('Save address')).toBeDisabled();
  await district.click();
  await dialog.getByRole('option', { name: 'North West', exact: true }).click();
  await expect(district).toContainText('North West');
  await dialog.getByLabel('PIN code').fill('160001');
  await expect(district).toContainText('Select district');
  await district.click();
  await dialog.getByRole('option', { name: 'Chandigarh · Punjab', exact: true }).click();
  await expect(dialog.getByLabel('State', { exact: true })).toHaveValue('Punjab');
  await fillAddress(dialog);
  await expect(dialog.getByLabel('City / District')).toHaveValue('Thane');
  await expect(dialog.getByRole('combobox')).toHaveCount(0);
  await dialog.getByLabel('Mobile number').fill('123');
  await button('Save address').click();
  await expect(dialog.locator('input[name=phone]:invalid')).toHaveCount(1);
  await dialog.getByLabel('Mobile number').fill('9876543210');
  await page.screenshot({ path: '.local/nivo-address-form.png' });
  await button('Save address').click();
  await expect(button('Add address')).toBeVisible();
  await add();
  await fillAddress(dialog, '401209', 'Achole');
  await expect(dialog.getByLabel('City / District')).toHaveValue('Palghar');
  await dialog.getByRole('radio', { name: 'Office' }).check();
  await dialog.getByRole('checkbox').check();
  await button('Save address').click();
  const office = dialog.locator('.delivery-card').filter({ hasText: 'Achole' }).first();
  await expect(office).toContainText('Default');
  await office.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(dialog.getByLabel('Area, Street, Sector, Village')).toHaveValue('Demo Street, Achole');
  await dialog.getByLabel('Flat, House no., Building, Company, Apartment').fill('Office 502');
  await button('Save address').click();
  await expect(office).toContainText('Office 502');
  await page.screenshot({ path: '.local/nivo-address-book.png' });
  await button('Done').click();
  await button('Close').click();
  await page.reload();
  await expect(header.getByRole('button', { name: 'Deliver to 401209' })).toBeVisible();
  for (const width of [320, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole('button', { name: 'Buy now', exact: true }).click();
  await expect(dialog).toContainText('Office 502');
  await button('Change').click();
  const home = dialog.locator('.delivery-card').filter({ hasText: 'Mira Road' }).last();
  await home.getByRole('button', { name: 'Set as default' }).click();
  await expect(dialog.locator('.delivery-card').first()).toContainText('Mira Road');
  await office.getByRole('button', { name: 'Delete', exact: true }).click();
  await button('Confirm delete').click();
  await expect(office).toHaveCount(0);
  await button('Deliver here').click();
  await expect(dialog).toContainText('Mira Road');
  await expect(header).toContainText('401107');
  await page.screenshot({ path: '.local/nivo-address-review.png' });
});

test('editing an older address keeps its locality in the street field', async ({ page }) => {
  const api = page.request;
  expect((await (await api.get(`${client}/api/auth/session`)).json()).demo).toBe(true);
  const headers = { origin: client, 'x-nivo-request': '1' };
  const login = await api.post(`${client}/api/auth/login`, {
    headers,
    data: { email: 'shopper@example.test', password: crypto.randomUUID() },
  });
  expect(login.ok()).toBe(true);
  const saved = await api.post(`${client}/api/addresses`, {
    headers,
    data: {
      firstName: 'Riya',
      lastName: 'Sharma',
      phone: '9876543210',
      house: 'Legacy flat',
      street: 'Test Street',
      area: 'Mira Road',
      landmark: '',
      pin: '401107',
      district: 'Thane',
      state: 'Maharashtra',
      kind: 'Other',
      isDefault: false,
    },
  });
  expect(saved.ok()).toBe(true);
  const { id } = await saved.json();
  await page.goto(client);
  await page.getByRole('banner').getByRole('button', { name: 'Account' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'My addresses' }).click();
  const card = dialog.locator('.delivery-card').filter({ hasText: 'Legacy flat' }).last();
  await card.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(dialog.getByLabel('Area, Street, Sector, Village')).toHaveValue('Test Street, Mira Road');
  await dialog.getByLabel('Landmark', { exact: true }).fill('Near the park');
  await dialog.getByRole('button', { name: 'Save address' }).click();
  await expect(card).toContainText('Test Street, Mira Road, Near the park');
  await expect(card.getByText(/Mira Road/)).toHaveCount(1);
  expect((await api.delete(`${client}/api/addresses/${id}`, { headers })).ok()).toBe(true);
});
