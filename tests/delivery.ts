import { expect, type Locator } from '@playwright/test';

export async function fillAddress(dialog: Locator, pin = '401107', area = 'Mira Road') {
  await dialog.getByLabel('First name').fill('Riya');
  await dialog.getByLabel('Last name').fill('Sharma');
  await dialog.getByLabel('Mobile number').fill('9876543210');
  await dialog
    .getByLabel('Flat, House no., Building, Company, Apartment', { exact: true })
    .fill('Flat 3');
  await dialog.getByLabel('Area, Street, Sector, Village', { exact: true }).fill(`Demo Street, ${area}`);
  await expect(dialog.getByLabel('Landmark', { exact: true })).not.toHaveAttribute('required');
  await dialog.getByLabel('PIN code').fill(pin);
  await expect(dialog.getByLabel('State', { exact: true })).toHaveValue('Maharashtra');
  await expect(dialog.getByRole('combobox', { name: 'Area / Locality' })).toHaveCount(0);
}
export async function checkoutAddress(dialog: Locator) {
  const add = dialog.getByRole('button', { name: 'Add delivery address' });
  const change = dialog.getByRole('button', { name: 'Change', exact: true });
  await expect(add.or(change)).toBeVisible();
  if (await change.isVisible()) return;
  await add.click();
  await fillAddress(dialog);
  await dialog.getByRole('button', { name: 'Save address' }).click();
  await expect(change).toBeVisible();
}
