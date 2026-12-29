/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAUNCH_LINES, MISSING_LAUNCH_LINES } from '@/lib/catalogue/launch';
import type { Product } from '@/lib/catalogue/types';
import { initialConfiguration, type ProductConfiguration } from '@/features/product-workflow/configuration';
import { createShapeElement } from '@/features/studio/schema/create';
import { createBlankDesign } from '@/features/studio/schema/create';
import { validateDesign } from '@/features/studio/schema/validate';
import { designFingerprint, fingerprintVersion } from '@/features/studio/persistence/fingerprint';
import { createStudioStore } from '@/features/studio/store';
import type { StudioProfile } from '@/features/studio/profile/types';
import { readProduct, readProfile } from '@/features/studio/testing/catalogue-fixtures';
import { shapeContains } from '@/features/studio/geometry/shapes';
import { trimShapeFromPrint } from '@/features/studio/canvas/drawing';
import { conformToGeometry, GEOMETRY_RULES, KIND_PRODUCTS, LINE_KIND, OUTLINES, PRODUCT_KINDS, productKindOf, printFromProfile, resolveProductGeometry, rotateOutline, buildOutline, unresolvedGeometryOptions, type OutlineId } from './index';
import { productGeometry } from './session';

const profiles = fs
  .readdirSync(path.resolve('public/api/v1/studio'))
  .map((file) => JSON.parse(fs.readFileSync(path.resolve('public/api/v1/studio', file), 'utf8')) as StudioProfile);

/** The configuration choosing these option keys (other groups: the default variant). */
function config(product: Product, keys: string[] = [], extra: Partial<ProductConfiguration> = {}): ProductConfiguration {
  const options: Record<string, string> = {};
  const defaults = product.variants.find((v) => v.isDefault)?.optionValueIds ?? [];
  for (const group of product.optionGroups) {
    const value = group.values.find((v) => keys.includes(v.key)) ?? group.values.find((v) => defaults.includes(v.id));
    if (value) options[group.id] = value.id;
  }
  return { ...initialConfiguration({ workflow: null }), options, ...extra };
}

function resolve(slug: string, keys: string[] = [], extra: Partial<ProductConfiguration> = {}) {
  const product = readProduct(slug);
  return resolveProductGeometry({ profile: readProfile(slug), product, configuration: config(product, keys, extra) });
}

const printOf = (slug: string, keys: string[] = [], extra: Partial<ProductConfiguration> = {}) => resolve(slug, keys, extra).surfaces[0]!.print;

describe('outlines', () => {
  it('every outline is a closed ring in its box’s 0–1 space, fitted and centred in it', () => {
    for (const def of Object.values(OUTLINES)) {
      const outline = buildOutline(def.id, def.widthMm, def.heightMm);
      expect(outline.id).toBe(def.id);
      expect(outline.points.length, def.id).toBeGreaterThanOrEqual(4);
      for (const [x, y] of outline.points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1);
      }
      const xs = outline.points.map((p) => p[0]);
      const ys = outline.points.map((p) => p[1]);
      // Fitted with its proportions: it spans the whole box one way, and is centred the other.
      const spansX = Math.min(...xs) < 0.02 && Math.max(...xs) > 0.98;
      const spansY = Math.min(...ys) < 0.02 && Math.max(...ys) > 0.98;
      expect(spansX || spansY, def.id).toBe(true);
      expect((Math.min(...xs) + Math.max(...xs)) / 2, def.id).toBeCloseTo(0.5, 1);
      expect((Math.min(...ys) + Math.max(...ys)) / 2, def.id).toBeCloseTo(0.5, 1);
      expect(def.source).toMatch(def.provisional ? /PROVISIONAL/ : /card lab/);
    }
  });

  it('the tag has its string hole, cut out of the shape', () => {
    const tag = buildOutline('tag', 50.8, 88.9);
    expect(tag.holes).toHaveLength(1);
    const shape = trimShapeFromPrint({ widthPx: 600, heightPx: 1050, dpi: 300, bleedPx: 18, safeZonePx: 24, trim: { shape: 'path', cornerRadiusPx: 0, outline: tag } });
    const box = { x: 0, y: 0, width: 600, height: 1050 };
    // Hole centre 7 mm from the top, in the middle: outside the cut card; card body inside.
    expect(shapeContains(shape, box, { x: 300, y: (7 / 88.9) * 1050 }, 0)).toBe(false);
    expect(shapeContains(shape, box, { x: 300, y: 525 }, 0)).toBe(true);
    // Chamfered top corners are cut away.
    expect(shapeContains(shape, box, { x: 5, y: 5 }, 0)).toBe(false);
  });

  it('a quarter turn four times is the same outline', () => {
    for (const id of Object.keys(OUTLINES) as OutlineId[]) {
      const outline = buildOutline(id, OUTLINES[id].widthMm, OUTLINES[id].heightMm);
      const back = rotateOutline(rotateOutline(rotateOutline(rotateOutline(outline))));
      back.points.forEach(([x, y], i) => {
        expect(x).toBeCloseTo(outline.points[i]![0], 4);
        expect(y).toBeCloseTo(outline.points[i]![1], 4);
      });
    }
  });
});

describe('the shared sizing function', () => {
  it('without a rule, every one of the 539 profiles keeps its own print area exactly (any orientation)', () => {
    const ruled = new Set(GEOMETRY_RULES.map((r) => r.slug));
    let checked = 0;
    for (const profile of profiles) {
      if (ruled.has(profile.slug)) continue;
      const product = readProduct(profile.slug);
      for (const orientation of [null, 'horizontal', 'vertical'] as const) {
        const geometry = resolveProductGeometry({ profile, product, configuration: config(product, [], { orientation }) });
        expect(geometry.rule).toBeNull();
        for (const surface of geometry.surfaces) expect(surface.print, profile.slug).toEqual(printFromProfile(profile));
      }
      checked += 1;
    }
    expect(checked).toBe(539 - GEOMETRY_RULES.length);
  });

  it('rules apply only to the five Phase 1 product lines, the products matched to their pictures and those added since', () => {
    const matched = new Set(['flyer-booklet', 'sign-standee-fabric-elegant', 'sign-standee-tabletop', 'sign-qr-code-stand', 'pkg-box-auto-lock-bottom', 'pkg-box-lock-bottom', 'sign-paper-bag-full-print']);
    const added = new Set((JSON.parse(fs.readFileSync(path.resolve('scripts/catalogue/new-products/products.json'), 'utf8')) as { products: { slug: string }[] }).products.map((p) => p.slug));
    const phase1 = new Set(LAUNCH_LINES.filter((l) => ['Business Cards', 'Letterheads', 'Product Stickers', 'Roll Labels', 'Industrial Safety Labels'].includes(l.name)).flatMap((l) => l.slugs));
    // business-card-raised-foil is the Coming Soon duplicate of the foil card: same rules as a card.
    for (const rule of GEOMETRY_RULES) expect(phase1.has(rule.slug) || matched.has(rule.slug) || added.has(rule.slug) || rule.slug === 'business-card-raised-foil', rule.slug).toBe(true);
  });

  it('business cards: Vertical turns the card upright; Horizontal keeps it as the profile', () => {
    expect(printOf('business-card-standard', [], { orientation: 'horizontal' })).toMatchObject({ widthPx: 1050, heightPx: 600 });
    expect(printOf('business-card-standard', [], { orientation: 'vertical' })).toMatchObject({ widthPx: 600, heightPx: 1050, bleedPx: 18, safeZonePx: 24 });
    expect(printOf('business-card-foil', [], { orientation: 'vertical' })).toMatchObject({ widthPx: 600, heightPx: 1050 });
    // A square card has nothing to turn.
    expect(printOf('business-card-square', [], { orientation: 'vertical' })).toEqual(printFromProfile(readProfile('business-card-square')));
  });

  it('circle: 55 mm and 65 mm round cards, at 300 DPI', () => {
    expect(printOf('business-card-circle', ['diameter-55mm'])).toMatchObject({ widthPx: 650, heightPx: 650, trim: { shape: 'ellipse', cornerRadiusPx: 0 } });
    expect(printOf('business-card-circle', ['diameter-65mm'])).toMatchObject({ widthPx: 768, heightPx: 768, trim: { shape: 'ellipse' } });
  });

  it('oval: Classic keeps the profile’s oval; Elongated is a provisional 101.6 × 50.8 mm', () => {
    expect(printOf('business-card-oval', ['oval-classic'])).toEqual(printFromProfile(readProfile('business-card-oval')));
    const elongated = resolve('business-card-oval', ['oval-elongated']);
    expect(elongated.surfaces[0]!.print).toMatchObject({ widthPx: 1200, heightPx: 600, trim: { shape: 'ellipse' } });
    expect(elongated.provisional).toBe(true);
    expect(printOf('business-card-oval', ['oval-elongated'], { orientation: 'vertical' })).toMatchObject({ widthPx: 600, heightPx: 1200 });
  });

  it('rounded corners: 3 mm is the profile’s corner; 6 mm is 71 px', () => {
    expect(printOf('business-card-rounded-corner', ['radius-3mm'])).toEqual(printFromProfile(readProfile('business-card-rounded-corner')));
    expect(printOf('business-card-rounded-corner', ['radius-6mm']).trim).toEqual({ shape: 'rounded-rectangle', cornerRadiusPx: 71 });
  });

  it('leaf: each Leaf Style cuts its own (provisional) outline; Horizontal lays the leaf on its side', () => {
    for (const [key, id] of [
      ['leaf-single', 'leaf-single'],
      ['leaf-double-cluster', 'leaf-double'],
      ['leaf-branch-silhouette', 'leaf-branch'],
    ] as const) {
      const geometry = resolve('business-card-leaf', [key], { orientation: 'vertical' });
      expect(geometry.surfaces[0]!.print).toMatchObject({ widthPx: 900, heightPx: 1100, trim: { shape: 'path', outline: { id } } });
      expect(geometry.provisional).toBe(true);
    }
    const flat = printOf('business-card-leaf', ['leaf-single'], { orientation: 'horizontal' });
    expect(flat).toMatchObject({ widthPx: 1100, heightPx: 900 });
    expect(flat.trim.outline).toEqual(rotateOutline(printOf('business-card-leaf', ['leaf-single'], { orientation: 'vertical' }).trim.outline!));
  });

  it('custom shape: the cut shape chosen in the Studio sets the outline and the lab’s size', () => {
    const product = readProduct('business-card-custom-shape');
    const withCut = (valueId: string) =>
      resolveProductGeometry({ profile: readProfile('business-card-custom-shape'), product, configuration: config(product, [], { studio: { 'cut-shape': { type: 'choice', valueId } } }) }).surfaces[0]!.print;
    expect(withCut('rounded-square')).toEqual(printFromProfile(readProfile('business-card-custom-shape')));
    expect(withCut('ticket')).toMatchObject({ widthPx: 1050, heightPx: 600, trim: { shape: 'path', outline: { id: 'ticket' } } });
    expect(withCut('tag')).toMatchObject({ widthPx: 600, heightPx: 1050, trim: { shape: 'path', outline: { id: 'tag' } } });
    expect(withCut('circle')).toMatchObject({ widthPx: 750, heightPx: 750, trim: { shape: 'ellipse' } });
  });

  it('letterheads: A4, portrait for Vertical and landscape for Horizontal', () => {
    for (const slug of LAUNCH_LINES.find((l) => l.name === 'Letterheads')!.slugs) {
      expect(printOf(slug, [], { orientation: 'vertical' }), slug).toMatchObject({ widthPx: 2480, heightPx: 3508, dpi: 300 });
      expect(printOf(slug, [], { orientation: 'horizontal' }), slug).toMatchObject({ widthPx: 3508, heightPx: 2480 });
      expect(printOf(slug), slug).toEqual(printFromProfile(readProfile(slug)));
    }
  });

  it('product stickers: rectangle (as before), rounded rectangle or circle', () => {
    const product = readProduct('sticker-label-product-packaging');
    const profile = readProfile('sticker-label-product-packaging');
    const withShape = (valueId: string) => resolveProductGeometry({ profile, product, configuration: config(product, [], { studio: { 'sticker-shape': { type: 'choice', valueId } } }) }).surfaces[0]!.print;
    expect(withShape('rectangle')).toEqual(printFromProfile(profile));
    expect(withShape('rounded-rectangle')).toMatchObject({ widthPx: 1097, heightPx: 1200, trim: { shape: 'rounded-rectangle', cornerRadiusPx: 35 } });
    expect(withShape('circle')).toMatchObject({ widthPx: 1097, heightPx: 1097, trim: { shape: 'ellipse' } });
  });

  it('roll labels: the catalogue Shape sets the cut; a circle is never designed on a rectangle', () => {
    expect(printOf('label-roll-product', ['shape-rect'])).toEqual(printFromProfile(readProfile('label-roll-product')));
    expect(printOf('label-roll-product', ['shape-rounded']).trim).toEqual({ shape: 'rounded-rectangle', cornerRadiusPx: 35 });
    expect(printOf('label-roll-product', ['shape-circle'])).toMatchObject({ widthPx: 600, heightPx: 600, trim: { shape: 'ellipse' } });
    expect(printOf('packaging-label-roll', ['shape-circle'])).toMatchObject({ widthPx: 748, heightPx: 748, trim: { shape: 'ellipse' } });
    expect(unresolvedGeometryOptions(readProfile('label-roll-product'))).toEqual([]);
  });

  it('industrial safety labels: a preset or a custom size, in mm, at the label’s DPI', () => {
    const product = readProduct('sticker-label-industrial');
    const profile = readProfile('sticker-label-industrial');
    const sized = (widthMm: number, heightMm: number, presetId: string | null) =>
      resolveProductGeometry({ profile, product, configuration: config(product, [], { studio: { 'label-size': { type: 'dimensions', widthMm, heightMm, presetId } } }) });
    expect(resolveProductGeometry({ profile, product, configuration: config(product) }).surfaces[0]!.print).toEqual(printFromProfile(profile));
    expect(sized(100, 50, '100x50').surfaces[0]!.print).toMatchObject({ widthPx: 1181, heightPx: 591, trim: { shape: 'rectangle' } });
    expect(sized(250, 120, null).surfaces[0]!.print).toMatchObject({ widthPx: 2953, heightPx: 1417 });
    expect(sized(250, 120, null).provisional).toBe(true);
  });

  it('products matched to their pictures: every size they are sold in has its own area, and every value is covered', () => {
    const mm = (slug: string, key: string) => {
      const { widthPx, heightPx, dpi } = printOf(slug, [key]);
      return [widthPx, heightPx].map((px) => Math.round((px / dpi) * 25.4 * 10) / 10);
    };
    expect(mm('flyer-booklet', 'pages-16')).toEqual([210, 297]);
    expect(mm('sign-standee-tabletop', 'size-5x7')).toEqual([127, 177.8]);
    expect(mm('sign-standee-tabletop', 'size-11x14')).toEqual([279.4, 355.6]);
    expect(mm('sign-qr-code-stand', 'size-4x6')).toEqual([101.6, 152.4]);
    expect(mm('sign-qr-code-stand', 'size-tent-5x7')).toEqual([127, 177.8]);
    expect(mm('pkg-box-auto-lock-bottom', 'size-medium')).toEqual(mm('pkg-box-lock-bottom', 'size-medium'));
    expect(mm('pkg-box-lock-bottom', 'size-small')).toEqual([152.4, 76.2]);
    expect(mm('sign-paper-bag-full-print', 'size-medium')).toEqual([254, 330.2]);
    // The large stand is printed at 100 DPI; its 3.4 mm bleed and 6.8 mm safe zone keep their size.
    expect(printOf('sign-standee-fabric-elegant', ['width-120cm'])).toMatchObject({ widthPx: 4724, heightPx: 7402, dpi: 100, bleedPx: 13, safeZonePx: 27 });
    for (const slug of ['sign-standee-fabric-elegant', 'sign-standee-tabletop', 'sign-qr-code-stand', 'pkg-box-auto-lock-bottom', 'pkg-box-lock-bottom', 'sign-paper-bag-full-print', 'flyer-booklet']) {
      const { from, values } = GEOMETRY_RULES.find((r) => r.slug === slug)!.choice!;
      const group = readProduct(slug).optionGroups.find((g) => 'catalogueGroup' in from && g.name === from.catalogueGroup)!;
      expect(Object.keys(values).sort(), slug).toEqual(group.values.map((v) => v.key).sort());
      expect(resolve(slug).provisional, slug).toBe(true);
      expect(resolve(slug).unresolved, slug).toEqual([]);
    }
  });

  it('new products: each size has its own area; the award is cut to its peak', () => {
    expect(printOf('calendar-acrylic-wall')).toMatchObject({ widthPx: 1600, heightPx: 2400, trim: { shape: 'rectangle' } });
    expect(printOf('calendar-acrylic-wall', ['size-18x12'])).toMatchObject({ widthPx: 2400, heightPx: 3600 });
    for (const key of ['size-8in', 'size-11in', 'size-14in']) {
      const { trim, widthPx, heightPx } = printOf('award-acrylic', [key]);
      const shape = trimShapeFromPrint(printOf('award-acrylic', [key]));
      const box = { x: 0, y: 0, width: widthPx, height: heightPx };
      expect(trim.outline?.id).toBe('award-peak');
      // The peak is left of the middle; both top corners are cut away, the foot is square.
      expect(shapeContains(shape, box, { x: widthPx * 0.426, y: heightPx * 0.02 }, 0)).toBe(true);
      expect(shapeContains(shape, box, { x: widthPx * 0.05, y: heightPx * 0.05 }, 0)).toBe(false);
      expect(shapeContains(shape, box, { x: widthPx * 0.95, y: heightPx * 0.05 }, 0)).toBe(false);
      expect(shapeContains(shape, box, { x: widthPx * 0.02, y: heightPx * 0.98 }, 0)).toBe(true);
    }
  });

  it('every resolved design is a valid v5 design', () => {
    for (const rule of GEOMETRY_RULES) {
      const profile = readProfile(rule.slug);
      const doc = createBlankDesign(profile, { catalogue: readProduct(rule.slug) });
      expect(validateDesign(doc), rule.slug).toEqual([]);
    }
  });
});

describe('designs follow their options', () => {
  it('a blank design takes its resolved area; designs without a path keep their old fingerprint version', () => {
    const product = readProduct('business-card-circle');
    const doc = createBlankDesign(readProfile('business-card-circle'), { catalogue: product, variantId: product.variants.find((v) => v.isDefault)!.id });
    expect(doc.surfaces[0]!.print).toMatchObject({ widthPx: 650, heightPx: 650 });
    expect(fingerprintVersion(doc)).toBe(3);
    const leaf = createBlankDesign(readProfile('business-card-leaf'), { catalogue: readProduct('business-card-leaf'), variantId: readProduct('business-card-leaf').variants.find((v) => v.isDefault)!.id });
    expect(leaf.surfaces[0]!.print.trim.shape).toBe('path');
    expect(fingerprintVersion(leaf)).toBe(5);
  });

  it('changing an option resizes the sides and fits the artwork, as one undo step', () => {
    const product = readProduct('business-card-circle');
    const profile = readProfile('business-card-circle');
    const document = createBlankDesign(profile, { catalogue: product, variantId: product.variants.find((v) => v.isDefault)!.id });
    const store = createStudioStore({ document, catalogue: product, measureText: null, geometry: productGeometry(product, profile) });
    const disc = createShapeElement('circle', { x: 25, y: 25, width: 600, height: 600 }, { id: 'disc' });
    store.getState().actions.addElement(disc);
    const before = designFingerprint(store.getState().document);
    const diameter = product.optionGroups.find((g) => g.name === 'Diameter')!;
    expect(store.getState().actions.setProductOption(diameter.id, diameter.values.find((v) => v.key === 'diameter-65mm')!.id)).toBe(true);
    const large = store.getState().document;
    expect(large.surfaces.map((s) => s.print.widthPx)).toEqual([768, 768]);
    const scaled = large.surfaces[0]!.elements[0]!;
    expect(scaled.width).toBeCloseTo((600 * 768) / 650, 1);
    // One undo puts back both the option and the size.
    store.getState().actions.undo();
    expect(store.getState().document.surfaces[0]!.print.widthPx).toBe(650);
    expect(designFingerprint(store.getState().document)).toBe(before);
  });

  it('a design whose product has no rule is never touched', () => {
    const product = readProduct('gift-mug-personalised');
    const doc = createBlankDesign(readProfile('gift-mug-personalised'), { catalogue: product });
    expect(productGeometry(product, readProfile('gift-mug-personalised')).conform(doc)).toBe(doc);
    expect(conformToGeometry(doc, null)).toBe(doc);
  });
});

describe('product kinds (the nine families)', () => {
  it('every launch record has one kind; all nine kinds are used across the 26 products', () => {
    for (const line of LAUNCH_LINES) for (const slug of line.slugs) expect(productKindOf(slug), slug).not.toBeNull();
    expect(KIND_PRODUCTS).toHaveLength(26);
    for (const line of [...LAUNCH_LINES, ...MISSING_LAUNCH_LINES]) expect(LINE_KIND[line.name], line.name).toBeDefined();
    expect(new Set(Object.values(LINE_KIND))).toEqual(new Set(PRODUCT_KINDS));
    expect(productKindOf('brochure-trifold-a4')).toBe('folded-sheet');
    expect(productKindOf('flyer-booklet')).toBe('bound');
    expect(productKindOf('business-card-leaf')).toBe('flat-slab');
    expect(productKindOf('umbrella-golf')).toBeNull();
  });
});
