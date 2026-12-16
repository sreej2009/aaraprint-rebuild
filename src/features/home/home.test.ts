/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isComingSoon } from '@/lib/catalogue/launch';
import { categories } from '@/lib/catalogue/navigation';
import type { ProductSummary } from '@/lib/catalogue/types';
import { DISCOVERY, USE_CASES, tileProductCount } from './content';
import { FEATURED_SLUGS, isFeaturable, selectFeatured } from './featured';
import { IMAGES, rightsOf } from './imagery';
import { SHOWCASE_ITEMS, selectShowcase } from './showcase/showcase-items';
import { preview3DFor } from '@/features/studio/preview-3d/product-3d';
import type { StudioProfile } from '@/features/studio/profile/types';
import { TEMPLATE_DEFINITIONS } from '@/features/studio/templates/data';
import { buildCatalogue } from '@/features/studio/templates/validate';

const summaries = JSON.parse(fs.readFileSync(path.resolve('public/api/v1/catalogue/products.json'), 'utf8')) as ProductSummary[];
const MEDIA_ROOTS = ['../recovered-additional', '../recovered'];

/** Where tooling/local-media.ts finds a media ref in development (products/<folder>/… is served from <folder>/…). */
function localFile(ref: string): string | null {
  const candidates = [ref, ref.replace(/^products\//, '')];
  for (const root of MEDIA_ROOTS) for (const candidate of candidates) if (fs.existsSync(path.resolve(root, candidate))) return candidate;
  return null;
}

describe('homepage imagery', () => {
  it('uses only owner-cleared photos, the business’s own photos and pictures made for its products', () => {
    for (const image of Object.values(IMAGES)) expect(rightsOf(image.src), image.src).toBe(image.rights);
    expect(rightsOf('products/clothing-caps-bags-2d/apparel-cap-chef-front.png')).toBeNull();
    expect(rightsOf('products/labels-packaging-2d/pkg-box-soap-front.png')).toBeNull();
  });

  it('shows no generic stock photos', () => {
    expect(Object.values(IMAGES).filter((i) => (i.rights as string) === 'stock')).toEqual([]);
  });

  it('ships the hero picture and the Design Studio screenshots', () => {
    for (const file of ['hero-composition.webp', 'studio-editor.webp', 'studio-preview-3d.webp']) expect(fs.existsSync(path.resolve('public/home', file)), file).toBe(true);
  });

  it.runIf(fs.existsSync(path.resolve('../recovered')))('finds every local photo in the media library', () => {
    for (const image of Object.values(IMAGES).filter((i) => i.rights !== 'own-render')) expect(localFile(image.src), image.src).not.toBeNull();
  });

  it('finds every picture made for a product in public/', () => {
    for (const image of Object.values(IMAGES).filter((i) => i.rights === 'own-render')) expect(fs.existsSync(path.resolve('public', image.src)), image.src).toBe(true);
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

  it('count each tile’s products from the catalogue: its category, or the product type it filters to', () => {
    for (const { title, href } of DISCOVERY) expect(tileProductCount(href), title).toBeGreaterThan(0);
    const visiting = categories.find((c) => c.slug === 'visiting-cards')!;
    expect(tileProductCount('/categories/visiting-cards')).toBe(visiting.productCount);
    const gifts = categories.find((c) => c.slug === 'mugs-albums-gifts')!;
    expect(tileProductCount('/categories/mugs-albums-gifts?type=frames-albums')).toBe(gifts.types.find((t) => t.slug === 'frames-albums')!.productCount);
    expect(tileProductCount('/categories/no-such-range')).toBeNull();
  });

  it('shows nine discovery categories and five use cases', () => {
    expect(DISCOVERY.map((t) => t.title)).toEqual([
      'Mugs & Drinkware',
      'Business Cards',
      'Umbrellas',
      'Pens',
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
      expect(['owner-cleared', 'own-photo', 'own-render']).toContain(rightsOf(product.image!.src));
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
    const mug = summaries.find((p) => p.slug === 'mug-classic-photo')!;
    const stockPictured: ProductSummary = { ...mug, image: { kind: 'stock', src: 'https://images.unsplash.com/photo-1', alt: 'A mug' } };
    expect(isFeaturable(parker)).toBe(false);
    expect(isFeaturable(mug)).toBe(true);
    expect(isFeaturable(stockPictured)).toBe(false);
  });
});

describe('3D showcase', () => {
  const templates = buildCatalogue(TEMPLATE_DEFINITIONS).templates;
  const profile = (slug: string) => JSON.parse(fs.readFileSync(path.resolve('public/api/v1/studio', `${slug}.json`), 'utf8')) as StudioProfile;

  it('shows only products with a Studio 3D preview, and templates that exist', () => {
    for (const item of SHOWCASE_ITEMS) expect(preview3DFor(profile(item.slug)), item.slug).not.toBeNull();
    const named = SHOWCASE_ITEMS.flatMap((item) => (item.template ? [item.template] : []));
    expect(named.filter((id) => !templates.some((t) => t.id === id))).toEqual([]);
  });

  it('takes names, prices and Coming soon from the catalogue, and never a stock picture', () => {
    const showcase = selectShowcase(summaries);
    expect(showcase.map((p) => p.item.slug)).toEqual(SHOWCASE_ITEMS.map((i) => i.slug));
    for (const product of showcase) {
      const summary = summaries.find((p) => p.slug === product.item.slug)!;
      expect(product.name).toBe(summary.name);
      expect(product.fromPriceCents).toBe(summary.fromPriceCents);
      expect(product.comingSoon).toBe(isComingSoon(summary.slug));
    }
    expect(showcase.filter((p) => p.picture?.rights === 'stock')).toEqual([]);
  });
});
