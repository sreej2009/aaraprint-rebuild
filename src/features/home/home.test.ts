/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isComingSoon } from '@/lib/catalogue/launch';
import { categories } from '@/lib/catalogue/navigation';
import type { ProductSummary } from '@/lib/catalogue/types';
import { DISCOVERY, USE_CASES } from './content';
import { FEATURED_SLUGS, isFeaturable, selectFeatured } from './featured';
import { bundledHomeImageUrl, IMAGES, rightsOf } from './imagery';

const summaries = JSON.parse(fs.readFileSync(path.resolve('public/api/v1/catalogue/products.json'), 'utf8')) as ProductSummary[];
const MEDIA_ROOTS = ['../recovered-additional', '../recovered'];

/** Where tooling/local-media.ts finds a media ref in development (products/<folder>/… is served from <folder>/…). */
function localFile(ref: string): string | null {
  const candidates = [ref, ref.replace(/^products\//, '')];
  for (const root of MEDIA_ROOTS) for (const candidate of candidates) if (fs.existsSync(path.resolve(root, candidate))) return candidate;
  return null;
}

describe('homepage imagery', () => {
  it('uses only owner-cleared photos, the business’s own photos and credited stock', () => {
    for (const image of Object.values(IMAGES)) expect(rightsOf(image.src), image.src).toBe(image.rights);
    expect(rightsOf('products/clothing-caps-bags-2d/apparel-cap-chef-front.png')).toBeNull();
    expect(rightsOf('products/labels-packaging-2d/pkg-box-soap-front.png')).toBeNull();
  });

  it('uses only stock photos the catalogue already shows (and so credits on /credits)', () => {
    const catalogue = ['products.json', 'categories.json'].map((file) => fs.readFileSync(path.resolve('public/api/v1/catalogue', file), 'utf8')).join('');
    for (const image of Object.values(IMAGES).filter((i) => i.rights === 'stock')) expect(catalogue.includes(image.src.split('?')[0]!), image.src).toBe(true);
  });

  it.runIf(fs.existsSync(path.resolve('../recovered')))('finds every local photo in the media library', () => {
    for (const image of Object.values(IMAGES).filter((i) => i.rights !== 'stock')) expect(localFile(image.src), image.src).not.toBeNull();
  });

  it('publishes every homepage photo with the GitHub Pages preview (scripts/pages/home-media)', () => {
    const featured = selectFeatured(summaries).map((product) => product.image!.src);
    const local = [...Object.values(IMAGES).filter((i) => i.rights !== 'stock').map((i) => i.src), ...featured];
    for (const ref of local) expect(fs.existsSync(path.resolve('scripts/pages/home-media', ref)), ref).toBe(true);
    expect(bundledHomeImageUrl('product-media/a/1.jpg')).toBe(`${import.meta.env.BASE_URL}home-media/product-media/a/1.jpg`);
  });

  it('never shows the same picture twice', () => {
    const used = [...DISCOVERY, ...USE_CASES].map((tile) => tile.image.src);
    expect(new Set(used).size).toBe(used.length);
  });
});

describe('homepage links', () => {
  it('lead only to existing categories and product types', () => {
    for (const { title, href } of [...DISCOVERY, ...USE_CASES]) {
      const [, slug, type] = href.match(/^\/categories\/([a-z0-9-]+)(?:\?type=([a-z0-9-]+))?$/) ?? [];
      const category = categories.find((c) => c.slug === slug);
      expect(category, `${title}: ${href}`).toBeDefined();
      expect(!type || category!.types.some((t) => t.slug === type), `${title}: ${href}`).toBe(true);
    }
  });

  it('shows nine discovery categories and five use cases', () => {
    expect(DISCOVERY.map((t) => t.title)).toEqual([
      'Mugs & Drinkware',
      'Business Cards',
      'Umbrellas',
      'Apparel',
      'Packaging',
      'Marketing Materials',
      'Stickers & Labels',
      'Photo Gifts',
      'Stationery',
    ]);
    expect(USE_CASES.map((t) => t.title)).toEqual(['Small businesses', 'Growing brands', 'Corporate teams', 'Events', 'Personal gifting']);
  });
});

describe('featured products', () => {
  it('are the curated picks, unchanged from the catalogue', () => {
    const featured = selectFeatured(summaries);
    expect(featured.map((p) => p.slug)).toEqual([...FEATURED_SLUGS]);
    for (const product of featured) expect(product).toBe(summaries.find((p) => p.slug === product.slug));
  });

  it('are orderable now, flagged as featured and pictured with an image the homepage may use', () => {
    for (const product of selectFeatured(summaries)) {
      expect(isComingSoon(product.slug)).toBe(false);
      expect(product.isFeatured).toBe(true);
      expect(['owner-cleared', 'own-photo']).toContain(rightsOf(product.image!.src));
    }
  });

  it('fall back to one featurable product per other category when a pick is missing', () => {
    const without = summaries.filter((p) => p.slug !== FEATURED_SLUGS[0]);
    const featured = selectFeatured(without);
    expect(featured).toHaveLength(FEATURED_SLUGS.length);
    expect(featured.every(isFeaturable)).toBe(true);
    const added = featured.filter((p) => !(FEATURED_SLUGS as readonly string[]).includes(p.slug));
    expect(added).toHaveLength(1);
    expect(featured.filter((p) => p.categorySlug === added[0]!.categorySlug)).toHaveLength(1);
  });

  it('never feature third-party brands or stock pictures', () => {
    const parker = summaries.find((p) => p.slug === 'pen-parker-odyssey-gold')!;
    const stockPictured = summaries.find((p) => p.slug === 'mug-classic-photo')!;
    expect(isFeaturable(parker)).toBe(false);
    expect(isFeaturable(stockPictured)).toBe(false);
  });
});
