import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GEOMETRY_RULES } from '@/features/product-geometry';
import { quantityTiers } from '@/lib/pricing';
import { isComingSoon } from './launch';
import { hasConfirmedPrice, lowestPriceCents } from './price-status';
import type { Category, Product, ProductSummary } from './types';
import { tierFor, unitPricePaise, type SuggestedPricing } from './new-product-pricing';

/** The Blender asset mapping and suggested prices for the new products (scripts/catalogue/new-products). */

interface Render {
  role: string;
  source: string;
  sha256: string;
  webp: string;
  alt: string;
}
interface Asset {
  id: string;
  workingSlug: string;
  status: 'approved-provisional' | 'made-on-owner-request' | 'awaiting-owner-review' | 'incomplete';
  integrate: boolean;
  renders: Render[];
}

const DIR = 'scripts/catalogue/new-products';
const read = <T>(file: string) => JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as T;
const { assets } = read<{ assets: Asset[] }>(`${DIR}/assets.json`);
const pricing = read<SuggestedPricing>(`${DIR}/pricing.json`);
const catalogue = read<ProductSummary[]>('public/api/v1/catalogue/products.json');
const categories = read<Category[]>('public/api/v1/catalogue/categories.json');
const { products: records } = read<{ products: { id: string; slug: string; category: string; sizes: { key: string; label: string; area: [number, number]; default?: boolean }[] }[] }>(`${DIR}/products.json`);
const product = (slug: string) => read<Product>(`public/api/v1/catalogue/products/${slug}.json`);
const launched = new Set(pricing.products.filter((p) => p.status === 'launch').map((p) => p.workingSlug));
const onSale = records.filter((r) => launched.has(r.slug));
const waiting = records.filter((r) => !launched.has(r.slug));

describe('Blender asset mapping', () => {
  it('lists BL-11 to BL-17 once each', () => {
    expect(assets.map((a) => a.id)).toEqual(['BL-11', 'BL-12', 'BL-13', 'BL-14', 'BL-15', 'BL-16', 'BL-17']);
  });

  it('integrates only deliverables the owner approved or asked for, each with a main picture', () => {
    expect(assets.filter((a) => a.status === 'approved-provisional').map((a) => a.id)).toEqual(['BL-11', 'BL-12', 'BL-13', 'BL-16']);
    expect(assets.filter((a) => a.status === 'made-on-owner-request').map((a) => a.id)).toEqual(['BL-14', 'BL-15', 'BL-17']);
    for (const asset of assets) {
      expect(asset.integrate, asset.id).toBe(asset.status === 'approved-provisional' || asset.status === 'made-on-owner-request');
      expect(asset.renders.length > 0, asset.id).toBe(asset.integrate);
      expect(asset.renders[0]?.role ?? null, asset.id).toBe(asset.integrate ? 'main' : null);
    }
  });

  it('has a light, transparent WebP for every integrated render', () => {
    for (const render of assets.flatMap((a) => a.renders)) {
      const file = fs.readFileSync(path.resolve('public/product-images', render.webp));
      expect(file.subarray(0, 4).toString(), render.webp).toBe('RIFF');
      expect(file.subarray(8, 12).toString(), render.webp).toBe('WEBP');
      expect(file.length, render.webp).toBeLessThan(160 * 1024);
      expect(render.sha256, render.webp).toMatch(/^[0-9a-f]{64}$/);
      expect(render.alt.length, render.webp).toBeGreaterThan(10);
    }
  });

  it('adds them after the 533 recovered products, one record each', () => {
    expect(records.map((r) => [r.id, r.slug])).toEqual(assets.map((a) => [a.id, a.workingSlug]));
    expect(catalogue).toHaveLength(533 + records.length);
    expect(catalogue.slice(533).map((p) => p.slug)).toEqual(records.map((r) => r.slug));
    expect(new Set(catalogue.map((p) => p.id)).size).toBe(catalogue.length);
  });
});

describe('new products in the catalogue', () => {
  it('without a launch price are Coming Soon and carry no amount', () => {
    expect(waiting.map((r) => r.slug)).toEqual(['award-acrylic', 'gift-standee-acrylic']);
    for (const { slug } of waiting) {
      const full = product(slug);
      expect(isComingSoon(slug), slug).toBe(true);
      expect(hasConfirmedPrice(full), slug).toBe(false);
      expect(hasConfirmedPrice(catalogue.find((p) => p.slug === slug)!), slug).toBe(false);
      expect([full.basePriceCents, full.fromPriceCents, full.toPriceCents, ...full.variants.map((v) => v.priceCents)].every((c) => c === 0), slug).toBe(true);
    }
    // Every other product has a real price.
    expect(catalogue.filter((p) => !hasConfirmedPrice(p))).toHaveLength(waiting.length);
    expect(catalogue.filter((p) => hasConfirmedPrice(p) && p.fromPriceCents <= 0)).toEqual([]);
  });

  it('on sale are Available, with one variant per size and quantity tier at the price in the file', () => {
    expect(onSale.map((r) => r.slug)).toEqual(['calendar-acrylic-wall', 'calendar-wall-wiro', 'calendar-die-cut', 'calendar-table-acrylic', 'calendar-daily-tamil']);
    for (const { slug, sizes } of onSale) {
      const full = product(slug);
      const priced = pricing.products.find((p) => p.workingSlug === slug)!;
      expect(isComingSoon(slug), slug).toBe(false);
      expect(hasConfirmedPrice(full), slug).toBe(true);
      expect(priced.sizes.map((s) => s.size), slug).toEqual(sizes.map((s) => s.key));
      const [size, quantity] = full.optionGroups;
      for (const [i, { tiers }] of priced.sizes.entries()) {
        const shown = quantityTiers(full, { [size!.id]: size!.values[i]!.id, [quantity!.id]: quantity!.values[0]!.id });
        expect(shown.map((t) => [t.quantity, t.totalCents, t.available]), slug).toEqual(tiers.map((t) => [t.minQty, t.minQty * t.unitPaise, true]));
      }
      const amounts = full.variants.map((v) => v.priceCents);
      expect([full.fromPriceCents, full.toPriceCents], slug).toEqual([Math.min(...amounts), Math.max(...amounts)]);
      expect(full.variants.filter((v) => v.isDefault), slug).toHaveLength(1);
      expect(new Set(full.variants.map((v) => v.sku)).size, slug).toBe(full.variants.length);
    }
  });

  it('without a launch price never set a category’s "from" price', () => {
    for (const category of categories) {
      const lowest = lowestPriceCents(catalogue.filter((p) => p.categorySlug === category.slug));
      expect(category.fromPriceCents, category.slug).toBe(lowest);
      expect(lowest, category.slug).toBeGreaterThan(0);
    }
    expect(lowestPriceCents(waiting.map((r) => catalogue.find((p) => p.slug === r.slug)!))).toBeNull();
  });

  it('take their print area from the chosen size, the same in the record, the canvas and the size rule', () => {
    for (const { slug, sizes } of records) {
      const full = product(slug);
      const rule = GEOMETRY_RULES.find((r) => r.slug === slug)!;
      expect(full.optionGroups.map((g) => g.name), slug).toEqual(hasConfirmedPrice(full) ? ['Size', 'Quantity'] : ['Size']);
      expect(full.optionGroups[0]!.values.map((v) => [v.key, v.label]), slug).toEqual(sizes.map((s) => [`size-${s.key}`, s.label]));
      expect(Object.entries(rule.choice!.values).map(([key, v]) => [key, v.widthMm, v.heightMm]), slug).toEqual(sizes.map((s) => [`size-${s.key}`, ...s.area]));
      expect(Object.values(rule.choice!.values).every((v) => v.provisional), slug).toBe(true);
      const [width, height] = sizes.find((s) => s.default)!.area;
      const { canvasWidthPx, canvasHeightPx, dpi } = full.print!;
      expect([canvasWidthPx, canvasHeightPx], slug).toEqual([Math.round((width / 25.4) * dpi), Math.round((height / 25.4) * dpi)]);
    }
  });
});

describe('price file', () => {
  it('covers the seven products; the award and standee prices are still suggestions', () => {
    expect(pricing.currency).toBe('INR');
    expect(pricing.products.map((p) => p.id)).toEqual(['BL-11', 'BL-12', 'BL-13', 'BL-14', 'BL-15', 'BL-16', 'BL-17']);
    expect(pricing.products.filter((p) => p.status === 'suggested').map((p) => p.id)).toEqual(['BL-15', 'BL-16']);
    for (const product of pricing.products) expect(assets.find((a) => a.id === product.id)?.workingSlug).toBe(product.workingSlug);
  });

  it('use whole rupees, rising minimums and unit prices that never rise with quantity or fall with size', () => {
    for (const product of pricing.products) {
      let previousFirst = 0;
      for (const { size, tiers } of product.sizes) {
        const label = `${product.id} ${size}`;
        expect(tiers.length, label).toBeGreaterThan(0);
        for (const tier of tiers) {
          expect(Number.isInteger(tier.minQty) && tier.minQty >= 1, label).toBe(true);
          expect(tier.unitPaise % 100, label).toBe(0);
        }
        for (let i = 1; i < tiers.length; i++) {
          expect(tiers[i]!.minQty, label).toBeGreaterThan(tiers[i - 1]!.minQty);
          expect(tiers[i]!.unitPaise, label).toBeLessThan(tiers[i - 1]!.unitPaise);
        }
        expect(tiers[0]!.unitPaise, label).toBeGreaterThan(previousFirst);
        previousFirst = tiers[0]!.unitPaise;
      }
    }
  });

  it('price a size and quantity from its tier', () => {
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 1)).toBe(55900);
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 24)).toBe(47900);
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 500)).toBe(37900);
    expect(unitPricePaise(pricing, 'calendar-wall-wiro', '15x10', 9)).toBeNull(); // below the minimum order
    expect(unitPricePaise(pricing, 'calendar-wall-wiro', '20x14', 50)).toBeNull();
    expect(unitPricePaise(pricing, 'not-a-product', '12x8', 50)).toBeNull();
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 0)).toBeNull();
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 2.5)).toBeNull();
    expect(tierFor([{ minQty: 50, unitPaise: 100 }, { minQty: 10, unitPaise: 200 }], 60)).toEqual({ minQty: 50, unitPaise: 100 });
  });
});
