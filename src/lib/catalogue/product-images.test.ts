import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLED_IMAGES, hasMedia, isPublicMedia, mediaUrl } from '@/lib/media';
import { isComingSoon, LAUNCH_LINES } from './launch';
import type { Product, ProductImage, ProductSummary } from './types';

/** The picture audit (scripts/catalogue/product-images.json) against the catalogue and the files it names. */

interface Verdict {
  status: 'accurate' | 'partial' | 'mismatch';
  note: string;
}
interface ImageRecord extends Verdict {
  slug: string;
  line: string;
  source: string;
  image?: ProductImage;
  /** The Blender or photo task that will give it an accurate picture. */
  task?: string;
  before: Verdict & { image: string | null };
}

const read = <T>(file: string) => JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as T;
interface ImageTask {
  id: string;
  title: string;
  needs: 'blender-model' | 'supplier-photo' | 'brand-permission';
  state: 'open' | 'blocked';
}
const {
  products: records,
  comingSoon,
  tasks,
} = read<{ products: ImageRecord[]; comingSoon: { slug: string; note: string; image: ProductImage }[]; tasks: ImageTask[] }>('scripts/catalogue/product-images.json');
const newProducts = read<{ assets: { workingSlug: string; integrate: boolean; renders: { webp: string; alt: string }[] }[] }>('scripts/catalogue/new-products/assets.json').assets.filter((a) => a.integrate);
const needs = (record: ImageRecord) => tasks.find((t) => t.id === record.task)?.needs;
const summaries = new Map(read<ProductSummary[]>('public/api/v1/catalogue/products.json').map((p) => [p.slug, p]));
const product = (slug: string) => read<Product>(`public/api/v1/catalogue/products/${slug}.json`);
const chosen = records.filter((r) => r.image);
const files = fs.readdirSync(path.resolve('public', BUNDLED_IMAGES)).map((file) => BUNDLED_IMAGES + file);

describe('Available product pictures', () => {
  it('audits every Available product once, and no Coming Soon product', () => {
    const available = LAUNCH_LINES.flatMap((line) => line.slugs.map((slug) => `${line.name}: ${slug}`));
    expect(records.map((r) => `${r.line}: ${r.slug}`).sort()).toEqual([...available].sort());
  });

  it('names the task that will replace every picture that is not accurate', () => {
    expect(records.filter((r) => r.status !== 'accurate' && !r.task).map((r) => r.slug)).toEqual([]);
    expect(records.filter((r) => !r.note.trim()).map((r) => r.slug)).toEqual([]);
  });

  it('lists every task, with the render each Blender task must deliver', () => {
    const doc = fs.readFileSync(path.resolve('docs/research/AVAILABLE_PRODUCT_IMAGE_TASKS.md'), 'utf8');
    expect(records.filter((r) => r.task && !needs(r)).map((r) => r.slug)).toEqual([]);
    for (const task of tasks) expect(records.some((r) => r.task === task.id), task.id).toBe(true);
    for (const record of records.filter((r) => needs(r) === 'blender-model')) expect(doc, record.slug).toContain(`${record.task}\\renders\\${record.slug}.png`);
  });

  it('never draws a look-alike of a branded product: those wait for the supplier', () => {
    const branded = records.filter((r) => needs(r) === 'supplier-photo');
    expect(tasks.filter((t) => t.needs !== 'blender-model').map((t) => t.state)).not.toContain('open');
    for (const record of branded) expect([record.status, record.image], record.slug).toEqual(['mismatch', undefined]);
  });

  it('shows the chosen picture in the listing and on the product page', () => {
    for (const { slug, image } of chosen) {
      expect(summaries.get(slug)?.image, slug).toEqual(image);
      expect(product(slug).images, slug).toEqual([image]);
    }
  });

  it('gives every product in the catalogue a picture: its own Studio mockup when it has no other', () => {
    expect([...summaries.values()].filter((p) => !p.image).map((p) => p.slug)).toEqual([]);
    for (const { slug, image } of [...summaries.values()].filter((p) => /^products\/(drinkware|umbrellas-rainwear)-2d\//.test(p.image!.src))) {
      expect(product(slug).images, slug).toEqual([image]);
      expect(product(slug).print?.mockups.front, slug).toBe(image!.src);
      expect(isPublicMedia(image!.src), slug).toBe(true);
    }
  });

  it('gives every Available product a picture with a description', () => {
    for (const { slug } of records) expect(summaries.get(slug)?.image?.alt?.trim(), slug).toBeTruthy();
  });

  it('keeps one file per picture made for a product, and no others', () => {
    const named = [...chosen.filter((r) => r.image!.kind === 'render'), ...comingSoon].map((r) => r.image!.src);
    const added = newProducts.flatMap((a) => a.renders.map((r) => BUNDLED_IMAGES + r.webp));
    expect([...files].sort()).toEqual([...named, ...added].sort());
    for (const record of chosen) expect(record.image!.kind === 'render', record.slug).toBe(record.image!.src === `${BUNDLED_IMAGES}${record.slug}.webp`);
  });

  it('gives Coming Soon products whose picture was blank their own render', () => {
    expect(new Set(comingSoon.map((r) => r.slug)).size).toBe(comingSoon.length);
    for (const { slug, image, note } of comingSoon) {
      expect(isComingSoon(slug), slug).toBe(true);
      expect(image, slug).toMatchObject({ kind: 'render', src: `${BUNDLED_IMAGES}${slug}.webp` });
      expect(image.alt.trim() && note.trim(), slug).toBeTruthy();
      expect(summaries.get(slug)?.image, slug).toEqual(image);
      expect(product(slug).images, slug).toEqual([image]);
    }
  });

  it('shows every render of a new product, the main one first', () => {
    for (const { workingSlug, renders } of newProducts) {
      expect(product(workingSlug).images, workingSlug).toEqual(renders.map((r) => ({ kind: 'render', src: BUNDLED_IMAGES + r.webp, alt: r.alt })));
      expect(summaries.get(workingSlug)?.image, workingSlug).toEqual(product(workingSlug).images[0]);
    }
  });

  it('keeps those files light enough for a listing page', () => {
    for (const file of files) expect(fs.statSync(path.resolve('public', file)).size, file).toBeLessThan(160 * 1024);
  });

  it('serves them from the app itself, not the media library', () => {
    expect(hasMedia('product-images/pen-gel-ink.webp')).toBe(true);
    expect(mediaUrl('product-images/pen-gel-ink.webp')).toBe(`${import.meta.env.BASE_URL}product-images/pen-gel-ink.webp`);
    expect(mediaUrl('products/mugs-2d/mug.png')).not.toContain('product-images');
  });
});
