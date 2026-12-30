import { expect, test } from '@playwright/test';

const shop = 'http://localhost:3000';
test('Help pages work without sign-in and preserve the storefront theme', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(shop);
  const help = page.getByRole('link', { name: 'Help and policies' });
  for (const width of [768, 920, 1050, 1100, 1240, 1280, 1360, 1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(help).toBeInViewport();
    const clipped = await page
      .locator('.desktop-nav a')
      .evaluateAll((links) =>
        links.filter((a) => a.clientWidth && a.scrollWidth > a.clientWidth).map((a) => a.textContent),
      );
    expect(clipped, `Clipped category links at ${width}px`).toEqual([]);
  }
  await help.click();
  await expect(page).toHaveURL(`${shop}/help`);
  const links = page.getByRole('navigation', { name: 'Help and policies' }).getByRole('link');
  await expect(links).toHaveCount(6);
  await links.filter({ hasText: 'Contact us' }).click();
  const article = page.getByRole('article');
  await expect(article.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute(
    'href',
    /^https:\/\/wa.me\/91\d{10}$/,
  );
  await expect(article.getByRole('link', { name: /^Call/ })).toHaveAttribute('href', /^tel:\+91\d{10}$/);
  const contacts = article.locator('address');
  const support = 'support@shivamaurya.in';
  const billing = 'billing@shivamaurya.in';
  for (const [label, email] of [
    ['Customer support', support],
    ['Billing and payments', billing],
  ] as const) {
    const link = contacts.getByRole('link', { name: new RegExp(label) });
    await expect(link).toContainText(email);
    await expect(link).toHaveAttribute('href', `mailto:${email}`);
  }
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole('button', { name: 'Mode, Default' }).click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await links.filter({ hasText: 'Shipping and delivery' }).click();
  await expect(article).toContainText('Free delivery on all orders');
  await expect(article).toContainText('2–4 days');
  await expect(article.getByText(support, { exact: true })).toHaveAttribute('href', `mailto:${support}`);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'Dark');
  await links.filter({ hasText: 'Cancellation and refunds' }).click();
  await expect(article).toContainText('before dispatch');
  await expect(article.getByText(billing, { exact: true })).toHaveAttribute('href', `mailto:${billing}`);
  for (const topic of ['Terms and conditions', 'Privacy policy', 'About us']) {
    await links.filter({ hasText: topic }).click();
    await expect(page.getByRole('heading', { name: topic, level: 1 })).toBeVisible();
  }
  await page.getByRole('link', { name: 'Nivo home' }).click();
  await expect(page).toHaveURL(`${shop}/`);
  await expect(page.getByRole('searchbox')).toBeVisible();
});
