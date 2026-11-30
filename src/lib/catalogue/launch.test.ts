import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { availabilityOf, isComingSoon, LAUNCH_DUPLICATES, LAUNCH_LINES, MISSING_LAUNCH_LINES } from './launch';
import type { Product, ProductSummary } from './types';

/** The launch catalogue against the real catalogue data: exact slugs, separations and counts. */

const summaries = JSON.parse(fs.readFileSync(path.resolve('public/api/v1/catalogue/products.json'), 'utf8')) as ProductSummary[];
const product = (slug: string) => JSON.parse(fs.readFileSync(path.resolve('public/api/v1/catalogue/products', `${slug}.json`), 'utf8')) as Product;
const bySlug = new Map(summaries.map((p) => [p.slug, p]));
const line = (name: string) => LAUNCH_LINES.find((l) => l.name === name)!;
const launchSlugs = LAUNCH_LINES.flatMap((l) => l.slugs);

describe('launch catalogue', () => {
  it('has 25 lines: 20 mapped to existing products, 5 with no record yet', () => {
    expect(LAUNCH_LINES).toHaveLength(20);
    expect(MISSING_LAUNCH_LINES.map((l) => l.name)).toEqual(['Acrylic Nameplates', 'Machine Nameplates', 'Laser Engraved Tags', 'Custom Trophies', 'Medals']);
    for (const l of LAUNCH_LINES) expect(l.slugs.length, l.name).toBeGreaterThan(0);
  });

  it('uses only exact, existing slugs, each in one line only', () => {
    expect(launchSlugs.filter((s) => !bySlug.has(s))).toEqual([]);
    expect(new Set(launchSlugs).size).toBe(launchSlugs.length);
  });

  it('makes 158 products Available and the other 375 Coming Soon; no product is dropped', () => {
    expect(summaries).toHaveLength(533);
    expect(summaries.filter((p) => availabilityOf(p.slug) === 'available')).toHaveLength(158);
    expect(summaries.filter((p) => isComingSoon(p.slug))).toHaveLength(375);
    expect(isComingSoon('not-a-product')).toBe(true);
  });

  it('exposes only the canonical record of each duplicate pair', () => {
    for (const { canonical, duplicate } of LAUNCH_DUPLICATES) {
      expect(availabilityOf(canonical), canonical).toBe('available');
      expect(availabilityOf(duplicate), duplicate).toBe('coming-soon');
      const a = product(canonical);
      const b = product(duplicate);
      // Genuine duplicates: same prices and options, and the same print size.
      expect([a.fromPriceCents, a.toPriceCents]).toEqual([b.fromPriceCents, b.toPriceCents]);
      const options = (p: Product) => p.optionGroups.map((g) => [g.name, g.values.map((v) => v.label).sort()]).sort();
      expect(options(a)).toEqual(options(b));
      expect(a.shortDescription).toBe(b.shortDescription);
    }
  });

  it('keeps families separate: mugs from drinkware, T-shirts from polos and sweatshirts, caps from rain caps', () => {
    expect(line('Mugs').slugs.every((s) => bySlug.get(s)!.typeSlug === 'mugs')).toBe(true);
    expect(summaries.filter((p) => p.categorySlug === 'drinkware').every((p) => isComingSoon(p.slug))).toBe(true);
    expect(line('T-shirts').slugs.every((s) => bySlug.get(s)!.typeSlug === 'printed-t-shirts')).toBe(true);
    expect(isComingSoon('apparel-sweatshirt-crew')).toBe(true);
    expect(summaries.filter((p) => p.categorySlug === 'custom-polo-t-shirts').every((p) => isComingSoon(p.slug))).toBe(true);
    expect(line('Caps').slugs.every((s) => bySlug.get(s)!.typeSlug === 'caps')).toBe(true);
    expect(['cap-rain-waterproof', 'rainwear-rain-cap-freedom', 'rainwear-rain-cap-waterproof'].every(isComingSoon)).toBe(true);
  });

  it('never substitutes a similar product: diaries, acrylic signs, plaques, engraved holders and the rest stay Coming Soon', () => {
    for (const slug of [
      'stationery-diary-a5-personalised',
      'stationery-diary-magnetic-lock',
      'stationery-diary-pen-holder',
      'sign-acrylic-sign',
      'sign-acrylic-premium',
      'stationery-plaques-recognition',
      'stationery-mementos-customised',
      'stationery-awards-star-performer',
      'card-accessory-engraved-metal-holder',
      'stationery-invoice-books-standard',
      'stationery-envelope-seals',
      'card-service-design',
      'card-service-logo-maker',
      'pkg-box-promotional-product',
      'packaging-kraft-shipping-box',
      'packaging-mailer-box',
      'gift-pen-wooden-ball',
    ]) {
      expect(isComingSoon(slug), slug).toBe(true);
    }
  });

  it('maps whole families where the decision was "all records": every business card, flyer/brochure, pen and cap', () => {
    const family = (f: (p: ProductSummary) => boolean) => summaries.filter(f).map((p) => p.slug).sort();
    const excludedDuplicates = new Set(LAUNCH_DUPLICATES.map((d) => d.duplicate));
    expect([...line('Business Cards').slugs].sort()).toEqual(family((p) => p.typeSlug === 'visiting-cards' && !excludedDuplicates.has(p.slug)));
    expect([...line('Flyers and Brochures').slugs].sort()).toEqual(family((p) => p.typeSlug === 'flyers-brochures'));
    expect([...line('Pens').slugs].sort()).toEqual(family((p) => p.categorySlug === 'pens'));
    expect([...line('Caps').slugs].sort()).toEqual(family((p) => p.typeSlug === 'caps'));
  });
});
