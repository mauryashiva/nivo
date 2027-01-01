import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const shop = 'http://localhost:3000';
test.use({ javaScriptEnabled: false, userAgent: 'LinkedInBot/1.0 (+http://www.linkedin.com)' });

test('social crawlers receive a public preview before JavaScript runs', async ({ page, request }) => {
  await page.goto(shop);
  const meta = (name: string) => page.locator(`head meta[property="${name}"]`);
  const home = new URL((await meta('og:url').getAttribute('content')) ?? '');
  expect(home.protocol).toBe('https:');
  expect(home.href).toBe(`${home.origin}/`);
  await expect(meta('og:title')).toHaveAttribute('content', 'Nivo • Everyday essentials');
  await expect(meta('og:description')).toHaveAttribute('content', /Explore electronics/);
  await expect(meta('og:image')).toHaveAttribute('content', `${home}nivo-share.jpg`);
  await expect(meta('og:image:width')).toHaveAttribute('content', '1200');
  await expect(meta('og:image:height')).toHaveAttribute('content', '630');
  await expect(page.locator('head meta[name="twitter:card"]')).toHaveAttribute(
    'content',
    'summary_large_image',
  );

  const image = await request.get(`${shop}/nivo-share.jpg`);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/jpeg');
  expect(await sharp(await image.body()).metadata()).toMatchObject({
    width: 1200,
    height: 630,
    format: 'jpeg',
  });
});

test('shared links preserve page titles and strip tracking parameters', async ({ page }) => {
  for (const path of ['/help', '/help/contact-us', '/products/sneaker', '/?category=electronics']) {
    await page.goto(`${shop}${path}${path.includes('?') ? '&' : '?'}utm_source=linkedin`);
    const canonical = await page.locator('head link[rel="canonical"]').getAttribute('href');
    const url = new URL(canonical ?? '');
    expect(url.pathname + url.search).toBe(path);
    await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute('content', url.href);
    const title = await page.title();
    if (!path.startsWith('/?')) expect(title).toMatch(/.+ \| Nivo$/);
    await expect(page.locator('head meta[property="og:title"]')).toHaveAttribute('content', title);
  }
});
