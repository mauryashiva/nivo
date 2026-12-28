import { expect, test } from '@playwright/test';
import { checkoutAddress } from './delivery';

const client = 'http://127.0.0.1:3000';
const admin = 'http://127.0.0.1:3001';

test('online checkout opens above the store, recovers from dismissal and verifies before showing a receipt', async ({
  page,
  request,
}) => {
  expect((await (await request.get(`${client}/api/auth/session`)).json()).demo).toBe(true);
  const order = {
    id: 'test-order',
    total: 249900,
    items: [],
    mode: 'test',
    expires: new Date(Date.now() + 900000).toISOString(),
    status: 'pending',
  };
  const checkout = { provider: 'razorpay', reference: 'order_test', key: 'rzp_test_fixture' };
  let verified = false;
  await page.route('**/api/payments/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/methods'))
      return route.fulfill({ json: { online: true, cod: true, mode: 'test' } });
    if (path.endsWith('/verify')) {
      expect(route.request().postDataJSON()).toEqual({
        paymentId: 'pay_test',
        signature: 'test-signature',
      });
      verified = true;
      return route.fulfill({ json: { order: { ...order, status: 'paid' } } });
    }
    return route.fulfill({ json: { order, checkout } });
  });
  await page.route('https://checkout.razorpay.com/v1/checkout.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
 window.Razorpay=class {
 constructor(options){this.options=options}
 open(){
 if(document.querySelector('dialog[open]')) throw new Error('Checkout obscured');
 const action=document.createElement('button');
 action.textContent='Simulate checkout';
 action.style.cssText='position:fixed;inset:15%;z-index:1000;background:Canvas';
 action.onclick=()=>{
 action.remove();
 if (!window.retry) {window.retry=true; this.options.modal.ondismiss()}
 else this.options.handler({razorpay_order_id:this.options.order_id,razorpay_payment_id:'pay_test',razorpay_signature:'test-signature'});
 };
 document.body.appendChild(action);
 }
 }`,
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${client}/products/sneaker`);
  await page.getByRole('button', { name: 'Buy now' }).click();
  await page.getByText('Continue as demo shopper').click();
  const dialog = page.getByRole('dialog');
  await checkoutAddress(dialog);
  await dialog.getByRole('radio', { name: /Pay online/i }).check();
  await page.screenshot({ path: '.local/checkout-mobile.png' });
  await dialog.getByRole('button', { name: /Pay now/ }).click();
  await page.getByText('Simulate checkout').click();
  await expect(dialog).toContainText('Payment pending');
  expect(verified).toBe(false);
  await dialog.getByText('Check status & retry').click();
  await page.getByText('Simulate checkout').click();
  await expect(dialog).toContainText('Thanks for your order!');
  expect(verified).toBe(true);
});
test('payment settings, ledger and refunds are accessible in the admin', async ({ page, request }) => {
  expect((await (await request.get(`${admin}/api/auth/session`)).json()).demo).toBe(true);
  await page.goto(admin);
  await page.getByText('Continue as demo admin').click();
  const nav = page.getByRole('navigation');
  await nav.getByRole('link', { name: 'Payments' }).click();
  await expect(page.getByText(/No online payments/)).toBeVisible();
  await nav.getByRole('link', { name: 'Refunds' }).click();
  await expect(page.getByText(/No refunds yet/)).toBeVisible();
  await nav.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('checkbox', { name: 'Cash on delivery' })).toBeChecked();
});
