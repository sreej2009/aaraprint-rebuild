import AxeBuilder from '@axe-core/playwright';
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { Locator, Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { expect, openTool, settleAnimations, test } from './fixtures';

/**
 * BC-3's print finishes on the 3D business card (BC-4) in the production build, measured from the
 * WebGL canvas's pixels. The design: a Deep indigo front with a 40 × 20 mm rectangle in the middle
 * marked with the order's finish, and (for knock-out) a 10 × 5 mm rectangle in normal ink above it.
 * Foil is a metal layer in BC-3's colour where the mask says; Spot UV and spot gloss are a gloss
 * coat (with the wet look, raised on the Spot UV card); nothing marked shows no finish and BC-3's
 * reminder; a mask that can't be drawn goes back to 2D and says so (F7). All finish looks are
 * approximate. Widths are set per test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
    __failPlateReads?: boolean;
  }
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const CARD_W = 88.9;
const RECT = { w: 40, h: 20 };
/**
 * Measured on the production build (plan §14), with margin: silver's mean saturation 0.028,
 * holographic's 0.017 (the lab's thin film on a near-white metal reads as pale silver face-on;
 * its colour variation, 7.2° of hue spread against silver's 6.7°, is too faint to test).
 */
const PALE_MAX_SAT = 0.08;

let errors: string[] = [];
let assets: string[] = [];
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'widths are set here');
  errors = [];
  assets = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    // Headless Chrome's software WebGL logs GPU stall notes; they are not app errors.
    if (m.type() === 'error' && !/GL Driver Message|GPU stall/i.test(m.text())) errors.push(m.text());
  });
  page.on('request', (r) => {
    const url = new URL(r.url()).pathname;
    if (/\.(png|jpe?g|webp|glb|gltf|ktx2|hdr|exr|bin)$/i.test(url)) assets.push(url);
  });
});

// ------------------------------------------------------------------ helpers

function variantFor(slug: string, optionKey: string): string {
  type Json = { optionGroups: { values: { id: string; key: string }[] }[]; variants: { id: string; isDefault: boolean; optionValueIds: string[] }[] };
  const product = JSON.parse(readFileSync(`public/api/v1/catalogue/products/${slug}.json`, 'utf8')) as Json;
  const fallback = product.variants.find((v) => v.isDefault) ?? product.variants[0]!;
  const group = product.optionGroups.find((g) => g.values.some((v) => v.key === optionKey))!;
  const value = group.values.find((v) => v.key === optionKey)!;
  const others = fallback.optionValueIds.filter((id) => !group.values.some((v) => v.id === id));
  return product.variants.find((v) => v.optionValueIds.includes(value.id) && others.every((id) => v.optionValueIds.includes(id)))!.id;
}

async function openStudio(page: Page, slug: string, optionKey: string) {
  await page.goto(`/products/${slug}/design?variantId=${variantFor(slug, optionKey)}`);
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
}

const inspector = (page: Page) => page.getByRole('complementary', { name: 'Layers and properties' });
const layers = (page: Page) => page.getByRole('list', { name: 'Layers' });
const finishControl = (page: Page) => page.getByTestId('print-finish');
const saved = (page: Page) => expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
const preview = (page: Page) => page.getByRole('dialog', { name: /^(Preview|Review your design)$/ });
const dimension = (scope: Locator) => scope.getByRole('radiogroup', { name: '2D or 3D preview' });
const card3d = (scope: Locator) => scope.getByTestId('card-3d-preview');
const glCanvas = (scope: Locator) => scope.getByTestId('card-3d-canvas').locator('canvas');
const legend = (scope: Locator) => scope.getByTestId('preview-finish-legend');

async function setField(page: Page, name: string, value: string) {
  const field = inspector(page).getByRole('textbox', { name });
  await field.fill(value);
  await field.press('Enter');
}

async function setBackground(page: Page, name: string) {
  await openTool(page, 'Background');
  await page.getByRole('complementary', { name: 'Background' }).getByRole('button', { name }).click();
  await saved(page);
}

/** A rectangle W × H mm centred on the card; returns its element id (it stays selected). */
async function addCentredRect(page: Page, widthMm: number, heightMm: number): Promise<string> {
  await openTool(page, 'Shapes');
  await page.getByRole('button', { name: 'Add rectangle', exact: true }).click();
  const props = inspector(page);
  const keep = props.getByRole('button', { name: 'Keep proportions' });
  if ((await keep.getAttribute('aria-pressed')) === 'true') await keep.click();
  await setField(page, 'W, width', String(widthMm));
  await setField(page, 'H, height', String(heightMm));
  await props.getByRole('button', { name: 'Centre horizontally' }).click();
  await props.getByRole('button', { name: 'Centre vertically' }).click();
  return (await layers(page).locator('[data-layer-row][aria-pressed="true"]').getAttribute('data-id'))!;
}

async function selectLayer(page: Page, id: string) {
  await layers(page).locator(`[data-layer-row][data-id="${id}"]`).click();
}

async function mark(page: Page, id: string, finish: string) {
  await selectLayer(page, id);
  await finishControl(page).getByRole('radio', { name: finish }).click();
  await saved(page);
}

/** Deep indigo front with the 40 × 20 mm rectangle (returned) marked with `finish`, or left unmarked. */
async function finishDesign(page: Page, finish: string | null, { knockOut = false } = {}): Promise<string> {
  await setBackground(page, 'Deep indigo');
  const rect = await addCentredRect(page, RECT.w, RECT.h);
  if (finish) await mark(page, rect, finish);
  if (knockOut) await addCentredRect(page, 10, 5);
  await saved(page);
  return rect;
}

async function open3d(page: Page) {
  await page.getByTestId('preview-button').click();
  const dialog = preview(page);
  await expect(dialog).toBeVisible();
  await dimension(dialog).getByRole('radio', { name: '3D' }).click();
  await expect(card3d(dialog)).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await expect(card3d(dialog)).toHaveAttribute('data-artwork', /back front/, { timeout: 15_000 });
  // Eased turns finish within a second; then the drawing stops (render on demand).
  await page.waitForTimeout(1200);
  return dialog;
}

async function close3d(page: Page) {
  await page.keyboard.press('Escape');
  await expect(preview(page)).toHaveCount(0);
}

async function view(page: Page, dialog: Locator, name: '3/4 view' | 'Reset 3D view') {
  await dialog.getByTestId('card-3d-controls').getByRole('button', { name }).click();
  await page.waitForTimeout(1500);
}

/** Tilt the card (drag up): a smooth coat then mirrors the room's ceiling lights. */
async function tilt(page: Page, dialog: Locator) {
  const box = (await glCanvas(dialog).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  for (let i = 0; i < 2; i += 1) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 40, { steps: 8 });
    await page.mouse.up();
  }
  await page.waitForTimeout(1500);
}

interface Region {
  count: number;
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  /** Mean sRGB 0–255 and Rec. 709 luma 0–1. */
  rgb: [number, number, number];
  lum: number;
  /** Mean of (max − min) / max: 0 grey, 1 fully saturated. */
  sat: number;
  /** Spread (standard deviation, degrees) of the hue of saturated pixels: colour variation over the region. */
  hueSpread: number;
}
interface Seen {
  size: [number, number];
  card: Region;
  /** Pixels on the card that aren't indigo or blue: the finished rectangle (minus any knock-out). */
  finish: Region;
  /** The indigo card around it. */
  indigo: Region;
  /** A pixel at the card's centre. */
  centre: [number, number, number];
  png: string;
}

/** The 3D canvas, read back: the card (row by row between its indigo edges), the finished area and the indigo around it. */
async function seen(page: Page, dialog: Locator): Promise<Seen> {
  const png = (await glCanvas(dialog).screenshot()).toString('base64');
  const result = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const blue = (r: number, g: number, b: number) => b > r + 20 && b > g + 20;
    const region = () => ({ n: 0, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, r: 0, g: 0, b: 0, l: 0, s: 0, hues: [] as number[] });
    const add = (o: ReturnType<typeof region>, x: number, y: number, r: number, g: number, b: number) => {
      o.n += 1;
      o.x0 = Math.min(o.x0, x);
      o.y0 = Math.min(o.y0, y);
      o.x1 = Math.max(o.x1, x);
      o.y1 = Math.max(o.y1, y);
      o.r += r;
      o.g += g;
      o.b += b;
      o.l += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      o.s += max > 0 ? (max - min) / max : 0;
      if (max - min > 12) {
        const d = max - min;
        const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        o.hues.push(((h * 60) + 360) % 360);
      }
    };
    const card = region();
    const finish = region();
    const indigo = region();
    for (let y = 0; y < c.height; y += 1) {
      let first = -1;
      let last = -1;
      for (let x = 0; x < c.width; x += 1) {
        const i = (y * c.width + x) * 4;
        if (blue(px[i]!, px[i + 1]!, px[i + 2]!)) {
          if (first < 0) first = x;
          last = x;
        }
      }
      // A few px in from the card's edge: its anti-aliased rim is neither indigo nor finish.
      for (let x = first + 3; first >= 0 && x <= last - 3; x += 1) {
        const i = (y * c.width + x) * 4;
        const [r, g, b] = [px[i]!, px[i + 1]!, px[i + 2]!];
        add(card, x, y, r, g, b);
        if (blue(r, g, b)) {
          if (b < 150) add(indigo, x, y, r, g, b);
        } else add(finish, x, y, r, g, b);
      }
    }
    const out = (o: ReturnType<typeof region>) => {
      const mean = o.hues.length ? Math.atan2(o.hues.reduce((a, h) => a + Math.sin((h * Math.PI) / 180), 0), o.hues.reduce((a, h) => a + Math.cos((h * Math.PI) / 180), 0)) : 0;
      const spread = o.hues.length ? Math.sqrt(o.hues.reduce((a, h) => a + Math.pow(Math.atan2(Math.sin((h * Math.PI) / 180 - mean), Math.cos((h * Math.PI) / 180 - mean)), 2), 0) / o.hues.length) * (180 / Math.PI) : 0;
      return {
        count: o.n,
        box: o.n ? { x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1 } : null,
        rgb: (o.n ? [o.r / o.n, o.g / o.n, o.b / o.n].map(Math.round) : [0, 0, 0]) as [number, number, number],
        lum: o.n ? +(o.l / o.n).toFixed(3) : 0,
        sat: o.n ? +(o.s / o.n).toFixed(3) : 0,
        hueSpread: +spread.toFixed(1),
      };
    };
    const cx = card.n ? Math.round((card.x0 + card.x1) / 2) : 0;
    const cy = card.n ? Math.round((card.y0 + card.y1) / 2) : 0;
    const ci = (cy * c.width + cx) * 4;
    return { size: [c.width, c.height] as [number, number], card: out(card), finish: out(finish), indigo: out(indigo), centre: [px[ci]!, px[ci + 1]!, px[ci + 2]!] as [number, number, number] };
  }, png);
  return { ...result, png };
}

/** Pixel-by-pixel brightening of `b` over `a` (same size), inside and outside a box. */
async function gain(page: Page, a: string, b: string, inside: NonNullable<Region['box']>) {
  return page.evaluate(
    async ([x, y, box]) => {
      const load = async (d: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${d}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        return { w: c.width, d: ctx.getImageData(0, 0, c.width, c.height).data };
      };
      const [p, q] = [await load(x), await load(y)];
      let inBrighter = 0;
      let inside = 0;
      let outChanged = 0;
      let outside = 0;
      for (let i = 0; i < p.d.length; i += 4) {
        const px = (i / 4) % p.w;
        const py = Math.floor(i / 4 / p.w);
        const d = (q.d[i]! + q.d[i + 1]! + q.d[i + 2]! - p.d[i]! - p.d[i + 1]! - p.d[i + 2]!) / 3;
        const within = px >= box.x0 && px <= box.x1 && py >= box.y0 && py <= box.y1;
        // The raised coat's soft edge reaches a few px past the element.
        const near = px >= box.x0 - 6 && px <= box.x1 + 6 && py >= box.y0 - 6 && py <= box.y1 + 6;
        if (within) {
          inside += 1;
          if (d > 20) inBrighter += 1;
        } else if (!near) {
          outside += 1;
          if (Math.abs(d) > 4) outChanged += 1;
        }
      }
      return { inBrighter: inBrighter / inside, outChanged: outChanged / outside };
    },
    [a, b, inside] as const,
  );
}

// ------------------------------------------------------------------ foil

test('gold foil: in the marked rectangle only, registered, knocked out under normal ink above it, view-dependent; edits follow', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-foil', 'foil-gold');
  const rect = await finishDesign(page, 'Gold foil', { knockOut: true });

  // From here on: what 3D loads (the Studio's own icons before it don't count).
  assets = [];
  let dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:foil-gold back:none');
  await expect(glCanvas(dialog)).toHaveAttribute('data-finish-mask', 'front');
  await expect(legend(dialog)).toHaveText('Gold foil on the front: 1 element · Foil colour on screen is approximate.');
  await expect(dialog.getByText(/business card, square corners, gold foil \(approximate\) · Reference V1/)).toBeVisible();

  const face = await seen(page, dialog);
  const cardWidth = face.card.box!.x1 - face.card.box!.x0 + 6;
  const box = face.finish.box!;
  // Gold: warm, saturated, neither dark nor clipped (BC-3's gold, lit; approximate).
  const [r, g, b] = face.finish.rgb;
  expect(r, `gold ${face.finish.rgb}`).toBeGreaterThan(b + 40);
  expect(g, `gold ${face.finish.rgb}`).toBeGreaterThan(b + 10);
  expect(face.finish.lum).toBeGreaterThan(0.45);
  expect(face.finish.lum).toBeLessThan(0.95);
  // Registration: the foil's box is the rectangle's, scaled to the card, within 1.5 % of the card's width.
  const tol = 0.015 * cardWidth;
  expect(Math.abs((box.x1 - box.x0 + 1) / cardWidth - RECT.w / CARD_W), 'foil width').toBeLessThan(0.015);
  expect(Math.abs((box.x0 + box.x1) / 2 - (face.card.box!.x0 + face.card.box!.x1) / 2), 'foil centred across').toBeLessThan(tol);
  expect(Math.abs((box.y0 + box.y1) / 2 - (face.card.box!.y0 + face.card.box!.y1) / 2), 'foil centred down').toBeLessThan(tol);
  // Knock-out: the normal-ink rectangle above the foil shows its own blue, not foil.
  const [cr, , cb] = face.centre;
  expect(cb, `knock-out ${face.centre}`).toBeGreaterThan(cr + 25);

  // Metal is view-dependent, the printed indigo much less so.
  await view(page, dialog, '3/4 view');
  const turned = await seen(page, dialog);
  const foilChange = Math.abs(turned.finish.lum - face.finish.lum);
  const inkChange = Math.abs(turned.indigo.lum - face.indigo.lum);
  expect(foilChange, `foil ${face.finish.lum} → ${turned.finish.lum}, ink ${face.indigo.lum} → ${turned.indigo.lum}`).toBeGreaterThan(0.06);
  expect(foilChange).toBeGreaterThan(2 * inkChange);

  // No texture leak: switching sides and back keeps the GPU's texture count.
  const textures = await glCanvas(dialog).getAttribute('data-textures');
  const sides = dialog.getByRole('radiogroup', { name: 'Side to preview' });
  for (const side of ['Back', 'Front', 'Back', 'Front']) await sides.getByRole('radio', { name: new RegExp(`^${side}`) }).click();
  await page.waitForTimeout(1500);
  await expect(glCanvas(dialog)).toHaveAttribute('data-textures', textures!);
  await close3d(page);

  // Unmark: no foil. Undo: the foil is back.
  await mark(page, rect, 'Normal print');
  dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:none back:none');
  await expect(glCanvas(dialog)).toHaveAttribute('data-finish-mask', '');
  await expect(legend(dialog)).toContainText('Choose what to print in gold foil');
  await close3d(page);
  await page.getByRole('button', { name: /^Undo/ }).click();
  await saved(page);
  dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:foil-gold back:none');
  await expect(glCanvas(dialog)).toHaveAttribute('data-finish-mask', 'front');
  await close3d(page);

  expect(assets, 'no new files: masks and maps are made in the browser').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});

for (const look of [
  { key: 'foil-silver', radio: 'Silver foil', id: 'silver' },
  { key: 'foil-rose-gold', radio: 'Rose gold foil', id: 'rose_gold' },
  { key: 'foil-holo', radio: 'Holographic foil', id: 'holographic' },
] as const) {
  test(`${look.radio}: in its own colour, lit, neither dark nor clipped (approximate)`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openStudio(page, 'business-card-foil', look.key);
    await finishDesign(page, look.radio);
    const dialog = await open3d(page);
    await expect(card3d(dialog)).toHaveAttribute('data-print-finish', `front:foil-${look.id} back:none`);
    await expect(legend(dialog)).toHaveText(`${look.radio} on the front: 1 element · Foil colour on screen is approximate.`);
    const face = await seen(page, dialog);
    const { rgb, lum, sat, hueSpread } = face.finish;
    expect(lum, `${look.id} ${rgb}`).toBeGreaterThan(0.45);
    expect(lum, `${look.id} ${rgb}`).toBeLessThan(0.97);
    const [r, g, b] = rgb;
    if (look.id === 'silver' || look.id === 'holographic') expect(sat, `${look.id} ${rgb}, hue spread ${hueSpread}°`).toBeLessThan(PALE_MAX_SAT);
    if (look.id === 'rose_gold') expect(r - b, `rose gold ${rgb}`).toBeGreaterThan(15);
    if (look.id === 'rose_gold') expect(r - g, `rose gold ${rgb}`).toBeGreaterThan(10);
    expect(errors, 'console errors').toEqual([]);
  });
}

test('foil copied to the back prints in normal ink there (D5, U8): the 3D back shows the ink, the front the foil', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-foil', 'foil-gold');
  await finishDesign(page, 'Gold foil');
  await page.getByRole('button', { name: 'Side options' }).click();
  await page.getByRole('menuitem', { name: /Copy front to back/ }).click();
  await saved(page);
  const dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:foil-gold back:none');
  await expect(glCanvas(dialog)).toHaveAttribute('data-finish-mask', 'front');
  // Copying leaves the Studio on the back: look at the front first.
  await dialog.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Front/ }).click();
  await expect(card3d(dialog)).toHaveAttribute('data-side', 'front');
  await page.waitForTimeout(1500);
  const front = await seen(page, dialog);
  const [fr, , fb] = front.centre;
  expect(fr, `front centre ${front.centre}`).toBeGreaterThan(fb + 40);
  await dialog.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Back/ }).click();
  await expect(card3d(dialog)).toHaveAttribute('data-side', 'back');
  await page.waitForTimeout(1500);
  const back = await seen(page, dialog);
  // The rectangle's own blue (#2f5bd3), not foil.
  const [br, , bb] = back.centre;
  expect(bb, `back centre ${back.centre}`).toBeGreaterThan(br + 60);
  expect(errors, 'console errors').toEqual([]);
});

test('nothing marked: no finish on the card, no mask, BC-3’s reminder in the footer (F8)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-foil', 'foil-gold');
  await finishDesign(page, null);
  const dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:none back:none');
  await expect(glCanvas(dialog)).toHaveAttribute('data-finish-mask', '');
  await expect(card3d(dialog)).toHaveAttribute('data-artwork', 'back front');
  await expect(legend(dialog)).toHaveText('Choose what to print in gold foil: select text, a shape or a logo, then choose Gold foil under Print finish.');
  const face = await seen(page, dialog);
  // The rectangle is printed in its own blue: nothing on the card is foil.
  expect(face.finish.count, `non-blue pixels ${JSON.stringify(face.finish)}`).toBeLessThan(0.01 * face.card.count);
  expect(errors, 'console errors').toEqual([]);
});

test('a finish mask that can’t be drawn: back to 2D with its own message, never a card without its finish (F7)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (...args: Parameters<typeof original>) {
      if (window.__failPlateReads) throw new DOMException('The canvas has been tainted by cross-origin data.', 'SecurityError');
      return original.apply(this, args);
    };
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, 'business-card-foil', 'foil-gold');
  await finishDesign(page, 'Gold foil');
  await page.evaluate(() => {
    window.__failPlateReads = true;
  });
  await page.getByTestId('preview-button').click();
  const dialog = preview(page);
  await dimension(dialog).getByRole('radio', { name: '3D' }).click();
  await expect(dialog.getByTestId('preview-3d-notice')).toHaveText('The 3D preview couldn’t show your print finish, so you’re seeing the 2D preview. Your design and its finish are unchanged.', { timeout: 20_000 });
  await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await expect(card3d(dialog)).toHaveCount(0);
  await page.evaluate(() => {
    window.__failPlateReads = false;
  });
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ Spot UV and spot gloss

test('Spot UV logo only: a gloss coat on the marked rectangle that catches the light when tilted, raised; the rest unchanged', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-spot-uv', 'uv-logo');
  const rect = await finishDesign(page, null);

  // The same tilt, without and with the coat.
  let dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:none back:none');
  const flat = await seen(page, dialog);
  await tilt(page, dialog);
  const before = await seen(page, dialog);
  await close3d(page);

  await mark(page, rect, 'Spot UV');
  dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:spot-uv back:none');
  await expect(glCanvas(dialog)).toHaveAttribute('data-finish-mask', 'front');
  await expect(legend(dialog)).toHaveText('Spot UV on the front: 1 element · gloss approximate');
  await expect(dialog.getByText(/square corners, Spot UV \(approximate\) · Reference V1/)).toBeVisible();
  await tilt(page, dialog);
  const after = await seen(page, dialog);

  // The rectangle's box on the canvas: the blue the indigo card shows it in, face-on and tilted alike
  // (find it as the card's lighter blue, b ≥ 150).
  const blueBox = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let y = 0; y < c.height; y += 1)
      for (let x = 0; x < c.width; x += 1) {
        const i = (y * c.width + x) * 4;
        if (px[i + 2]! >= 150 && px[i + 2]! > px[i]! + 60) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      }
    return { x0: x0 + 4, y0: y0 + 4, x1: x1 - 4, y1: y1 - 4 };
  }, before.png);
  const result = await gain(page, before.png, after.png, blueBox);
  expect(result.inBrighter, `the coat catches the ceiling light ${JSON.stringify(result)}`).toBeGreaterThan(0.25);
  expect(result.outChanged, 'paper and ink outside the coat unchanged').toBeLessThan(0.01);
  expect(flat.card.count).toBeGreaterThan(0);
  expect(errors, 'console errors').toEqual([]);
});

test('Spot UV full coverage and front & back: the whole side coated, no mask', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [key, finish, line] of [
    ['uv-front-full', 'front:spot-uv-flood back:none', 'Spot UV on the front: the whole side · gloss approximate'],
    ['uv-both-sides', 'front:spot-uv-flood back:spot-uv-flood', 'Spot UV on the front: the whole side · gloss approximate'],
  ] as const) {
    await openStudio(page, 'business-card-spot-uv', key);
    const dialog = await open3d(page);
    await expect(card3d(dialog), key).toHaveAttribute('data-print-finish', finish);
    await expect(glCanvas(dialog), key).toHaveAttribute('data-finish-mask', '');
    await expect(card3d(dialog), key).toHaveAttribute('data-artwork', 'back front');
    await expect(legend(dialog), key).toHaveText(line);
    await close3d(page);
  }
  expect(errors, 'console errors').toEqual([]);
});

test('Premium Matte, Matte + Spot Gloss: the marked element coated (flat, F4), coated 400 gsm with matte lamination', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-premium-matte', 'lam-spot-gloss');
  await finishDesign(page, 'Spot gloss');
  const dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:spot-uv back:none');
  await expect(card3d(dialog)).toHaveAttribute('data-stock', 'coated_400');
  await expect(card3d(dialog)).toHaveAttribute('data-finish', 'matte_lam');
  await expect(glCanvas(dialog)).toHaveAttribute('data-finish-mask', 'front');
  await expect(legend(dialog)).toHaveText('Spot gloss on the front: 1 element · gloss approximate');
  expect(errors, 'console errors').toEqual([]);
});

test('Premium Matte, Soft-touch Matte: no finish, drawn as before', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-premium-matte', 'lam-soft-touch');
  const dialog = await open3d(page);
  await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'none');
  await expect(card3d(dialog)).toHaveAttribute('data-finish', 'soft_touch');
  await expect(legend(dialog)).toHaveCount(0);
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ widths and budget

for (const size of [
  { name: 'desktop 1440', width: 1440, height: 900 },
  { name: 'desktop 1280', width: 1280, height: 800 },
  { name: 'tablet 820', width: 820, height: 1180 },
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'phone 360', width: 360, height: 780 },
] as const) {
  test(`${size.name}: gold foil card fits, its footer reads, nothing scrolls sideways, axe clean`, async ({ page }) => {
    test.setTimeout(150_000);
    // The design is made at 1280 (Background is a rail tool there), then shown at the width tested.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: size.width < 400 ? 'reduce' : 'no-preference' });
    await openStudio(page, 'business-card-foil', 'foil-gold');
    await finishDesign(page, 'Gold foil');
    await page.setViewportSize({ width: size.width, height: size.height });
    const dialog = await open3d(page);
    await expect(card3d(dialog)).toHaveAttribute('data-print-finish', 'front:foil-gold back:none');
    await expect(card3d(dialog)).toHaveAttribute('data-motion', size.width < 400 ? 'reduced' : 'full');
    await expect(legend(dialog)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    for (const name of ['Turn left', 'Turn right', '3/4 view', 'Reset 3D view']) await expect(dialog.getByTestId('card-3d-controls').getByRole('button', { name })).toBeInViewport();
    const face = await seen(page, dialog);
    expect(face.finish.count, `${size.name}: foil drawn`).toBeGreaterThan(200);
    await page.screenshot({ path: test.info().outputPath(`card-foil-3d-${size.width}.png`) });
    await settleAnimations(page);
    const axe = await new AxeBuilder({ page }).include('[data-testid="studio-preview"]').withTags(TAGS).analyze();
    expect(axe.violations.map((v) => `${size.name} ${v.id}`)).toEqual([]);
    expect(errors, 'console errors').toEqual([]);
  });
}

test('budget: the card chunk stays small; the Studio bundle has no three.js', async () => {
  const dir = 'build/client/assets';
  const files = readdirSync(dir);
  const card = files.find((f) => /^card-3d-preview-.*\.js$/.test(f))!;
  const bytes = readFileSync(`${dir}/${card}`);
  expect(bytes.length, 'card-3d-preview chunk').toBeLessThanOrEqual(24 * 1024);
  expect(gzipSync(bytes).length, 'card-3d-preview chunk, gzipped').toBeLessThanOrEqual(10 * 1024);
  for (const f of files.filter((name) => /^(studio|preview-3d|root|entry)[^/]*\.js$/.test(name))) expect(readFileSync(`${dir}/${f}`, 'utf8'), f).not.toMatch(/MeshPhysicalMaterial|WebGLRenderer/);
});
