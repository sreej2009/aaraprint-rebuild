/**
 * Corrected print sizes (print-sizes.json), applied over the recovered site's own. Only the canvas
 * width and height change: never DPI, bleed, safe zone, prices, variants or availability.
 */
import fs from 'node:fs/promises';

const px = (mm, dpi) => Math.round((mm / 25.4) * dpi);

export async function readPrintSizes(file = new URL('./print-sizes.json', import.meta.url)) {
  return JSON.parse(await fs.readFile(file, 'utf8')).products;
}

/** Set every corrected canvas. Returns the slugs changed (none when they were already corrected). */
export function applyPrintSizes(products, records) {
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  const changed = [];
  for (const { slug, widthMm, heightMm, replacesPx } of records) {
    const print = bySlug.get(slug)?.print;
    if (!print) throw new Error(`print-sizes.json: no printable product "${slug}"`);
    const size = [px(widthMm, print.dpi), px(heightMm, print.dpi)];
    const current = [print.canvasWidthPx, print.canvasHeightPx];
    if (current.join() === size.join()) continue;
    if (current.join() !== replacesPx.join()) throw new Error(`print-sizes.json: ${slug} is ${current.join(' × ')} px, expected ${replacesPx.join(' × ')}`);
    [print.canvasWidthPx, print.canvasHeightPx] = size;
    changed.push(slug);
  }
  return changed;
}
