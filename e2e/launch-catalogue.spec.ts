import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';

/**
 * Launch catalogue availability (Phase 4), in the production build: 158 products available,
 * 375 Coming Soon — every product still listed, searchable and reachable at its URL, Coming Soon
 * clearly marked with no way to start a design or an order. Widths are set per test, so this runs
 * in the desktop project only.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const slugs = (JSON.parse(readFileSync('public/api/v1/catalogue/products.json', 'utf8')) as { slug: string }[]).map((p) => p.slug);

let errors: string[] = [];
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'widths are set here');
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
});
test.afterEach(() => {
  expect(errors, 'console errors').toEqual([]);
});

const showing = (page: Page) => page.getByText(/^Showing \d+–\d+ of [\d,]+ products?$/);
const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

test('every product URL still works (all 533)', async ({ request }) => {
  test.setTimeout(180_000);
  expect(slugs).toHaveLength(533);
  const failed: string[] = [];
  for (let i = 0; i < slugs.length; i += 25) {
    const batch = slugs.slice(i, i + 25);
    const statuses = await Promise.all(batch.map((slug) => request.get(`/products/${slug}`).then((r) => r.status())));
    statuses.forEach((status, n) => status !== 200 && failed.push(`${batch[n]} ${status}`));
  }
  expect(failed).toEqual([]);
});

test('View All lists every product; Availability filters to 158 Available or 375 Coming Soon', async ({ page }) => {
  await page.goto('/categories/view-all');
  await expect(showing(page)).toHaveText('Showing 1–24 of 533 products');
  const filters = page.getByRole('complementary', { name: 'Filters' });
  await expect(filters.getByRole('radio', { name: /^All/ })).toBeChecked();
  await filters.getByRole('radio', { name: /^Available/ }).click();
  await expect(page).toHaveURL(/availability=available/);
  await expect(showing(page)).toHaveText('Showing 1–24 of 158 products');
  await expect(page.getByTestId('coming-soon-badge')).toHaveCount(0);
  await filters.getByRole('radio', { name: /^Coming Soon/ }).click();
  await expect(showing(page)).toHaveText('Showing 1–24 of 375 products');
  await expect(page.getByTestId('coming-soon-badge')).toHaveCount(24);
  await page.getByRole('button', { name: 'Remove filter: Coming Soon' }).click();
  await expect(showing(page)).toHaveText('Showing 1–24 of 533 products');
});

test('categories keep all their products; Coming Soon ones are marked, never hidden', async ({ page }) => {
  await page.goto('/categories/drinkware');
  await expect(showing(page)).toHaveText(/of 48 products$/);
  await expect(page.getByTestId('coming-soon-badge').first()).toBeVisible();
  await page.goto('/categories/mugs-albums-gifts?type=mugs');
  await expect(showing(page)).toHaveText(/of 9 products$/);
  await expect(page.getByTestId('coming-soon-badge')).toHaveCount(1); // the duplicate magic mug
});

test('search still finds Coming Soon products and marks them', async ({ page }) => {
  await page.goto('/search?q=umbrella');
  await expect(showing(page)).toBeVisible();
  await expect(page.getByTestId('coming-soon-badge').first()).toBeVisible();
  await page.goto('/search?q=visiting%20card');
  await expect(page.locator('article').first()).toBeVisible();
});

test('a Coming Soon product page can be browsed but cannot start a design or an order; a launch product is unchanged', async ({ page }) => {
  await page.goto('/products/umbrella-golf');
  const panel = page.getByTestId('coming-soon-panel');
  await expect(panel).toContainText('Coming soon — this product can’t be designed or ordered yet.');
  await expect(page.getByRole('link', { name: /Start designing/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Upload your file/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Add to cart/ })).toHaveCount(0);
  await expect(page.locator('a[href*="/design"]')).toHaveCount(0);
  const axe = await new AxeBuilder({ page }).include('main').withTags(TAGS).analyze();
  expect(axe.violations.map((v) => `coming soon ${v.id}`)).toEqual([]);
  await panel.getByRole('link', { name: 'Browse products available now' }).click();
  await expect(page).toHaveURL(/\/categories\/view-all\?availability=available/);
  await expect(showing(page)).toHaveText('Showing 1–24 of 158 products');

  await page.goto('/products/business-card-classic');
  await expect(page.getByTestId('coming-soon-panel')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Start designing/ }).first()).toBeVisible();
});

test('the homepage bestsellers are all products available now', async ({ page }) => {
  await page.goto('/');
  const section = page.locator('section[aria-labelledby="bestsellers-heading"]');
  await expect(section.locator('article').first()).toBeVisible();
  await expect(section.getByTestId('coming-soon-badge')).toHaveCount(0);
});

for (const width of [1440, 1280, 820, 390, 360]) {
  test(`${width} px: availability filter, Coming Soon page and launch page fit without sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 800 : 900 });
    await page.goto('/categories/view-all');
    if (width < 1024) {
      await page.getByRole('button', { name: /Filters/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Filters' });
      await sheet.getByRole('radio', { name: /^Coming Soon/ }).click();
      await sheet.getByRole('button', { name: /^Show [0-9,]+ products?$/ }).click();
    } else {
      await page.getByRole('complementary', { name: 'Filters' }).getByRole('radio', { name: /^Coming Soon/ }).click();
    }
    await expect(showing(page)).toHaveText('Showing 1–24 of 375 products');
    await expect(page.getByTestId('coming-soon-badge').first()).toBeVisible();
    await noSidewaysScroll(page, `${width} listing`);
    await page.goto('/products/umbrella-golf');
    await expect(page.getByTestId('coming-soon-panel')).toBeVisible();
    await noSidewaysScroll(page, `${width} coming soon page`);
    await page.goto('/products/business-card-classic');
    await expect(page.getByRole('link', { name: /Start designing/ }).first()).toBeVisible();
    await noSidewaysScroll(page, `${width} launch page`);
  });
}
