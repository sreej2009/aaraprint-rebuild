import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { confirmEntry, expect, openTool, settleAnimations, test } from './fixtures';

/**
 * The fresh 11oz mug 3D preview (Phase 4 M7) in the production build: 2D stays the default, 3D
 * loads only when chosen, shows the design's own Front and Back artwork and product colours on the
 * reference mug, falls back to 2D without WebGL, and never stands between the customer and
 * Review, approval or the cart. The WebGL drawing is checked by its pixels (a screenshot of the
 * 3D canvas read back in the page). Widths are set per test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const SLUG = 'gift-mug-personalised';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const WIDTHS = [
  { name: 'desktop 1440', width: 1440, height: 900 },
  { name: 'desktop 1280', width: 1280, height: 800 },
  { name: 'tablet 820', width: 820, height: 1180 },
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'phone 360', width: 360, height: 780 },
] as const;

let errors: string[] = [];
let threeRequests: string[] = [];
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'widths are set here');
  errors = [];
  threeRequests = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    // Headless Chrome's software WebGL logs GPU stall notes; they are not app errors.
    if (m.type() === 'error' && !/GL Driver Message|GPU stall/i.test(m.text())) errors.push(m.text());
  });
  page.on('request', (r) => {
    const url = new URL(r.url()).pathname;
    if (/mug-3d-preview|standard-11oz-mug.*\.glb/.test(url)) threeRequests.push(url);
  });
});
test.afterEach(() => {
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ helpers

const preview = (page: Page) => page.getByRole('dialog', { name: /^(Preview|Review your design)$/ });
const dimension = (scope: Locator) => scope.getByRole('radiogroup', { name: '2D or 3D preview' });
const mug3d = (scope: Locator) => scope.getByTestId('mug-3d-preview');
const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

async function studioReady(page: Page) {
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
}

async function startDesigning(page: Page) {
  await page.goto(`/products/${SLUG}`);
  const link = page.getByRole('link', { name: /Start designing/ }).first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  // The "Design it" entry step, when the product asks one.
  const entry = page.getByRole('dialog');
  if (await entry.isVisible().catch(() => false)) await confirmEntry(page);
  await studioReady(page);
}

async function addHeading(page: Page, text: string) {
  await openTool(page, 'Text');
  const sheet = page.getByRole('dialog', { name: 'Text' });
  await ((await sheet.count()) > 0 ? sheet : page).getByRole('button', { name: 'Add heading' }).click();
  await page.keyboard.type(text);
  const editSheet = page.getByRole('dialog', { name: 'Edit text' });
  if (await editSheet.isVisible()) await editSheet.getByRole('button', { name: 'Done' }).click();
  else await page.keyboard.press('Control+Enter');
  await saved(page);
}

async function saved(page: Page) {
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
}

async function setBackground(page: Page, name: string) {
  await openTool(page, 'Background');
  await page.getByRole('complementary', { name: 'Background' }).getByRole('button', { name }).click();
  await saved(page);
}

async function editSide(page: Page, name: 'Front' | 'Back') {
  await page.getByRole('radiogroup', { name: 'Side' }).getByRole('radio', { name: new RegExp(`^${name}`) }).click();
}

async function openPreview(page: Page) {
  await page.getByTestId('preview-button').click();
  await expect(preview(page)).toBeVisible();
}

async function choose3d(scope: Locator) {
  await dimension(scope).getByRole('radio', { name: '3D' }).click();
  await expect(mug3d(scope)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
}

/** The 3D canvas as drawn: RGB at points given as fractions of its width and height. */
async function pixels3d(page: Page, scope: Locator, points: readonly (readonly [number, number])[]): Promise<number[][]> {
  const canvas = scope.getByTestId('mug-3d-canvas').locator('canvas');
  const png = (await canvas.screenshot()).toString('base64');
  return page.evaluate(
    async ([data, at]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return at.map(([fx, fy]) => [...ctx.getImageData(Math.round(fx * (img.width - 1)), Math.round(fy * (img.height - 1)), 1, 1).data.slice(0, 3)]);
    },
    [png, points] as const,
  );
}

/** Waits for the 3D view to settle (eased moves) and for both panels' artwork to be drawn. */
async function artworkDrawn(scope: Locator, sides: string) {
  await expect(mug3d(scope)).toHaveAttribute('data-artwork', sides, { timeout: 15_000 });
}

/** The front of the mug body, below the heading: on the artwork panel, never the handle. */
const PANEL = [0.5, 0.6] as const;
const isIndigo = (p: number[]) => p[2]! > p[0]! + 25 && p[2]! > p[1]! + 25;
const isRed = (p: number[]) => p[0]! > p[1]! + 60 && p[0]! > p[2]! + 60;

async function settle3d(page: Page) {
  // Eased side turns finish within a second; then the drawing stops (render on demand).
  await page.waitForTimeout(900);
}

// ------------------------------------------------------------------ the whole journey

test('1–16 · a mug design in 2D and 3D, through reload, Review, approval and the cart', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1 · The product page, nothing 3D loaded.
  await page.goto(`/products/${SLUG}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Personalised Mugs');
  expect(threeRequests).toEqual([]);

  // 2–4 · The Studio opens on the mug photo, as before; add artwork to both sides.
  await startDesigning(page);
  await expect(page.getByRole('region', { name: /^Design canvas: / })).toHaveAttribute('data-view', 'product');
  await addHeading(page, 'Front side');
  await setBackground(page, 'Deep indigo');
  await editSide(page, 'Back');
  await addHeading(page, 'Back side');
  await setBackground(page, 'Red');
  await editSide(page, 'Front');
  expect(threeRequests, 'no 3D before it is chosen').toEqual([]);

  // 2 · Preview starts on 2D: the photo view, as before.
  await openPreview(page);
  const dialog = preview(page);
  await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  expect(threeRequests).toEqual([]);

  // 5 · 3D: the model loads now, with the front artwork on the front panel.
  await choose3d(dialog);
  expect(threeRequests.some((u) => u.includes('mug-3d-preview'))).toBe(true);
  expect(threeRequests.some((u) => u.endsWith('.glb'))).toBe(true);
  await artworkDrawn(dialog, 'back front');
  await expect(mug3d(dialog)).toHaveAttribute('data-side', 'front');
  await settle3d(page);
  const [front] = await pixels3d(page, dialog, [PANEL]);
  expect(isIndigo(front!), `front panel ${front}`).toBe(true);

  // 6–7 · Back: the view turns to the back panel and its artwork.
  await dialog.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Back/ }).click();
  await expect(mug3d(dialog)).toHaveAttribute('data-side', 'back');
  await settle3d(page);
  const [back] = await pixels3d(page, dialog, [PANEL]);
  expect(isRed(back!), `back panel ${back}`).toBe(true);

  // 8–9 · 3D → 2D → 3D: the 2D preview is as it was, on the side chosen.
  await dimension(dialog).getByRole('radio', { name: '2D' }).click();
  await expect(mug3d(dialog)).toHaveCount(0);
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  await expect(dialog.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Back/ })).toHaveAttribute('aria-checked', 'true');
  await choose3d(dialog);
  await expect(mug3d(dialog)).toHaveAttribute('data-side', 'back');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // 10–11 · A supported mug colour (Studio part colour: Mug body) reaches the model; artwork stays.
  await openTool(page, 'Product options');
  await page.getByRole('list', { name: 'Mug body presets' }).getByRole('button', { name: 'Navy' }).click();
  await page.getByRole('list', { name: 'Inside & rim presets' }).getByRole('button', { name: 'Teal' }).click();
  // The handle is the catalogue Handle Colour's (its own SKU): one control, on the product page.
  await expect(page.getByRole('list', { name: 'Handle presets' })).toHaveCount(0);
  await saved(page);
  await openPreview(page);
  await choose3d(preview(page));
  await expect(mug3d(preview(page))).toHaveAttribute('data-body', '#172554');
  await expect(mug3d(preview(page))).toHaveAttribute('data-interior', '#0d9488');
  await expect(mug3d(preview(page))).toHaveAttribute('data-handle', '#f7f7f5');
  await artworkDrawn(preview(page), 'back front');
  await settle3d(page);
  // Above the artwork panel the body is navy; the panel itself is still the indigo artwork.
  const [panelAfter, bodyAbove] = await pixels3d(page, preview(page), [PANEL, [0.5, 0.3]]);
  expect(isIndigo(panelAfter!), `panel after colour ${panelAfter}`).toBe(true);
  expect(bodyAbove![2]! > bodyAbove![0]! + 20 && bodyAbove![0]! < 90, `navy body ${bodyAbove}`).toBe(true);
  await page.keyboard.press('Escape');

  // 12–13 · Reload: the saved design and its colours come back, in 2D and in 3D.
  await page.reload();
  await studioReady(page);
  await openPreview(page);
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await choose3d(preview(page));
  await expect(mug3d(preview(page))).toHaveAttribute('data-body', '#172554');
  await artworkDrawn(preview(page), 'back front');
  await settle3d(page);
  const [reloaded] = await pixels3d(page, preview(page), [PANEL]);
  expect(isIndigo(reloaded!), `front after reload ${reloaded}`).toBe(true);
  await page.keyboard.press('Escape');

  // 14–15 · Review: 3D is there too; approving from 3D works and pictures the 2D preview.
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Review your design' });
  await expect(review).toBeVisible();
  await choose3d(review);
  await artworkDrawn(review, 'back front');
  await review.getByRole('button', { name: 'Approve and continue' }).click();
  await expect(review.getByTestId('review-handoff')).toBeVisible({ timeout: 15_000 });
  await review.getByRole('button', { name: 'Continue as guest' }).click();
  await page.waitForURL(new RegExp(`/products/${SLUG}\\?designId=`));
  const attached = page.getByTestId('attached-design');
  await expect(attached).toHaveAttribute('data-status', 'approved', { timeout: 10_000 });
  await expect(attached.getByTestId('attached-thumbnail').locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/);

  // 16 · The cart, as before.
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-confirmation')).toContainText('Added to cart.');
  await page.getByRole('link', { name: 'View cart' }).click();
  await expect(page.getByTestId('cart-line')).toHaveCount(1);
});

// ------------------------------------------------------------------ fallback

test('17 · without WebGL: 3D says so, stays on 2D, and Review still approves', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error -- a browser without WebGL: every WebGL context request fails
    HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
      if (/webgl/i.test(type)) return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    };
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await startDesigning(page);
  await addHeading(page, 'No WebGL here');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Review your design' });
  await expect(review).toBeVisible();
  await dimension(review).getByRole('radio', { name: '3D' }).click();
  await expect(review.getByRole('status').filter({ hasText: 'isn’t available on this device' })).toBeVisible();
  await expect(dimension(review).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(mug3d(review)).toHaveCount(0);
  expect(threeRequests, 'nothing 3D loaded').toEqual([]);
  await review.getByRole('button', { name: 'Approve and continue' }).click();
  await expect(review.getByTestId('review-handoff')).toBeVisible({ timeout: 15_000 });
});

// ------------------------------------------------------------------ widths

for (const size of WIDTHS) {
  test(`18 · ${size.name}: 3D fits, nothing scrolls sideways, controls are reachable`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    await startDesigning(page);
    await addHeading(page, 'Fits');
    await noSidewaysScroll(page, `studio ${size.name}`);
    await openPreview(page);
    const dialog = preview(page);
    await choose3d(dialog);
    // Both sides are drawn (the back is blank: a clear texture over the mug colour).
    await artworkDrawn(dialog, 'back front');
    await noSidewaysScroll(page, `3D ${size.name}`);
    const controls = dialog.getByTestId('mug-3d-controls');
    await expect(controls.getByRole('button', { name: 'Turn right' })).toBeInViewport();
    await expect(dimension(dialog)).toBeInViewport();
    // Touch drags turn the mug, not the page.
    expect(await dialog.getByTestId('mug-3d-canvas').locator('canvas').evaluate((c) => getComputedStyle(c).touchAction)).toBe('none');
    const box = (await dialog.getByTestId('mug-3d-canvas').boundingBox())!;
    expect(box.width).toBeGreaterThan(200);
    expect(box.height).toBeGreaterThan(200);
    await settleAnimations(page);
    const axe = await new AxeBuilder({ page }).include('[data-testid="studio-preview"]').withTags(TAGS).analyze();
    expect(axe.violations.map((v) => `${size.name} ${v.id}`)).toEqual([]);
  });
}

// ------------------------------------------------------------------ keyboard and motion

test('19 · keyboard: 2D | 3D, the 3D view and its buttons are reachable, nothing traps focus', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDesigning(page);
  await addHeading(page, 'Keys');
  await setBackground(page, 'Deep indigo');
  await openPreview(page);
  const dialog = preview(page);
  const toggle = dimension(dialog);
  await toggle.getByRole('radio', { name: '2D' }).focus();
  // Arrow keys move between the choices; Space picks one (as the other segmented controls do).
  await page.keyboard.press('ArrowRight');
  await expect(toggle.getByRole('radio', { name: '3D' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(toggle.getByRole('radio', { name: '3D' })).toHaveAttribute('aria-checked', 'true');
  await expect(mug3d(dialog)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await artworkDrawn(dialog, 'back front');

  // The 3D view takes focus and turns with the arrow keys.
  const view = dialog.getByRole('application', { name: /Front artwork on a 3D reference mug/ });
  await view.focus();
  await settle3d(page);
  const [before] = await pixels3d(page, dialog, [PANEL]);
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
  await settle3d(page);
  const [turned] = await pixels3d(page, dialog, [PANEL]);
  expect(turned, 'the mug turned').not.toEqual(before);
  await page.keyboard.press('Home');
  await settle3d(page);
  expect(isIndigo((await pixels3d(page, dialog, [PANEL]))[0]!), 'reset faces the front again').toBe(true);

  // Tab moves on to the buttons and out again: no trap.
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Turn left' })).toBeFocused();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Tab');
  await expect(view).not.toBeFocused();
  await expect(dialog.getByTestId('mug-3d-controls').getByRole('button')).toHaveCount(5);
  // Escape closes a button tooltip that is showing first (as everywhere in the app), then the dialog.
  await page.keyboard.press('Escape');
  if (await dialog.isVisible()) await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('preview-button')).toBeFocused();
});

test('20 · reduced motion: side turns and steps jump, with no easing', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await startDesigning(page);
  await addHeading(page, 'Still');
  await setBackground(page, 'Deep indigo');
  await editSide(page, 'Back');
  await setBackground(page, 'Red');
  await editSide(page, 'Front');
  await openPreview(page);
  const dialog = preview(page);
  await choose3d(dialog);
  await expect(mug3d(dialog)).toHaveAttribute('data-motion', 'reduced');
  await artworkDrawn(dialog, 'back front');
  await page.waitForTimeout(300);
  await dialog.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Back/ }).click();
  // No easing: the back panel faces the viewer straight away and the picture doesn't change after.
  await page.waitForTimeout(150);
  const [now] = await pixels3d(page, dialog, [PANEL]);
  expect(isRed(now!), `back at once ${now}`).toBe(true);
  await page.waitForTimeout(700);
  const [later] = await pixels3d(page, dialog, [PANEL]);
  expect(later).toEqual(now);
});
