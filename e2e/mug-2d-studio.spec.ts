import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type KonvaNamespace from 'konva';
import { confirmEntry, expect, openTool, test } from './fixtures';

/**
 * The Classic Photo Mug's 2D Studio, in the production build: it edits on the mug photo (the
 * owner-cleared Personalised photo of the same 11oz mug, at the original's own Classic Photo print
 * box), not on the bare flat print area. The artwork stays print-space data (2700 × 1050 at
 * 300 DPI) drawn over the mug body inside the print box; Front and Back show their own artwork;
 * the ordered colours stay visible and reach 3D; everything survives a reload. Widths are set per
 * test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const SLUG = 'mug-classic-photo';
const PHOTO = '/media/products/mugs-2d/personalised.png';
const FLAT_ONLY = /product photo isn’t available here/;
const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 820, height: 1180 },
  { width: 390, height: 844 },
  { width: 360, height: 780 },
] as const;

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

const canvasRegion = (page: Page) => page.getByRole('region', { name: /^Design canvas: / });
const preview = (page: Page) => page.getByRole('dialog', { name: 'Preview' });
const saved = (page: Page) => expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
const noSidewaysScroll = async (page: Page, label: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: label }).toBeLessThanOrEqual(0);

async function openStudio(page: Page, { handle }: { handle?: 'Black' } = {}) {
  await page.goto(`/products/${SLUG}`);
  if (handle) await page.getByRole('region', { name: 'Your choices' }).getByRole('radio', { name: new RegExp(`^${handle}`) }).click();
  const start = page.getByRole('link', { name: /Start designing/ }).first();
  await start.scrollIntoViewIfNeeded();
  await start.click();
  if (await page.getByRole('dialog').isVisible().catch(() => false)) await confirmEntry(page);
  await page.waitForURL(/\/products\/mug-classic-photo\/design/);
  await mugShown(page);
}

/** The mug photo is drawn behind the artwork on the edit canvas. */
async function mugShown(page: Page) {
  await expect(canvasRegion(page)).toHaveAttribute('data-view', 'product');
  await page.waitForFunction(() => {
    const stage = window.Konva?.stages.find((st) => st.container().closest('#studio-canvas'));
    const node = stage?.findOne('.product-mockup');
    return Boolean(node && node.getClientRect().width > 20);
  });
}

/**
 * The edit canvas as drawn, sampled at points in the mug frame's px (900 × 1086; the original's
 * print box is centred at 450, 515, at most 390 × 245). Front shows the photo's left half at x 0,
 * Back its right half 176 px in.
 */
async function framePixels(page: Page, side: 'front' | 'back', points: readonly (readonly [number, number])[]): Promise<number[][]> {
  return page.evaluate(
    ({ at, pts }) => {
      const stage = window.Konva.stages.find((st) => st.container().closest('#studio-canvas'))!;
      const r = stage.findOne('.product-mockup')!.getClientRect();
      const scale = r.width / 724;
      const ctx = stage.toCanvas({ pixelRatio: 1 }).getContext('2d')!;
      return pts.map(([fx, fy]) => [...ctx.getImageData(Math.round(r.x + (fx - at) * scale), Math.round(r.y + fy * scale), 1, 1).data.slice(0, 3)]);
    },
    { at: side === 'back' ? 176 : 0, pts: points },
  );
}

// Points in the mug frame (900 × 1086 px), from the original's outlines for this photo.
// The artwork background, in the print box's upper left (2700 × 1050 fitted into 390 × 245 centred
// at 450, 515 spans x 255–645, y 439–591), clear of the heading added at the centre.
const ARTWORK = [285, 455] as const;
const ABOVE_PRINT = [450, 330] as const; // the mug body above the print box
const FRONT_INSIDE = [460, 262] as const; // inside & rim (the opening), front
const BACK_INSIDE = [439, 262] as const; // inside & rim, back
const FRONT_HANDLE = [45, 528] as const; // the handle ring (left on the front)
const BACK_HANDLE = [853, 528] as const; // the handle ring (right on the back)
const BACKGROUND = [450, 1040] as const; // below the mug: the photo's background
// The part tint is computed off the main path (a 1448 × 1086 photo); allow for slow, busy machines.
const TINT_WAIT = 15_000;
const isMarigold = (p: number[]) => p[0]! > 180 && p[1]! > 100 && p[1]! < 190 && p[2]! < 90;
const isRed = (p: number[]) => p[0]! > 120 && p[1]! < 80 && p[2]! < 80;
const isNavy = (p: number[]) => p[2]! > p[0]! + 30 && p[2]! > p[1]! + 20 && p[0]! < 90;
const isTeal = (p: number[]) => p[1]! > p[0]! + 40 && p[2]! > p[0]! + 40;
const isBlack = (p: number[]) => Math.max(...p) < 90;
// A photographed black handle has highlights (about 97 grey at the sample point).
const isDark = (p: number[]) => Math.max(...p) < 130;
const isWhitish = (p: number[]) => Math.min(...p) > 200;

/** The four part colours as drawn on one side: body, inside & rim, handle, background. */
async function mugColours(page: Page, side: 'front' | 'back') {
  const [body, inside, handle, background, artwork] = await framePixels(page, side, [
    ABOVE_PRINT,
    side === 'front' ? FRONT_INSIDE : BACK_INSIDE,
    side === 'front' ? FRONT_HANDLE : BACK_HANDLE,
    BACKGROUND,
    ARTWORK,
  ]);
  return { body: body!, inside: inside!, handle: handle!, background: background!, artwork: artwork! };
}

async function setBackground(page: Page, name: string) {
  await openTool(page, 'Background');
  await page.getByRole('complementary', { name: 'Background' }).getByRole('button', { name }).click();
  await saved(page);
}

async function editSide(page: Page, name: 'Front' | 'Back') {
  await page.getByRole('radiogroup', { name: 'Side' }).getByRole('radio', { name: new RegExp(`^${name}`) }).click();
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

/** Text on the edit canvas (Konva), as drawn. */
const canvasTexts = (page: Page) =>
  page.evaluate(() => {
    const stage = window.Konva.stages.find((st) => st.container().closest('#studio-canvas'))!;
    return stage.find('Text').map((n) => (n as unknown as { text(): string }).text());
  });

// The catalogue's own data for the Handle Colour variants (what the resolver reads; nothing hard-coded).
const catalogue = JSON.parse(readFileSync(`public/api/v1/catalogue/products/${SLUG}.json`, 'utf8')) as {
  optionGroups: { name: string; values: { id: string; label: string }[] }[];
  variants: { id: string; sku: string; priceCents: number; optionValueIds: string[] }[];
};
function handleVariant(label: 'White' | 'Black') {
  const valueId = catalogue.optionGroups.find((g) => g.name === 'Handle Colour')!.values.find((v) => v.label === label)!.id;
  const variants = catalogue.variants.filter((v) => v.optionValueIds.includes(valueId));
  expect(variants, `one ${label} variant`).toHaveLength(1);
  return variants[0]!;
}
const rupees = (cents: number) => `₹${(cents / 100).toLocaleString('en-IN')}`;
const choices = (page: Page) => page.getByRole('region', { name: 'Your choices' });
const handleControl = (page: Page) => page.getByRole('group', { name: 'Product colours' }).getByRole('radiogroup', { name: /^Handle: / });

/** Product options in the Studio: the rail (desktop, tablet) or the phone's More menu. */
async function openProductOptions(page: Page) {
  const nav = page.getByRole('navigation', { name: 'Design tools' });
  if ((await nav.getByRole('button', { name: 'Product options', exact: true }).count()) > 0) return openTool(page, 'Product options');
  await nav.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: /Product options/ }).or(page.getByRole('button', { name: /^Product options/ })).first().click();
}

async function chooseHandle(page: Page, label: 'White' | 'Black') {
  await handleControl(page).getByRole('radio', { name: new RegExp(`^${label}`) }).click();
  await expect(handleControl(page)).toHaveAccessibleName(`Handle: ${label}`);
  await saved(page);
}

/** The Studio shows the catalogue's variant for this Handle Colour: control, SKU and price. */
async function expectStudioHandle(page: Page, label: 'White' | 'Black') {
  const variant = handleVariant(label);
  await expect(handleControl(page)).toHaveAccessibleName(`Handle: ${label}`);
  await expect(handleControl(page).getByRole('radio', { name: new RegExp(`^${label}`) })).toHaveAttribute('aria-checked', 'true');
  const facts = page.getByTestId('studio-product-facts');
  await expect(facts).toContainText(`SKU ${variant.sku}`);
  await expect(facts).toContainText(rupees(variant.priceCents));
}

/** The product page shows the same Handle Colour, SKU and price. */
async function expectPageHandle(page: Page, label: 'White' | 'Black') {
  const variant = handleVariant(label);
  await expect(choices(page).getByRole('radiogroup', { name: `Handle Colour: ${label}` })).toBeVisible();
  await expect(page.locator('[data-price-summary]')).toContainText(`SKU ${variant.sku}`);
  await expect(page.locator('[data-price-summary]')).toContainText(rupees(variant.priceCents));
}

async function startDesigning(page: Page) {
  const start = page.getByRole('link', { name: /Start designing/ }).first();
  await start.scrollIntoViewIfNeeded();
  await start.click();
  if (await page.getByRole('dialog').isVisible().catch(() => false)) await confirmEntry(page);
  await page.waitForURL(/\/products\/mug-classic-photo\/design/);
  await mugShown(page);
}

/** Navy body, teal inside & rim, the handle in its catalogue colour; background and artwork untouched. */
async function expectMug(page: Page, side: 'front' | 'back', handle: 'White' | 'Black', artwork: (p: number[]) => boolean, label: string) {
  const handleOk = handle === 'Black' ? isBlack : isWhitish;
  await expect
    .poll(async () => {
      const c = await mugColours(page, side);
      return [isNavy(c.body), isTeal(c.inside), handleOk(c.handle), isWhitish(c.background), artwork(c.artwork)];
    }, { timeout: TINT_WAIT, message: `${label}: body navy, inside teal, handle ${handle.toLowerCase()}, background as photographed, artwork as designed` })
    .toEqual([true, true, true, true, true]);
}

async function expect3D(page: Page, handleHex: string) {
  await page.getByTestId('preview-button').click();
  const area = preview(page).getByTestId('preview-area');
  await expect(area).toHaveAttribute('data-view', 'product');
  await expect(area).toHaveAttribute('data-tint', 'applied');
  const dimension = preview(page).getByRole('radiogroup', { name: '2D or 3D preview' });
  await dimension.getByRole('radio', { name: '3D' }).click();
  const mug3d = preview(page).getByTestId('mug-3d-preview');
  await expect(mug3d).toHaveAttribute('data-status', 'ready', { timeout: 20_000 });
  await expect(mug3d).toHaveAttribute('data-body', '#172554');
  await expect(mug3d).toHaveAttribute('data-handle', handleHex);
  await expect(mug3d).toHaveAttribute('data-interior', '#0d9488');
  // 3D → 2D: the same tinted mug.
  await dimension.getByRole('radio', { name: '2D' }).click();
  await expect(area).toHaveAttribute('data-view', 'product');
  await expect(area).toHaveAttribute('data-tint', 'applied');
  await page.keyboard.press('Escape');
  await expect(preview(page)).toHaveCount(0);
  await mugShown(page);
}

test('Classic Photo Mug: Handle White → Black → White in the Studio through the catalogue option; SKU, price, 2D, 3D, reloads and the product page agree', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const photos: number[] = [];
  page.on('response', (r) => r.url().endsWith(PHOTO) && photos.push(r.status()));

  // 1–2 · Product page: Handle Colour White (the default) → Start designing. The Studio opens on the mug.
  await page.goto(`/products/${SLUG}`);
  await expectPageHandle(page, 'White');
  await startDesigning(page);
  expect(photos.every((s) => s === 200) && photos.length > 0, `photo ${photos}`).toBe(true);
  await expect(page.getByText(FLAT_ONLY)).toHaveCount(0);
  await expect(canvasRegion(page)).toHaveAccessibleName(/^Design canvas: Front, 22\.9\s×\s8\.9\scm, on the product$/);
  await openProductOptions(page);
  await expectStudioHandle(page, 'White');
  // Only the catalogue's handle values: no Studio handle palette, hex field or custom colour.
  const parts = page.getByRole('group', { name: 'Product colours' });
  await expect(parts.getByRole('list', { name: 'Handle presets' })).toHaveCount(0);
  await expect(handleControl(page).getByRole('radio')).toHaveCount(2);
  await expect(parts.getByRole('textbox', { name: /^Handle/ })).toHaveCount(0);
  // Shown once (the other copy is the radio group's screen-reader description).
  await expect(parts.locator('[data-catalogue-part] > span[aria-hidden="true"]', { hasText: 'Handle colour changes the mug variant and price.' })).toBeVisible();
  await expect(parts.getByText('Chosen with Handle Colour on the product page.')).toHaveCount(0);

  // Body Navy, Inside & rim Teal (Studio part colours), then artwork on both sides.
  await parts.getByRole('list', { name: 'Mug body presets' }).getByRole('button', { name: 'Navy' }).click();
  await parts.getByRole('list', { name: 'Inside & rim presets' }).getByRole('button', { name: 'Teal' }).click();
  await saved(page);
  await expect(parts.getByTestId('colour-value-name')).toHaveText(['Navy', 'White', 'Teal']);
  await expect(page.getByTestId('canvas-part-colours')).toHaveCount(0);
  await addHeading(page, 'Front side');
  await setBackground(page, 'Marigold');
  await editSide(page, 'Back');
  await mugShown(page);
  await addHeading(page, 'Back side');
  await setBackground(page, 'Red');
  await expectMug(page, 'back', 'White', isRed, 'back, white handle');
  await editSide(page, 'Front');
  await mugShown(page);
  await expectMug(page, 'front', 'White', isMarigold, 'front, white handle');

  // 3–4 · Studio: Handle → Black. The catalogue variant, SKU and price follow; 2D at once; 3D too.
  await openProductOptions(page);
  await chooseHandle(page, 'Black');
  await expectStudioHandle(page, 'Black');
  await expect(page.getByText(`Black · ${rupees(handleVariant('Black').priceCents)}`).first()).toBeVisible();
  await expect(page.getByRole('group', { name: 'Product colours' }).getByTestId('colour-value-name')).toHaveText(['Navy', 'Black', 'Teal']);
  await expectMug(page, 'front', 'Black', isMarigold, 'front, black handle');
  await editSide(page, 'Back');
  await mugShown(page);
  await expectMug(page, 'back', 'Black', isRed, 'back, black handle');
  await editSide(page, 'Front');
  await mugShown(page);
  await expect3D(page, '#171717');
  await expectMug(page, 'front', 'Black', isMarigold, 'front after 3D');

  // 5–6 · Reload the Studio: Black, and every colour, remain.
  await page.reload();
  await mugShown(page);
  await expectMug(page, 'front', 'Black', isMarigold, 'front after reload');
  await openProductOptions(page);
  await expectStudioHandle(page, 'Black');

  // 7–8 · Back to the product page: Handle Colour Black, the Black variant's SKU and price.
  await page.goto(`/products/${SLUG}`);
  await expectPageHandle(page, 'Black');

  // 9–10 · Start designing again: the Studio still shows Black.
  await startDesigning(page);
  await openProductOptions(page);
  await expectStudioHandle(page, 'Black');
  await expectMug(page, 'front', 'Black', isMarigold, 'front, designing again');

  // Black → White, the same way back.
  await chooseHandle(page, 'White');
  await expectStudioHandle(page, 'White');
  await expectMug(page, 'front', 'White', isMarigold, 'front, white again');
  await expect3D(page, '#f7f7f5');
  await page.reload();
  await mugShown(page);
  await expectMug(page, 'front', 'White', isMarigold, 'front, white after reload');
  await openProductOptions(page);
  await expectStudioHandle(page, 'White');
  await page.goto(`/products/${SLUG}`);
  await expectPageHandle(page, 'White');
});

test('Custom Mugs Black: the Studio Handle colour stays editable and is drawn on the 2D mug and in 3D', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/products/gift-mug-custom-black');
  const start = page.getByRole('link', { name: /Start designing/ }).first();
  await start.click();
  if (await page.getByRole('dialog').isVisible().catch(() => false)) await confirmEntry(page);
  await page.waitForURL(/\/products\/gift-mug-custom-black\/design/);
  await mugShown(page);
  await expect.poll(async () => isDark((await mugColours(page, 'front')).handle), { timeout: TINT_WAIT, message: 'black handle as photographed' }).toBe(true);
  await openTool(page, 'Product options');
  const parts = page.getByRole('group', { name: 'Product colours' });
  await expect(parts.locator('[data-catalogue-part]')).toHaveCount(0);
  await parts.getByRole('list', { name: 'Handle presets' }).getByRole('button', { name: 'Red' }).click();
  await saved(page);
  await expect.poll(async () => isRed((await mugColours(page, 'front')).handle), { timeout: TINT_WAIT, message: 'red handle' }).toBe(true);
  await page.getByTestId('preview-button').click();
  await preview(page).getByRole('radiogroup', { name: '2D or 3D preview' }).getByRole('radio', { name: '3D' }).click();
  await expect(preview(page).getByTestId('mug-3d-preview')).toHaveAttribute('data-handle', '#dc2626', { timeout: 20_000 });
});

for (const { width, height } of WIDTHS) {
  test(`10 · ${width} px: the mug is shown, Front/Back, the tools and the Handle work, nothing scrolls sideways`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await openStudio(page);
    await expect(page.getByText(FLAT_ONLY)).toHaveCount(0);
    // The mug is on screen, not off to one side.
    const visible = await page.evaluate(() => {
      const stage = window.Konva.stages.find((st) => st.container().closest('#studio-canvas'))!;
      const r = stage.findOne('.product-mockup')!.getClientRect();
      const box = stage.container().getBoundingClientRect();
      return r.width > 40 && r.x + r.width > 0 && r.x < box.width && r.y + r.height > 0 && r.y < box.height;
    });
    expect(visible, `${width} mug on screen`).toBe(true);
    // Artwork tools work on the mug: a heading on the front only.
    await addHeading(page, `Front ${width}`);
    await expect.poll(() => canvasTexts(page)).toContain(`Front ${width}`);
    const side = page.getByRole('radiogroup', { name: 'Side' });
    await side.getByRole('radio', { name: /^Back/ }).click();
    await expect(side.getByRole('radio', { name: /^Back/ })).toHaveAttribute('aria-checked', 'true');
    await mugShown(page);
    await expect.poll(() => canvasTexts(page)).not.toContain(`Front ${width}`);
    await side.getByRole('radio', { name: /^Front/ }).click();
    await mugShown(page);
    await expect.poll(() => canvasTexts(page)).toContain(`Front ${width}`);
    await expect(side.getByRole('radio', { name: /^Front, 1 item/ })).toBeVisible();
    // The Handle: the catalogue values, usable at this width; the mug's handle follows.
    await openProductOptions(page);
    await chooseHandle(page, 'Black');
    await expectStudioHandle(page, 'Black');
    await noSidewaysScroll(page, `${width} studio with Product options`);
    const sheet = page.getByRole('dialog', { name: 'Product options' });
    if ((await sheet.count()) > 0) {
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
    }
    await mugShown(page);
    await expect.poll(async () => isBlack((await mugColours(page, 'front')).handle), { timeout: TINT_WAIT, message: `${width} black handle` }).toBe(true);
    await noSidewaysScroll(page, `${width} studio`);
  });
}
