import { readFileSync } from 'node:fs';
import { test as base, expect, type Page } from '@playwright/test';

/**
 * Pages are pre-rendered, so they are visible before React hydrates and clicks made in
 * that window are lost. This `page.goto` waits for the network to settle (scripts loaded,
 * page hydrated) so tests interact with the live app, not the static HTML.
 */
export const test = base.extend({
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      await page.waitForLoadState('networkidle');
      return response;
    };
    await provide(page);
  },
});

export { expect };

/**
 * Wait until no CSS animation or transition is running (a dialog or sheet has finished opening),
 * so checks such as axe never see half-faded text. Deterministic, unlike a fixed sleep.
 */
export async function settleAnimations(page: Page): Promise<void> {
  // Endless ones (spinners) never finish, so they don't count; nor do scroll-driven ones (the
  // homepage's reveals), which follow the scroll position rather than time.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity || !(a.timeline instanceof DocumentTimeline)),
  );
}

/**
 * The "Design it" entry step (Phase 4 M3): after "Start designing" on a product page, a new design
 * is asked for its required entry choices. Choose Horizontal and confirm, as a customer does.
 */
export async function confirmEntry(
  page: Page,
  { orientation = 'Horizontal', press = 'click', confirm = 'Start designing' }: { orientation?: 'Horizontal' | 'Vertical'; press?: 'click' | 'tap'; confirm?: string } = {},
): Promise<void> {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: orientation })[press]();
  await dialog.getByRole('button', { name: confirm })[press]();
}

/**
 * Open a Studio tool from the rail (desktop, tablet) or the phone toolbar, unless it is already
 * open: since Phase 4 M4 the Studio opens on the tool the product family's registry entry names
 * (Text for visiting cards, Product options for umbrellas, Uploads for letterheads).
 */
export async function openTool(page: Page, name: string, press: 'click' | 'tap' = 'click'): Promise<void> {
  const button = page.getByRole('navigation', { name: 'Design tools' }).getByRole('button', { name, exact: true });
  if ((await button.getAttribute('aria-pressed')) === 'true') return;
  await button[press]();
}

/**
 * Launch catalogue (src/lib/catalogue/launch.ts): a Coming Soon product page has no Start
 * designing, so a customer can't open its Studio by accident. The Studio itself is unchanged and
 * still opens at its URL, so Studio tests of those products check the product page first, then open
 * the Studio there — with the variant "Start designing" would have carried (`colour` picks the
 * variant with that option value, the rest as the default variant).
 */
export async function openComingSoonStudio(page: Page, slug: string, { colour }: { colour?: string } = {}): Promise<void> {
  await page.goto(`/products/${slug}`);
  await expect(page.getByTestId('coming-soon-panel'), slug).toBeVisible();
  await expect(page.getByRole('link', { name: /Start designing/ }), slug).toHaveCount(0);
  type Json = { optionGroups: { values: { id: string; label: string }[] }[]; variants: { id: string; isDefault: boolean; optionValueIds: string[] }[] };
  const product = JSON.parse(readFileSync(`public/api/v1/catalogue/products/${slug}.json`, 'utf8')) as Json;
  const fallback = product.variants.find((v) => v.isDefault) ?? product.variants[0]!;
  let variant = fallback;
  if (colour) {
    const group = product.optionGroups.find((g) => g.values.some((v) => v.label === colour))!;
    const value = group.values.find((v) => v.label === colour)!;
    const others = fallback.optionValueIds.filter((id) => !group.values.some((v) => v.id === id));
    variant = product.variants.find((v) => v.optionValueIds.includes(value.id) && others.every((id) => v.optionValueIds.includes(id)))!;
  }
  await page.goto(`/products/${slug}/design?variantId=${variant.id}`);
  await page.waitForFunction(() => Boolean((window as unknown as { Konva?: { stages: { container(): HTMLElement }[] } }).Konva?.stages.some((st) => st.container().closest('#studio-canvas'))));
}

/**
 * The artwork of a side as it is printed (bleed included, no guides, no product photo), as a PNG
 * data URL read from Review's Print check view. The same design at the same window size gives the
 * same picture, so tests can compare what would be printed. Leaves the editor as it was.
 */
export async function printArtwork(page: Page, side?: 'Front' | 'Back'): Promise<string> {
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Review your design' });
  await review.getByRole('radio', { name: 'Print check' }).click();
  await expect(review.getByTestId('preview-area')).toHaveAttribute('data-view', 'print');
  if (side) await review.getByRole('radiogroup', { name: 'Side to preview' }).getByRole('radio', { name: new RegExp(side) }).click();
  type PrintStage = { container(): HTMLElement; findOne(selector: string): { toDataURL(config: { pixelRatio: number }): string } | undefined };
  const read = () =>
    page.evaluate(() => {
      const { Konva } = window as unknown as { Konva: { stages: PrintStage[] } };
      const stage = Konva.stages.find((s) => s.container().classList.contains('studio-print-stage'));
      return stage?.findOne('.artwork')?.toDataURL({ pixelRatio: 2 }) ?? null;
    });
  // Settled when two reads in a row agree (the stage has its size and its side).
  let art: string | null = null;
  await expect
    .poll(async () => {
      const next = await read();
      const settled = next !== null && next === art;
      art = next;
      return settled;
    })
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect(review).toHaveCount(0);
  return art!;
}
