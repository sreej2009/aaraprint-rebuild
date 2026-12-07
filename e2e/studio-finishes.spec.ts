import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import type { Download, Locator, Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { expect, openTool, settleAnimations, test } from './fixtures';

/**
 * Print finishes (BC-3) in the production build: foil, Spot UV and spot gloss marked on editable
 * elements, drawn as their approximate look, as the finish plate (black = finish, knock-outs by
 * artwork above it, U10) and as the ink plate (ink left out under foil, D6 — provisional), read
 * back from the real Konva canvas and from the proof PNG. Front only for foil, Spot UV logo-only
 * and spot gloss (D5, U1); a finish copied to the back prints in normal ink with a warning (U8);
 * approval waits until something is marked (D7, U2). Widths are set per test (desktop project).
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const WIDTHS = [
  { name: 'desktop 1440', width: 1440, height: 900 },
  { name: 'desktop 1280', width: 1280, height: 800 },
  { name: 'tablet 820', width: 820, height: 1180 },
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'phone 360', width: 360, height: 780 },
] as const;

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

// ------------------------------------------------------------------ helpers

type Rgba = [number, number, number, number];
type Box = { x: number; y: number; width: number; height: number };

function variantFor(slug: string, optionKey: string): string {
  type Json = { optionGroups: { values: { id: string; key: string }[] }[]; variants: { id: string; isDefault: boolean; optionValueIds: string[] }[] };
  const product = JSON.parse(readFileSync(`public/api/v1/catalogue/products/${slug}.json`, 'utf8')) as Json;
  const fallback = product.variants.find((v) => v.isDefault) ?? product.variants[0]!;
  const group = product.optionGroups.find((g) => g.values.some((v) => v.key === optionKey))!;
  const value = group.values.find((v) => v.key === optionKey)!;
  const others = fallback.optionValueIds.filter((id) => !group.values.some((v) => v.id === id));
  return product.variants.find((v) => v.optionValueIds.includes(value.id) && others.every((id) => v.optionValueIds.includes(id)))!.id;
}

async function openStudio(page: Page, slug: string, optionKey: string, { sample = false } = {}) {
  await page.goto(`/products/${slug}/design?variantId=${variantFor(slug, optionKey)}${sample ? '&sample=1' : ''}`);
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
}

const inspector = (page: Page) => page.getByRole('complementary', { name: 'Layers and properties' });
const layers = (page: Page) => page.getByRole('list', { name: 'Layers' });
const finish = (page: Page) => page.getByTestId('print-finish');
const finishView = (page: Page) => page.getByRole('radiogroup', { name: 'Finishes view' });
const saved = (page: Page) => expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });

async function setField(page: Page, name: string, value: string) {
  const field = inspector(page).getByRole('textbox', { name });
  await field.fill(value);
  await field.press('Enter');
}

/** Add a rectangle W × H mm, centred on the card; returns its element id. */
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

async function chooseView(page: Page, view: 'Look' | 'Plate' | 'Ink') {
  await finishView(page).getByRole('radio', { name: view }).click();
  await expect(finishView(page).getByRole('radio', { name: view })).toHaveAttribute('aria-checked', 'true');
}

/** An element's box on the artwork layer's canvas (device px). */
async function canvasBox(page: Page, id: string): Promise<Box> {
  return page.evaluate((elementId) => {
    const stage = window.Konva.stages.find((st) => st.container().closest('#studio-canvas'))!;
    const layer = stage.findOne<KonvaNamespace.Layer>('.artwork')!;
    const ratio = layer.getNativeCanvasElement().width / stage.width();
    const r = stage.findOne(`#${elementId}`)!.getClientRect({ skipShadow: true, skipStroke: true });
    return { x: r.x * ratio, y: r.y * ratio, width: r.width * ratio, height: r.height * ratio };
  }, id);
}

/** Pixels of the artwork layer at device px. */
async function artPixels(page: Page, points: [number, number][]): Promise<Rgba[]> {
  return page.evaluate((at) => {
    const stage = window.Konva.stages.find((st) => st.container().closest('#studio-canvas'))!;
    stage.draw();
    const canvas = stage.findOne<KonvaNamespace.Layer>('.artwork')!.getNativeCanvasElement();
    const ctx = canvas.getContext('2d')!;
    return at.map(([x, y]) => [...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data] as Rgba);
  }, points);
}

/** The bounding box of black pixels on the artwork layer inside a search box (device px). */
async function blackBox(page: Page, around: Box): Promise<Box | null> {
  return page.evaluate((b) => {
    const stage = window.Konva.stages.find((st) => st.container().closest('#studio-canvas'))!;
    stage.draw();
    const canvas = stage.findOne<KonvaNamespace.Layer>('.artwork')!.getNativeCanvasElement();
    const ctx = canvas.getContext('2d')!;
    const x0 = Math.max(0, Math.floor(b.x - 12));
    const y0 = Math.max(0, Math.floor(b.y - 12));
    const w = Math.min(canvas.width - x0, Math.ceil(b.width + 24));
    const h = Math.min(canvas.height - y0, Math.ceil(b.height + 24));
    const data = ctx.getImageData(x0, y0, w, h).data;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        if (data[i + 3]! > 128 && data[i]! < 100 && data[i + 1]! < 100 && data[i + 2]! < 100) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    return minX === Infinity ? null : { x: x0 + minX, y: y0 + minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  }, around);
}

const isBlack = ([r, g, b]: Rgba) => r < 60 && g < 60 && b < 60;
const isWhite = ([r, g, b]: Rgba) => r > 235 && g > 235 && b > 235;
const isGold = ([r, , b]: Rgba) => r > 120 && r - b > 50;

async function axe(page: Page) {
  await settleAnimations(page);
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
}

const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

async function downloadProof(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Print check and proof' });
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByTestId('download-proof').click()]);
  const file = readFileSync((await (download as Download).path())!);
  expect(file.subarray(1, 4).toString()).toBe('PNG');
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20), file };
}

async function pngPixels(page: Page, file: Buffer, points: [number, number][]): Promise<Rgba[]> {
  return page.evaluate(
    async ({ data, at }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const c = document.createElement('canvas');
      c.width = image.width;
      c.height = image.height;
      const g = c.getContext('2d')!;
      g.drawImage(image, 0, 0);
      return at.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data] as Rgba);
    },
    { data: file.toString('base64'), at: points },
  );
}

// ------------------------------------------------------------------ foil

test('foil: mark, plate with knock-out, registration, ink knock-out, undo/redo, approval, reload, back side and proof', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-foil', 'foil-gold');

  // Nothing marked: a reminder on the canvas, and Review won't approve (D7).
  await expect(page.getByTestId('finish-missing-banner')).toContainText('Choose what to print in gold foil');
  const badge = await addCentredRect(page, 60, 30);
  const icon = await addCentredRect(page, 10, 10);
  await saved(page);
  await page.getByRole('button', { name: /^(Next|Continue)$/ }).click();
  const review = page.getByRole('dialog', { name: 'Review your design' });
  await expect(review).toContainText('Choose what to print in gold foil before approving');
  await expect(review.getByRole('button', { name: 'Approve and continue' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(review).toHaveCount(0);

  // Mark the big rectangle as gold foil; the small one above it stays normal ink (a knock-out, U10).
  await layers(page).locator(`[data-id="${badge}"]`).click();
  await finish(page).getByRole('radio', { name: 'Gold foil' }).click();
  await expect(layers(page).locator(`[data-id="${badge}"]`)).toHaveAccessibleName(/, gold foil$/);
  await expect(page.getByTestId('finish-missing-banner')).toHaveCount(0);
  await saved(page);

  // Undo / redo.
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(finish(page).getByRole('radio', { name: 'Normal print' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: /^Redo/ }).click();
  await expect(finish(page).getByRole('radio', { name: 'Gold foil' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');

  const big = await canvasBox(page, badge);
  const small = await canvasBox(page, icon);
  const inBadge: [number, number] = [big.x + big.width * 0.15, big.y + big.height / 2];
  const inIcon: [number, number] = [small.x + small.width / 2, small.y + small.height / 2];
  const outside: [number, number] = [big.x + big.width / 2, big.y - 25];

  // Look: the foil element in the approximate gold; the small rectangle in its own ink.
  const look = await artPixels(page, [inBadge, inIcon]);
  expect(isGold(look[0]!), `look ${look[0]}`).toBe(true);
  expect(isGold(look[1]!) || isWhite(look[1]!), `icon ${look[1]}`).toBe(false);

  // Plate: black under the foil, white where the small rectangle knocks it out and everywhere else.
  await chooseView(page, 'Plate');
  const plate = await artPixels(page, [inBadge, inIcon, outside]);
  expect([isBlack(plate[0]!), isWhite(plate[1]!), isWhite(plate[2]!)], JSON.stringify(plate)).toEqual([true, true, true]);
  // Registration: the plate's black area is the element's own box (to a pixel, anti-aliasing aside).
  const black = (await blackBox(page, big))!;
  for (const [a, b] of [
    [black.x, big.x],
    [black.y, big.y],
    [black.x + black.width, big.x + big.width],
    [black.y + black.height, big.y + big.height],
  ] as const)
    expect(Math.abs(a - b), JSON.stringify({ black, big })).toBeLessThanOrEqual(1.5);

  // Ink: no ink under the foil (paper), the small rectangle still printed (D6, provisional).
  await chooseView(page, 'Ink');
  await expect(page.getByTestId('finish-view-note')).toHaveText('No ink under foil (provisional).');
  const ink = await artPixels(page, [inBadge, inIcon]);
  expect(isWhite(ink[0]!), `ink ${ink[0]}`).toBe(true);
  expect(isWhite(ink[1]!), `ink icon ${ink[1]}`).toBe(false);
  await chooseView(page, 'Look');

  // Print check: the provisional advice, no reminder; Review now approves.
  await page.getByTestId('print-check-button').click();
  const checks = page.getByRole('dialog', { name: 'Print check and proof' });
  await expect(checks).toContainText('Finish advice (provisional)');
  await expect(checks).not.toContainText('Nothing marked for gold foil');

  // Proof: the front, then its gold foil plate, on the print grid (1:1 here).
  const proof = await downloadProof(page);
  const margin = Math.round(1086 * 0.06);
  const top = margin + Math.round(1086 * 0.08);
  const plateX = margin + 1086 + margin;
  expect([proof.width, proof.height]).toEqual([2 * margin + 2 * 1086 + margin, 2 * margin + Math.round(1086 * 0.08) + 636 + Math.round(1086 * 0.12)]);
  // The rectangles are centred: the card's centre is (18 + 525, 18 + 300) in each panel.
  const cx = 18 + 525;
  const cy = 18 + 300;
  const [artFoil, plateFoil, plateIcon, plateOut] = await pngPixels(page, proof.file, [
    [margin + cx + 250, top + cy],
    [plateX + cx + 250, top + cy],
    [plateX + cx, top + cy],
    [plateX + cx, top + cy - 250],
  ]);
  expect(isGold(artFoil!), `proof art ${artFoil}`).toBe(true);
  expect([isBlack(plateFoil!), isWhite(plateIcon!), isWhite(plateOut!)], JSON.stringify([plateFoil, plateIcon, plateOut])).toEqual([true, true, true]);
  await page.keyboard.press('Escape');
  await expect(checks).toHaveCount(0);

  // Saved: a reload brings the finish back.
  await page.reload();
  await page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
  await expect(layers(page).locator(`[data-id="${badge}"]`)).toHaveAccessibleName(/, gold foil$/);
  await layers(page).locator(`[data-id="${badge}"]`).click();
  await expect(finish(page).getByRole('radio', { name: 'Gold foil' })).toHaveAttribute('aria-checked', 'true');

  // Copied to the back: kept, but not printed there (D5, U8) — normal ink, with a warning.
  await page.getByRole('button', { name: 'Side options' }).click();
  await page.getByRole('menuitem', { name: /Copy front to back/ }).click();
  await page.getByRole('radiogroup', { name: 'Side' }).getByRole('radio', { name: /^Back/ }).click();
  const backRow = layers(page).locator('[data-layer-row]', { has: page.getByTestId('layer-finish-badge') }).first();
  await expect(backRow).toHaveAccessibleName(/gold foil not printed on this side$/);
  await backRow.click();
  await expect(page.getByTestId('print-finish-unavailable')).toHaveText('Gold foil is available on the front only.');
  await expect(page.getByTestId('print-finish-not-printed')).toContainText('prints in normal ink');
  const backId = (await backRow.getAttribute('data-id'))!;
  await page.keyboard.press('Escape');
  const backBox = await canvasBox(page, backId);
  const inBack: [number, number] = [backBox.x + backBox.width * 0.15, backBox.y + backBox.height / 2];
  await chooseView(page, 'Plate');
  expect(isWhite((await artPixels(page, [inBack]))[0]!)).toBe(true);
  await chooseView(page, 'Ink');
  const backInk = (await artPixels(page, [inBack]))[0]!;
  expect(isWhite(backInk) || isGold(backInk), `back ink ${backInk}`).toBe(false);
});

// ------------------------------------------------------------------ spot UV and spot gloss

test('Spot UV logo only: the plate follows the marked element and the ink is unchanged', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStudio(page, 'business-card-spot-uv', 'uv-logo');
  const id = await addCentredRect(page, 40, 20);
  const before = await canvasBox(page, id);
  const at: [number, number] = [before.x + before.width / 2, before.y + before.height / 2];
  const inkBefore = (await artPixels(page, [at]))[0]!;
  await finish(page).getByRole('radio', { name: 'Spot UV' }).click();
  await expect(layers(page).locator(`[data-id="${id}"]`)).toHaveAccessibleName(/, Spot UV$/);
  await page.keyboard.press('Escape');
  await chooseView(page, 'Plate');
  expect(isBlack((await artPixels(page, [at]))[0]!)).toBe(true);
  await chooseView(page, 'Ink');
  expect((await artPixels(page, [at]))[0]).toEqual(inkBefore);
  // Back side: nothing to mark (U1).
  await page.getByRole('radiogroup', { name: 'Side' }).getByRole('radio', { name: /^Back/ }).click();
  await openTool(page, 'Text');
  await page.getByRole('button', { name: 'Add heading' }).click();
  await page.keyboard.type('Back');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('print-finish-unavailable')).toHaveText('Spot UV is available on the front only.');
});

test('Spot UV full coverage and front & back: a flood plate, nothing to mark', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [key, back] of [
    ['uv-front-full', false],
    ['uv-both-sides', true],
  ] as const) {
    await openStudio(page, 'business-card-spot-uv', key, { sample: true });
    await expect(page.getByTestId('finish-flood-notice')).toBeVisible();
    await expect(page.getByTestId('finish-missing-banner')).toHaveCount(0);
    const centre = await page.evaluate(() => {
      const stage = window.Konva.stages.find((st) => st.container().closest('#studio-canvas'))!;
      const ratio = stage.findOne<KonvaNamespace.Layer>('.artwork')!.getNativeCanvasElement().width / stage.width();
      // The trim's centre (design px 525, 300) on screen.
      return [(stage.x() + 525 * stage.scaleX()) * ratio, (stage.y() + 300 * stage.scaleY()) * ratio] as [number, number];
    });
    await chooseView(page, 'Plate');
    expect(isBlack((await artPixels(page, [centre]))[0]!), key).toBe(true);
    await expect(page.getByTestId('finish-view-note')).toHaveText('Black = Spot UV. Hatched edge: pending supplier.');
    await page.getByRole('radiogroup', { name: 'Side' }).getByRole('radio', { name: /^Back/ }).click();
    await chooseView(page, 'Plate');
    const backPixel = (await artPixels(page, [centre]))[0]!;
    expect(back ? isBlack(backPixel) : isWhite(backPixel), `${key} back ${backPixel}`).toBe(true);
  }
});

test('Premium Matte: spot gloss with Matte + Spot Gloss only; Raised Foil and Diamond have no finish controls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page, 'business-card-premium-matte', 'lam-spot-gloss', { sample: true });
  await layers(page).getByRole('button', { name: /^Riya Sharma,/ }).click();
  await finish(page).getByRole('radio', { name: 'Spot gloss' }).click();
  await expect(layers(page).getByRole('button', { name: /^Riya Sharma,/ })).toHaveAccessibleName(/, spot gloss$/);
  for (const [slug, key] of [
    ['business-card-premium-matte', 'lam-soft-touch'],
    ['business-card-raised-foil', 'qty-100'],
    ['business-card-diamond', 'qty-100'],
    ['business-card-classic', 'qty-100'],
  ] as const) {
    await openStudio(page, slug, key, { sample: true });
    await layers(page).locator('[data-layer-row]').first().click();
    await expect(page.getByTestId('print-finish'), slug).toHaveCount(0);
    await expect(page.getByTestId('finish-view'), slug).toHaveCount(0);
  }
});

// ------------------------------------------------------------------ widths

for (const size of WIDTHS) {
  test(`${size.name}: the finish choice and Finishes view are reachable; axe clean; no sideways scroll`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    await openStudio(page, 'business-card-foil', 'foil-silver', { sample: true });
    await expect(page.getByTestId('finish-missing-banner')).toBeVisible();
    await finishView(page).scrollIntoViewIfNeeded();
    await expect(finishView(page)).toBeInViewport();
    await noSidewaysScroll(page, `${size.name} studio`);
    expect(await axe(page), `${size.name} studio`).toEqual([]);

    // Select the name: from the docked layers (desktop) or the layers sheet.
    let scope: Locator = inspector(page);
    if (size.width < 768) {
      // Phones: More → Layers and properties.
      await page.getByRole('button', { name: 'More', exact: true }).click();
      await page.getByRole('dialog', { name: 'More tools' }).getByRole('button', { name: /^Layers and properties/ }).click();
      scope = page.getByRole('dialog', { name: 'Layers and properties' });
    } else if (size.width < 1280) {
      await page.getByRole('button', { name: 'Layers and properties' }).click();
      scope = page.getByRole('dialog', { name: 'Layers and properties' });
    }
    await scope.getByRole('list', { name: 'Layers' }).getByRole('button', { name: /^Riya Sharma,/ }).click();
    const radio = scope.getByTestId('print-finish').getByRole('radio', { name: 'Silver foil' });
    await radio.scrollIntoViewIfNeeded();
    await expect(radio).toBeInViewport();
    await radio.click();
    await expect(radio).toHaveAttribute('aria-checked', 'true');
    expect(await axe(page), `${size.name} properties`).toEqual([]);
    if (size.width < 1280) await page.keyboard.press('Escape');
    await expect(page.getByTestId('finish-missing-banner')).toHaveCount(0);
    // The floating toolbar's toggle (touch) says it is on.
    await expect(page.getByTestId('selection-toolbar').getByRole('button', { name: 'Silver foil' })).toHaveAttribute('aria-pressed', 'true');
    await noSidewaysScroll(page, `${size.name} marked`);
  });
}
