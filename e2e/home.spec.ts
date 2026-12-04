import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Scrolls through the page so lazy images load, then returns any that failed. */
async function brokenImages(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    window.scrollTo(0, 0);
    // Wait for every image that started loading to finish or fail (at most 10 s).
    const settled = (img: HTMLImageElement) =>
      new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    const pending = [...document.images].filter((img) => !img.complete).map(settled);
    await Promise.race([Promise.all(pending), new Promise((resolve) => setTimeout(resolve, 10_000))]);
  });
  return page.evaluate(() => [...document.images].filter((img) => img.naturalWidth === 0).map((img) => img.src));
}

test.describe('homepage', () => {
  test('shows every section in order, with working calls to action', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Make it yours.' })).toBeVisible();
    const sections = ['Something for every idea.', 'Picked to personalise.', 'From your idea to your hands.', 'Made for the way you work and celebrate.', 'Simple to order. Careful to print.', 'Ready to create something yours?'];
    for (const name of sections) await expect(page.getByRole('heading', { level: 2, name })).toBeAttached();

    const main = page.getByRole('main');
    await expect(main.locator('#categories li')).toHaveCount(9);
    await expect(main.locator('section[aria-labelledby="bestsellers-heading"] article')).toHaveCount(4);
    await expect(main.locator('#inspiration li')).toHaveCount(5);

    await main.getByRole('link', { name: 'Get Inspired' }).click();
    await expect(page).toHaveURL(/#inspiration$/);
    await main.getByRole('link', { name: 'Explore Products' }).first().click();
    await expect(page).toHaveURL(/\/categories\/view-all$/);
  });

  test('category tiles and use cases open their category pages', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name: /^Photo Gifts/ }).click();
    await expect(page).toHaveURL(/\/categories\/mugs-albums-gifts\?type=frames-albums$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mugs, Albums & Gifts' })).toBeVisible();
    await page.goBack();
    await page.getByRole('main').getByRole('link', { name: /^Corporate teams/ }).click();
    await expect(page).toHaveURL(/\/categories\/stationery-letterheads-notebooks\?type=desk-gifting$/);
  });

  test('featured products and the Studio promo open product pages', async ({ page }) => {
    await page.goto('/');
    const featured = page.locator('section[aria-labelledby="bestsellers-heading"]');
    await expect(featured.getByText(/from ₹/).first()).toBeVisible();
    await featured.getByRole('link', { name: 'Letterheads' }).click();
    await expect(page).toHaveURL(/\/products\/stationery-letterheads-standard$/);
    await page.goBack();
    await page.getByRole('link', { name: 'Try it on a personalised mug' }).click();
    await expect(page).toHaveURL(/\/products\/gift-mug-personalised$/);
  });

  test('inner pages keep the shared header and footer', async ({ page }) => {
    await page.goto('/about');
    await expect(page.getByRole('complementary', { name: 'Delivery and payment' })).toBeVisible();
    await expect(page.getByRole('contentinfo').getByText('We review every design')).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('complementary', { name: 'Delivery and payment' })).toHaveCount(0);
    await expect(page.getByRole('contentinfo').getByText('We review every design')).toHaveCount(0);
  });

  test('Categories and Help menus open from the header', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop navigation');
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' });
    const categories = nav.getByRole('button', { name: 'Categories' });
    await categories.focus();
    await page.keyboard.press('Enter');
    await expect(nav.getByRole('link', { name: /^Umbrellas/ }).first()).toBeVisible();
    await nav.getByRole('link', { name: /^Umbrellas/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Umbrellas & Rainwear' })).toBeVisible();

    await page.goto('/');
    const help = nav.getByRole('button', { name: 'Help' });
    await help.focus();
    await page.keyboard.press('Enter');
    await nav.getByRole('link', { name: 'Shipping & delivery' }).click();
    await expect(page).toHaveURL(/\/shipping$/);
  });

  for (const width of [1440, 1280, 820, 390, 360]) {
    test(`${width} px: no sideways scroll, no broken images, no console errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.setViewportSize({ width, height: width < 500 ? 800 : 900 });
      await page.goto('/', { waitUntil: 'networkidle' });

      expect(await brokenImages(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      expect(errors).toEqual([]);

      const banner = page.getByRole('banner');
      await expect(banner.getByRole('link', { name: 'Aaraprint home' })).toBeVisible();
      await expect(banner.getByRole('link', { name: /^Cart/ })).toBeVisible();
      if (width >= 1024) {
        await expect(banner.getByRole('button', { name: 'Products' })).toBeVisible();
        await expect(banner.getByRole('combobox', { name: 'Search products' })).toBeVisible();
      } else {
        const menu = banner.getByRole('button', { name: 'Open menu' });
        await expect(menu).toBeVisible();
        const box = (await menu.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
    });
  }
});
