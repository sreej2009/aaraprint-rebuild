import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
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
  status: 'approved-provisional' | 'awaiting-owner-review' | 'incomplete';
  integrate: boolean;
  renders: Render[];
}

const DIR = 'scripts/catalogue/new-products';
const read = <T>(file: string) => JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as T;
const { assets } = read<{ assets: Asset[] }>(`${DIR}/assets.json`);
const pricing = read<SuggestedPricing>(`${DIR}/pricing.json`);
const catalogue = read<{ slug: string }[]>('public/api/v1/catalogue/products.json');

describe('Blender asset mapping', () => {
  it('lists BL-11 to BL-17 once each', () => {
    expect(assets.map((a) => a.id)).toEqual(['BL-11', 'BL-12', 'BL-13', 'BL-14', 'BL-15', 'BL-16', 'BL-17']);
  });

  it('integrates only owner-approved deliverables, each with a main picture', () => {
    expect(assets.filter((a) => a.integrate).map((a) => a.id)).toEqual(['BL-11', 'BL-12', 'BL-13', 'BL-16']);
    for (const asset of assets) {
      expect(asset.integrate, asset.id).toBe(asset.status === 'approved-provisional');
      expect(asset.renders.some((r) => r.role === 'main'), asset.id).toBe(asset.integrate);
      expect(asset.renders.length > 0, asset.id).toBe(asset.integrate);
    }
  });

  it('has a light, transparent WebP for every integrated render, and no stray files', () => {
    const named = assets.flatMap((a) => a.renders.map((r) => r.webp)).sort();
    expect(fs.readdirSync(path.resolve(DIR, 'images')).sort()).toEqual(named);
    for (const render of assets.flatMap((a) => a.renders)) {
      const file = fs.readFileSync(path.resolve(DIR, 'images', render.webp));
      expect(file.subarray(0, 4).toString(), render.webp).toBe('RIFF');
      expect(file.subarray(8, 12).toString(), render.webp).toBe('WEBP');
      expect(file.length, render.webp).toBeLessThan(160 * 1024);
      expect(render.sha256, render.webp).toMatch(/^[0-9a-f]{64}$/);
      expect(render.alt.length, render.webp).toBeGreaterThan(10);
    }
  });

  it('leaves the catalogue alone: 533 products, none of them a new product yet', () => {
    expect(catalogue).toHaveLength(533);
    const slugs = new Set(catalogue.map((p) => p.slug));
    for (const asset of assets) expect(slugs.has(asset.workingSlug), asset.workingSlug).toBe(false);
  });
});

describe('suggested prices', () => {
  it('are suggestions for the six calendar, award and standee products', () => {
    expect(pricing.status).toBe('suggested');
    expect(pricing.currency).toBe('INR');
    expect(pricing.products.map((p) => p.id)).toEqual(['BL-11', 'BL-12', 'BL-13', 'BL-14', 'BL-15', 'BL-16']);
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
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 1)).toBe(69900);
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 24)).toBe(59900);
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 500)).toBe(46900);
    expect(unitPricePaise(pricing, 'calendar-wall-wiro', '15x10', 9)).toBeNull(); // below the minimum order
    expect(unitPricePaise(pricing, 'calendar-wall-wiro', '20x14', 50)).toBeNull();
    expect(unitPricePaise(pricing, 'not-a-product', '12x8', 50)).toBeNull();
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 0)).toBeNull();
    expect(unitPricePaise(pricing, 'calendar-acrylic-wall', '12x8', 2.5)).toBeNull();
    expect(tierFor([{ minQty: 50, unitPaise: 100 }, { minQty: 10, unitPaise: 200 }], 60)).toEqual({ minQty: 50, unitPaise: 100 });
  });
});
