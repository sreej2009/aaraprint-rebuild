import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { expect, openComingSoonStudio, openTool, settleAnimations, test } from './fixtures';

/**
 * The fresh reference single-fold umbrella's 3D preview (Umbrella Reference V1) in the production
 * build. Only `umbrella-single-fold` has it. The umbrella is Coming Soon: its product page has no
 * Start designing and loads nothing 3D; its Studio opens at its URL (as the other Coming Soon
 * Studio tests do). 2D stays the default; 3D loads only when chosen and shows the design's Front
 * artwork on the outside of canopy panel Panel_01 and its Back artwork on the opposite Panel_05;
 * the canopy takes the design's Canopy Colour; no WebGL or a model that fails to load falls back to
 * 2D. Other umbrellas, rainwear and the canopy tent get no 3D choice.
 * WebGL drawing is checked by its pixels. Widths are set per test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const SLUG = 'umbrella-single-fold';
const MODEL = 'umbrella-single-fold-reference-v1@1.0.0';
const FAILED = 'The 3D preview couldn’t be loaded, so you’re seeing the 2D preview. Your design is unchanged.';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const WIDTHS = [
  { name: 'desktop 1440', width: 1440, height: 900 },
  { name: 'desktop 1280', width: 1280, height: 800 },
  { name: 'tablet 820', width: 820, height: 1180 },
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'phone 360', width: 360, height: 780 },
] as const;
const TEST_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><circle cx="120" cy="120" r="118" fill="#e8930c"/></svg>';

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
    if (/scene-kit|use-artwork-canvases|umbrella-3d-preview|bottle-3d-preview|mug-3d-preview|\.glb$/.test(url)) threeRequests.push(url);
  });
});

// ------------------------------------------------------------------ helpers

const preview = (page: Page) => page.getByRole('dialog', { name: /^(Preview|Review your design)$/ });
const dimension = (scope: Locator) => scope.getByRole('radiogroup', { name: '2D or 3D preview' });
const umbrella3d = (scope: Locator) => scope.getByTestId('umbrella-3d-preview');
const previewSides = (scope: Locator) => scope.getByRole('radiogroup', { name: 'Side to preview' });
const umbrellaModelRequested = () => threeRequests.some((u) => /umbrella-single-fold-reference-v1.*\.glb$/.test(u));

const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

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

/** A stand-in graphics library: one orange disc (the real library's rights are still being cleared). */
async function standInLibrary(page: Page) {
  await page.route('**/api/v1/graphics.json', (route) =>
    route.fulfill({
      json: { graphics: [{ id: 'test-seal', name: 'Test seal', group: 'Badges', tags: [], width: 240, height: 240, url: '/studio/graphics/test-seal.svg', rights: 'cleared' }], withheld: 0 },
    }),
  );
  await page.route('**/studio/graphics/test-seal.svg', (route) => route.fulfill({ contentType: 'image/svg+xml', body: TEST_SVG }));
}

/** Add the stand-in graphic, sized to the print area's width (152.4 mm) and centred on it. */
async function addGraphic(page: Page) {
  await page.getByRole('navigation', { name: 'Design tools' }).getByRole('button', { name: 'Graphics' }).click();
  await page.getByRole('button', { name: 'Add graphic: Test seal' }).click();
  await placeSelected(page, { width: '150', x: '1', y: '26' });
}

/** Size and place the selected layer (mm, from the trim edges) in the inspector. */
async function placeSelected(page: Page, { width, x, y }: { width: string; x: string; y: string }) {
  const inspector = page.getByRole('complementary', { name: 'Layers and properties' });
  for (const [field, value] of [
    ['W, width', width],
    ['X, from the left trim edge', x],
    ['Y, from the top trim edge', y],
  ] as const) {
    const box = inspector.getByRole('textbox', { name: field });
    await box.fill(value);
    await box.press('Enter');
  }
  await saved(page);
}

/** A green photo the shape of the print area, uploaded, placed and sized to fill the side. */
async function uploadPhoto(page: Page, name: string) {
  const bytes = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 1800;
    c.height = 2400;
    const g = c.getContext('2d')!;
    g.fillStyle = '#18a548';
    g.fillRect(0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  await openTool(page, 'Uploads');
  await page.getByTestId('upload-input').setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from(bytes) });
  await page.getByRole('button', { name: new RegExp(`^Add image: ${name.replace('.', '\\.')}`) }).click();
  await placeSelected(page, { width: '152.4', x: '0', y: '0' });
}

/** The Product options panel (docked or floating) or, on phones, its sheet. */
const optionsScope = (page: Page) => page.getByRole('complementary', { name: 'Product options' }).or(page.getByRole('dialog', { name: 'Product options' }));

async function setCanopyColour(page: Page, name: string) {
  if (!(await optionsScope(page).isVisible())) await openTool(page, 'Product options');
  await optionsScope(page)
    .getByRole('radiogroup', { name: /^Canopy Colour/ })
    .getByRole('radio', { name: new RegExp(`^${name}`) })
    .click();
  await saved(page);
}

async function openPreview(page: Page) {
  await page.getByTestId('preview-button').click();
  await expect(preview(page)).toBeVisible();
}

async function choose3d(scope: Locator) {
  await dimension(scope).getByRole('radio', { name: '3D' }).click();
  await expect(umbrella3d(scope)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
}

async function artworkDrawn(scope: Locator, sides: string) {
  await expect(umbrella3d(scope)).toHaveAttribute('data-artwork', sides, { timeout: 15_000 });
}

async function previewSide(page: Page, scope: Locator, name: 'Front' | 'Back') {
  await previewSides(scope).getByRole('radio', { name: new RegExp(`^${name}`) }).click();
  await expect(umbrella3d(scope)).toHaveAttribute('data-side', name.toLowerCase());
  await settle3d(page);
}

async function settle3d(page: Page) {
  // Eased turns finish within a second; then the drawing stops (render on demand).
  await page.waitForTimeout(1000);
}

/** The 3D canvas as drawn: RGB at points given as fractions of its width and height. */
async function pixels3d(page: Page, scope: Locator, points: readonly (readonly [number, number])[]): Promise<number[][]> {
  const canvas = scope.getByTestId('umbrella-3d-canvas').locator('canvas');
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

/**
 * The printed panel facing the viewer: the middle of the view, a little below centre (the
 * artwork's centre is 430 mm down the panel from the crown). Sampled as a small cross so a
 * heading's letters can't hide it.
 */
const PANEL: readonly (readonly [number, number])[] = [
  [0.5, 0.5],
  [0.47, 0.52],
  [0.53, 0.52],
  [0.5, 0.56],
  [0.48, 0.47],
];
/** The canopy above the artwork, on the same panel; the handle below the canopy. */
const CANOPY = [0.5, 0.33] as const;
const HANDLE: readonly (readonly [number, number])[] = Array.from({ length: 9 }, (_, i) => [0.5, 0.78 + i * 0.015] as const);
const isIndigo = (p: number[]) => p[2]! > p[0]! + 25 && p[2]! > p[1]! + 25;
const isRed = (p: number[]) => p[0]! > p[1]! + 60 && p[0]! > p[2]! + 60;
const isOrange = (p: number[]) => p[0]! > 150 && p[1]! > 70 && p[0]! > p[1]! + 40 && p[1]! > p[2]! + 30;
const isGreen = (p: number[]) => p[1]! > p[0]! + 30 && p[1]! > p[2]! + 15;
const isDark = (p: number[]) => Math.max(...p) < 110;
const isNeutral = (p: number[]) => Math.max(...p) - Math.min(...p) < 18;
/** Most of the panel's sample points match (a heading's letters may cover one). */
async function panelIs(page: Page, scope: Locator, match: (p: number[]) => boolean) {
  const found = await pixels3d(page, scope, PANEL);
  return { ok: found.filter(match).length >= 4, found: JSON.stringify(found) };
}

// ------------------------------------------------------------------ the whole journey

test('1–9 · an umbrella design in 2D and 3D: Front on Panel_01, Back on Panel_05, switching, edits, canopy colour', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await standInLibrary(page);

  // 1 · Coming Soon: the product page has no Start designing and loads nothing 3D; the Studio opens at its URL.
  await openComingSoonStudio(page, SLUG);
  expect(threeRequests, 'nothing 3D on the product page or in the Studio').toEqual([]);

  // Front: a heading on Deep indigo. Back: a heading on Red.
  await addHeading(page, 'Front side');
  await setBackground(page, 'Deep indigo');
  await editSide(page, 'Back');
  await addHeading(page, 'Back side');
  await setBackground(page, 'Red');
  await editSide(page, 'Front');

  // 2 · Preview opens on 2D; still nothing 3D.
  await openPreview(page);
  const dialog = preview(page);
  await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  expect(threeRequests).toEqual([]);

  // 3 · 3D: the umbrella's own chunk and model load now, never the mug's or a bottle's.
  await choose3d(dialog);
  expect(threeRequests.some((u) => u.includes('umbrella-3d-preview'))).toBe(true);
  expect(threeRequests.some((u) => /scene-kit|use-artwork-canvases/.test(u)), 'three.js, now').toBe(true);
  expect(umbrellaModelRequested()).toBe(true);
  expect(threeRequests.filter((u) => u.endsWith('.glb')), 'one model only').toHaveLength(1);
  expect(threeRequests.some((u) => /mug-3d-preview|bottle-3d-preview/.test(u)), 'no mug or bottle drawing').toBe(false);
  const u3d = umbrella3d(dialog);
  await expect(u3d).toHaveAttribute('data-model', MODEL);
  await expect(u3d).toHaveAttribute('data-layout', 'front-back-reference-panels');
  await expect(u3d).toHaveAttribute('data-front-panel', 'Panel_01');
  await expect(u3d).toHaveAttribute('data-back-panel', 'Panel_05');
  await expect(u3d).toHaveAttribute('data-canopy', '#2b2b2d'); // the catalogue's default Canopy Colour: Black
  await expect(u3d).toHaveAttribute('data-colour', 'Black');
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('aria-label', /^Front side on the 3D umbrella: /);
  await expect(dialog.getByText(/3D preview on a reference single-fold umbrella · Reference V1 — supplier dimensions\/template pending\./)).toBeVisible();
  await expect(dialog.getByRole('application', { name: /^Front artwork on a 3D reference umbrella\./ })).toBeVisible();

  // 4 · Front artwork on Panel_01: indigo on the panel facing the viewer; the canopy above it dark.
  await artworkDrawn(dialog, 'back front');
  await expect(u3d).toHaveAttribute('data-side', 'front');
  await expect(u3d).toHaveAttribute('data-panel', 'Panel_01');
  await settle3d(page);
  let panel = await panelIs(page, dialog, isIndigo);
  expect(panel.ok, `front on Panel_01 ${panel.found}`).toBe(true);
  const [canopy] = await pixels3d(page, dialog, [CANOPY]);
  expect(isDark(canopy!) && isNeutral(canopy!), `black canopy above the artwork ${canopy}`).toBe(true);

  // 5 · Back artwork on Panel_05: the view turns to the opposite panel and its own artwork.
  await previewSide(page, dialog, 'Back');
  await expect(u3d).toHaveAttribute('data-panel', 'Panel_05');
  panel = await panelIs(page, dialog, isRed);
  expect(panel.ok, `back on Panel_05 ${panel.found}`).toBe(true);

  // 6 · Front ↔ Back, repeatedly: each panel keeps its own artwork, never the other side's.
  for (let round = 1; round <= 3; round += 1) {
    await previewSide(page, dialog, 'Front');
    panel = await panelIs(page, dialog, isIndigo);
    expect(panel.ok, `round ${round}: front ${panel.found}`).toBe(true);
    expect((await panelIs(page, dialog, isRed)).ok, `round ${round}: no back artwork on the front`).toBe(false);
    await previewSide(page, dialog, 'Back');
    panel = await panelIs(page, dialog, isRed);
    expect(panel.ok, `round ${round}: back ${panel.found}`).toBe(true);
    expect((await panelIs(page, dialog, isIndigo)).ok, `round ${round}: no front artwork on the back`).toBe(false);
  }

  // 3/4 view: turned off the panel; Reset faces the side again.
  await dialog.getByRole('button', { name: '3/4 view' }).click();
  await settle3d(page);
  expect((await panelIs(page, dialog, isRed)).ok, 'the 3/4 view turned the umbrella').toBe(false);
  await dialog.getByRole('button', { name: 'Reset 3D view' }).click();
  await settle3d(page);
  expect((await panelIs(page, dialog, isRed)).ok, 'reset faces the back again').toBe(true);

  // 7 · 3D → 2D: the 2D preview, on the side chosen; nothing of the 3D view is left.
  await dimension(dialog).getByRole('radio', { name: '2D' }).click();
  await expect(u3d).toHaveCount(0);
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('aria-label', /^Back side on the product: /);
  await expect(previewSides(dialog).getByRole('radio', { name: /^Back/ })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // 8 · Modify the Front: a graphic over most of it. Only Panel_01 changes.
  await addGraphic(page);
  await openPreview(page);
  await choose3d(preview(page));
  await artworkDrawn(preview(page), 'back front');
  await previewSide(page, preview(page), 'Front');
  panel = await panelIs(page, preview(page), isOrange);
  expect(panel.ok, `the new front graphic on Panel_01 ${panel.found}`).toBe(true);
  await previewSide(page, preview(page), 'Back');
  panel = await panelIs(page, preview(page), isRed);
  expect(panel.ok, `the back unchanged ${panel.found}`).toBe(true);
  await page.keyboard.press('Escape');

  // Modify the Back: an uploaded photo filling it. Only Panel_05 changes.
  await editSide(page, 'Back');
  await uploadPhoto(page, 'canopy-photo.png');
  await editSide(page, 'Front');
  await openPreview(page);
  await choose3d(preview(page));
  await artworkDrawn(preview(page), 'back front');
  await previewSide(page, preview(page), 'Back');
  panel = await panelIs(page, preview(page), isGreen);
  expect(panel.ok, `the uploaded photo on Panel_05 ${panel.found}`).toBe(true);
  expect((await panelIs(page, preview(page), isOrange)).ok, 'no front graphic on the back').toBe(false);

  // Return to Front: its own artwork, unchanged by the Back's edit (no stale or swapped panels).
  await previewSide(page, preview(page), 'Front');
  panel = await panelIs(page, preview(page), isOrange);
  expect(panel.ok, `front after the back's edit ${panel.found}`).toBe(true);
  expect((await panelIs(page, preview(page), isGreen)).ok, 'no back photo on the front').toBe(false);
  await page.keyboard.press('Escape');

  // 9 · The Canopy Colour (existing Product options) reaches the canopy, not the artwork or the handle.
  await setCanopyColour(page, 'Green');
  await openPreview(page);
  await choose3d(preview(page));
  await expect(umbrella3d(preview(page))).toHaveAttribute('data-canopy', '#1f6a3d');
  await expect(umbrella3d(preview(page))).toHaveAttribute('data-colour', 'Green');
  await artworkDrawn(preview(page), 'back front');
  await settle3d(page);
  panel = await panelIs(page, preview(page), isOrange);
  expect(panel.ok, `front artwork on the green canopy ${panel.found}`).toBe(true);
  const [green] = await pixels3d(page, preview(page), [CANOPY]);
  expect(isGreen(green!), `green canopy ${green}`).toBe(true);
  const handle = await pixels3d(page, preview(page), HANDLE);
  expect(handle.some((p) => isDark(p) && isNeutral(p)), `the handle keeps its own colour ${JSON.stringify(handle)}`).toBe(true);
  expect(handle.some(isGreen), `no canopy colour on the handle ${JSON.stringify(handle)}`).toBe(false);
  await page.keyboard.press('Escape');

  // Reload: the saved design and colour come back, 2D first, then 3D.
  await page.reload();
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
  await openPreview(page);
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await choose3d(preview(page));
  await expect(umbrella3d(preview(page))).toHaveAttribute('data-canopy', '#1f6a3d');
  await artworkDrawn(preview(page), 'back front');
  await previewSide(page, preview(page), 'Back');
  panel = await panelIs(page, preview(page), isGreen);
  expect(panel.ok, `back after reload ${panel.found}`).toBe(true);
  expect(threeRequests.filter((u) => u.endsWith('.glb')).every((u) => /umbrella-single-fold-reference-v1/.test(u)), 'only the umbrella model, ever').toBe(true);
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
  await openComingSoonStudio(page, SLUG);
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
  await page.route(/umbrella-single-fold-reference-v1.*\.glb$/, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openComingSoonStudio(page, SLUG);
  await addHeading(page, 'Still here');
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByTestId('preview-3d-notice')).toHaveText(FAILED, { timeout: 20_000 });
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview(page).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  await expect(preview(page).getByTestId('preview-area')).toHaveAttribute('aria-label', /^Front side on the product: 1 item/);
  // The design workflow carries on: the preview closes and the editor keeps the design.
  await page.keyboard.press('Escape');
  await expect(preview(page)).toHaveCount(0);
  await saved(page);
});

test('10 · an invalid model file: back to 2D with a message', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route(/umbrella-single-fold-reference-v1.*\.glb$/, (route) => route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: 'not a glTF file' }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openComingSoonStudio(page, SLUG);
  await addHeading(page, 'Still here');
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByTestId('preview-3d-notice')).toHaveText(FAILED, { timeout: 20_000 });
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview(page).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
});

// ------------------------------------------------------------------ only the single-fold umbrella

test('11 · other umbrellas, rainwear and the canopy tent offer no 3D and load nothing 3D', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const slug of ['umbrella-golf', 'umbrella-single-fold-bulk', 'umbrella-two-fold', 'umbrella-three-fold', 'rainwear-waterproof-jacket-standard', 'flyer-canopy-tent']) {
    await openComingSoonStudio(page, slug);
    await openPreview(page);
    await expect(preview(page).getByTestId('preview-area'), slug).toBeVisible();
    await expect(dimension(preview(page)), `${slug}: no 2D | 3D choice`).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  expect(threeRequests, 'nothing 3D loaded').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ widths

for (const size of WIDTHS) {
  test(`12 · ${size.name}: the umbrella fits, Front/Back switch, nothing scrolls sideways, controls are reachable`, async ({ page }) => {
    test.setTimeout(90_000);
    // The design is made at 1280 (Background is a rail tool there), then shown at the width tested.
    await page.setViewportSize({ width: 1280, height: 800 });
    await openComingSoonStudio(page, SLUG);
    await addHeading(page, 'Fits');
    await setBackground(page, 'Deep indigo');
    await page.setViewportSize({ width: size.width, height: size.height });
    await noSidewaysScroll(page, `studio ${size.name}`);
    await openPreview(page);
    const dialog = preview(page);
    await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
    await choose3d(dialog);
    await expect(umbrella3d(dialog)).toHaveAttribute('data-model', MODEL);
    await artworkDrawn(dialog, 'back front');
    await noSidewaysScroll(page, `3D ${size.name}`);
    const controls = dialog.getByTestId('umbrella-3d-controls');
    for (const name of ['Turn left', 'Turn right', 'Zoom out', 'Zoom in', '3/4 view', 'Reset 3D view']) await expect(controls.getByRole('button', { name })).toBeInViewport();
    await expect(dimension(dialog)).toBeInViewport();
    // The canvas stays inside its view, which stays inside the screen, and is big enough to see.
    const area = (await dialog.getByTestId('umbrella-3d-canvas').boundingBox())!;
    const canvas = (await dialog.getByTestId('umbrella-3d-canvas').locator('canvas').boundingBox())!;
    expect(area.width).toBeGreaterThan(200);
    expect(area.height).toBeGreaterThan(200);
    expect(area.x).toBeGreaterThanOrEqual(0);
    expect(area.x + area.width).toBeLessThanOrEqual(size.width + 0.5);
    expect(canvas.x).toBeGreaterThanOrEqual(area.x - 0.5);
    expect(canvas.x + canvas.width).toBeLessThanOrEqual(area.x + area.width + 0.5);
    expect(canvas.y + canvas.height).toBeLessThanOrEqual(area.y + area.height + 0.5);
    // The artwork is visible on the panel facing the viewer.
    await settle3d(page);
    const panel = await panelIs(page, dialog, isIndigo);
    expect(panel.ok, `${size.name}: front artwork visible ${panel.found}`).toBe(true);
    await previewSides(dialog).getByRole('radio', { name: /^Back/ }).click();
    await expect(umbrella3d(dialog)).toHaveAttribute('data-side', 'back');
    await previewSides(dialog).getByRole('radio', { name: /^Front/ }).click();
    await expect(umbrella3d(dialog)).toHaveAttribute('data-side', 'front');
    // Touch drags turn the umbrella, not the page.
    expect(await dialog.getByTestId('umbrella-3d-canvas').locator('canvas').evaluate((c) => getComputedStyle(c).touchAction)).toBe('none');
    await noSidewaysScroll(page, `3D back and front ${size.name}`);
    await settleAnimations(page);
    const axe = await new AxeBuilder({ page }).include('[data-testid="studio-preview"]').withTags(TAGS).analyze();
    expect(axe.violations.map((v) => `${size.name} ${v.id}`)).toEqual([]);
    expect(errors, 'console errors').toEqual([]);
  });
}

// ------------------------------------------------------------------ keyboard and motion

test('13 · keyboard and reduced motion: the 3D view turns with the keys, jumps without easing, and never traps focus', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openComingSoonStudio(page, SLUG);
  await addHeading(page, 'Keys');
  await setBackground(page, 'Deep indigo');
  await openPreview(page);
  const dialog = preview(page);
  // The 2D | 3D toggle is a labelled radio group, reached and changed from the keyboard.
  const threeD = dimension(dialog).getByRole('radio', { name: '3D' });
  await threeD.focus();
  await page.keyboard.press('Space');
  await expect(umbrella3d(dialog)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await expect(umbrella3d(dialog)).toHaveAttribute('data-motion', 'reduced');
  await artworkDrawn(dialog, 'back front');
  const view = dialog.getByRole('application', { name: /Front artwork on a 3D reference umbrella/ });
  await view.focus();
  await page.waitForTimeout(300);
  let panel = await panelIs(page, dialog, isIndigo);
  expect(panel.ok, `front ${panel.found}`).toBe(true);
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  expect((await panelIs(page, dialog, isIndigo)).ok, 'turned: another panel faces the viewer').toBe(false);
  await page.keyboard.press('Home');
  await page.waitForTimeout(150);
  panel = await panelIs(page, dialog, isIndigo);
  expect(panel.ok, `Home faces the front again ${panel.found}`).toBe(true);
  // Tab moves on to the buttons and out: no trap (6 buttons, including 3/4 view).
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Turn left' })).toBeFocused();
  await expect(dialog.getByTestId('umbrella-3d-controls').getByRole('button')).toHaveCount(6);
  // Escape closes the preview from the 3D view.
  await view.focus();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});
