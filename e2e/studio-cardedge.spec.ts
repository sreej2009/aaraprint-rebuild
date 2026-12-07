import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { expect, openTool, settleAnimations, test } from './fixtures';

/**
 * Thickness and core edges (BC-2) in the production build. Extra Thick Business Cards draw two
 * layers about 0.81 mm thick (provisional, supplier confirmation pending), White Core or Black
 * Core; Edge view closes in on the side edge so the core reads, on desktop and phone. The Painted
 * Colour Edge stays on 2D and says why. Premium Matte and Premium Plus keep their BC-1 thickness.
 * WebGL drawing is checked by its pixels. Widths are set per test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const SLUG = 'business-card-extra-thick';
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
    if (/scene-kit|use-artwork-canvases|card-3d-preview|umbrella-3d-preview|bottle-3d-preview|mug-3d-preview|\.glb$|linen-normal/.test(url)) threeRequests.push(url);
  });
});

// ------------------------------------------------------------------ helpers

const preview = (page: Page) => page.getByRole('dialog', { name: /^(Preview|Review your design)$/ });
const dimension = (scope: Locator) => scope.getByRole('radiogroup', { name: '2D or 3D preview' });
const card3d = (scope: Locator) => scope.getByTestId('card-3d-preview');
const previewSides = (scope: Locator) => scope.getByRole('radiogroup', { name: 'Side to preview' });
const edgeButton = (scope: Locator) => scope.getByTestId('card-3d-controls').getByRole('button', { name: 'Edge view' });

const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

async function openStudio(page: Page, slug = SLUG, { optionKey }: { optionKey?: string } = {}) {
  type Json = { optionGroups: { values: { id: string; key: string }[] }[]; variants: { id: string; isDefault: boolean; optionValueIds: string[] }[] };
  const product = JSON.parse(readFileSync(`public/api/v1/catalogue/products/${slug}.json`, 'utf8')) as Json;
  const fallback = product.variants.find((v) => v.isDefault) ?? product.variants[0]!;
  let variant = fallback;
  if (optionKey) {
    const group = product.optionGroups.find((g) => g.values.some((v) => v.key === optionKey))!;
    const value = group.values.find((v) => v.key === optionKey)!;
    const others = fallback.optionValueIds.filter((id) => !group.values.some((v) => v.id === id));
    variant = product.variants.find((v) => v.optionValueIds.includes(value.id) && others.every((id) => v.optionValueIds.includes(id)))!;
  }
  await page.goto(`/products/${slug}/design?variantId=${variant.id}`);
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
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

/** Front: Marigold. Back: Deep indigo. Neither is near black, so a black core stands out. */
async function frontAndBack(page: Page) {
  await setBackground(page, 'Marigold');
  await editSide(page, 'Back');
  await setBackground(page, 'Deep indigo');
  await editSide(page, 'Front');
}

async function openPreview(page: Page) {
  await page.getByTestId('preview-button').click();
  await expect(preview(page)).toBeVisible();
}

async function choose3d(scope: Locator) {
  await dimension(scope).getByRole('radio', { name: '3D' }).click();
  await expect(card3d(scope)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await expect(card3d(scope)).toHaveAttribute('data-artwork', 'back front', { timeout: 15_000 });
}

async function settle3d(page: Page) {
  // Eased turns finish within a second; then the drawing stops (render on demand).
  await page.waitForTimeout(1200);
}

async function edgeView(page: Page, scope: Locator) {
  await edgeButton(scope).click();
  await expect(card3d(scope)).toHaveAttribute('data-view', 'edge');
  await settle3d(page);
}

async function previewSide(page: Page, scope: Locator, name: 'Front' | 'Back') {
  await previewSides(scope).getByRole('radio', { name: new RegExp(`^${name}`) }).click();
  await expect(card3d(scope)).toHaveAttribute('data-side', name.toLowerCase());
  await settle3d(page);
}

interface Pixels {
  /** Share of the canvas showing each colour. */
  marigold: number;
  indigo: number;
  /** Near-black pixels in the middle of the view (where Edge view puts the edge), and how many columns they span (the edge runs up the view). */
  black: number;
  blackCols: number;
  /** Light, neutral pixels in the middle (white paper layers). */
  white: number;
  size: [number, number];
}

/** What the 3D canvas shows: the two faces' colours overall, black and white paper in the middle. */
async function pixels(page: Page, scope: Locator): Promise<Pixels> {
  const png = (await scope.getByTestId('card-3d-canvas').locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let marigold = 0;
    let indigo = 0;
    let black = 0;
    let white = 0;
    const cols = new Set<number>();
    const [mx0, mx1, my0, my1] = [c.width * 0.35, c.width * 0.65, c.height * 0.2, c.height * 0.8];
    for (let y = 0; y < c.height; y += 1)
      for (let x = 0; x < c.width; x += 1) {
        const i = (y * c.width + x) * 4;
        const [r, g, b] = [px[i]!, px[i + 1]!, px[i + 2]!];
        if (r > 180 && g > 100 && b < 90 && r > b + 100) marigold += 1;
        if (b > r + 25 && b > g + 25) indigo += 1;
        if (x >= mx0 && x <= mx1 && y >= my0 && y <= my1) {
          if (Math.max(r, g, b) < 45) {
            black += 1;
            cols.add(x);
          }
          if (Math.min(r, g, b) > 150 && Math.max(r, g, b) - Math.min(r, g, b) < 25) white += 1;
        }
      }
    const all = c.width * c.height;
    return { marigold: marigold / all, indigo: indigo / all, black, blackCols: cols.size, white, size: [c.width, c.height] as [number, number] };
  }, png);
}

// ------------------------------------------------------------------ White Core and Black Core

test('Extra Thick, White Core: two layers about 0.81 mm (provisional); Edge view shows white paper, no black', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page);
  await frontAndBack(page);
  await openPreview(page);
  const dialog = preview(page);
  await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  expect(threeRequests, 'nothing 3D until chosen').toEqual([]);
  await choose3d(dialog);
  const c3d = card3d(dialog);
  await expect(c3d).toHaveAttribute('data-stock', 'duplex_350x2');
  await expect(c3d).toHaveAttribute('data-finish', 'uncoated');
  await expect(c3d).toHaveAttribute('data-thickness', '0.813');
  await expect(c3d).toHaveAttribute('data-thickness-provisional', 'true');
  await expect(c3d).toHaveAttribute('data-plies', '2');
  await expect(c3d).toHaveAttribute('data-core', 'none');
  await expect(c3d).toHaveAttribute('data-view', 'side');
  expect(threeRequests.filter((u) => u.endsWith('.glb')), 'no model file').toEqual([]);
  await expect(dialog.getByText(/88\.9 × 50\.8 mm business card, square corners, white core, about 0\.81 mm thick \(provisional\) · Reference V1/)).toBeVisible();

  await settle3d(page);
  const face = await pixels(page, dialog);
  expect(face.marigold, 'the front artwork faces the viewer').toBeGreaterThan(0.2);

  await edgeView(page, dialog);
  await expect(dialog.getByRole('application', { name: /^Front artwork on a 3D reference business card, close up on its edge\./ })).toBeVisible();
  const edge = await pixels(page, dialog);
  await dialog.getByTestId('card-3d-canvas').screenshot({ path: info.outputPath('extra-thick-white-edge.png') });
  expect(edge.black, 'no black core in White Core').toBe(0);
  expect(edge.white, 'white paper layers at the edge').toBeGreaterThan(200);
  expect(edge.marigold, 'the front face recedes beside the edge').toBeGreaterThan(0.01);
  expect(edge.indigo, 'not the back face').toBe(0);
  expect(errors, 'console errors').toEqual([]);
});

test('Extra Thick, Black Core: a black core centred in the edge, on the front and the back', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, SLUG, { optionKey: 'edge-black' });
  await frontAndBack(page);
  await openPreview(page);
  const dialog = preview(page);
  await choose3d(dialog);
  const c3d = card3d(dialog);
  await expect(c3d).toHaveAttribute('data-core', 'black');
  await expect(c3d).toHaveAttribute('data-thickness', '0.813');
  await expect(dialog.getByText(/business card, square corners, black core, about 0\.81 mm thick \(provisional\) ·/)).toBeVisible();

  // Front: the edge on the right, the Marigold front beside it.
  await edgeView(page, dialog);
  const front = await pixels(page, dialog);
  await dialog.getByTestId('card-3d-canvas').screenshot({ path: info.outputPath('extra-thick-black-edge-front.png') });
  expect(front.black, 'the black core').toBeGreaterThan(300);
  expect(front.white, 'white layers either side of it').toBeGreaterThan(100);
  expect(front.marigold, 'the front face beside the edge').toBeGreaterThan(0.01);
  expect(front.indigo, 'not the back face').toBe(0);

  // Back: choosing the side leaves Edge view; Edge view again shows the back's edge, the core the same.
  await previewSide(page, dialog, 'Back');
  await expect(c3d).toHaveAttribute('data-view', 'side');
  const backFace = await pixels(page, dialog);
  expect(backFace.indigo, 'the back artwork faces the viewer').toBeGreaterThan(0.2);
  expect(backFace.marigold, 'no front on the back').toBe(0);
  await edgeView(page, dialog);
  const back = await pixels(page, dialog);
  await dialog.getByTestId('card-3d-canvas').screenshot({ path: info.outputPath('extra-thick-black-edge-back.png') });
  expect(back.black, 'the black core, from the back').toBeGreaterThan(300);
  expect(back.indigo, 'the back face beside the edge').toBeGreaterThan(0.01);
  expect(back.marigold, 'not the front face').toBe(0);
  expect(errors, 'console errors').toEqual([]);
});

test('Edge view: Reset, the button again, Home and 3/4 view leave it; switching to 2D keeps the side', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, SLUG, { optionKey: 'edge-black' });
  await frontAndBack(page);
  await openPreview(page);
  const dialog = preview(page);
  await choose3d(dialog);
  const c3d = card3d(dialog);
  await settle3d(page);
  const whole = await pixels(page, dialog);

  await edgeView(page, dialog);
  await dialog.getByRole('button', { name: 'Reset 3D view' }).click();
  await expect(c3d).toHaveAttribute('data-view', 'side');
  await settle3d(page);
  const reset = await pixels(page, dialog);
  expect(reset.marigold, 'the whole card again').toBeCloseTo(whole.marigold, 1);
  expect(reset.black, 'no edge close-up').toBe(0);

  // Edge view's button again: stays on the edge, framed as first (after a zoom out).
  await edgeView(page, dialog);
  const framed = await pixels(page, dialog);
  await dialog.getByRole('button', { name: 'Zoom out' }).click();
  await settle3d(page);
  await edgeButton(dialog).click();
  await settle3d(page);
  await expect(c3d).toHaveAttribute('data-view', 'edge');
  expect((await pixels(page, dialog)).black, 'the edge framed again').toBeCloseTo(framed.black, -2);
  await dialog.getByRole('button', { name: 'Reset 3D view' }).click();
  await expect(c3d).toHaveAttribute('data-view', 'side');

  // Home, from the keyboard.
  await edgeView(page, dialog);
  await dialog.getByTestId('card-3d-canvas').focus();
  await page.keyboard.press('Home');
  await expect(c3d).toHaveAttribute('data-view', 'side');

  // 3/4 view from Edge view: the whole card, turned.
  await edgeView(page, dialog);
  await dialog.getByRole('button', { name: '3/4 view' }).click();
  await expect(c3d).toHaveAttribute('data-view', 'side');
  await settle3d(page);
  const turned = await pixels(page, dialog);
  expect(turned.marigold, 'the card turned').toBeGreaterThan(0.05);
  expect(turned.marigold).toBeLessThan(whole.marigold * 0.95);

  // 3D → 2D from Edge view on the Back: the 2D preview, on the Back.
  await previewSide(page, dialog, 'Back');
  await edgeView(page, dialog);
  await dimension(dialog).getByRole('radio', { name: '2D' }).click();
  await expect(c3d).toHaveCount(0);
  await expect(previewSides(dialog).getByRole('radio', { name: /^Back/ })).toHaveAttribute('aria-checked', 'true');
  // 3D again: the whole card, on the Back.
  await choose3d(dialog);
  await expect(c3d).toHaveAttribute('data-side', 'back');
  await expect(c3d).toHaveAttribute('data-view', 'side');
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ options that stay as they were

test('Painted Colour Edge: stays on 2D, says why, loads nothing 3D', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, SLUG, { optionKey: 'edge-painted' });
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByRole('status').filter({ hasText: 'The 3D preview isn’t available for painted colour edges, so you’re seeing the 2D preview. Your choices are unchanged.' })).toBeVisible();
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview(page).getByTestId('preview-area')).toBeVisible();
  expect(threeRequests, 'nothing 3D loaded').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});

test('Premium Matte and Premium Plus keep their BC-1 stock and thickness, a single sheet', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const card of [
    { slug: 'business-card-premium-matte', optionKey: undefined, stock: 'coated_400', thickness: '0.5' },
    { slug: 'business-card-premium-plus', optionKey: undefined, stock: 'coated_400', thickness: '0.49' },
    { slug: 'business-card-premium-plus', optionKey: 'weight-600gsm', stock: 'coated_600', thickness: '0.7' },
  ]) {
    const label = `${card.slug} ${card.optionKey ?? ''}`;
    await openStudio(page, card.slug, card.optionKey ? { optionKey: card.optionKey } : {});
    await openPreview(page);
    await choose3d(preview(page));
    const c3d = card3d(preview(page));
    await expect(c3d, label).toHaveAttribute('data-stock', card.stock);
    await expect(c3d, label).toHaveAttribute('data-thickness', card.thickness);
    await expect(c3d, label).toHaveAttribute('data-plies', '1');
    await expect(c3d, label).toHaveAttribute('data-core', 'none');
    await expect(c3d, label).toHaveAttribute('data-thickness-provisional', 'false');
    await expect(preview(page).getByText(/business card, square corners · Reference V1/), label).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(preview(page)).toHaveCount(0);
  }
  expect(errors, 'console errors').toEqual([]);
});

test('without WebGL: Extra Thick stays on 2D, says why and loads nothing 3D', async ({ page }) => {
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
  await openStudio(page, SLUG, { optionKey: 'edge-black' });
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByRole('status').filter({ hasText: 'isn’t available on this device' })).toBeVisible();
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  expect(threeRequests, 'nothing 3D loaded').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ widths

for (const size of WIDTHS) {
  test(`${size.name}: Edge view is reachable, shows the black core and scrolls nothing sideways`, async ({ page }) => {
    test.setTimeout(90_000);
    // The design is made at 1280 (Background is a rail tool there), then shown at the width tested.
    await page.setViewportSize({ width: 1280, height: 800 });
    await openStudio(page, SLUG, { optionKey: 'edge-black' });
    await frontAndBack(page);
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPreview(page);
    const dialog = preview(page);
    await choose3d(dialog);
    await expect(edgeButton(dialog)).toBeInViewport();
    const button = (await edgeButton(dialog).boundingBox())!;
    expect(Math.min(button.width, button.height), 'a comfortable target').toBeGreaterThanOrEqual(24);
    await edgeView(page, dialog);
    await noSidewaysScroll(page, `edge view ${size.name}`);
    for (const name of ['Turn left', 'Turn right', 'Zoom out', 'Zoom in', '3/4 view', 'Edge view', 'Reset 3D view'])
      await expect(dialog.getByTestId('card-3d-controls').getByRole('button', { name })).toBeInViewport();
    const edge = await pixels(page, dialog);
    expect(edge.black, `${size.name}: the black core`).toBeGreaterThan(40);
    // The core reads as a band a few px wide, not a hairline.
    expect(edge.blackCols, `${size.name}: the core's width on screen`).toBeGreaterThanOrEqual(2);
    expect(edge.marigold, `${size.name}: the front beside it`).toBeGreaterThan(0.005);
    await page.screenshot({ path: test.info().outputPath(`card-edge-${size.width}.png`) });
    await settleAnimations(page);
    const axe = await new AxeBuilder({ page }).include('[data-testid="studio-preview"]').withTags(TAGS).analyze();
    expect(axe.violations.map((v) => `${size.name} ${v.id}`)).toEqual([]);
    expect(errors, 'console errors').toEqual([]);
  });
}
