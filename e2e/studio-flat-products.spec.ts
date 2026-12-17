import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { expect, openTool, settleAnimations, test } from './fixtures';

/**
 * Phase 1 flat products in the production build: business cards' shapes (circle, oval, leaf,
 * custom cut shapes), letterheads, product stickers, roll labels and industrial safety labels.
 * For each: the option sets the design's print area and cut shape (the shared sizing function);
 * the 2D editor, Print check and proof show that size; the 3D preview draws the same size and
 * outline with the design's artwork. Widths are set per test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

let errors: string[] = [];
let threeRequests: string[] = [];
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'widths are set here');
  errors = [];
  threeRequests = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/GL Driver Message|GPU stall/i.test(m.text())) errors.push(m.text());
  });
  page.on('request', (r) => {
    const url = new URL(r.url()).pathname;
    if (/card-3d-preview|flat-3d-preview|mug-3d-preview|bottle-3d-preview|umbrella-3d-preview|\.glb$/.test(url)) threeRequests.push(url);
  });
});

// ------------------------------------------------------------------ helpers

type Json = { optionGroups: { values: { id: string; key: string }[] }[]; variants: { id: string; isDefault: boolean; optionValueIds: string[] }[] };

function variantFor(slug: string, keys: string[] = []): string {
  const product = JSON.parse(readFileSync(`public/api/v1/catalogue/products/${slug}.json`, 'utf8')) as Json;
  const fallback = product.variants.find((v) => v.isDefault) ?? product.variants[0]!;
  const wanted = product.optionGroups.map((g) => g.values.find((v) => keys.includes(v.key))?.id ?? g.values.find((v) => fallback.optionValueIds.includes(v.id))!.id);
  return product.variants.find((v) => wanted.every((id) => v.optionValueIds.includes(id)))!.id;
}

const studioReady = (page: Page) => page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));

/**
 * Storage is cleared from a same-origin file that runs none of the app. The homepage won't do: its
 * hero loads its 3D scene and the mug model once the page is idle, and the request listener above
 * would count that against the Studio ("nothing 3D before 3D is chosen").
 */
const STORAGE_PAGE = '/favicon.ico';

/** A new design: forget this browser's saved designs (a restored design keeps its own variant, M4-C). */
async function fresh(page: Page) {
  await page.goto(STORAGE_PAGE);
  await page.evaluate(async () => {
    for (const db of await indexedDB.databases()) if (db.name) await new Promise((done) => { const r = indexedDB.deleteDatabase(db.name!); r.onsuccess = r.onerror = r.onblocked = () => done(null); });
    localStorage.clear();
  });
}

async function openStudio(page: Page, slug: string, keys: string[] = []) {
  await fresh(page);
  await page.goto(`/products/${slug}/design?variantId=${variantFor(slug, keys)}`);
  await studioReady(page);
}

/** As a customer: product page → Start designing → the entry step's orientation → the Studio. */
async function startFromProductPage(page: Page, slug: string, orientation: 'Horizontal' | 'Vertical', keys: string[] = []) {
  await fresh(page);
  await page.goto(`/products/${slug}?variantId=${variantFor(slug, keys)}`);
  await page.getByRole('link', { name: /Start designing/ }).first().click();
  const entry = page.getByRole('dialog');
  await expect(entry).toBeVisible();
  await entry.getByRole('radio', { name: orientation }).click();
  await entry.getByRole('button', { name: 'Start designing' }).click();
  await studioReady(page);
}

async function saved(page: Page) {
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
}

async function setBackground(page: Page, name: string) {
  await openTool(page, 'Background');
  await page.getByRole('complementary', { name: 'Background' }).getByRole('button', { name }).click();
  await saved(page);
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

/** A 600 × 400 gradient PNG, made in the page. */
async function artwork(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600;
    c.height = 400;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 600, 400);
    g.addColorStop(0, '#1d4ed8');
    g.addColorStop(1, '#f59e0b');
    x.fillStyle = g;
    x.fillRect(0, 0, 600, 400);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  return Buffer.from(data, 'base64');
}

async function uploadArtwork(page: Page) {
  await openTool(page, 'Uploads');
  await page.getByTestId('upload-input').setInputFiles({ name: 'art.png', mimeType: 'image/png', buffer: await artwork(page) });
  await page.getByRole('button', { name: /^Add image: art\.png/ }).click();
  await saved(page);
}

/** Choose a Studio option (Product options tool). `group` is the radio group's name. */
async function chooseStudioOption(page: Page, group: string, value: string) {
  await openTool(page, 'Product options');
  await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: new RegExp(`^${value}`) }).click();
  await saved(page);
}

const footer = (page: Page) => page.getByText(/^Front · .* · \d+ DPI$/).first();

/** Print check: the trim size and shape it states, and the proof's pixel size. */
async function printCheck(page: Page): Promise<{ size: string; shape: string; proof: [number, number] }> {
  await page.getByTestId('print-check-button').click();
  const checks = page.getByRole('dialog', { name: 'Print check and proof' });
  await expect(checks).toBeVisible();
  const text = await checks.innerText();
  // Sizes use no-break spaces: compare as plain text.
  const plain = (t: string | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
  const size = plain(/Print size \(trim\)\s*([^\n]+)/.exec(text)?.[1]);
  const shape = plain(/Shape\s*\n?\s*([^\n]+)/.exec(text)?.[1]);
  const [download] = await Promise.all([page.waitForEvent('download'), checks.getByTestId('download-proof').click()]);
  const file = readFileSync((await download.path())!);
  expect(file.subarray(1, 4).toString(), 'a PNG proof').toBe('PNG');
  await page.keyboard.press('Escape');
  await expect(checks).toHaveCount(0);
  return { size, shape, proof: [file.readUInt32BE(16), file.readUInt32BE(20)] };
}

const preview = (page: Page) => page.getByRole('dialog', { name: /^(Preview|Review your design)$/ });
const dimension = (scope: Locator) => scope.getByRole('radiogroup', { name: '2D or 3D preview' });
type Kind = 'card' | 'flat';

async function open3d(page: Page, kind: Kind): Promise<Locator> {
  await page.getByTestId('preview-button').click();
  const dialog = preview(page);
  await expect(dialog).toBeVisible();
  await expect(dimension(dialog).getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true');
  await dimension(dialog).getByRole('radio', { name: '3D' }).click();
  const view = dialog.getByTestId(`${kind}-3d-preview`);
  await expect(view).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await expect(view).toHaveAttribute('data-artwork', 'back front', { timeout: 15_000 });
  await page.waitForTimeout(1000);
  return view;
}

async function close(page: Page) {
  await page.keyboard.press('Escape');
  await expect(preview(page)).toHaveCount(0);
}

const sizeOf = async (view: Locator) => ((await view.getAttribute('data-size')) ?? '').split('x').map(Number) as [number, number];

interface Seen {
  share: number;
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  /** Indigo at the four corners of its own box, 4 % in (a round or leaf outline: none). */
  corners: number;
}

/** Where the 3D canvas shows Deep indigo: how much of the middle, its box, its box corners. */
/** Sample points, as fractions of the drawn piece's box: its middle by default. */
const MIDDLE = [
  [0.42, 0.42],
  [0.58, 0.42],
  [0.42, 0.58],
  [0.58, 0.58],
  [0.5, 0.66],
];
/** Round the edge, clear of uploaded artwork placed in the middle (still inside a circle). */
const AROUND = [
  [0.5, 0.12],
  [0.5, 0.88],
  [0.14, 0.5],
  [0.86, 0.5],
  [0.3, 0.8],
];

async function seen(page: Page, scope: Locator, kind: Kind, at: number[][] = MIDDLE): Promise<Seen> {
  const png = (await scope.getByTestId(`${kind}-3d-canvas`).locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async ([data, at]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const is = (x: number, y: number) => {
      const i = (Math.round(y) * c.width + Math.round(x)) * 4;
      const [r, g, b] = [px[i]!, px[i + 1]!, px[i + 2]!];
      return b > r + 25 && b > g + 25;
    };
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let y = 0; y < c.height; y += 1)
      for (let x = 0; x < c.width; x += 1)
        if (is(x, y)) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
    const box = x0 <= x1 ? { x0, y0, x1, y1 } : null;
    // Coverage inside the drawn piece's own box (its middle, clear of any outline's cut-outs).
    const points = box
      ? at.map(([fx, fy]) => is(box.x0 + fx! * (box.x1 - box.x0), box.y0 + fy! * (box.y1 - box.y0)))
      : [false];
    let corners = 0;
    if (box) {
      const dx = (box.x1 - box.x0) * 0.04;
      const dy = (box.y1 - box.y0) * 0.04;
      for (const [x, y] of [
        [box.x0 + dx, box.y0 + dy],
        [box.x1 - dx, box.y0 + dy],
        [box.x0 + dx, box.y1 - dy],
        [box.x1 - dx, box.y1 - dy],
      ])
        if (is(x!, y!)) corners += 1;
    }
    return { share: points.filter(Boolean).length / points.length, box, corners };
  }, [png, at] as const);
}

/** The 2D editor's Deep indigo silhouette (the trim; not the paler bleed): its width ÷ height. */
async function aspect2d(page: Page, name: string): Promise<number> {
  // Close an open tool panel (it floats over the canvas).
  const pressed = page.getByRole('navigation', { name: 'Design tools' }).locator('button[aria-pressed="true"]');
  if ((await pressed.count()) > 0) await pressed.first().click();
  await expect(pressed).toHaveCount(0);
  await settleAnimations(page);
  const png = (await page.locator('#studio-canvas .konvajs-content').first().screenshot({ path: test.info().outputPath(`2d-${name}.png`) })).toString('base64');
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
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let y = 0; y < c.height; y += 1)
      for (let x = 0; x < c.width; x += 1) {
        const i = (y * c.width + x) * 4;
        // Deep indigo itself (about 46, 42, 120); text anti-aliasing fringes and the pale bleed don't match.
        if (px[i]! < 75 && px[i + 1]! < 75 && px[i + 2]! > 95 && px[i + 2]! < 150) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
      }
    return (x1 - x0 + 1) / (y1 - y0 + 1);
  }, png);
}

const aspect = (s: Seen) => (s.box ? (s.box.x1 - s.box.x0 + 1) / (s.box.y1 - s.box.y0 + 1) : 0);

const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

// ------------------------------------------------------------------ business cards

const CARD_SHAPES = [
  { name: 'circle 55 mm (default)', slug: 'business-card-circle', keys: [], size: [55, 55], footer: '55 × 55 mm', shape: 'Round', round: true },
  { name: 'circle 65 mm', slug: 'business-card-circle', keys: ['diameter-65mm'], size: [65, 65], footer: '65 × 65 mm', shape: 'Round', round: true },
  { name: 'oval, classic', slug: 'business-card-oval', keys: ['oval-classic'], size: [91.4, 55.9], footer: '91.4 × 55.9 mm', shape: 'Oval', round: true },
  { name: 'oval, elongated', slug: 'business-card-oval', keys: ['oval-elongated'], size: [101.6, 50.8], footer: '10.2 × 5.1 cm', shape: 'Oval', round: true },
  { name: 'leaf, single', slug: 'business-card-leaf', keys: ['leaf-single'], size: [76.2, 93.1], footer: '76.2 × 93.1 mm', shape: 'Die-cut outline: Single leaf', round: true },
  { name: 'leaf, double cluster', slug: 'business-card-leaf', keys: ['leaf-double-cluster'], size: [76.2, 93.1], footer: '76.2 × 93.1 mm', shape: 'Die-cut outline: Double leaf cluster', round: true },
  { name: 'leaf, branch', slug: 'business-card-leaf', keys: ['leaf-branch-silhouette'], size: [76.2, 93.1], footer: '76.2 × 93.1 mm', shape: 'Die-cut outline: Branch silhouette', round: true },
  { name: 'rounded corners 6 mm', slug: 'business-card-rounded-corner', keys: ['radius-6mm'], size: [88.9, 50.8], footer: '88.9 × 50.8 mm', shape: 'Rounded corners', round: false },
] as const;

test('business card shapes: the option sets the 2D size and outline, Print check and the 3D card match', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const card of CARD_SHAPES) {
    await openStudio(page, card.slug, [...card.keys]);
    await setBackground(page, 'Deep indigo');
    await expect(footer(page), card.name).toHaveText(`Front · ${card.footer} · 300 DPI`);
    await page.waitForTimeout(400);
    const flat = await aspect2d(page, `${card.slug}-${card.keys.join('-') || 'default'}`);
    const check = await printCheck(page);
    expect(check.size, card.name).toBe(card.footer);
    expect(check.shape, card.name).toBe(card.shape);
    const view = await open3d(page, 'card');
    const [w, h] = await sizeOf(view);
    expect(w, `${card.name}: 3D width`).toBeCloseTo(card.size[0], 0);
    expect(h, `${card.name}: 3D height`).toBeCloseTo(card.size[1], 0);
    const face = await seen(page, preview(page), 'card');
    expect(face.share, `${card.name}: artwork on the card`).toBeGreaterThanOrEqual(0.6);
    // The 3D silhouette has the 2D editor's proportions (a leaf fills its box in one direction only).
    expect(aspect(face) / flat, `${card.name}: 3D vs 2D proportions (${aspect(face).toFixed(3)} vs ${flat.toFixed(3)})`).toBeGreaterThan(0.94);
    expect(aspect(face) / flat, `${card.name}: 3D vs 2D proportions`).toBeLessThan(1.06);
    if (card.slug !== 'business-card-leaf') expect(flat / (card.size[0] / card.size[1]), `${card.name}: 2D fills its trim`).toBeCloseTo(1, 1);
    // A round, oval or leaf outline leaves its bounding box's corners empty; a card fills them.
    // (A leaf's tips may reach its box's top corners; never all four.)
    if (card.slug === 'business-card-leaf') expect(face.corners, `${card.name}: cut outline, not a rectangle`).toBeLessThan(4);
    else if (card.round) expect(face.corners, `${card.name}: cut outline, not a rectangle`).toBe(0);
    else expect(face.corners, `${card.name}: rounded rectangle`).toBe(4);
    await preview(page).getByTestId('card-3d-canvas').screenshot({ path: test.info().outputPath(`${card.slug}-${card.keys.join('-') || 'default'}.png`) });
    await close(page);
  }
  expect(errors, 'console errors').toEqual([]);
});

test('custom shape cards: the Cut shape choice sets the outline in 2D, Print check and 3D, and undoes in one step', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, 'business-card-custom-shape');
  await setBackground(page, 'Deep indigo');
  // First listed: the rounded square (the Studio profile's own area).
  await expect(footer(page)).toHaveText('Front · 84.7 × 84.7 mm · 300 DPI');
  for (const cut of [
    // corners: indigo at the outline box's corners, 4 % in. Ticket: 3 mm corners (inside); arch: a
    // round top; tag: chamfered top; circle and oval: none.
    { value: 'Ticket', footer: '88.9 × 50.8 mm', shape: 'Die-cut outline: Ticket', size: [88.9, 50.8], corners: 4 },
    { value: 'Arch', footer: '50.8 × 88.9 mm', shape: 'Die-cut outline: Arch', size: [50.8, 88.9], corners: 2 },
    { value: 'Tag', footer: '50.8 × 88.9 mm', shape: 'Die-cut outline: Tag', size: [50.8, 88.9], corners: 2 },
    { value: 'Circle', footer: '63.5 × 63.5 mm', shape: 'Round', size: [63.5, 63.5], corners: 0 },
    { value: 'Oval', footer: '88.9 × 50.8 mm', shape: 'Oval', size: [88.9, 50.8], corners: 0 },
  ] as const) {
    await chooseStudioOption(page, 'Cut shape', cut.value);
    await expect(footer(page), cut.value).toHaveText(`Front · ${cut.footer} · 300 DPI`);
    const check = await printCheck(page);
    expect(check.shape, cut.value).toBe(cut.shape);
    const view = await open3d(page, 'card');
    const [w, h] = await sizeOf(view);
    expect(w, cut.value).toBeCloseTo(cut.size[0], 0);
    expect(h, cut.value).toBeCloseTo(cut.size[1], 0);
    const face = await seen(page, preview(page), 'card');
    expect(face.share, `${cut.value}: artwork`).toBeGreaterThanOrEqual(0.6);
    expect(face.corners, `${cut.value}: outline`).toBe(cut.corners);
    await close(page);
  }
  // One undo step goes back to the previous cut shape and its size.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(footer(page)).toHaveText('Front · 63.5 × 63.5 mm · 300 DPI');
  expect(errors, 'console errors').toEqual([]);
});

test('business card journey: Vertical from the product page, heading and uploaded artwork, both sides in 3D; foil cards keep BC-4', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await startFromProductPage(page, 'business-card-standard', 'Vertical');
  await expect(footer(page)).toHaveText('Front · 50.8 × 88.9 mm · 300 DPI');
  await setBackground(page, 'Deep indigo');
  await addHeading(page, 'Aaraprint');
  await uploadArtwork(page);
  const check = await printCheck(page);
  expect(check.size).toBe('50.8 × 88.9 mm');
  expect(check.proof[1]).toBeGreaterThan(check.proof[0]);
  const view = await open3d(page, 'card');
  expect(await sizeOf(view)).toEqual([50.8, 88.9]);
  const face = await seen(page, preview(page), 'card');
  expect(aspect(face)).toBeGreaterThan((50.8 / 88.9) * 0.93);
  expect(aspect(face)).toBeLessThan((50.8 / 88.9) * 1.07);
  await preview(page).getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Back/ }).click();
  await expect(view).toHaveAttribute('data-side', 'back');
  await close(page);

  // BC-4: a foil card still opens on the 3D card with its finish (Horizontal, as before).
  await openStudio(page, 'business-card-foil');
  const foil = await open3d(page, 'card');
  await expect(foil).toHaveAttribute('data-size', '88.9x50.8');
  // Nothing marked yet: no foil areas, and BC-4's reminder to choose what to print in foil.
  await expect(foil).toHaveAttribute('data-print-finish', 'front:none back:none');
  await expect(preview(page).getByTestId('preview-finish-legend')).toContainText(/Choose what to print in .*foil/);
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ letterheads

test('letterheads: A4 portrait or landscape from the entry step, the paper weight’s sheet in 3D, front and back', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const sheet of [
    { slug: 'stationery-letterheads-standard', orientation: 'Vertical', keys: ['weight-100gsm'], footer: '21 × 29.7 cm', size: [210, 297], paper: 'bond_100', thickness: '0.11' },
    { slug: 'stationery-letterhead', orientation: 'Horizontal', keys: ['weight-120gsm'], footer: '29.7 × 21 cm', size: [297, 210], paper: 'bond_120', thickness: '0.135' },
    { slug: 'stationery-letterheads-bulk', orientation: 'Vertical', keys: [], footer: '21 × 29.7 cm', size: [210, 297], paper: 'bond_100', thickness: '0.11' },
    { slug: 'stationery-letterhead-pads-custom', orientation: 'Vertical', keys: ['weight-120gsm'], footer: '21 × 29.7 cm', size: [210, 297], paper: 'bond_120', thickness: '0.135' },
  ] as const) {
    await startFromProductPage(page, sheet.slug, sheet.orientation, [...sheet.keys]);
    await expect(footer(page), sheet.slug).toHaveText(`Front · ${sheet.footer} · 300 DPI`);
    await setBackground(page, 'Deep indigo');
    await uploadArtwork(page);
    const check = await printCheck(page);
    expect(check.size, sheet.slug).toBe(sheet.footer);
    expect(check.shape, sheet.slug).toBe('Rectangle');
    const view = await open3d(page, 'flat');
    await expect(view).toHaveAttribute('data-presentation', 'sheet');
    await expect(view).toHaveAttribute('data-material', sheet.paper);
    await expect(view).toHaveAttribute('data-thickness', sheet.thickness);
    const [w, h] = await sizeOf(view);
    expect(w, sheet.slug).toBeCloseTo(sheet.size[0], 0);
    expect(h, sheet.slug).toBeCloseTo(sheet.size[1], 0);
    await expect(preview(page).getByText(new RegExp(`3D preview on a reference ${sheet.footer.includes('21 × 29.7') ? '210 × 297' : '297 × 210'} mm letterhead, on ${sheet.paper === 'bond_100' ? '100' : '120'}gsm bond paper \\(approximate\\)`))).toBeVisible();
    const face = await seen(page, preview(page), 'flat', AROUND);
    expect(face.share, `${sheet.slug}: artwork on the sheet`).toBeGreaterThanOrEqual(0.6);
    expect(aspect(face), sheet.slug).toBeGreaterThan((sheet.size[0] / sheet.size[1]) * 0.93);
    expect(aspect(face), sheet.slug).toBeLessThan((sheet.size[0] / sheet.size[1]) * 1.07);
    await preview(page).getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: /^Back/ }).click();
    await expect(view).toHaveAttribute('data-side', 'back');
    await page.waitForTimeout(1000);
    expect((await seen(page, preview(page), 'flat')).share, `${sheet.slug}: the back is blank paper`).toBe(0);
    await preview(page).getByTestId('flat-3d-canvas').screenshot({ path: test.info().outputPath(`${sheet.slug}.png`) });
    await close(page);
  }
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ stickers and labels

test('product stickers: Shape and Material; the cut shape in 2D, Print check and 3D on its liner', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, 'sticker-label-product-packaging', ['material-polyester']);
  await setBackground(page, 'Deep indigo');
  await uploadArtwork(page);
  for (const cut of [
    { value: 'Rectangle', shape: 'Rectangle', attr: 'rectangle', corners: 4 },
    { value: 'Rounded rectangle', shape: 'Rounded corners', attr: 'rounded-rectangle', corners: 4 },
    { value: 'Circle', shape: 'Round', attr: 'ellipse', corners: 0 },
  ] as const) {
    await chooseStudioOption(page, 'Shape', cut.value);
    const check = await printCheck(page);
    expect(check.shape, cut.value).toBe(cut.shape);
    const view = await open3d(page, 'flat');
    await expect(view).toHaveAttribute('data-presentation', 'sticker');
    await expect(view).toHaveAttribute('data-shape', cut.attr);
    await expect(view).toHaveAttribute('data-material', 'polyester');
    const [w, h] = await sizeOf(view);
    if (cut.attr === 'ellipse') expect(w).toBeCloseTo(h, 1);
    const face = await seen(page, preview(page), 'flat', AROUND);
    expect(face.share, `${cut.value}: artwork on the sticker`).toBeGreaterThanOrEqual(0.6);
    expect(aspect(face), cut.value).toBeGreaterThan((w / h) * 0.93);
    expect(aspect(face), cut.value).toBeLessThan((w / h) * 1.07);
    expect(face.corners, `${cut.value}: corners`).toBe(cut.corners);
    await preview(page).getByTestId('flat-3d-canvas').screenshot({ path: test.info().outputPath(`sticker-${cut.attr}.png`) });
    await close(page);
  }
  expect(errors, 'console errors').toEqual([]);
});

test('roll labels: Shape from the catalogue; a round label is round on the roll, never a rectangle', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const roll of [
    { slug: 'label-roll-product', keys: ['shape-rect'], shape: 'Rectangle', attr: 'rectangle' },
    { slug: 'label-roll-product', keys: ['shape-rounded'], shape: 'Rounded corners', attr: 'rounded-rectangle' },
    { slug: 'label-roll-product', keys: ['shape-circle'], shape: 'Round', attr: 'ellipse' },
    { slug: 'packaging-label-roll', keys: ['shape-rect'], shape: 'Rectangle', attr: 'rectangle' },
    { slug: 'packaging-label-roll', keys: ['shape-circle'], shape: 'Round', attr: 'ellipse' },
  ] as const) {
    const name = `${roll.slug} ${roll.keys[0]}`;
    await openStudio(page, roll.slug, [...roll.keys]);
    await setBackground(page, 'Deep indigo');
    const check = await printCheck(page);
    expect(check.shape, name).toBe(roll.shape);
    const view = await open3d(page, 'flat');
    await expect(view, name).toHaveAttribute('data-presentation', 'roll');
    await expect(view, name).toHaveAttribute('data-shape', roll.attr);
    const [w, h] = await sizeOf(view);
    if (roll.attr === 'ellipse') expect(w, name).toBeCloseTo(h, 1);
    await expect(preview(page).getByText(/roll label on a roll/)).toBeVisible();
    const face = await seen(page, preview(page), 'flat');
    expect(face.box, `${name}: labels drawn`).not.toBeNull();
    await preview(page).getByRole('button', { name: '3/4 view' }).click();
    await page.waitForTimeout(1200);
    await preview(page).getByTestId('flat-3d-canvas').screenshot({ path: test.info().outputPath(`${roll.slug}-${roll.attr}.png`) });
    await close(page);
  }
  expect(errors, 'console errors').toEqual([]);
});

test('industrial safety labels: Label size presets and a custom size set the print area; material and finish in 3D', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, 'sticker-label-industrial', ['material-vinyl', 'finish-glossy']);
  await setBackground(page, 'Deep indigo');
  for (const size of [
    { preset: '100 × 50 mm', footer: '100 × 50 mm', mm: [100, 50] },
    { preset: '200 × 150 mm', footer: '20 × 15 cm', mm: [200, 150] },
  ] as const) {
    await chooseStudioOption(page, 'Label size presets', size.preset);
    await expect(footer(page), size.preset).toHaveText(`Front · ${size.footer} · 300 DPI`);
    const view = await open3d(page, 'flat');
    await expect(view).toHaveAttribute('data-presentation', 'sticker');
    await expect(view).toHaveAttribute('data-material', 'vinyl finish-glossy');
    const [w, h] = await sizeOf(view);
    expect(w, size.preset).toBeCloseTo(size.mm[0], 0);
    expect(h, size.preset).toBeCloseTo(size.mm[1], 0);
    const face = await seen(page, preview(page), 'flat');
    expect(aspect(face), size.preset).toBeGreaterThan((size.mm[0] / size.mm[1]) * 0.93);
    expect(aspect(face), size.preset).toBeLessThan((size.mm[0] / size.mm[1]) * 1.07);
    await close(page);
  }
  // A custom size, in cm as the field asks.
  await openTool(page, 'Product options');
  await page.getByRole('textbox', { name: 'Width (cm)' }).fill('12');
  await page.getByRole('textbox', { name: 'Height (cm)' }).fill('8');
  await page.getByRole('button', { name: 'Apply size' }).click();
  await saved(page);
  await expect(footer(page)).toHaveText('Front · 12 × 8 cm · 300 DPI');
  const check = await printCheck(page);
  expect(check.size).toBe('12 × 8 cm');
  const view = await open3d(page, 'flat');
  const [w, h] = await sizeOf(view);
  expect(w).toBeCloseTo(120, 0);
  expect(h).toBeCloseTo(80, 0);
  await close(page);
  expect(errors, 'console errors').toEqual([]);
});

// ------------------------------------------------------------------ phones

for (const size of [
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'phone 360', width: 360, height: 780 },
] as const) {
  test(`${size.name}: options on the phone, then each flat product fits in 3D with its controls reachable`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    // The sticker shape, chosen on the phone (More → Product options).
    await openStudio(page, 'sticker-label-product-packaging');
    // The Studio may open on the family's first tool, as a sheet over the toolbar: close it.
    await page.waitForTimeout(600);
    await settleAnimations(page);
    const open = page.getByRole('dialog').first();
    if (await open.isVisible()) {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await page.getByRole('navigation', { name: 'Design tools' }).getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('dialog', { name: 'More tools' }).getByRole('button', { name: /Product options/ }).click();
    const options = page.getByRole('dialog', { name: 'Product options' });
    await options.getByRole('radiogroup', { name: 'Shape' }).getByRole('radio', { name: /^Circle/ }).click();
    await saved(page);
    await page.keyboard.press('Escape');
    await noSidewaysScroll(page, `studio ${size.name}`);

    for (const product of [
      { slug: 'sticker-label-product-packaging', keys: [], shape: 'ellipse', presentation: 'sticker', reuse: true },
      { slug: 'label-roll-product', keys: ['shape-circle'], shape: 'ellipse', presentation: 'roll', reuse: false },
      { slug: 'stationery-letterheads-standard', keys: [], shape: 'rectangle', presentation: 'sheet', reuse: false },
      { slug: 'sticker-label-industrial', keys: [], shape: 'rectangle', presentation: 'sticker', reuse: false },
      { slug: 'business-card-leaf', keys: ['leaf-double-cluster'], shape: null, presentation: null, reuse: false },
    ] as const) {
      if (!product.reuse) await openStudio(page, product.slug, [...product.keys]);
      const kind: Kind = product.presentation ? 'flat' : 'card';
      const view = await open3d(page, kind);
      if (product.presentation) {
        await expect(view, product.slug).toHaveAttribute('data-presentation', product.presentation);
        await expect(view, product.slug).toHaveAttribute('data-shape', product.shape!);
      }
      await noSidewaysScroll(page, `3D ${product.slug} ${size.name}`);
      const dialog = preview(page);
      const controls = dialog.getByTestId(`${kind}-3d-controls`);
      for (const name of ['Turn left', 'Turn right', 'Zoom out', 'Zoom in', '3/4 view', 'Reset 3D view']) await expect(controls.getByRole('button', { name }), `${product.slug} ${name}`).toBeInViewport();
      await expect(dimension(dialog)).toBeInViewport();
      const area = (await dialog.getByTestId(`${kind}-3d-canvas`).boundingBox())!;
      expect(area.width).toBeGreaterThan(200);
      expect(area.height).toBeGreaterThan(150);
      expect(area.x + area.width).toBeLessThanOrEqual(size.width + 0.5);
      expect(await dialog.getByTestId(`${kind}-3d-canvas`).locator('canvas').evaluate((c) => getComputedStyle(c).touchAction)).toBe('none');
      await page.screenshot({ path: test.info().outputPath(`${product.slug}-${size.width}.png`) });
      if (product.slug === 'label-roll-product') {
        await settleAnimations(page);
        const axe = await new AxeBuilder({ page }).include('[data-testid="studio-preview"]').withTags(TAGS).analyze();
        expect(axe.violations.map((v) => `${size.name} ${v.id}`)).toEqual([]);
      }
      await close(page);
    }
    expect(errors, 'console errors').toEqual([]);
  });
}

// ------------------------------------------------------------------ nothing else changes

test('3D loads only when chosen; flat products load the flat drawing only, not the card’s or another product’s', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, 'label-roll-product');
  await page.getByTestId('preview-button').click();
  await expect(preview(page)).toBeVisible();
  expect(threeRequests, 'nothing 3D before 3D is chosen').toEqual([]);
  await close(page);
  await open3d(page, 'flat');
  expect(threeRequests.some((u) => u.includes('flat-3d-preview'))).toBe(true);
  expect(threeRequests.filter((u) => /card-3d-preview|mug-3d-preview|bottle-3d-preview|umbrella-3d-preview|\.glb$/.test(u)), 'no other drawing, no model file').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});
