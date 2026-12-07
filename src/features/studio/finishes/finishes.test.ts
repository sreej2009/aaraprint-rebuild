/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Product } from '@/lib/catalogue/types';
import { computedPriceCents, resolveVariant } from '@/lib/pricing';
import { createShapeElement, createTextElement } from '../schema/create';
import type { DesignElement, SurfaceDesign } from '../schema/types';
import { cardProfile, sampleDesign } from '../testing/fixtures';
import { readProduct } from '../testing/catalogue-fixtures';
import { createBlankDesign } from '../schema/create';
import { paintOf, sideFinishDraw, type ArtworkFinish } from './finish-render';
import { FINISH_DATA, FINISH_RULES, elementOfferFor, finishOffers, finishPrinted, floodOfferFor, foilGradientStops, foilHex, parseFinishData, type FinishOffer } from './finish-rules';
import { proofSheets, withFinishTexts } from './finish-proof';
import { designFinishes, finishMissingText, floodNoticeText, sideFinishLine } from './finish-summary';
import { activeMeasuredChecks, formatCoverage, mmToPx, narrowGapPixels, plateCoverage, plateFromRgba, thinPixels, type Bitmap } from './plate-maths';
import finishJson from './finish-data.json';

/** BC-3 print finishes: offers, data, plate maths and how `Artwork` draws them. */

const FOIL = readProduct('business-card-foil');
const UV = readProduct('business-card-spot-uv');
const MATTE = readProduct('business-card-premium-matte');

/** Selection of a variant (group id → value id). */
function selectionOf(product: Product, optionValueIds: readonly string[]): Record<string, string> {
  const selection: Record<string, string> = {};
  for (const group of product.optionGroups) {
    const value = group.values.find((v) => optionValueIds.includes(v.id));
    if (value) selection[group.id] = value.id;
  }
  return selection;
}

/** The configuration choosing one option value by key (other groups: the default variant). */
function withKey(product: Product, key: string): { options: Record<string, string> } {
  const group = product.optionGroups.find((g) => g.values.some((v) => v.key === key))!;
  return { options: { [group.id]: group.values.find((v) => v.key === key)!.id } };
}

const keyOf = (product: Product, optionValueIds: readonly string[]) =>
  product.optionGroups.flatMap((g) => g.values.filter((v) => optionValueIds.includes(v.id) && typeof v.quantity !== 'number').map((v) => v.key))[0]!;

describe('finish offers (D1–D5, U1)', () => {
  const expected: Record<string, Omit<FinishOffer, 'key' | 'source'>> = {
    'foil-gold': { kind: 'foil', label: 'Gold foil', noun: 'gold foil', look: 'gold', mode: 'elements', sides: ['front'] },
    'foil-silver': { kind: 'foil', label: 'Silver foil', noun: 'silver foil', look: 'silver', mode: 'elements', sides: ['front'] },
    'foil-rose-gold': { kind: 'foil', label: 'Rose gold foil', noun: 'rose gold foil', look: 'rose_gold', mode: 'elements', sides: ['front'] },
    'foil-holo': { kind: 'foil', label: 'Holographic foil', noun: 'holographic foil', look: 'holographic', mode: 'elements', sides: ['front'] },
    'uv-logo': { kind: 'spot-uv', label: 'Spot UV', noun: 'Spot UV', look: null, mode: 'elements', sides: ['front'] },
    'uv-front-full': { kind: 'spot-uv', label: 'Spot UV', noun: 'Spot UV', look: null, mode: 'flood', sides: ['front'] },
    'uv-both-sides': { kind: 'spot-uv', label: 'Spot UV', noun: 'Spot UV', look: null, mode: 'flood', sides: ['front', 'back'] },
    'lam-spot-gloss': { kind: 'spot-uv', label: 'Spot gloss', noun: 'spot gloss', look: null, mode: 'elements', sides: ['front'] },
  };

  it('every Foil (16), Spot UV (12) and Premium Matte (8) variant maps to its finish; SKU and price unchanged', () => {
    const counts: Record<string, number> = {};
    // Every offer says which owner decision it comes from.
    const decided = expect.stringMatching(/D\d|U\d|eligibility/);
    for (const product of [FOIL, UV, MATTE]) {
      for (const variant of product.variants) {
        const selection = selectionOf(product, variant.optionValueIds);
        const before = JSON.stringify(product);
        const offers = finishOffers(product, { options: selection });
        const key = keyOf(product, variant.optionValueIds);
        const want = key === 'lam-soft-touch' ? [] : [{ key, ...expected[key], source: decided }];
        expect(offers, variant.sku).toEqual(want);
        // The catalogue is read, never changed: the variant's SKU and price resolve as before.
        expect(JSON.stringify(product)).toBe(before);
        expect(resolveVariant(product, selection)).toBe(variant);
        expect(variant.priceCents).toBe(computedPriceCents(product, selection));
        counts[product.slug] = (counts[product.slug] ?? 0) + 1;
      }
    }
    expect(counts).toEqual({ 'business-card-foil': 16, 'business-card-spot-uv': 12, 'business-card-premium-matte': 8 });
  });

  it('every other catalogue product offers no finish (Raised Foil, Diamond, BC-1/BC-2 cards, mugs…)', () => {
    const dir = path.resolve('public/api/v1/catalogue/products');
    const slugs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
    expect(slugs.length).toBeGreaterThan(50);
    for (const slug of slugs) {
      if (slug in FINISH_RULES) continue;
      const product = readProduct(slug);
      for (const variant of product.variants) expect(finishOffers(product, { options: selectionOf(product, variant.optionValueIds) }), slug).toEqual([]);
    }
    expect(Object.keys(FINISH_RULES).sort()).toEqual(['business-card-foil', 'business-card-premium-matte', 'business-card-spot-uv']);
    // Reads every catalogue product: give it room on a busy machine.
  }, 30_000);

  it('a design without saved options uses the default variant; matching is by key, never by label', () => {
    expect(finishOffers(FOIL, { options: {} })[0]!.key).toBe(keyOf(FOIL, FOIL.variants.find((v) => v.isDefault)!.optionValueIds));
    const relabelled: Product = { ...FOIL, optionGroups: FOIL.optionGroups.map((g) => ({ ...g, values: g.values.map((v) => ({ ...v, label: 'Renamed' })) })) };
    expect(finishOffers(relabelled, withKey(relabelled, 'foil-silver'))[0]!.label).toBe('Silver foil');
    const rekeyed: Product = { ...FOIL, optionGroups: FOIL.optionGroups.map((g) => ({ ...g, values: g.values.map((v) => ({ ...v, key: `${v.key}-new` })) })) };
    expect(finishOffers(rekeyed, { options: {} })).toEqual([]);
  });

  it('sides: foil, Spot UV logo-only and spot gloss on the front only; floods on their sides', () => {
    const gold = finishOffers(FOIL, withKey(FOIL, 'foil-gold'));
    expect(elementOfferFor(gold, 'front')?.label).toBe('Gold foil');
    expect(elementOfferFor(gold, 'back')).toBeNull();
    expect(elementOfferFor(finishOffers(UV, withKey(UV, 'uv-logo')), 'back')).toBeNull();
    expect(elementOfferFor(finishOffers(MATTE, withKey(MATTE, 'lam-spot-gloss')), 'back')).toBeNull();
    const full = finishOffers(UV, withKey(UV, 'uv-front-full'));
    expect([floodOfferFor(full, 'front') !== null, floodOfferFor(full, 'back') !== null, elementOfferFor(full, 'front')]).toEqual([true, false, null]);
    const both = finishOffers(UV, withKey(UV, 'uv-both-sides'));
    expect([floodOfferFor(both, 'front') !== null, floodOfferFor(both, 'back') !== null]).toEqual([true, true]);
  });
});

describe('finish data (U3, U5, U11, D6)', () => {
  it('ships every supplier production value as null, with a pending-supplier source', () => {
    for (const kind of ['foil', 'spot-uv'] as const) expect(Object.values(FINISH_DATA.specs[kind]).every((v) => v === null), kind).toBe(true);
    expect(FINISH_DATA.specs.plate).toEqual({ format: null, dpi: null });
    expect(FINISH_DATA.specs.source).toMatch(/pending supplier/i);
    expect(FINISH_DATA.flood.extent).toBeNull();
    expect(FINISH_DATA.flood.source).toMatch(/pending supplier/i);
    expect(FINISH_DATA.supplierCertified).toBe(false);
  });

  it('keeps every measured check dormant while the values are null; a value switches its check on', () => {
    expect(activeMeasuredChecks('foil')).toEqual([]);
    expect(activeMeasuredChecks('spot-uv')).toEqual([]);
    const fixture = structuredClone(FINISH_DATA);
    // Test-only fixture values, never shipped.
    fixture.specs.foil.minLineMm = 0.3;
    fixture.specs.foil.maxCoverage = 0.5;
    expect(activeMeasuredChecks('foil', fixture)).toEqual(['thin-line', 'coverage-high']);
  });

  it('uses the card lab’s foil colours, marked approximate; ink knock-out is on and provisional', () => {
    expect(FINISH_DATA.foils.gold.rgbLinear).toEqual([1.0, 0.766, 0.336]);
    expect(FINISH_DATA.foils.silver.rgbLinear).toEqual([0.972, 0.96, 0.915]);
    expect(FINISH_DATA.foils.rose_gold.rgbLinear).toEqual([0.98, 0.7, 0.6]);
    expect(Object.values(FINISH_DATA.foils).every((f) => f.approximate && /card-presets\.json/.test(f.source))).toBe(true);
    expect(FINISH_DATA.inkUnderFoil).toMatchObject({ knockOut: true, provisional: true });
    expect(FINISH_DATA.inkUnderFoil.source).toMatch(/PROVISIONAL/);
    expect(foilHex('gold')).toMatch(/^#[0-9a-f]{6}$/);
    expect(foilGradientStops('gold')).toHaveLength(10);
  });

  it('refuses data that loses its provisional status or its sources', () => {
    const bad = (change: (d: Record<string, unknown>) => void) => {
      const data = structuredClone(finishJson) as unknown as Record<string, unknown>;
      change(data);
      return () => parseFinishData(data);
    };
    expect(bad((d) => (d.supplierCertified = true))).toThrow(/supplierCertified/);
    expect(bad((d) => ((d.foils as Record<string, { approximate: boolean }>)['gold']!.approximate = false))).toThrow(/approximate/);
    expect(bad((d) => ((d.inkUnderFoil as Record<string, unknown>).source = 'printer says so'))).toThrow(/provisional/);
    expect(bad((d) => ((d.flood as Record<string, unknown>).extent = 'somewhere'))).toThrow(/flood/);
  });
});

describe('plate maths (pure, dormant checks with test-only limits)', () => {
  const bitmap = (rows: string[]): Bitmap => ({ width: rows[0]!.length, height: rows.length, bits: Uint8Array.from(rows.join('').split('').map((c) => (c === '#' ? 1 : 0))) });

  it('thresholds RGBA at half: dark and at least half opaque is finish', () => {
    const px = [
      [0, 0, 0, 255], // black → finish
      [255, 255, 255, 255], // white → none
      [0, 0, 0, 0], // transparent → none
      [0, 0, 0, 140], // just over half → finish
      [0, 0, 0, 100], // under half → none
    ];
    expect([...plateFromRgba(px.flat(), 5, 1).bits]).toEqual([1, 0, 0, 1, 0]);
  });

  it('measures coverage over a region, and words it', () => {
    const plate = bitmap(['##..', '##..']);
    expect(plateCoverage(plate)).toBe(0.5);
    expect(plateCoverage(plate, { x: 0, y: 0, width: 2, height: 2 })).toBe(1);
    expect([formatCoverage(0), formatCoverage(0.0004), formatCoverage(0.0624), formatCoverage(1)]).toEqual(['0 %', 'under 0.1 %', '6.2 %', '100 %']);
  });

  it('finds lines thinner and gaps narrower than a (fixture) minimum', () => {
    const thin = bitmap(['..........', '..#.......', '..#.......', '..#.......', '..........']);
    const wide = bitmap(['..........', '..#####...', '..#####...', '..#####...', '..........']);
    expect(thinPixels(thin, 3)).toBe(3);
    expect(thinPixels(wide, 3)).toBe(0);
    const gap = bitmap(['###.###', '###.###', '###.###']);
    expect(narrowGapPixels(gap, 3)).toBeGreaterThan(0);
    expect(narrowGapPixels(bitmap(['###...###', '###...###', '###...###']), 3)).toBe(0);
    expect(Math.round(mmToPx(25.4, 300))).toBe(300);
  });
});

describe('Artwork finish views (U8, U10, D6)', () => {
  const gold = finishOffers(FOIL, withKey(FOIL, 'foil-gold'));
  const uvLogo = finishOffers(UV, withKey(UV, 'uv-logo'));
  const uvFull = finishOffers(UV, withKey(UV, 'uv-front-full'));
  const foil = { kind: 'foil' as const };
  const side = (elements: DesignElement[], id = 'front'): SurfaceDesign => ({ ...createBlankDesign(cardProfile).surfaces[id === 'front' ? 0 : 1]!, elements });
  const box = { x: 100, y: 100, width: 300, height: 100 };
  const below = createShapeElement('rect', box, { id: 'below', fill: '#123456' });
  const badge = createShapeElement('circle', box, { id: 'badge', fill: '#000000', finish: foil });
  const icon = createTextElement(box, { id: 'icon', text: 'A', color: '#ffffff' });
  const faint = createShapeElement('rect', box, { id: 'faint', fill: '#000000', opacity: 0.3 });
  const draw = (surface: SurfaceDesign, finish: ArtworkFinish) => Object.fromEntries([...sideFinishDraw(surface, finish).elements].map(([id, d]) => [id, d.paint ?? d.mode]));

  it('look: printed foil in the order’s foil colour, spot UV as a sheen, a flood as a sheen over the trim', () => {
    expect(draw(side([below, badge, icon]), { view: 'look', offers: gold })).toEqual({ badge: 'foil:gold' });
    const uv = createShapeElement('rect', box, { id: 'uv', fill: '#000000', finish: { kind: 'spot-uv' } });
    expect(draw(side([uv]), { view: 'look', offers: uvLogo })).toEqual({ uv: 'sheen' });
    expect(sideFinishDraw(side([below]), { view: 'look', offers: uvFull }).flood).toBe('sheen');
  });

  it('plate: from the first finish up — finish black, normal artwork above it knocks out; below never touches it', () => {
    const result = sideFinishDraw(side([below, badge, icon, faint]), { view: 'plate', offers: gold });
    expect(result.background).toBe('plate');
    expect(result.plate?.label).toBe('Gold foil');
    expect(Object.fromEntries([...result.elements].map(([id, d]) => [id, d.paint ?? d.mode]))).toEqual({ below: 'skip', badge: 'black', icon: 'paper', faint: 'skip' });
  });

  it('plate: hidden elements and finishes under 50 % opacity are left out', () => {
    const hidden = createShapeElement('rect', box, { id: 'hidden', fill: '#000', finish: foil, hidden: true });
    const ghost = createShapeElement('rect', box, { id: 'ghost', fill: '#000', finish: foil, opacity: 0.4 });
    expect(draw(side([hidden, ghost, badge]), { view: 'plate', offers: gold })).toEqual({ ghost: 'skip', badge: 'black' });
  });

  it('plate: a flood fills the trim and ignores elements; no finish on a side draws a blank plate', () => {
    const flood = sideFinishDraw(side([below, icon]), { view: 'plate', offers: uvFull });
    expect([flood.flood, flood.plate?.mode, [...flood.elements.values()].every((d) => d.mode === 'skip')]).toEqual(['plate', 'flood', true]);
    const back = sideFinishDraw(side([badge], 'back'), { view: 'plate', offers: gold });
    expect([back.plate, back.flood, back.elements.get('badge')?.mode]).toEqual([null, null, 'skip']);
  });

  it('a finish the side doesn’t offer prints in normal ink and knocks out like any artwork (U8)', () => {
    const back = side([badge], 'back');
    expect(finishPrinted(gold, badge, 'back')).toBe(false);
    expect(draw(back, { view: 'look', offers: gold })).toEqual({});
    expect(draw(back, { view: 'ink', offers: gold })).toEqual({});
    // On a Spot UV product a foil element is normal artwork: above the UV logo it cuts the coat out.
    const uv = createShapeElement('rect', box, { id: 'uv', fill: '#000', finish: { kind: 'spot-uv' } });
    expect(draw(side([uv, badge]), { view: 'plate', offers: uvLogo })).toEqual({ uv: 'black', badge: 'paper' });
  });

  it('ink: printed foil is left out (paper) under the provisional knock-out; spot UV keeps its ink', () => {
    expect(draw(side([below, badge, icon]), { view: 'ink', offers: gold })).toEqual({ badge: 'paper' });
    const uv = createShapeElement('rect', box, { id: 'uv', fill: '#000', finish: { kind: 'spot-uv' } });
    expect(draw(side([uv]), { view: 'ink', offers: uvLogo })).toEqual({});
    expect(sideFinishDraw(side([badge]), { view: 'ink', offers: gold }, { inkUnderFoil: { knockOut: false, provisional: true, source: 'provisional' } }).elements.size).toBe(0);
  });

  it('paints: plate black and paper white; foil as gradient stops', () => {
    expect(paintOf('black')).toEqual({ color: '#000000' });
    expect(paintOf('paper')).toEqual({ color: '#ffffff' });
    expect('stops' in paintOf('foil:silver')).toBe(true);
  });
});

describe('design finishes, wording and proof texts', () => {
  const gold = finishOffers(FOIL, withKey(FOIL, 'foil-gold'));

  it('a foil, Spot UV logo-only or spot gloss order with nothing marked is missing (D7, U2); floods never are', () => {
    const doc = sampleDesign();
    for (const [product, key] of [
      [FOIL, 'foil-gold'],
      [UV, 'uv-logo'],
      [MATTE, 'lam-spot-gloss'],
    ] as const)
      expect(designFinishes(doc, finishOffers(product, withKey(product, key))).missing, key).toBe(true);
    for (const [product, key] of [
      [UV, 'uv-front-full'],
      [UV, 'uv-both-sides'],
      [MATTE, 'lam-soft-touch'],
    ] as const)
      expect(designFinishes(doc, finishOffers(product, withKey(product, key))).missing, key).toBe(false);
    // Marked on the back only (not offered there): still missing. Marked but hidden: still missing.
    const back = structuredClone(doc);
    back.surfaces[1]!.elements.push(createTextElement({ x: 0, y: 0, width: 100, height: 40 }, { id: 'b', finish: { kind: 'foil' } }));
    expect(designFinishes(back, gold).missing).toBe(true);
    const hidden = structuredClone(doc);
    hidden.surfaces[0]!.elements[1] = { ...hidden.surfaces[0]!.elements[1]!, finish: { kind: 'foil' }, hidden: true };
    expect(designFinishes(hidden, gold).missing).toBe(true);
    const marked = structuredClone(doc);
    marked.surfaces[0]!.elements[1] = { ...marked.surfaces[0]!.elements[1]!, finish: { kind: 'foil' } };
    const result = designFinishes(marked, gold);
    expect([result.missing, result.sides[0]!.printed.map((e) => e.id), sideFinishLine(result.sides[0]!)]).toEqual([false, ['el_name'], 'Gold foil on the front: 1 element']);
  });

  it('words the reminder and the flood notice from the order', () => {
    expect(finishMissingText(gold[0]!)).toBe('Choose what to print in gold foil: select text, a shape or a logo, then choose Gold foil under Print finish.');
    const surfaces = sampleDesign().surfaces;
    expect(floodNoticeText(finishOffers(UV, withKey(UV, 'uv-front-full'))[0]!, surfaces)).toBe('Your whole front is coated in Spot UV: there’s nothing to mark.');
    expect(floodNoticeText(finishOffers(UV, withKey(UV, 'uv-both-sides'))[0]!, surfaces)).toBe('Both sides are fully coated in Spot UV: there’s nothing to mark.');
  });

  it('proof: plate panels follow their sides; finish lines and coverage join the footer; finish-free proofs are unchanged', () => {
    const doc = sampleDesign();
    doc.surfaces[0]!.elements[1] = { ...doc.surfaces[0]!.elements[1]!, finish: { kind: 'foil' } };
    const base = { sides: [{ label: 'Front', note: 'front note' }, { label: 'Back', note: 'back note' }], title: 'T', lines: ['Proof only', 'Ordered', 'Trim line', 'DPI', 'Print check'] };
    const sheets = proofSheets(doc.surfaces, gold);
    expect(sheets.map((s) => [s.surface.id, s.finish?.view, s.plate?.label ?? null])).toEqual([
      ['front', 'look', null],
      ['front', 'plate', 'Gold foil'],
      ['back', 'look', null],
    ]);
    const texts = withFinishTexts(base, sheets, [null, 0.0624, null]);
    expect(texts.sides.map((s) => s.label)).toEqual(['Front', 'Front · Gold foil plate', 'Back']);
    expect(texts.lines).toEqual([
      'Proof only',
      'Ordered',
      'Gold foil on the front: 1 element, 6.2 % of the card.',
      'Foil colour on screen is approximate.',
      'Ink is left out under foil (provisional, pending printer confirmation).',
      'Finish limits are provisional until your printer confirms them.',
      'Trim line',
      'DPI',
      'Print check',
    ]);
    const plain = proofSheets(doc.surfaces, []);
    expect(plain.map((s) => [s.finish, s.plate])).toEqual([
      [undefined, null],
      [undefined, null],
    ]);
    expect(withFinishTexts(base, plain, [null, null])).toBe(base);
    // A finish product with nothing marked yet: no plate, so the words are unchanged too.
    expect(withFinishTexts(base, proofSheets(sampleDesign().surfaces, gold), [null, null])).toBe(base);
  });
});
