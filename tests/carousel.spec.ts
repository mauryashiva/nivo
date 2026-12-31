import { expect, type Page, test } from '@playwright/test';

const home = 'http://localhost:3000';
const banner = (page: Page) => page.getByRole('region', { name: 'Featured collections' });

async function swipe(page: Page, x: number, y: number, dx: number, dy = 0) {
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 8; step++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + (dx * step) / 8, y: y + (dy * step) / 8 }],
    });
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();
}

test.describe('Touch navigation', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('the active dot toggles autoplay and other dots change slides without losing the pause', async ({
    page,
  }) => {
    await page.goto(home);
    const hero = banner(page);
    const dots = hero.locator('.dots button');
    const active = hero.locator('.dots button[aria-current="true"]');
    const progress = hero.locator('.dots i');
    await expect(progress).toBeVisible();
    await expect(dots).toHaveCount(3);
    await expect(hero.locator('.dots svg')).toHaveCount(0);
    await expect(active).toHaveAccessibleName('Pause slideshow');
    await active.tap();
    await expect(active).toHaveAccessibleName('Play slideshow');
    await expect(progress).toHaveCount(0);
    await hero.getByRole('button', { name: 'Show Fresh steps.' }).tap();
    await expect(hero.getByRole('heading')).toHaveText('Fresh steps.');
    await expect(active).toHaveAccessibleName('Play slideshow');
    await expect(progress).toHaveCount(0);
    await active.tap();
    await expect(progress).toHaveCSS('animation-duration', '5s');
    await expect(hero.getByRole('heading')).toHaveText('Carry in style.', { timeout: 7500 });
  });
  test('swiping over Shop now wraps the carousel, while a tap opens the selected product', async ({
    page,
  }) => {
    await page.goto(home);
    const hero = banner(page);
    const shop = hero.getByRole('link', { name: 'Shop now' });
    await expect(hero.locator('.dots i')).toBeVisible();
    await expect(hero.getByRole('button', { name: 'Next slide' })).toBeHidden();
    const box = await shop.boundingBox();
    if (!box) throw Error('Missing Shop now link');
    await swipe(page, box.x + 22, box.y + 15, 190);
    await expect(shop).toHaveAttribute('href', '/products/bag');
    await expect(page).toHaveURL(`${home}/`);
    await expect(hero.locator('.dots i')).toHaveCSS('animation-duration', '5s');
    await expect(hero.getByRole('heading')).toBeInViewport({ ratio: 0.99 });
    await expect(shop).toBeInViewport({ ratio: 0.99 });
    await swipe(page, 280, box.y, -160);
    await expect(shop).toHaveAttribute('href', '/products/headphones');
    // The link changes before the incoming panel finishes moving under the finger.
    await hero.getByRole('article').evaluate(async (panel) => {
      await Promise.all(panel.getAnimations().map((animation) => animation.finished));
    });
    await expect(shop).toBeInViewport({ ratio: 0.99 });
    await shop.tap();
    await expect(page).toHaveURL(/products\/headphones/, { timeout: 12000 });
  });
  test('vertical swipes scroll the page and reduced motion leaves manual controls available', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(home);
    const hero = banner(page);
    await expect(hero.getByRole('button', { name: 'Pause slideshow' })).toHaveCount(0);
    const box = await hero.boundingBox();
    if (!box) throw Error('Missing banner');
    await swipe(page, 270, box.y + 120, -180);
    await expect(hero.getByRole('heading')).toHaveText('Fresh steps.');
    await swipe(page, 240, box.y + 160, 4, -130);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(30);
    await expect(hero.getByRole('heading')).toHaveText('Fresh steps.');
  });
});

test('autoplay pauses on hover, supports mouse drag and resumes after the interaction delay', async ({
  page,
}) => {
  await page.goto(home);
  const hero = banner(page);
  const heading = hero.getByRole('heading');
  const progress = hero.locator('.dots i');
  await expect(progress).toHaveCSS('animation-duration', '3s');
  await expect(heading).toHaveText('Fresh steps.', { timeout: 7000 });
  await hero.hover();
  await expect(progress).toHaveCount(0);
  const box = await hero.boundingBox();
  if (!box) throw Error('Missing banner');
  const start = box.x + box.width * 0.7;
  const y = box.y + box.height * 0.5;
  await page.mouse.move(start, y);
  await page.mouse.down();
  await page.mouse.move(start - 150, y, { steps: 8 });
  await page.mouse.up();
  await expect(heading).toHaveText('Carry in style.');
  await page.mouse.move(0, 0);
  await expect(progress).toHaveCSS('animation-duration', '5s');
  await expect(heading).toHaveText('Sound, elevated.', { timeout: 7500 });
  await hero.getByRole('button', { name: 'Pause slideshow' }).click();
  await hero.getByRole('button', { name: 'Previous slide' }).click();
  await expect(heading).toHaveText('Carry in style.');
  await hero.getByRole('button', { name: 'Show Fresh steps.' }).click();
  await expect(heading).toHaveText('Fresh steps.');
  await page.keyboard.press('ArrowLeft');
  await expect(heading).toHaveText('Sound, elevated.');
  await page.mouse.move(0, 0);
  await expect(progress).toHaveCount(0);
  await expect(hero.getByRole('button', { name: 'Play slideshow' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(hero.getByRole('button', { name: 'Pause slideshow' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(progress).toHaveCount(1);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(progress).toHaveCount(0);
});
