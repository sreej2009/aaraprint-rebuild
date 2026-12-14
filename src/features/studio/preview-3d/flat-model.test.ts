import { describe, expect, it } from 'vitest';
import { availabilityOf } from '@/lib/catalogue/launch';
import modelJson from '../../../../assets/3d/flat-products/flat-model.json';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { FLAT_3D_PRODUCTS, FLAT_MODEL, flat3DSupport, flatAppearance, formatFlatMaterial, parseFlatModel, rollLayout } from './flat-model';
import { card3DSupport } from './card-model';

/**
 * Phase 1 flat products in 3D: letterheads (a sheet), product stickers and industrial safety labels
 * (a cut label on its liner) and roll labels (on a roll). The model data is approximate and must
 * say so; the materials follow the catalogue's own options.
 */

const clone = () => JSON.parse(JSON.stringify(modelJson)) as Record<string, unknown> & typeof modelJson;
const config = (slug: string, keys: string[]) => {
  const product = readProduct(slug);
  const options: Record<string, string> = {};
  for (const group of product.optionGroups) {
    const value = group.values.find((v) => keys.includes(v.key));
    if (value) options[group.id] = value.id;
  }
  return { product, configuration: { options } };
};

describe('the flat model data', () => {
  it('is a reference model, never supplier-certified, and every value is approximate with a source', () => {
    expect(FLAT_MODEL.productionStatus).toBe('reference-v1');
    expect(FLAT_MODEL.supplierCertified).toBe(false);
    expect(FLAT_MODEL.label).toMatch(/^Reference V1/);
    const values = [FLAT_MODEL.environmentIntensity, ...Object.values(FLAT_MODEL.papers), ...Object.values(FLAT_MODEL.faces), ...Object.values(FLAT_MODEL.finishes), FLAT_MODEL.liner, FLAT_MODEL.roll];
    for (const v of values) {
      expect(v.approximate).toBe(true);
      expect(v.source.length).toBeGreaterThan(10);
    }
    // The roll's sizes are practical defaults until the printer confirms them.
    expect(FLAT_MODEL.roll.source).toMatch(/PROVISIONAL/);
  });

  it('rejects data that claims certification, drops the approximate mark or is out of range', () => {
    expect(() => parseFlatModel({ ...clone(), supplierCertified: true })).toThrow(/reference model/);
    const unmarked = clone();
    (unmarked.papers.bond_100 as { approximate: unknown }).approximate = false;
    expect(() => parseFlatModel(unmarked)).toThrow(/paper "bond_100" must be marked approximate/);
    const thin = clone();
    thin.faces.vinyl.thicknessMm = 0;
    expect(() => parseFlatModel(thin)).toThrow(/face "vinyl" values out of range/);
    const roll = clone();
    roll.roll.outerDiameterMm = 80; // smaller than the core
    expect(() => parseFlatModel(roll)).toThrow(/roll values out of range/);
    expect(() => parseFlatModel({ schema: 'something-else' })).toThrow(/unknown schema/);
    expect(parseFlatModel(clone()).modelId).toBe('flat-products-parametric');
  });
});

/** launch.ts at the BC-4 commit (7fe5137); Phase 1 must not change it. */
const LAUNCH_AT_7FE5137: Record<string, string> = {
  'stationery-letterheads-standard': 'available',
  'stationery-letterhead': 'available',
  'stationery-letterheads-bulk': 'available',
  'stationery-letterhead-pads-custom': 'available',
  'sticker-label-product-packaging': 'available',
  'sticker-label-industrial': 'available',
  'label-roll-product': 'available',
  'packaging-label-roll': 'available',
};

describe('which products get the flat 3D', () => {
  it('the Phase 1 letterheads, stickers and labels; not business cards, not anything else', () => {
    expect(Object.keys(FLAT_3D_PRODUCTS).sort()).toEqual(
      [
        'label-roll-product',
        'packaging-label-roll',
        'stationery-letterhead',
        'stationery-letterhead-pads-custom',
        'stationery-letterheads-bulk',
        'stationery-letterheads-standard',
        'sticker-label-industrial',
        'sticker-label-product-packaging',
      ].sort(),
    );
    for (const slug of Object.keys(FLAT_3D_PRODUCTS)) {
      expect(flat3DSupport(readProfile(slug)), slug).toEqual({ supported: true });
      // A flat product is not treated as a business card.
      expect(card3DSupport(readProfile(slug)).supported, slug).toBe(false);
    }
    for (const slug of ['business-card-standard', 'flyer-a5-standard', 'gift-mug-custom-black', 'banner-vinyl-standard']) {
      expect(flat3DSupport(readProfile(slug)), slug).toEqual({ supported: false, reason: 'not-supported' });
    }
  });

  it('availability is not changed by the 3D preview (launch.ts stays as it was)', () => {
    // These launch lines were already listed at 7fe5137; Phase 1 adds the workflow and changes no status.
    const status = Object.fromEntries(Object.keys(FLAT_3D_PRODUCTS).map((slug) => [slug, availabilityOf(slug)]));
    expect(status).toEqual(LAUNCH_AT_7FE5137);
  });
});

describe('materials follow the catalogue options', () => {
  it('letterheads: the paper weight picks the bond and its caliper', () => {
    for (const slug of ['stationery-letterheads-standard', 'stationery-letterhead', 'stationery-letterheads-bulk', 'stationery-letterhead-pads-custom']) {
      const light = config(slug, ['weight-100gsm']);
      expect(flatAppearance(light.product, light.configuration)).toMatchObject({ presentation: 'sheet', noun: 'letterhead', paper: 'bond_100', face: null, finish: null, thicknessMm: 0.11 });
      const heavy = config(slug, ['weight-120gsm']);
      expect(flatAppearance(heavy.product, heavy.configuration)).toMatchObject({ paper: 'bond_120', thicknessMm: 0.135 });
    }
  });

  it('product stickers: paper, vinyl or polyester face', () => {
    for (const [key, face, mm] of [
      ['material-paper', 'paper', 0.08],
      ['material-vinyl', 'vinyl', 0.08],
      ['material-polyester', 'polyester', 0.05],
    ] as const) {
      const { product, configuration } = config('sticker-label-product-packaging', [key]);
      expect(flatAppearance(product, configuration)).toMatchObject({ presentation: 'sticker', noun: 'product sticker', paper: null, face, finish: null, thicknessMm: mm });
    }
  });

  it('industrial labels: material and finish; the laminate adds its film', () => {
    const { product, configuration } = config('sticker-label-industrial', ['material-polyester', 'finish-waterproof-laminate']);
    expect(flatAppearance(product, configuration)).toMatchObject({ presentation: 'sticker', face: 'polyester', finish: 'finish-waterproof-laminate', thicknessMm: 0.08 });
    const glossy = config('sticker-label-industrial', ['material-vinyl', 'finish-glossy']);
    expect(flatAppearance(glossy.product, glossy.configuration)).toMatchObject({ face: 'vinyl', finish: 'finish-glossy', thicknessMm: 0.08 });
  });

  it('with nothing chosen, the default variant decides', () => {
    const product = readProduct('sticker-label-industrial');
    expect(flatAppearance(product, { options: {} })).toMatchObject({ face: 'paper', finish: 'finish-matte' });
    expect(flatAppearance(readProduct('label-roll-product'), { options: {} })).toMatchObject({ presentation: 'roll', face: 'paper', finish: null });
    expect(flatAppearance(readProduct('business-card-standard'), { options: {} })).toBeNull();
  });

  it('describes the material in words', () => {
    expect(formatFlatMaterial({ paper: 'bond_120', face: null, finish: null })).toBe('on 120gsm bond paper');
    expect(formatFlatMaterial({ paper: null, face: 'vinyl', finish: 'finish-glossy' })).toBe('vinyl, glossy');
    expect(formatFlatMaterial({ paper: null, face: 'polyester', finish: null })).toBe('polyester');
  });
});

describe('the roll', () => {
  it('is wound on a 76.2 mm core; labels run along their height with a gap; the roll is the label’s width plus margins', () => {
    const roll = rollLayout(50.8, 50.8);
    expect(roll.coreInnerRadiusMm).toBeCloseTo(38.1);
    expect(roll.coreOuterRadiusMm).toBeCloseTo(42.1);
    expect(roll.outerRadiusMm).toBe(65);
    expect(roll.rollWidthMm).toBeCloseTo(55.8);
    expect(roll.pitchMm).toBeCloseTo(53.8);
    expect(roll.labelsAround).toBe(Math.floor((2 * Math.PI * 65) / 53.8));
    expect(roll.stripMm).toBeCloseTo(53.8 * 2);
  });

  it('a long label still fits at least once round the roll', () => {
    expect(rollLayout(100, 900).labelsAround).toBe(1);
  });
});
