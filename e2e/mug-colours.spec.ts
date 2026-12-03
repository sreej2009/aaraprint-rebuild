import type { Locator, Page } from '@playwright/test';
import { confirmEntry, expect, openTool, test } from './fixtures';

/**
 * Classic Photo Mug colours on the product page, in the production build: one control per part
 * (the handle is the catalogue Handle Colour, which sets the SKU and price; body and inside & rim
 * are Studio part colours), every choice marked and named at once, the product photo left as it
 * is (it can't be recoloured honestly), and the same colours carried into the Studio, its 3D
 * Preview and through a reload. Widths are set per test, so this runs in the desktop project.
 */

const SLUG = 'mug-classic-photo';
const WIDTHS = [1440, 1280, 820, 390, 360] as const;

let errors: string[] = [];
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'widths are set here');
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    // Headless Chrome's software WebGL logs GPU stall notes; they are not app errors.
    if (m.type() === 'error' && !/GL Driver Message|GPU stall/i.test(m.text())) errors.push(m.text());
  });
});
test.afterEach(() => {
  expect(errors, 'console errors').toEqual([]);
});

const choices = (page: Page) => page.getByRole('region', { name: 'Your choices' });
const partColours = (scope: Page | Locator) => scope.getByRole('group', { name: 'Product colours' });
const preset = (scope: Locator, part: string, name: string) => scope.getByRole('list', { name: `${part} presets` }).getByRole('button', { name, exact: true });
const names = (scope: Locator) => scope.getByTestId('colour-value-name');
const mainPhoto = (page: Page) => page.locator('main img').first();
const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

async function chooseOnPage(page: Page) {
  const region = choices(page);
  await region.getByRole('radio', { name: 'Horizontal' }).click();
  await region.getByRole('radio', { name: /^Black/ }).click();
  const parts = partColours(region);
  await preset(parts, 'Mug body', 'Navy').click();
  await preset(parts, 'Inside & rim', 'Teal').click();
}

async function expectPageChoices(page: Page) {
  const region = choices(page);
  await expect(region.getByRole('radio', { name: /^Black/ })).toHaveAttribute('aria-checked', 'true');
  await expect(region.getByRole('radiogroup', { name: 'Handle Colour: Black' })).toBeVisible();
  const parts = partColours(region);
  await expect(names(parts)).toHaveText(['Navy', 'Teal']);
  await expect(preset(parts, 'Mug body', 'Navy')).toHaveAttribute('aria-pressed', 'true');
  await expect(preset(parts, 'Inside & rim', 'Teal')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-price-summary]')).toContainText('SKU MUG-CLASSIC-PHOTO-HANDLE-BLACK');
  await expect(page.locator('[data-price-summary]')).toContainText('₹369');
}

test('one control per part; choices carry into the Studio, its 3D Preview and through reloads', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/products/${SLUG}`);
  const region = choices(page);
  await expect(region.getByRole('radiogroup', { name: /Handle/ })).toHaveCount(1);
  await expect(region.getByRole('list', { name: 'Handle presets' })).toHaveCount(0);
  await expect(partColours(region)).toContainText('The product photo doesn’t change with these colours.');
  await expect(partColours(region)).toContainText('In the Design Studio they’re shown on the mug, in 2D and in the 3D preview.');
  await expect(partColours(region)).toContainText('Handle: chosen with Handle Colour above.');
  const photo = await mainPhoto(page).getAttribute('src');

  // The choice is marked and named at once; the photo is not faked into a new colour.
  await chooseOnPage(page);
  await expectPageChoices(page);
  expect(await mainPhoto(page).getAttribute('src')).toBe(photo);

  // Start designing: the Studio receives the same choices.
  const start = page.getByRole('link', { name: /Start designing/ }).first();
  await start.scrollIntoViewIfNeeded();
  await start.click();
  if (await page.getByRole('dialog').isVisible().catch(() => false)) await confirmEntry(page);
  await page.waitForURL(/\/products\/mug-classic-photo\/design/);
  await expect(page.getByText(/Black · ₹369/).first()).toBeVisible();
  await openTool(page, 'Product options');
  const studioParts = partColours(page);
  await expect(names(studioParts)).toHaveText(['Navy', 'Black', 'Teal']);
  await expect(studioParts.getByRole('list', { name: 'Handle presets' })).toHaveCount(0);
  await expect(studioParts.getByRole('radiogroup', { name: 'Handle: Black' })).toBeVisible();

  // 3D Preview: the same colours on the model.
  await page.getByTestId('preview-button').click();
  const dialog = page.getByRole('dialog', { name: 'Preview' });
  await dialog.getByRole('radiogroup', { name: '2D or 3D preview' }).getByRole('radio', { name: '3D' }).click();
  const mug = dialog.getByTestId('mug-3d-preview');
  await expect(mug).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await expect(mug).toHaveAttribute('data-body', '#172554');
  await expect(mug).toHaveAttribute('data-handle', '#171717');
  await expect(mug).toHaveAttribute('data-interior', '#0d9488');
  await page.keyboard.press('Escape');

  // Reload the Studio: the saved configuration comes back.
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
  await page.reload();
  await openTool(page, 'Product options');
  await expect(names(partColours(page))).toHaveText(['Navy', 'Black', 'Teal']);
  await expect(partColours(page).getByRole('radiogroup', { name: 'Handle: Black' })).toBeVisible();

  // Back on the product page (and after reloading it): the same saved choices.
  await page.goto(`/products/${SLUG}`);
  await expectPageChoices(page);
  await page.reload();
  await expectPageChoices(page);
});

for (const width of WIDTHS) {
  test(`${width} px: one handle control, choices marked and named, no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 800 : 900 });
    await page.goto(`/products/${SLUG}`);
    await expect(choices(page).getByRole('list', { name: 'Handle presets' })).toHaveCount(0);
    await chooseOnPage(page);
    await expectPageChoices(page);
    await noSidewaysScroll(page, `${width} product page`);
  });
}
