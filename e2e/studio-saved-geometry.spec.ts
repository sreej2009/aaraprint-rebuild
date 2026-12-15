import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type KonvaNamespace from 'konva';
import { expect, openTool, test } from './fixtures';

/**
 * Saved designs and Phase 1's sizing rules, in the production build (owner requirement): a design
 * saved before a rule — here a circle card stored on the old 700 px canvas (59.3 mm), as every
 * circle card was before Phase 1 — is never changed on its own. It opens exactly as saved with a
 * notice; Keep current size changes nothing and its approval stays valid (Studio and product
 * page); Apply new size resizes it as one undo step; Undo brings back the saved design and its
 * approval. Widths are set per test, so this runs in the desktop project.
 */
declare global {
  interface Window {
    Konva: typeof KonvaNamespace;
  }
}

const SLUG = 'business-card-circle';
const PROFILE = JSON.parse(readFileSync(`public/api/v1/studio/${SLUG}.json`, 'utf8')) as { print: { canvasWidthPx?: number; widthPx?: number; heightPx?: number } };

let errors: string[] = [];
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'widths are set here');
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/GL Driver Message|GPU stall/i.test(m.text())) errors.push(m.text());
  });
});

const studioReady = (page: Page) => page.waitForFunction(() => Boolean(window.Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
const canvasLabel = async (page: Page) => ((await page.getByRole('region', { name: /^Design canvas:/ }).getAttribute('aria-label')) ?? '').replace(/ /g, ' ');
const notice = (page: Page) => page.getByTestId('geometry-notice');
const review = (page: Page) => page.getByRole('dialog', { name: 'Review your design' });

type Stored = { designId: string; schemaVersion: number; approval?: { fingerprint: string }; document: { schemaVersion: number; surfaces: { print: { widthPx: number; heightPx: number } }[] } };

const storedDesigns = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Stored[]>((resolve) => {
        const req = indexedDB.open('aaraprint-studio');
        req.onsuccess = () => {
          const g = req.result.transaction('designs').objectStore('designs').getAll();
          g.onsuccess = () => {
            req.result.close();
            resolve(g.result as Stored[]);
          };
        };
      }),
  );

/** Store the saved design as the Studio saved it before Phase 1: schema v4, the profile's 700 px canvas. */
async function makeItAnOldSave(page: Page, widthPx: number, heightPx: number) {
  await page.evaluate(
    ([w, h]) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('aaraprint-studio');
        req.onsuccess = () => {
          const tx = req.result.transaction('designs', 'readwrite');
          const store = tx.objectStore('designs');
          const all = store.getAll();
          all.onsuccess = () => {
            for (const record of all.result as { schemaVersion: number; document: { schemaVersion: number; surfaces: { print: { widthPx: number; heightPx: number } }[] } }[]) {
              record.schemaVersion = 4;
              record.document.schemaVersion = 4;
              for (const surface of record.document.surfaces) {
                surface.print.widthPx = w!;
                surface.print.heightPx = h!;
              }
              store.put(record);
            }
          };
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [widthPx, heightPx],
  );
}

async function approvalInReview(page: Page): Promise<string | null> {
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(review(page)).toBeVisible();
  const status = await review(page).getByTestId('review-panel').getAttribute('data-approval');
  await review(page).getByRole('button', { name: 'Back to design' }).click();
  await expect(review(page)).toHaveCount(0);
  return status;
}

async function oldCircleDesign(page: Page): Promise<string> {
  await page.goto('/');
  await page.evaluate(async () => {
    for (const db of await indexedDB.databases()) if (db.name) await new Promise((done) => { const r = indexedDB.deleteDatabase(db.name!); r.onsuccess = r.onerror = r.onblocked = () => done(null); });
    localStorage.clear();
  });
  await page.goto(`/products/${SLUG}/design`);
  await studioReady(page);
  expect(await canvasLabel(page)).toBe('Design canvas: Front, 55 × 55 mm');
  await openTool(page, 'Background');
  await page.getByRole('complementary', { name: 'Background' }).getByRole('button', { name: 'Deep indigo' }).click();
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
  const [record] = await storedDesigns(page);
  const width = PROFILE.print.canvasWidthPx ?? PROFILE.print.widthPx ?? 700;
  await makeItAnOldSave(page, width, width);
  return record!.designId;
}

test('an old circle design opens as saved with a notice; Keep keeps it and its approval; Apply is one undo step; Undo restores the approval', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const designId = await oldCircleDesign(page);

  // Opens exactly as saved, with the notice; nothing changes on its own.
  await page.goto(`/products/${SLUG}/design?design=${designId}`);
  await studioReady(page);
  expect(await canvasLabel(page)).toBe('Design canvas: Front, 59.3 × 59.3 mm');
  await expect(notice(page)).toBeVisible();
  await expect(notice(page).getByTestId('geometry-notice-text')).toHaveText('Each side of this saved design is 59.3 × 59.3 mm, round. Your options make it 55 × 55 mm, round. Apply fits your artwork to the new size; you can undo it.');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.waitForTimeout(2000);
  expect((await storedDesigns(page))[0]!.document.surfaces[0]!.print.widthPx).toBe(700);

  // Keep: approve it at its saved size; the product page says it's approved.
  await notice(page).getByRole('button', { name: 'Keep current size' }).click();
  await expect(notice(page)).toHaveCount(0);
  expect(await canvasLabel(page)).toBe('Design canvas: Front, 59.3 × 59.3 mm');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await review(page).getByRole('button', { name: 'Approve and continue' }).click();
  await review(page).getByRole('button', { name: 'Continue as guest' }).click();
  await page.waitForURL(/\/products\/business-card-circle\?designId=/);
  await expect(page.getByTestId('attached-design')).toHaveAttribute('data-status', 'approved', { timeout: 10_000 });
  // Visiting the product page doesn't resize the saved design either.
  await page.waitForTimeout(1500);
  const afterPage = (await storedDesigns(page))[0]!;
  expect(afterPage.document.surfaces.map((s) => s.print.widthPx)).toEqual([700, 700]);
  expect(afterPage.approval?.fingerprint).toBeTruthy();

  // Back in the Studio: the notice again (Keep isn't stored in the design); the approval stands.
  await page.goto(`/products/${SLUG}/design?design=${designId}`);
  await studioReady(page);
  await expect(notice(page)).toBeVisible();
  expect(await approvalInReview(page)).toBe('approved');

  // Apply: 55 mm, one undo step; the approval is now for a different design.
  await notice(page).getByRole('button', { name: 'Apply new size' }).click();
  await expect.poll(() => canvasLabel(page)).toBe('Design canvas: Front, 55 × 55 mm');
  await expect(notice(page)).toHaveCount(0);
  await expect(page.getByTestId('measure-width')).toHaveText(/55.mm/);
  expect(await approvalInReview(page)).toBe('changed');

  // Undo: the saved size, the notice and the approval come back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => canvasLabel(page)).toBe('Design canvas: Front, 59.3 × 59.3 mm');
  await expect(notice(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  expect(await approvalInReview(page)).toBe('approved');
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
  await page.goto(`/products/${SLUG}?designId=${designId}`);
  await expect(page.getByTestId('attached-design')).toHaveAttribute('data-status', 'approved', { timeout: 10_000 });
  expect(errors, 'console errors').toEqual([]);
});

for (const size of [
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'phone 360', width: 360, height: 780 },
] as const) {
  test(`${size.name}: the notice fits, both choices are reachable, Apply works`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    const designId = await oldCircleDesign(page);
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto(`/products/${SLUG}/design?design=${designId}`);
    await studioReady(page);
    // The Studio may open a tool sheet over the canvas on phones: close it.
    await page.waitForTimeout(600);
    if (await page.getByRole('dialog').first().isVisible()) await page.keyboard.press('Escape');
    await expect(notice(page)).toBeVisible();
    for (const name of ['Apply new size', 'Keep current size']) await expect(notice(page).getByRole('button', { name })).toBeInViewport();
    const box = (await notice(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width + 0.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath(`notice-${size.width}.png`) });
    await notice(page).getByRole('button', { name: 'Apply new size' }).click();
    await expect.poll(() => canvasLabel(page)).toBe('Design canvas: Front, 55 × 55 mm');
    expect(errors, 'console errors').toEqual([]);
  });
}

/**
 * The A5 flyers' size was corrected from 105 × 148 mm to 148 × 210 mm (decision D2). These records
 * were saved and approved by the build before the correction and are stored here unedited.
 */
const SAVED_FLYERS = JSON.parse(readFileSync('src/features/product-geometry/fixtures/saved-a5-flyer-designs-v5.json', 'utf8')) as (Stored & { productSlug: string })[];

for (const record of SAVED_FLYERS) {
  test(`${record.productSlug} saved at 105 × 148 mm: opens as saved and approved; Keep, Apply and Undo`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const studio = `/products/${record.productSlug}/design`;
    // A new design is A5; opening one also creates the Studio's storage.
    await page.goto(studio);
    await studioReady(page);
    expect(await canvasLabel(page)).toBe('Design canvas: Front, 14.8 × 21 cm');
    await expect(notice(page)).toHaveCount(0);
    await openTool(page, 'Background');
    await page.getByRole('complementary', { name: 'Background' }).getByRole('button', { name: 'Deep indigo' }).click();
    await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });
    await page.evaluate(
      (saved) =>
        new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('aaraprint-studio');
          req.onsuccess = () => {
            const tx = req.result.transaction('designs', 'readwrite');
            tx.objectStore('designs').put(saved);
            tx.oncomplete = () => {
              req.result.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      record,
    );
    const stored = async () => (await storedDesigns(page)).find((r) => r.designId === record.designId)!;

    await page.goto(`${studio}?design=${record.designId}`);
    await studioReady(page);
    await expect.poll(() => canvasLabel(page)).toContain('10.5 × 14.8 cm');
    await expect(notice(page).getByRole('heading', { name: 'This product now has a different size' })).toBeVisible();
    await expect(notice(page).getByTestId('geometry-notice-text')).toHaveText('Each side of this saved design is 10.5 × 14.8 cm, rectangle. The product is now 14.8 × 21 cm, rectangle. Apply fits your artwork to the new size; you can undo it.');
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(await approvalInReview(page)).toBe('approved');
    await notice(page).getByRole('button', { name: 'Keep current size' }).click();
    await expect(notice(page)).toHaveCount(0);
    expect(await canvasLabel(page)).toContain('10.5 × 14.8 cm');

    // The product page still shows it approved, and nothing was rewritten.
    await page.goto(`/products/${record.productSlug}?designId=${record.designId}`);
    await expect(page.getByTestId('attached-design')).toHaveAttribute('data-status', 'approved', { timeout: 10_000 });
    expect((await stored()).document).toEqual(record.document);
    expect((await stored()).approval).toEqual(record.approval);

    await page.goto(`${studio}?design=${record.designId}`);
    await studioReady(page);
    await notice(page).getByRole('button', { name: 'Apply new size' }).click();
    await expect.poll(() => canvasLabel(page)).toContain('14.8 × 21 cm');
    expect(await approvalInReview(page)).toBe('changed');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => canvasLabel(page)).toContain('10.5 × 14.8 cm');
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(await approvalInReview(page)).toBe('approved');
    expect(errors, 'console errors').toEqual([]);
  });
}
