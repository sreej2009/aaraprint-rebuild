/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Product } from './types';

/**
 * Print sizes the owner corrected (scripts/catalogue/print-sizes.json). The generated catalogue
 * must carry them, so an import that loses one fails here.
 */
interface SizeRecord {
  slug: string;
  size: string;
  widthMm: number;
  heightMm: number;
  replacesPx: [number, number];
  confirmed: string;
}
const { products: records } = JSON.parse(fs.readFileSync(path.resolve('scripts/catalogue/print-sizes.json'), 'utf8')) as { products: SizeRecord[] };
const product = (slug: string) => JSON.parse(fs.readFileSync(path.resolve('public/api/v1/catalogue/products', `${slug}.json`), 'utf8')) as Product;
const px = (mm: number, dpi: number) => Math.round((mm / 25.4) * dpi);

describe('corrected print sizes', () => {
  it('are the A5 flyers only, each confirmed', () => {
    expect(records.map((r) => r.slug)).toEqual(['flyer-a5-heavyweight', 'flyer-a5-matte', 'flyer-a5-recycled', 'flyer-a5-standard']);
    for (const r of records) expect([r.size, r.widthMm, r.heightMm, Boolean(r.confirmed)], r.slug).toEqual(['A5', 148, 210, true]);
  });

  it('are in the generated catalogue; bleed, safe zone and DPI are unchanged', () => {
    for (const { slug, widthMm, heightMm } of records) {
      const print = product(slug).print!;
      expect(print, slug).toMatchObject({ canvasWidthPx: px(widthMm, 300), canvasHeightPx: px(heightMm, 300), dpi: 300, bleedPx: 36, safeZonePx: 36 });
    }
  });
});
