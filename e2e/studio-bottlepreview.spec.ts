import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { expect, openComingSoonStudio, openTool, settleAnimations, test } from './fixtures';

/**
 * The fresh reference aluminium bottles' 3D preview (Drinkware V1: 500 ml and 1 L, screw cap) in
 * the production build. The bottle is Coming Soon: its product page has no Start designing and
 * loads nothing 3D; its Studio opens at its URL (as the other Coming Soon Studio tests do). 2D stays
 * the default; 3D loads only when chosen — the model of the design's own Capacity, never the other
 * size's — and shows the design's Front and Back artwork, body and cap colours on it; a lid or
 * capacity no model is stays 2D and says so; no WebGL or a model that fails to load falls back to
 * 2D. The mug's 3D keeps working on the shared architecture.
 * WebGL drawing is checked by its pixels. Widths are set per test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const SLUG = 'drinkware-bottle-aluminium';
const NOT_MODELLED = 'The 3D preview shows the 500ml Screw Cap or 1L Screw Cap bottle only, so you’re seeing the 2D preview. Your choices are unchanged.';
const SIZES = [
  { capacity: '500ml', model: 'aluminium-bottle-500ml', words: '500 ml', other: /aluminium-bottle-1l.*\.glb$/ },
  { capacity: '1L', model: 'aluminium-bottle-1l', words: '1 L', other: /aluminium-bottle-500ml.*\.glb$/ },
] as const;
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const WIDTHS = [
  { name: 'desktop 1440', width: 1440, height: 900 },
  { name: 'desktop 1280', width: 1280, height: 800 },
  { name: 'tablet 820', width: 820, height: 1180 },
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'phone 360', width: 360, height: 780 },
] as const;

/** The catalogue's own data for the bottle (what the variant resolver reads; nothing hard-coded). */
const catalogue = JSON.parse(readFileSync(`public/api/v1/catalogue/products/${SLUG}.json`, 'utf8')) as {
  optionGroups: { id: string; name: string; values: { id: string; label: string }[] }[];
  variants: { id: string; sku: string; priceCents: number; optionValueIds: string[] }[];
};
function variantOf(lid: string, capacity: string) {
  const ids = [
    catalogue.optionGroups.find((g) => g.name === 'Lid Type')!.values.find((v) => v.label === lid)!.id,
    catalogue.optionGroups.find((g) => g.name === 'Capacity')!.values.find((v) => v.label === capacity)!.id,
  ];
  const found = catalogue.variants.filter((v) => ids.every((id) => v.optionValueIds.includes(id)));
  expect(found, `one ${lid} ${capacity} variant`).toHaveLength(1);
  return found[0]!;
}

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
    // The 3D drawings, the shared three.js chunk (named after its first module) and the models.
    if (/scene-kit|use-artwork-canvases|bottle-3d-preview|mug-3d-preview|\.glb$/.test(url)) threeRequests.push(url);
  });
});

// ------------------------------------------------------------------ helpers

const preview = (page: Page) => page.getByRole('dialog', { name: /^(Preview|Review your design)$/ });
const dimension = (scope: Locator) => scope.getByRole('radiogroup', { name: '2D or 3D preview' });
const bottle3d = (scope: Locator) => scope.getByTestId('bottle-3d-preview');

const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

async function openStudio(page: Page, capacity: '500ml' | '1L' = '500ml') {
  if (capacity === '500ml') return openComingSoonStudio(page, SLUG);
  // Coming Soon: the product page offers no Start designing; the Studio opens at its URL, here with
  // the 1 L screw-cap variant (as "Start designing" would carry it).
  await openComingSoonStudio(page, SLUG);
  await page.goto(`/products/${SLUG}/design?variantId=${variantOf('Screw Cap', '1L').id}`);
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
}

async function saved(page: Page) {
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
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
  await expect(bottle3d(scope)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
}

async function artworkDrawn(scope: Locator, sides: string) {
  await expect(bottle3d(scope)).toHaveAttribute('data-artwork', sides, { timeout: 15_000 });
}

async function settle3d(page: Page) {
  // Eased turns finish within a second; then the drawing stops (render on demand).
  await page.waitForTimeout(900);
}

/** The 3D canvas as drawn: RGB at points given as fractions of its width and height. */
async function pixels3d(page: Page, scope: Locator, points: readonly (readonly [number, number])[]): Promise<number[][]> {
  const canvas = scope.getByTestId('bottle-3d-canvas').locator('canvas');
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

/** Points on the 3D canvas (fractions), front view at 1440: the artwork panel below the heading, the body above it, the cap. */
const PANEL = [0.47, 0.7] as const;
const BODY = [0.5, 0.42] as const;
const CAP = [0.5, 0.21] as const;
const isIndigo = (p: number[]) => p[2]! > p[0]! + 25 && p[2]! > p[1]! + 25;
const isRed = (p: number[]) => p[0]! > p[1]! + 60 && p[0]! > p[2]! + 60;
const isWhitish = (p: number[]) => Math.min(...p) > 190;
// The screw cap is black plastic with a clear coat: its ribs catch a little light.
const isDark = (p: number[]) => Math.max(...p) < 120;
const isTeal = (p: number[]) => p[1]! > p[0]! + 30 && p[2]! > p[0]! + 20;
/** Whether any point of a short vertical strip (fractions) matches: robust to each bottle's own proportions. */
async function stripMatches(page: Page, scope: Locator, x: number, y0: number, y1: number, match: (p: number[]) => boolean) {
  const points = Array.from({ length: 11 }, (_, i) => [x, y0 + ((y1 - y0) * i) / 10] as const);
  const found = await pixels3d(page, scope, points);
  return { ok: found.some(match), found };
}
const lidControl = (page: Page) => page.getByRole('complementary', { name: 'Product options' }).getByRole('radiogroup', { name: /^Lid Type/ });
const facts = (page: Page) => page.getByTestId('studio-product-facts');

async function openProductOptions(page: Page) {
  if ((await facts(page).count()) > 0) return; // drinkware opens on Product options (registry)
  await openTool(page, 'Product options');
  await expect(facts(page)).toBeVisible();
}

async function setPartColour(page: Page, label: string, hex: string) {
  const field = page.getByRole('textbox', { name: `${label}, hex code` });
  await field.fill(hex);
  await field.press('Enter');
  await saved(page);
}

// ------------------------------------------------------------------ the whole journey

test('1–14 · a bottle design in 2D and 3D: Front, Back, 3/4, colours, reload and the catalogue lid', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1 · Coming Soon: the product page has no Start designing and loads nothing 3D; the Studio opens at its URL.
  await openStudio(page);
  expect(threeRequests, 'nothing 3D on the product page or the Studio').toEqual([]);
  await expect(page.getByRole('region', { name: /^Design canvas: / })).toHaveAttribute('data-view', 'product');

  // Artwork on both sides.
  await addHeading(page, 'Front side');
  await setBackground(page, 'Deep indigo');
  await editSide(page, 'Back');
  await addHeading(page, 'Back side');
  await setBackground(page, 'Red');
  await editSide(page, 'Front');

  // 2 · Preview opens on 2D (the product photo); still nothing 3D.
  await openPreview(page);
  const dialog = preview(page);
  await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  expect(threeRequests).toEqual([]);

  // 3 · 3D: the bottle's own chunk and model load now (never the mug's), 500 ml with its screw cap.
  await choose3d(dialog);
  expect(threeRequests.some((u) => u.includes('bottle-3d-preview'))).toBe(true);
  expect(threeRequests.some((u) => /scene-kit|use-artwork-canvases/.test(u)), 'three.js, now').toBe(true);
  expect(threeRequests.some((u) => /aluminium-bottle-500ml.*\.glb$/.test(u))).toBe(true);
  expect(threeRequests.some((u) => /aluminium-bottle-1l.*\.glb$/.test(u)), 'never the 1 L model for 500 ml').toBe(false);
  expect(threeRequests.some((u) => /mug-3d-preview|standard-11oz-mug/.test(u)), 'no mug model').toBe(false);
  await expect(bottle3d(dialog)).toHaveAttribute('data-model', 'aluminium-bottle-500ml@1.0.0');
  await expect(bottle3d(dialog)).toHaveAttribute('data-lid', 'Screw Cap');
  await expect(bottle3d(dialog)).toHaveAttribute('data-capacity', '500ml');
  await expect(bottle3d(dialog)).toHaveAttribute('data-layout', 'separate-panels');
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('aria-label', /^Front side on the 3D bottle: /);
  await expect(dialog.getByText(/3D preview on a reference 500 ml aluminium bottle · Reference V1 — supplier dimensions\/template pending\./)).toBeVisible();

  // 6 · Front artwork on the front panel; the body (blank white) above it; the cap dark, no artwork on it.
  await artworkDrawn(dialog, 'back front');
  await expect(bottle3d(dialog)).toHaveAttribute('data-side', 'front');
  await settle3d(page);
  const [front, body, cap] = await pixels3d(page, dialog, [PANEL, BODY, CAP]);
  expect(isIndigo(front!), `front panel ${front}`).toBe(true);
  expect(isWhitish(body!), `white body above the panel ${body}`).toBe(true);
  expect(isDark(cap!), `black screw cap ${cap}`).toBe(true);

  // 7–8 · Back: the view turns to the back panel and its own artwork.
  const sides = dialog.getByRole('radiogroup', { name: 'Side to preview' });
  await sides.getByRole('radio', { name: /^Back/ }).click();
  await expect(bottle3d(dialog)).toHaveAttribute('data-side', 'back');
  await settle3d(page);
  const [back] = await pixels3d(page, dialog, [PANEL]);
  expect(isRed(back!), `back panel ${back}`).toBe(true);

  // 3/4 view: turned off the side; the seam between the panels comes into view.
  await dialog.getByRole('button', { name: '3/4 view' }).click();
  await settle3d(page);
  const [quarter] = await pixels3d(page, dialog, [PANEL]);
  expect(quarter, 'the 3/4 view turned the bottle').not.toEqual(back);
  await dialog.getByRole('button', { name: 'Reset 3D view' }).click();
  await settle3d(page);
  expect(isRed((await pixels3d(page, dialog, [PANEL]))[0]!), 'reset faces the back again').toBe(true);

  // 3D → 2D → 3D: the 2D preview is as it was, on the side chosen.
  await dimension(dialog).getByRole('radio', { name: '2D' }).click();
  await expect(bottle3d(dialog)).toHaveCount(0);
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  await expect(sides.getByRole('radio', { name: /^Back/ })).toHaveAttribute('aria-checked', 'true');
  await choose3d(dialog);
  await expect(bottle3d(dialog)).toHaveAttribute('data-side', 'back');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // 4–5 · Body and cap colours (the Studio's existing part colours) reach the model; artwork stays.
  await openProductOptions(page);
  await setPartColour(page, 'Bottle body colour', '#0F766E');
  await setPartColour(page, 'Cap / lid colour', '#DC2626');
  await openPreview(page);
  await choose3d(preview(page));
  await expect(bottle3d(preview(page))).toHaveAttribute('data-body', '#0f766e');
  await expect(bottle3d(preview(page))).toHaveAttribute('data-cap', '#dc2626');
  await artworkDrawn(preview(page), 'back front');
  await settle3d(page);
  const [panelAfter, bodyAfter, capAfter] = await pixels3d(page, preview(page), [PANEL, BODY, CAP]);
  expect(isIndigo(panelAfter!), `front panel after colours ${panelAfter}`).toBe(true);
  expect(isTeal(bodyAfter!), `teal body ${bodyAfter}`).toBe(true);
  expect(isRed(capAfter!), `red cap ${capAfter}`).toBe(true);
  await page.keyboard.press('Escape');

  // 9 · Reload: the saved design, colours and configuration come back, in 2D and in 3D.
  await page.reload();
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
  await openPreview(page);
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await choose3d(preview(page));
  await expect(bottle3d(preview(page))).toHaveAttribute('data-body', '#0f766e');
  await expect(bottle3d(preview(page))).toHaveAttribute('data-cap', '#dc2626');
  await expect(bottle3d(preview(page))).toHaveAttribute('data-lid', 'Screw Cap');
  await artworkDrawn(preview(page), 'back front');
  await settle3d(page);
  expect(isIndigo((await pixels3d(page, preview(page), [PANEL]))[0]!), 'front after reload').toBe(true);
  await page.keyboard.press('Escape');

  // 5 · The cap follows the catalogue: Lid Type → Flip Cap (the resolver's variant, SKU and price).
  // The reference model is the screw cap, so 3D says so and stays 2D; back to Screw Cap, 3D again.
  await openProductOptions(page);
  const flip = variantOf('Flip Cap', '500ml');
  const screw = variantOf('Screw Cap', '500ml');
  await lidControl(page).getByRole('radio', { name: /^Flip Cap/ }).click();
  await saved(page);
  await expect(facts(page)).toContainText(`SKU ${flip.sku}`);
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByRole('status')).toHaveText(NOT_MODELLED);
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(bottle3d(preview(page))).toHaveCount(0);
  await page.keyboard.press('Escape');
  await openProductOptions(page);
  await lidControl(page).getByRole('radio', { name: /^Screw Cap/ }).click();
  await saved(page);
  await expect(facts(page)).toContainText(`SKU ${screw.sku}`);
  await openPreview(page);
  await choose3d(preview(page));
  await expect(bottle3d(preview(page))).toHaveAttribute('data-lid', 'Screw Cap');
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ the 1 L bottle

test('1 L · the 1 L design draws the 1 L model only: Front, Back, colours, 2D ↔ 3D and reload', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const litre = variantOf('Screw Cap', '1L');
  await openStudio(page, '1L');
  expect(threeRequests, 'nothing 3D in the Studio').toEqual([]);
  await openProductOptions(page);
  await expect(facts(page)).toContainText(`SKU ${litre.sku}`);

  // Artwork on both sides, and the Studio's existing body and cap colours.
  await addHeading(page, 'Litre front');
  await setBackground(page, 'Deep indigo');
  await editSide(page, 'Back');
  await addHeading(page, 'Litre back');
  await setBackground(page, 'Red');
  await editSide(page, 'Front');
  await openProductOptions(page);
  await setPartColour(page, 'Bottle body colour', '#0F766E');
  await setPartColour(page, 'Cap / lid colour', '#DC2626');

  // 2D first, then 3D: the 1 L model, never the 500 ml one.
  await openPreview(page);
  const dialog = preview(page);
  await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  await choose3d(dialog);
  await expect(bottle3d(dialog)).toHaveAttribute('data-model', 'aluminium-bottle-1l@1.0.0');
  await expect(bottle3d(dialog)).toHaveAttribute('data-capacity', '1L');
  await expect(bottle3d(dialog)).toHaveAttribute('data-lid', 'Screw Cap');
  await expect(bottle3d(dialog)).toHaveAttribute('data-body', '#0f766e');
  await expect(bottle3d(dialog)).toHaveAttribute('data-cap', '#dc2626');
  expect(threeRequests.some((u) => /aluminium-bottle-1l.*\.glb$/.test(u)), 'the 1 L model').toBe(true);
  expect(threeRequests.some((u) => /aluminium-bottle-500ml.*\.glb$/.test(u)), 'never the 500 ml model for 1 L').toBe(false);
  await expect(dialog.getByText(/3D preview on a reference 1 L aluminium bottle · Reference V1 — supplier dimensions\/template pending\./)).toBeVisible();

  // The artwork reaches the 1 L model: Front on its front panel, Back on its back panel; teal body, red cap.
  await artworkDrawn(dialog, 'back front');
  await settle3d(page);
  const front = await stripMatches(page, dialog, 0.47, 0.5, 0.85, isIndigo);
  expect(front.ok, `1 L front panel ${JSON.stringify(front.found)}`).toBe(true);
  const body = await stripMatches(page, dialog, 0.5, 0.25, 0.45, isTeal);
  expect(body.ok, `1 L teal body ${JSON.stringify(body.found)}`).toBe(true);
  const cap = await stripMatches(page, dialog, 0.5, 0.05, 0.25, isRed);
  expect(cap.ok, `1 L red cap ${JSON.stringify(cap.found)}`).toBe(true);
  await dialog.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Back/ }).click();
  await expect(bottle3d(dialog)).toHaveAttribute('data-side', 'back');
  await settle3d(page);
  const back = await stripMatches(page, dialog, 0.47, 0.5, 0.85, isRed);
  expect(back.ok, `1 L back panel ${JSON.stringify(back.found)}`).toBe(true);

  // 3D → 2D → 3D keeps the side and the model.
  await dimension(dialog).getByRole('radio', { name: '2D' }).click();
  await expect(bottle3d(dialog)).toHaveCount(0);
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  await choose3d(dialog);
  await expect(bottle3d(dialog)).toHaveAttribute('data-model', 'aluminium-bottle-1l@1.0.0');
  await expect(bottle3d(dialog)).toHaveAttribute('data-side', 'back');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // Reload: the 1 L configuration, colours and artwork come back.
  await page.reload();
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
  await openProductOptions(page);
  await expect(facts(page)).toContainText(`SKU ${litre.sku}`);
  await openPreview(page);
  await choose3d(preview(page));
  await expect(bottle3d(preview(page))).toHaveAttribute('data-model', 'aluminium-bottle-1l@1.0.0');
  await expect(bottle3d(preview(page))).toHaveAttribute('data-body', '#0f766e');
  await expect(bottle3d(preview(page))).toHaveAttribute('data-cap', '#dc2626');
  await artworkDrawn(preview(page), 'back front');
  await settle3d(page);
  const again = await stripMatches(page, preview(page), 0.47, 0.5, 0.85, isIndigo);
  expect(again.ok, `1 L front after reload ${JSON.stringify(again.found)}`).toBe(true);
  expect(threeRequests.some((u) => /aluminium-bottle-500ml.*\.glb$/.test(u)), 'still never the 500 ml model').toBe(false);
  expect(errors, 'console errors').toEqual([]);
});

test('1 L · Sipper Cap and 750 ml stay 2D with the message; nothing 3D loads', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openComingSoonStudio(page, SLUG);
  for (const [lid, capacity] of [
    ['Sipper Cap', '1L'],
    ['Screw Cap', '750ml'],
  ] as const) {
    await page.goto(`/products/${SLUG}/design?variantId=${variantOf(lid, capacity).id}`);
    await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
    await openPreview(page);
    await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
    await expect(preview(page).getByRole('status'), `${lid} ${capacity}`).toHaveText(NOT_MODELLED);
    await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
    await expect(bottle3d(preview(page))).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  expect(threeRequests, 'nothing 3D loaded').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ fallback

test('10 · without WebGL: 3D says so, stays on 2D and loads nothing 3D', async ({ page }) => {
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
  await openStudio(page);
  await addHeading(page, 'No WebGL here');
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByRole('status').filter({ hasText: 'isn’t available on this device' })).toBeVisible();
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview(page).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  expect(threeRequests, 'nothing 3D loaded').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});

test('10 · the model fails to load: back to 2D with a message; the design is unchanged', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route(/aluminium-bottle-500ml.*\.glb$/, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page);
  await addHeading(page, 'Still here');
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByTestId('preview-3d-notice')).toHaveText('The 3D preview couldn’t be loaded, so you’re seeing the 2D preview. Your design is unchanged.', { timeout: 20_000 });
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview(page).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  await expect(preview(page).getByTestId('preview-area')).toHaveAttribute('aria-label', /^Front side on the product: 1 item/);
});

test('10 · the 1 L model fails to load: back to 2D with a message; the 500 ml model is not tried instead', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route(/aluminium-bottle-1l.*\.glb$/, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, '1L');
  await addHeading(page, 'Still here');
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByTestId('preview-3d-notice')).toHaveText('The 3D preview couldn’t be loaded, so you’re seeing the 2D preview. Your design is unchanged.', { timeout: 20_000 });
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview(page).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  expect(threeRequests.some((u) => /aluminium-bottle-500ml.*\.glb$/.test(u)), 'no 500 ml stand-in').toBe(false);
});

// ------------------------------------------------------------------ widths

for (const size of WIDTHS) {
  for (const bottleSize of SIZES) {
  test(`11 · ${size.name}, ${bottleSize.words}: the bottle fits, Front/Back switch, nothing scrolls sideways, controls are reachable`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    await openStudio(page, bottleSize.capacity);
    await addHeading(page, 'Fits');
    await noSidewaysScroll(page, `studio ${size.name}`);
    await openPreview(page);
    const dialog = preview(page);
    await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
    await choose3d(dialog);
    await expect(bottle3d(dialog)).toHaveAttribute('data-model', `${bottleSize.model}@1.0.0`);
    await artworkDrawn(dialog, 'back front');
    expect(threeRequests.some((u) => bottleSize.other.test(u)), 'never the other size').toBe(false);
    await noSidewaysScroll(page, `3D ${size.name}`);
    const controls = dialog.getByTestId('bottle-3d-controls');
    for (const name of ['Turn right', '3/4 view', 'Reset 3D view']) await expect(controls.getByRole('button', { name })).toBeInViewport();
    await expect(dimension(dialog)).toBeInViewport();
    await dialog.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Back/ }).click();
    await expect(bottle3d(dialog)).toHaveAttribute('data-side', 'back');
    await dialog.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Front/ }).click();
    await expect(bottle3d(dialog)).toHaveAttribute('data-side', 'front');
    // Touch drags turn the bottle, not the page; the view is big enough to see.
    expect(await dialog.getByTestId('bottle-3d-canvas').locator('canvas').evaluate((c) => getComputedStyle(c).touchAction)).toBe('none');
    const box = (await dialog.getByTestId('bottle-3d-canvas').boundingBox())!;
    expect(box.width).toBeGreaterThan(200);
    expect(box.height).toBeGreaterThan(200);
    await noSidewaysScroll(page, `3D back and front ${size.name}`);
    await settleAnimations(page);
    const axe = await new AxeBuilder({ page }).include('[data-testid="studio-preview"]').withTags(TAGS).analyze();
    expect(axe.violations.map((v) => `${size.name} ${v.id}`)).toEqual([]);
    expect(errors, 'console errors').toEqual([]);
  });
  }
}

// ------------------------------------------------------------------ keyboard and motion

test('12 · keyboard and reduced motion: the 3D view turns with the keys and jumps without easing', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page);
  await addHeading(page, 'Keys');
  await setBackground(page, 'Deep indigo');
  await openPreview(page);
  const dialog = preview(page);
  await choose3d(dialog);
  await expect(bottle3d(dialog)).toHaveAttribute('data-motion', 'reduced');
  await artworkDrawn(dialog, 'back front');
  const view = dialog.getByRole('application', { name: /Front artwork on a 3D reference bottle/ });
  await view.focus();
  await page.waitForTimeout(300);
  const [before] = await pixels3d(page, dialog, [PANEL]);
  expect(isIndigo(before!), `front ${before}`).toBe(true);
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const [turned] = await pixels3d(page, dialog, [PANEL]);
  expect(isIndigo(turned!), `turned half way: the blank back faces the viewer ${turned}`).toBe(false);
  await page.keyboard.press('Home');
  await page.waitForTimeout(150);
  expect(isIndigo((await pixels3d(page, dialog, [PANEL]))[0]!), 'Home faces the front again').toBe(true);
  // Tab moves on to the buttons and out: no trap (6 buttons, including 3/4 view).
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Turn left' })).toBeFocused();
  await expect(dialog.getByTestId('bottle-3d-controls').getByRole('button')).toHaveCount(6);
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ the mug still works

test('13 · the mug’s 3D preview still works on the shared 3D architecture', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/products/gift-mug-personalised/design');
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
  await addHeading(page, 'Mug');
  await setBackground(page, 'Deep indigo');
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  const mug = preview(page).getByTestId('mug-3d-preview');
  await expect(mug).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await expect(mug).toHaveAttribute('data-model', 'standard-11oz-mug@1.0.0');
  await expect(mug).toHaveAttribute('data-artwork', 'back front', { timeout: 15_000 });
  await expect(preview(page).getByText(/3D preview on a reference 11oz mug · Reference V1 — supplier dimensions\/template pending\./)).toBeVisible();
  await expect(preview(page).getByTestId('mug-3d-controls').getByRole('button')).toHaveCount(5);
  expect(threeRequests.some((u) => /standard-11oz-mug.*\.glb$/.test(u))).toBe(true);
  expect(threeRequests.some((u) => /bottle-3d-preview|aluminium-bottle-(500ml|1l)/.test(u)), 'no bottle model on the mug').toBe(false);
  expect(errors, 'console errors').toEqual([]);
});
