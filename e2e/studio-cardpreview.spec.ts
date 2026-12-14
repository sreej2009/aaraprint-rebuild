import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { expect, openTool, settleAnimations, test } from './fixtures';

/**
 * The plain business cards' 3D preview (BC-1) in the production build. The card is generated in
 * the browser at the design's real size, with the stock's thickness, the finish's material and the
 * product's corners; there is no model file. 2D stays the default; 3D loads only when chosen and
 * shows the design's Front artwork on the card's front face and its Back artwork on the back face.
 * No WebGL or a drawing that fails falls back to 2D. Cards outside BC-1, BC-2 and BC-4 get no 3D choice
 * (BC-4's foil and Spot UV are tested in studio-cardfinish3d.spec.ts), except the Phase 1 shaped
 * cards (studio-flat-products.spec.ts).
 * WebGL drawing is checked by its pixels. Widths are set per test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const SLUG = 'business-card-standard';
const MODEL = 'business-card-parametric@1.2.0';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const WIDTHS = [
  { name: 'desktop 1440', width: 1440, height: 900 },
  { name: 'desktop 1280', width: 1280, height: 800 },
  { name: 'tablet 820', width: 820, height: 1180 },
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'phone 360', width: 360, height: 780 },
] as const;

/** The 12 BC-1 cards and what each draws by default. */
const BC1 = [
  { slug: 'business-card-standard', stock: 'coated_350', finish: 'matte_lam', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-classic', stock: 'uncoated_300', finish: 'uncoated', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-bulk', stock: 'coated_350', finish: 'matte_lam', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-matte', stock: 'coated_300', finish: 'matte_lam', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-glossy', stock: 'coated_350', finish: 'gloss_lam', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-premium-matte', stock: 'coated_400', finish: 'soft_touch', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-velvet-touch', stock: 'coated_350', finish: 'soft_touch', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-premium-plus', stock: 'coated_400', finish: 'matte_lam', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-qr-code', stock: 'coated_350', finish: 'matte_lam', size: '88.9x50.8', corners: '0' },
  { slug: 'business-card-rounded-corner', stock: 'coated_350', finish: 'matte_lam', size: '88.9x50.8', corners: null },
  { slug: 'business-card-square', stock: 'coated_350', finish: 'matte_lam', size: '66.04x66.04', corners: '0' },
  { slug: 'business-card-linen-textured', stock: 'linen_300', finish: 'uncoated', size: '88.9x50.8', corners: '0' },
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
    // The 3D drawings, the shared three.js chunk (named after its first module), models and the linen tile.
    if (/scene-kit|use-artwork-canvases|card-3d-preview|umbrella-3d-preview|bottle-3d-preview|mug-3d-preview|\.glb$|linen-normal/.test(url)) threeRequests.push(url);
  });
});

// ------------------------------------------------------------------ helpers

const preview = (page: Page) => page.getByRole('dialog', { name: /^(Preview|Review your design)$/ });
const dimension = (scope: Locator) => scope.getByRole('radiogroup', { name: '2D or 3D preview' });
const card3d = (scope: Locator) => scope.getByTestId('card-3d-preview');
const previewSides = (scope: Locator) => scope.getByRole('radiogroup', { name: 'Side to preview' });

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

/** Front: a heading on Deep indigo. Back: a heading on Red. */
async function frontAndBack(page: Page) {
  await addHeading(page, 'Front side');
  await setBackground(page, 'Deep indigo');
  await editSide(page, 'Back');
  await addHeading(page, 'Back side');
  await setBackground(page, 'Red');
  await editSide(page, 'Front');
}

/** The editor's elements, per side, as the 2D Studio has them. */
const editorElements = (page: Page) =>
  page.evaluate(() => {
    const st = window.Konva.stages.find((s) => s.container().closest('#studio-canvas'))!;
    return st.find('.element').map((n) => n.id());
  });

async function openPreview(page: Page) {
  await page.getByTestId('preview-button').click();
  await expect(preview(page)).toBeVisible();
}

async function choose3d(scope: Locator) {
  await dimension(scope).getByRole('radio', { name: '3D' }).click();
  await expect(card3d(scope)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
}

async function artworkDrawn(scope: Locator) {
  await expect(card3d(scope)).toHaveAttribute('data-artwork', 'back front', { timeout: 15_000 });
}

async function settle3d(page: Page) {
  // Eased turns finish within a second; then the drawing stops (render on demand).
  await page.waitForTimeout(1000);
}

async function previewSide(page: Page, scope: Locator, name: 'Front' | 'Back') {
  await previewSides(scope).getByRole('radio', { name: new RegExp(`^${name}`) }).click();
  await expect(card3d(scope)).toHaveAttribute('data-side', name.toLowerCase());
  await settle3d(page);
}

type Kind = 'indigo' | 'red';
interface Seen {
  /** Share of the sample points inside the card that show the colour. */
  share: number;
  /** The colour's bounding box on the canvas, in px, and the canvas size. */
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  size: [number, number];
  /**
   * How far the corners cut in, top and bottom, in px: half the difference between the colour's
   * width 14 rows in from the card's edge and 2 rows in. About 0 for square corners (whatever
   * the perspective), tens of px for round ones.
   */
  rounding: [number, number];
  samples: string;
}

/** Where the 3D canvas shows the artwork colour: how much of the card, its box and its corners. */
async function seen(page: Page, scope: Locator, kind: Kind): Promise<Seen> {
  const png = (await scope.getByTestId('card-3d-canvas').locator('canvas').screenshot()).toString('base64');
  return page.evaluate(
    async ([data, k]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, c.width, c.height).data;
      const at = (x: number, y: number) => {
        const i = (Math.round(y) * c.width + Math.round(x)) * 4;
        return [px[i]!, px[i + 1]!, px[i + 2]!];
      };
      const is = ([r, g, b]: number[]) => (k === 'indigo' ? b! > r! + 25 && b! > g! + 25 : r! > g! + 60 && r! > b! + 60);
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let y = 0; y < c.height; y += 1)
        for (let x = 0; x < c.width; x += 1)
          if (is(at(x, y))) {
            x0 = Math.min(x0, x);
            y0 = Math.min(y0, y);
            x1 = Math.max(x1, x);
            y1 = Math.max(y1, y);
          }
      // Sample a grid over the middle of the view (where the card is), away from a centred heading.
      const points = [
        [0.36, 0.44],
        [0.64, 0.44],
        [0.36, 0.56],
        [0.64, 0.56],
        [0.3, 0.5],
        [0.7, 0.5],
        [0.42, 0.53],
        [0.58, 0.47],
      ].map(([fx, fy]) => at(fx! * (c.width - 1), fy! * (c.height - 1)));
      const box = x0 <= x1 ? { x0, y0, x1, y1 } : null;
      const span = (y: number) => {
        let first = -1;
        let last = -1;
        for (let x = 0; x < c.width; x += 1)
          if (is(at(x, y))) {
            if (first < 0) first = x;
            last = x;
          }
        return first < 0 ? 0 : last - first + 1;
      };
      const rounding: [number, number] = box ? [(span(box.y0 + 14) - span(box.y0 + 2)) / 2, (span(box.y1 - 14) - span(box.y1 - 2)) / 2] : [0, 0];
      return { share: points.filter(is).length / points.length, box, size: [c.width, c.height] as [number, number], rounding, samples: JSON.stringify(points) };
    },
    [png, kind] as const,
  );
}

const aspect = (s: Seen) => (s.box ? (s.box.x1 - s.box.x0 + 1) / (s.box.y1 - s.box.y0 + 1) : 0);

// ------------------------------------------------------------------ the whole journey

test('a card design in 2D and 3D: front on the front face, back on the back, switching, edits, the same design in 2D', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page);
  expect(threeRequests, 'nothing 3D in the Studio').toEqual([]);
  await frontAndBack(page);
  const editorBefore = await editorElements(page);

  // Preview opens on 2D; still nothing 3D.
  await openPreview(page);
  const dialog = preview(page);
  await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  const view2d = await dialog.getByTestId('preview-area').getAttribute('data-view');
  const label2d = await dialog.getByTestId('preview-area').getAttribute('aria-label');
  expect(threeRequests).toEqual([]);

  // 3D: the card's own chunk loads now; no model file, no other product's drawing, no linen tile for a smooth card.
  await choose3d(dialog);
  expect(threeRequests.some((u) => u.includes('card-3d-preview'))).toBe(true);
  expect(threeRequests.some((u) => /scene-kit|use-artwork-canvases/.test(u)), 'three.js, now').toBe(true);
  expect(threeRequests.filter((u) => u.endsWith('.glb')), 'no model file: the card is generated').toEqual([]);
  expect(threeRequests.some((u) => /mug-3d-preview|bottle-3d-preview|umbrella-3d-preview/.test(u)), 'no other drawing').toBe(false);
  expect(threeRequests.some((u) => u.includes('linen-normal')), 'no linen tile for a smooth card').toBe(false);
  const c3d = card3d(dialog);
  await expect(c3d).toHaveAttribute('data-model', MODEL);
  await expect(c3d).toHaveAttribute('data-size', '88.9x50.8');
  await expect(c3d).toHaveAttribute('data-corner-radius', '0');
  await expect(c3d).toHaveAttribute('data-thickness', '0.43');
  await expect(c3d).toHaveAttribute('data-finish', 'matte_lam');
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('aria-label', /^Front side on the 3D business card: /);
  await expect(dialog.getByText(/3D preview on a reference 88\.9 × 50\.8 mm business card, square corners · Reference V1 — supplier stock and finish specifications pending\./)).toBeVisible();
  await expect(dialog.getByRole('application', { name: /^Front artwork on a 3D reference business card\./ })).toBeVisible();

  // Front artwork on the front face: indigo across the card; the card has the trim's proportions and square corners.
  await artworkDrawn(dialog);
  await settle3d(page);
  let front = await seen(page, dialog, 'indigo');
  expect(front.share, `front artwork ${front.samples}`).toBeGreaterThanOrEqual(0.75);
  expect(aspect(front), `front proportions ${JSON.stringify(front.box)}`).toBeGreaterThan((88.9 / 50.8) * 0.95);
  expect(aspect(front)).toBeLessThan((88.9 / 50.8) * 1.05);
  for (const cut of front.rounding) expect(cut, `square corners ${front.rounding}`).toBeLessThan(3);
  // Not clipped: the card is wholly inside the view, with room around it.
  expect(front.box!.x0).toBeGreaterThan(front.size[0] * 0.05);
  expect(front.box!.x1).toBeLessThan(front.size[0] * 0.95);
  expect(front.box!.y0).toBeGreaterThan(front.size[1] * 0.05);
  expect(front.box!.y1).toBeLessThan(front.size[1] * 0.95);
  expect((await seen(page, dialog, 'red')).share, 'no back artwork on the front').toBe(0);

  // Back artwork on the back face; then Front ↔ Back, repeatedly, never swapped.
  for (let round = 1; round <= 3; round += 1) {
    await previewSide(page, dialog, 'Back');
    const back = await seen(page, dialog, 'red');
    expect(back.share, `round ${round}: back ${back.samples}`).toBeGreaterThanOrEqual(0.75);
    expect((await seen(page, dialog, 'indigo')).share, `round ${round}: no front on the back`).toBe(0);
    await previewSide(page, dialog, 'Front');
    front = await seen(page, dialog, 'indigo');
    expect(front.share, `round ${round}: front ${front.samples}`).toBeGreaterThanOrEqual(0.75);
  }

  // 3/4 view: the card turned (narrower on screen); Reset faces it again.
  await dialog.getByRole('button', { name: '3/4 view' }).click();
  await settle3d(page);
  const turned = await seen(page, dialog, 'indigo');
  expect(aspect(turned), 'the 3/4 view turned the card').toBeLessThan(aspect(front) * 0.9);
  await dialog.getByRole('button', { name: 'Reset 3D view' }).click();
  await settle3d(page);
  expect(aspect(await seen(page, dialog, 'indigo'))).toBeCloseTo(aspect(front), 1);

  // 3D → 2D on the Back: the 2D preview, on the side chosen, as before 3D.
  await previewSide(page, dialog, 'Back');
  await dimension(dialog).getByRole('radio', { name: '2D' }).click();
  await expect(c3d).toHaveCount(0);
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('data-view', view2d!);
  await expect(previewSides(dialog).getByRole('radio', { name: /^Back/ })).toHaveAttribute('aria-checked', 'true');
  await previewSides(dialog).getByRole('radio', { name: /^Front/ }).click();
  await expect(dialog.getByTestId('preview-area')).toHaveAttribute('aria-label', label2d!);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  // The 2D editor's design is untouched by 3D.
  expect(await editorElements(page)).toEqual(editorBefore);
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved');

  // Edit the Front (a new background); 3D shows the edit, the Back unchanged.
  await setBackground(page, 'Red');
  await openPreview(page);
  await choose3d(preview(page));
  await artworkDrawn(preview(page));
  await settle3d(page);
  expect((await seen(page, preview(page), 'red')).share, 'the edited front').toBeGreaterThanOrEqual(0.75);
  await page.keyboard.press('Escape');

  // Reload: 2D first again, then 3D with the saved design.
  await page.reload();
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
  await openPreview(page);
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await choose3d(preview(page));
  await artworkDrawn(preview(page));
  await settle3d(page);
  expect((await seen(page, preview(page), 'red')).share, 'front after reload').toBeGreaterThanOrEqual(0.75);
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ products and options

test('all 12 BC-1 cards: 3D loads with each product’s stock, finish, size and corners', async ({ page }, info) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const card of BC1) {
    threeRequests = [];
    await openStudio(page, card.slug);
    await setBackground(page, 'Deep indigo');
    await openPreview(page);
    await choose3d(preview(page));
    const c3d = card3d(preview(page));
    await expect(c3d, card.slug).toHaveAttribute('data-stock', card.stock);
    await expect(c3d, card.slug).toHaveAttribute('data-finish', card.finish);
    await expect(c3d, card.slug).toHaveAttribute('data-size', card.size);
    if (card.corners) await expect(c3d, card.slug).toHaveAttribute('data-corner-radius', card.corners);
    await expect(c3d, card.slug).toHaveAttribute('data-texture', card.slug === 'business-card-linen-textured' ? 'linen' : 'none');
    await artworkDrawn(preview(page));
    await settle3d(page);
    const face = await seen(page, preview(page), 'indigo');
    expect(face.share, `${card.slug}: artwork on the card ${face.samples}`).toBeGreaterThanOrEqual(0.75);
    const [w, h] = card.size.split('x').map(Number) as [number, number];
    expect(aspect(face), `${card.slug}: proportions`).toBeGreaterThan((w / h) * 0.95);
    expect(aspect(face), `${card.slug}: proportions`).toBeLessThan((w / h) * 1.05);
    expect(threeRequests.some((u) => u.includes('linen-normal')), `${card.slug}: linen tile`).toBe(card.slug === 'business-card-linen-textured');
    await preview(page).getByTestId('card-3d-canvas').screenshot({ path: info.outputPath(`${card.slug}.png`) });
    await page.keyboard.press('Escape');
    await expect(preview(page)).toHaveCount(0);
  }
  expect(errors, 'console errors').toEqual([]);
});

test('Corner Radius 6 mm: the 3D card has 6 mm round corners; the footer says so', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-rounded-corner', { optionKey: 'radius-6mm' });
  await setBackground(page, 'Deep indigo');
  await openPreview(page);
  await choose3d(preview(page));
  await expect(card3d(preview(page))).toHaveAttribute('data-corner-radius', '6');
  await expect(preview(page).getByText(/88\.9 × 50\.8 mm business card, 6 mm rounded corners ·/)).toBeVisible();
  await artworkDrawn(preview(page));
  await settle3d(page);
  const face = await seen(page, preview(page), 'indigo');
  expect(face.share).toBeGreaterThanOrEqual(0.75);
  for (const cut of face.rounding) expect(cut, `round corners ${face.rounding}`).toBeGreaterThan(8);
  expect(errors, 'console errors').toEqual([]);
});

test('spot gloss is drawn in 3D since BC-4 (F9): Matte + Spot Gloss opens on the 3D card', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, 'business-card-premium-matte', { optionKey: 'lam-spot-gloss' });
  await openPreview(page);
  await choose3d(preview(page));
  await expect(card3d(preview(page))).toHaveAttribute('data-stock', 'coated_400');
  await expect(card3d(preview(page))).toHaveAttribute('data-finish', 'matte_lam');
  // Nothing marked yet: no finish on the card, and BC-3's reminder (F8).
  await expect(card3d(preview(page))).toHaveAttribute('data-print-finish', 'front:none back:none');
  await expect(preview(page).getByTestId('preview-finish-legend')).toContainText('Choose what to print in spot gloss');
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ fallback

test('without WebGL: 3D says so, stays on 2D and loads nothing 3D', async ({ page }) => {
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
  expect(threeRequests, 'nothing 3D loaded').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});

test('the 3D drawing fails to load: back to 2D with a message; the design is unchanged', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route(/card-3d-preview[^/]*\.js$/, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page);
  await addHeading(page, 'Still here');
  const before = await editorElements(page);
  await openPreview(page);
  await dimension(preview(page)).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByTestId('preview-3d-notice')).toContainText('couldn’t be loaded', { timeout: 20_000 });
  await expect(dimension(preview(page)).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(preview(page)).toHaveCount(0);
  expect(await editorElements(page)).toEqual(before);
  await saved(page);
});

test('cards outside BC-1, BC-2 and BC-4 offer no 3D and load nothing 3D (Raised Foil stays 2D, F11)', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const slug of ['business-card-raised-foil', 'business-card-kraft', 'business-card-pearl']) {
    await page.goto(`/products/${slug}/design`);
    await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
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
  test(`${size.name}: the card fits, Front/Back switch, nothing scrolls sideways, controls are reachable`, async ({ page }) => {
    test.setTimeout(90_000);
    // The design is made at 1280 (Background is a rail tool there), then shown at the width tested.
    await page.setViewportSize({ width: 1280, height: 800 });
    await openStudio(page);
    await frontAndBack(page);
    await page.setViewportSize({ width: size.width, height: size.height });
    await noSidewaysScroll(page, `studio ${size.name}`);
    await openPreview(page);
    const dialog = preview(page);
    await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
    await choose3d(dialog);
    await artworkDrawn(dialog);
    await noSidewaysScroll(page, `3D ${size.name}`);
    const controls = dialog.getByTestId('card-3d-controls');
    for (const name of ['Turn left', 'Turn right', 'Zoom out', 'Zoom in', '3/4 view', 'Reset 3D view']) await expect(controls.getByRole('button', { name })).toBeInViewport();
    await expect(dimension(dialog)).toBeInViewport();
    const area = (await dialog.getByTestId('card-3d-canvas').boundingBox())!;
    const canvas = (await dialog.getByTestId('card-3d-canvas').locator('canvas').boundingBox())!;
    expect(area.width).toBeGreaterThan(200);
    expect(area.height).toBeGreaterThan(150);
    expect(area.x).toBeGreaterThanOrEqual(0);
    expect(area.x + area.width).toBeLessThanOrEqual(size.width + 0.5);
    expect(canvas.x).toBeGreaterThanOrEqual(area.x - 0.5);
    expect(canvas.x + canvas.width).toBeLessThanOrEqual(area.x + area.width + 0.5);
    expect(canvas.y + canvas.height).toBeLessThanOrEqual(area.y + area.height + 0.5);
    // The whole card is in view, the right way round, with its proportions.
    await settle3d(page);
    const front = await seen(page, dialog, 'indigo');
    expect(front.share, `${size.name}: front artwork ${front.samples}`).toBeGreaterThanOrEqual(0.75);
    expect(aspect(front)).toBeGreaterThan((88.9 / 50.8) * 0.95);
    expect(aspect(front)).toBeLessThan((88.9 / 50.8) * 1.05);
    expect(front.box!.x0).toBeGreaterThan(0);
    expect(front.box!.x1).toBeLessThan(front.size[0] - 1);
    await previewSide(page, dialog, 'Back');
    const back = await seen(page, dialog, 'red');
    expect(back.share, `${size.name}: back artwork ${back.samples}`).toBeGreaterThanOrEqual(0.75);
    await previewSide(page, dialog, 'Front');
    expect(await dialog.getByTestId('card-3d-canvas').locator('canvas').evaluate((c) => getComputedStyle(c).touchAction)).toBe('none');
    await noSidewaysScroll(page, `3D back and front ${size.name}`);
    await page.screenshot({ path: test.info().outputPath(`card-3d-${size.width}.png`) });
    await settleAnimations(page);
    const axe = await new AxeBuilder({ page }).include('[data-testid="studio-preview"]').withTags(TAGS).analyze();
    expect(axe.violations.map((v) => `${size.name} ${v.id}`)).toEqual([]);
    expect(errors, 'console errors').toEqual([]);
  });
}
