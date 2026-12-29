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
    // A lazy image the quick scroll passed before it started loading would never load and look
    // broken on a busy machine, so ask for every image now.
    for (const img of document.images) img.loading = 'eager';
    // Wait for every image still loading to finish or fail (at most 10 s).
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
    await expect(page.getByRole('heading', { level: 1, name: /^Your ideas\.\s*Beautifully printed\.$/ })).toBeVisible();
    const sections = [
      'Something for every idea.',
      'Picked to personalise.',
      'Careful from the first proof to the last box.',
      'Design it in your browser.',
      'Turn it around before it’s printed.',
      'Four steps from idea to print.',
      'Made for the way you work and celebrate.',
      'Ready to create something yours?',
    ];
    const headings = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents();
    expect(headings.map((h) => h.replace(/\s+/g, ' ').trim())).toEqual(sections);

    const main = page.getByRole('main');
    await expect(main.locator('#categories li')).toHaveCount(9);
    await expect(main.locator('section[aria-labelledby="bestsellers-heading"] article')).toHaveCount(4);
    await expect(main.locator('#inspiration li')).toHaveCount(5);

    await main.getByRole('link', { name: 'Start Customising' }).first().click();
    await expect(page).toHaveURL(/\/products\/business-card-standard$/);
    await page.goBack();
    await main.getByRole('link', { name: 'Explore Products' }).first().click();
    await expect(page).toHaveURL(/\/categories\/view-all$/);
  });

  test('promises only what the site supports', async ({ page }) => {
    await page.goto('/');
    const text = (await page.locator('body').innerText()).toLowerCase();
    // No payment option, rating, testimonial or certification the business doesn't have.
    expect(text).not.toMatch(/\b(pay on delivery|cash on delivery|cod|reviews|ratings?|stars?|testimonials?|certified|iso|happy customers|guaranteed?)\b/);
    await expect(page.getByRole('main').getByText('We call you to confirm the order and arrange payment', { exact: false })).toBeVisible();
  });

  test('the hero shows its still picture first, and only that with reduce motion', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const visual = page.getByTestId('hero-visual');
    const still = visual.getByRole('img');
    await expect(still).toHaveAttribute('fetchpriority', 'high');
    expect(await still.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.waitForTimeout(isMobile ? 500 : 3000);
    await expect(visual).toHaveAttribute('data-scene', 'still');
    await expect(visual.locator('canvas')).toHaveCount(0);
  });

  test('the hero draws its 3D scene on wide screens', async ({ page, isMobile }) => {
    test.skip(isMobile, 'phones show the still picture only');
    await page.goto('/');
    const visual = page.getByTestId('hero-visual');
    await expect(visual).toHaveAttribute('data-scene', '3d', { timeout: 20_000 });
    await expect(visual.locator('canvas')).toHaveCount(1);
  });

  test('the 3D showcase uses the Studio preview, with catalogue names, prices and Coming soon', async ({ page, isMobile }) => {
    await page.goto('/');
    const section = page.locator('#studio-3d');
    const tabs = section.getByRole('tablist', { name: 'Products with a 3D preview' });
    await expect(tabs.getByRole('tab')).toHaveText(['Business cards', 'Mugs', 'Labels', 'Bottles']);
    await expect(section.getByText('Standard Visiting Cards')).toBeVisible();

    await tabs.getByRole('tab', { name: 'Business cards' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.getByRole('tab', { name: 'Mugs' })).toBeFocused();
    await expect(tabs.getByRole('tab', { name: 'Mugs' })).toHaveAttribute('aria-selected', 'true');

    await tabs.getByRole('tab', { name: 'Bottles' }).click();
    await expect(section.getByText('Coming soon', { exact: true })).toBeVisible();
    await expect(section.getByRole('link', { name: 'See the product' })).toHaveAttribute('href', /\/products\/drinkware-bottle-aluminium$/);

    const stage = page.getByTestId('showcase-stage');
    await stage.scrollIntoViewIfNeeded();
    if (isMobile) await section.getByRole('button', { name: 'View in 3D' }).click();
    await expect(stage).toHaveAttribute('data-live', 'true');
    await expect(stage.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
    await expect(stage.getByRole('button', { name: 'Turn left' })).toBeVisible();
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

  test('the category band under the hero names every category and can be paused', async ({ page }) => {
    await page.goto('/');
    const band = page.getByTestId('category-marquee');
    for (const name of ['Visiting Cards', 'Pens', 'Umbrellas & Rainwear']) await expect(band.getByText(name, { exact: true }).first()).toBeAttached();
    const pause = band.getByRole('button', { name: 'Pause the category band' });
    await expect(pause).toHaveAttribute('aria-pressed', 'false');
    await pause.click();
    await expect(band.getByRole('button', { name: 'Play the category band' })).toHaveAttribute('aria-pressed', 'true');
    await expect(band).toHaveClass(/is-paused/);
  });

  test('featured products open product pages at their catalogue prices', async ({ page }) => {
    await page.goto('/');
    const featured = page.locator('section[aria-labelledby="bestsellers-heading"]');
    await expect(featured.getByText(/from ₹/).first()).toBeVisible();
    await featured.getByRole('link', { name: 'Letterheads' }).click();
    await expect(page).toHaveURL(/\/products\/stationery-letterheads-standard$/);
  });

  test('inner pages keep the shared header and footer', async ({ page }) => {
    await page.goto('/about');
    await expect(page.getByRole('complementary', { name: 'Delivery and support' })).toBeVisible();
    await expect(page.getByRole('contentinfo').getByText('We review every design')).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('complementary', { name: 'Delivery and support' })).toHaveCount(0);
    await expect(page.getByRole('contentinfo').getByText('We review every design')).toHaveCount(0);
  });

  test('Categories and Help menus open from the header', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop navigation');
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' });
    const categories = nav.getByRole('button', { name: 'Categories menu' });
    await categories.focus();
    await page.keyboard.press('Enter');
    await expect(nav.getByRole('link', { name: /^Umbrellas/ }).first()).toBeVisible();
    await nav.getByRole('link', { name: /^Umbrellas/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Umbrellas & Rainwear' })).toBeVisible();

    await page.goto('/');
    const help = nav.getByRole('button', { name: 'Help menu' });
    await help.focus();
    await page.keyboard.press('Enter');
    await nav.getByRole('link', { name: 'Shipping & delivery' }).click();
    await expect(page).toHaveURL(/\/shipping$/);
  });

  for (const width of [1920, 1440, 1280, 820, 768, 390, 360]) {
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
        await expect(banner.getByRole('link', { name: 'Products', exact: true })).toBeVisible();
        await expect(banner.getByRole('combobox', { name: 'Search products' })).toBeVisible();
      } else {
        const menu = banner.getByRole('button', { name: 'Open menu' });
        await expect(menu).toBeVisible();
        const box = (await menu.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }

      // Phones get the bottom menu, as in an app; wider screens don't.
      const quick = page.getByRole('navigation', { name: 'Quick menu' });
      if (width < 768) {
        await expect(quick).toBeVisible();
        await expect(quick.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
        for (const name of ['Categories', 'Search', /^Cart/, 'Account']) {
          const box = (await quick.getByRole('link', { name }).boundingBox())!;
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        }
      } else {
        await expect(quick).toBeHidden();
      }
    });
  }
});
