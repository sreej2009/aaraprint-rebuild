import { describe, expect, it } from 'vitest';
import { availabilityOf } from '@/lib/catalogue/launch';
import type { Product } from '@/lib/catalogue/types';
import { computedPriceCents, resolveVariant } from '@/lib/pricing';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { finishOffers } from '../finishes/finish-rules';
import { CARD_3D_PRODUCTS, CARD_MODEL, CARD_OPTION_UNKNOWN, CARD_PAINTED_EDGE, card3DSupport, cardAppearance, cardShape, formatCardBuild, formatCardFinish, formatCardSize, formatCorners, parseCardModel } from './card-model';
import { preview3DFor, PREVIEW_3D_UNSUPPORTED } from './product-3d';

/** The BC-1 cards (docs/research/BUSINESS_CARD_INTEGRATION_PLAN.md §9), by catalogue name. */
const BC1: Record<string, string> = {
  'business-card-standard': 'Standard Visiting Cards',
  'business-card-classic': 'Classic Visiting Cards',
  'business-card-bulk': 'Bulk Visiting Cards',
  'business-card-matte': 'Matte Visiting Cards',
  'business-card-glossy': 'Glossy Visiting Cards',
  'business-card-premium-matte': 'Premium Matte Business Cards',
  'business-card-velvet-touch': 'Velvet Touch Visiting Cards',
  'business-card-premium-plus': 'Premium Plus Visiting Cards',
  'business-card-qr-code': 'QR Code Visiting Cards',
  'business-card-rounded-corner': 'Rounded Corner Visiting Cards',
  'business-card-square': 'Square Visiting Cards',
  'business-card-linen-textured': 'Linen Textured Business Cards',
};

/** BC-2 adds Extra Thick (White Core and Black Core). */
const BC2: Record<string, string> = {
  'business-card-extra-thick': 'Extra Thick Business Cards',
};

/** BC-4 adds the cards with BC-3's foil and Spot UV (owner decisions F1, F2, F9). */
const BC4: Record<string, string> = {
  'business-card-foil': 'Foil Business Cards',
  'business-card-spot-uv': 'Spot UV Visiting Cards',
};

/** Phase 1 adds the shaped cards: circle, oval, leaf and custom shape (their outline is the design's own). */
const PHASE1: Record<string, string> = {
  'business-card-circle': 'Circle Visiting Cards',
  'business-card-oval': 'Oval Visiting Cards',
  'business-card-leaf': 'Leaf Visiting Cards',
  'business-card-custom-shape': 'Custom Shape Visiting Cards',
};

/** Not drawn: later phases, other materials, holders and services. Raised Foil stays 2D (F11). */
const NOT_BC1 = [
  'business-card-raised-foil',
  'business-card-transparent',
  'business-card-non-tearable',
  'business-card-kraft',
  'business-card-eco-recycled',
  'business-card-pearl',
  'business-card-diamond',
  'business-card-magnetic',
  'card-accessory-leatherite-holder',
  'card-service-design',
];

/** The configuration choosing one option value by its key (other groups: the default variant). */
function withKey(product: Product, key: string): { options: Record<string, string> } {
  const group = product.optionGroups.find((g) => g.values.some((v) => v.key === key))!;
  return { options: { [group.id]: group.values.find((v) => v.key === key)!.id } };
}

function ready(product: Product, configuration: { options: Record<string, string> } = { options: {} }) {
  const result = cardAppearance(product, configuration);
  if (result?.status !== 'ready') throw new Error(`${product.slug}: ${JSON.stringify(result)}`);
  return result.appearance;
}

describe('card model data', () => {
  it('is a reference model, never a certified one, and every value says where it comes from', () => {
    expect(CARD_MODEL.productionStatus).toBe('reference-v1');
    expect(CARD_MODEL.supplierCertified).toBe(false);
    expect(CARD_MODEL.label).toMatch(/^Reference V1 — supplier/);
    for (const stock of Object.values(CARD_MODEL.stocks)) expect(stock.source).toMatch(stock.provisional ? /^PROVISIONAL, supplier confirmation pending\./ : /^(lab|estimate: )/);
    expect(CARD_MODEL.cores.black.source).toMatch(/^ESTIMATE, supplier confirmation pending\./);
    expect(CARD_MODEL.edge.source).toMatch(/^lab: /);
    for (const finish of Object.values(CARD_MODEL.finishes)) expect(finish.source).toMatch(/^(lab|estimate: )/);
  });

  it('keeps the lab’s values for the lab’s stocks and finishes (card-presets.json 0.4)', () => {
    expect(CARD_MODEL.stocks.coated_350.caliperMm).toBe(0.38);
    expect(CARD_MODEL.stocks.coated_400.caliperMm).toBe(0.44);
    expect(CARD_MODEL.stocks.uncoated_300.caliperMm).toBe(0.4);
    expect(CARD_MODEL.stocks.linen_300.caliperMm).toBe(0.42);
    expect(CARD_MODEL.finishes.matte_lam).toMatchObject({ filmMm: 0.025, roughness: 0.64, clearcoat: 0 });
    expect(CARD_MODEL.finishes.gloss_lam).toMatchObject({ roughness: 0.6, clearcoat: 1, clearcoatRoughness: 0.05 });
    expect(CARD_MODEL.finishes.soft_touch).toMatchObject({ filmMm: 0.03, roughness: 0.74, sheen: 0.35, sheenRoughness: 0.3 });
    expect(CARD_MODEL.finishes.uncoated).toMatchObject({ roughness: 0.86, sheen: 0.15 });
    expect(CARD_MODEL.textures.linen).toMatchObject({ tileMm: 25.6, uvSet: 1 });
  });

  it('rejects model data that could pass as certified or is unusable', () => {
    expect(() => parseCardModel({ ...CARD_MODEL, supplierCertified: true })).toThrow(/reference/);
    expect(() => parseCardModel({ ...CARD_MODEL, stocks: { ...CARD_MODEL.stocks, coated_350: { ...CARD_MODEL.stocks.coated_350, caliperMm: 0 } } })).toThrow(/caliper/);
    expect(() => parseCardModel({ ...CARD_MODEL, finishes: { ...CARD_MODEL.finishes, gloss_lam: { ...CARD_MODEL.finishes.gloss_lam, roughness: 2 } } })).toThrow(/roughness/);
    expect(() => parseCardModel({ ...CARD_MODEL, substrates: { ...CARD_MODEL.substrates, 'paper-white': { label: 'x', hex: 'white', source: 'x' } } })).toThrow(/#rrggbb/);
    expect(() => parseCardModel({ ...CARD_MODEL, stocks: { ...CARD_MODEL.stocks, duplex_350x2: { ...CARD_MODEL.stocks.duplex_350x2, source: 'lab' } } })).toThrow(/provisional/);
    expect(() => parseCardModel({ ...CARD_MODEL, stocks: { ...CARD_MODEL.stocks, duplex_350x2: { ...CARD_MODEL.stocks.duplex_350x2, plies: 7 } } })).toThrow(/plies/);
    expect(() => parseCardModel({ ...CARD_MODEL, cores: { black: { ...CARD_MODEL.cores.black, fraction: 0 } } })).toThrow(/core/);
    expect(() => parseCardModel({ ...CARD_MODEL, edge: { ...CARD_MODEL.edge, paperRoughness: 3 } })).toThrow(/edge/);
  });
});

describe('which cards get the 3D card', () => {
  it('the 12 BC-1 cards, BC-2’s Extra Thick, BC-4’s Foil and Spot UV and the Phase 1 shaped cards, all orderable, with their catalogue names', () => {
    expect(Object.keys(CARD_3D_PRODUCTS).sort()).toEqual(Object.keys({ ...BC1, ...BC2, ...BC4, ...PHASE1 }).sort());
    for (const [slug, name] of Object.entries({ ...BC1, ...BC2, ...BC4, ...PHASE1 })) {
      expect(readProduct(slug).name, slug).toBe(name);
      expect(availabilityOf(slug), slug).toBe('available');
      expect(card3DSupport(readProfile(slug)), slug).toEqual({ supported: true });
      expect(preview3DFor(readProfile(slug))?.kind, slug).toBe('card');
    }
  });

  it('not the other cards, holders and services, nor products of other families', () => {
    for (const slug of NOT_BC1) expect(preview3DFor(readProfile(slug)), slug).toBeNull();
    expect(card3DSupport(readProfile('business-card-kraft'))).toEqual({ supported: false, reason: 'not-supported' });
    expect(card3DSupport({ ...readProfile('business-card-standard'), family: 'stationery' })).toEqual({ supported: false, reason: 'not-a-card' });
    expect(preview3DFor(readProfile('mug-classic-photo'))?.kind).toBe('mug');
    expect(preview3DFor(readProfile('umbrella-single-fold'))?.kind).toBe('umbrella');
  });

  it('every catalogue option value of every BC-1 card is mapped, and nothing else is', () => {
    for (const [slug, rule] of Object.entries(CARD_3D_PRODUCTS)) {
      const product = readProduct(slug);
      const keys = product.optionGroups.filter((g) => !g.values.some((v) => typeof v.quantity === 'number')).flatMap((g) => g.values.map((v) => v.key));
      expect(Object.keys(rule.options).sort(), slug).toEqual([...keys].sort());
    }
  });
});

describe('what the card looks like', () => {
  it('Standard: Finish picks matte or gloss lamination, or uncoated stock', () => {
    const product = readProduct('business-card-standard');
    expect(ready(product)).toMatchObject({ stock: 'coated_350', finish: 'matte_lam', substrateHex: '#ffffff', texture: null, thicknessMm: 0.43, cornerRadiusMm: null, keys: ['finish-matte'] });
    expect(ready(product, withKey(product, 'finish-gloss'))).toMatchObject({ stock: 'coated_350', finish: 'gloss_lam', thicknessMm: 0.43 });
    expect(ready(product, withKey(product, 'finish-uncoated'))).toMatchObject({ stock: 'uncoated_350', finish: 'uncoated', thicknessMm: 0.47 });
  });

  it('weights and finishes follow each card’s own options', () => {
    const matte = readProduct('business-card-matte');
    expect(ready(matte)).toMatchObject({ stock: 'coated_300', finish: 'matte_lam', thicknessMm: 0.38 });
    expect(ready(matte, withKey(matte, 'matte-350gsm'))).toMatchObject({ stock: 'coated_350', thicknessMm: 0.43 });
    const glossy = readProduct('business-card-glossy');
    expect(ready(glossy)).toMatchObject({ finish: 'gloss_lam' });
    expect(ready(glossy, withKey(glossy, 'gloss-high-uv'))).toMatchObject({ finish: 'uv_gloss' });
    const plus = readProduct('business-card-premium-plus');
    expect(ready(plus)).toMatchObject({ stock: 'coated_400', thicknessMm: 0.49 });
    expect(ready(plus, withKey(plus, 'weight-600gsm'))).toMatchObject({ stock: 'coated_600', thicknessMm: 0.7 });
    const square = readProduct('business-card-square');
    expect(ready(square, withKey(square, 'stock-400-matte'))).toMatchObject({ stock: 'coated_400', finish: 'matte_lam' });
    expect(ready(readProduct('business-card-classic'))).toMatchObject({ stock: 'uncoated_300', finish: 'uncoated', thicknessMm: 0.4 });
    expect(ready(readProduct('business-card-velvet-touch'))).toMatchObject({ finish: 'soft_touch', thicknessMm: 0.44 });
    expect(ready(readProduct('business-card-premium-matte'))).toMatchObject({ stock: 'coated_400', finish: 'soft_touch', thicknessMm: 0.5 });
  });

  it('linen: the woven texture, and the paper shade the Colour option names', () => {
    const linen = readProduct('business-card-linen-textured');
    expect(ready(linen)).toMatchObject({ stock: 'linen_300', finish: 'uncoated', texture: 'linen', substrate: 'linen-natural-white' });
    expect(ready(linen, withKey(linen, 'colour-ivory'))).toMatchObject({ substrate: 'linen-ivory', substrateHex: CARD_MODEL.substrates['linen-ivory'].hex });
    expect(ready(linen, withKey(linen, 'colour-bright-white'))).toMatchObject({ substrate: 'linen-bright-white' });
  });

  it('rounded corners: the Corner Radius option’s 3 mm or 6 mm', () => {
    const rounded = readProduct('business-card-rounded-corner');
    expect(ready(rounded).cornerRadiusMm).toBe(3);
    expect(ready(rounded, withKey(rounded, 'radius-6mm')).cornerRadiusMm).toBe(6);
  });

  it('quantity never changes the card', () => {
    const product = readProduct('business-card-standard');
    const quantity = product.optionGroups.find((g) => g.name === 'Quantity')!;
    for (const value of quantity.values) expect(ready(product, { options: { [quantity.id]: value.id } })).toEqual(ready(product));
  });

  it('stays on 2D, saying why, for option values it doesn’t know (spot gloss is drawn since BC-4, F9)', () => {
    const premium = readProduct('business-card-premium-matte');
    expect(cardAppearance(premium, withKey(premium, 'lam-spot-gloss'))).toMatchObject({ status: 'ready' });
    const changed: Product = { ...premium, optionGroups: premium.optionGroups.map((g) => ({ ...g, values: g.values.map((v) => (v.key === 'lam-soft-touch' ? { ...v, key: 'lam-new' } : v)) })) };
    expect(cardAppearance(changed, { options: {} })).toEqual({ status: 'unavailable', message: CARD_OPTION_UNKNOWN });
    expect(cardAppearance(readProduct('business-card-raised-foil'), { options: {} })).toBeNull();
    const model = preview3DFor(readProfile('business-card-premium-matte'))!;
    expect(model.state(premium, { ...withKey(premium, 'lam-spot-gloss'), studio: {} })).toMatchObject({ status: 'ready' });
    expect(model.state(readProduct('business-card-raised-foil'), { options: {}, studio: {} })).toEqual({ status: 'unavailable', message: PREVIEW_3D_UNSUPPORTED });
  });

  it('reads the catalogue and the configuration without changing them', () => {
    const product = readProduct('business-card-rounded-corner');
    const before = JSON.stringify(product);
    const configuration = withKey(product, 'radius-6mm');
    const configBefore = JSON.stringify(configuration);
    ready(product, configuration);
    expect(JSON.stringify(product)).toBe(before);
    expect(JSON.stringify(configuration)).toBe(configBefore);
  });
});

describe('BC-2: thickness and core edges', () => {
  const extra = readProduct('business-card-extra-thick');
  const quantities = extra.optionGroups.find((g) => g.name === 'Quantity')!;
  const edges = extra.optionGroups.find((g) => g.name === 'Edge Colour')!;

  it('Extra Thick: two uncoated layers, 0.813 mm (32pt, provisional), White Core by default', () => {
    expect(ready(extra)).toMatchObject({
      stock: 'duplex_350x2',
      finish: 'uncoated',
      thicknessMm: 0.813,
      thicknessProvisional: true,
      plies: 2,
      core: null,
      keys: ['edge-white'],
      edge: { plyLine: 0.15, coreFraction: 0, filmFraction: 0 },
    });
    expect(CARD_MODEL.stocks.duplex_350x2.source).toMatch(/32pt = 0\.032 in = 0\.813 mm/);
  });

  it('Black Core (Duplex): the same card with the black core between its layers', () => {
    expect(ready(extra, withKey(extra, 'edge-black'))).toMatchObject({
      stock: 'duplex_350x2',
      thicknessMm: 0.813,
      plies: 2,
      core: 'black',
      keys: ['edge-black'],
      edge: { coreFraction: 0.2, coreRgb: [0.02, 0.02, 0.022], plyLine: 0.15 },
    });
  });

  it('Painted Colour Edge stays on 2D and says why: no colour is offered, none is guessed', () => {
    expect(cardAppearance(extra, withKey(extra, 'edge-painted'))).toEqual({ status: 'unavailable', message: CARD_PAINTED_EDGE });
    expect(CARD_PAINTED_EDGE).toBe('The 3D preview isn’t available for painted colour edges, so you’re seeing the 2D preview. Your choices are unchanged.');
    expect(Object.keys(CARD_MODEL.cores)).toEqual(['black']);
  });

  it('every quantity × edge combination: its own catalogue SKU and price, unchanged; 3D for white and black only', () => {
    expect(quantities.values).toHaveLength(4);
    expect(edges.values.map((v) => v.key)).toEqual(['edge-white', 'edge-black', 'edge-painted']);
    for (const quantity of quantities.values) {
      for (const edge of edges.values) {
        const selection = { [quantities.id]: quantity.id, [edges.id]: edge.id };
        const variant = resolveVariant(extra, selection)!;
        // The catalogue's own variant and price for this combination, exactly as before BC-2.
        expect(variant.sku, `${quantity.key} ${edge.key}`).toBe(`BUSINESS-CARD-EXTRA-THICK-${quantity.key.toUpperCase()}-${edge.key.toUpperCase()}`);
        expect(variant.priceCents, `${quantity.key} ${edge.key}`).toBe(computedPriceCents(extra, selection));
        const expected =
          edge.key === 'edge-painted'
            ? { status: 'unavailable', message: CARD_PAINTED_EDGE }
            : { status: 'ready', appearance: { core: edge.key === 'edge-black' ? 'black' : null, thicknessMm: 0.813 } };
        expect(cardAppearance(extra, { options: selection }), `${quantity.key} ${edge.key}`).toMatchObject(expected);
      }
    }
    expect(edges.values.map((v) => v.priceDeltaCents)).toEqual([0, 3000, 4500]);
  });

  it('describes the card it draws: the core and the provisional thickness', () => {
    const model = preview3DFor(readProfile('business-card-extra-thick'))!;
    expect(model.state(extra, { options: {}, studio: {} })).toMatchObject({
      status: 'ready',
      description: '3D preview on a reference 88.9 × 50.8 mm business card, square corners, white core, about 0.81 mm thick (provisional)',
    });
    expect(model.state(extra, { ...withKey(extra, 'edge-black'), studio: {} })).toMatchObject({
      description: '3D preview on a reference 88.9 × 50.8 mm business card, square corners, black core, about 0.81 mm thick (provisional)',
    });
    expect(model.state(extra, { ...withKey(extra, 'edge-painted'), studio: {} })).toEqual({ status: 'unavailable', message: CARD_PAINTED_EDGE });
    // Single-sheet cards: their description is unchanged.
    expect(formatCardBuild(ready(readProduct('business-card-standard')))).toBe('');
  });

  it('Premium Matte and Premium Plus keep their BC-1 stock, thickness and single-sheet edge (supplier pending)', () => {
    const premium = readProduct('business-card-premium-matte');
    expect(ready(premium)).toMatchObject({ stock: 'coated_400', thicknessMm: 0.5, plies: 1, core: null, thicknessProvisional: false, edge: { plyLine: 0, coreFraction: 0 } });
    const plus = readProduct('business-card-premium-plus');
    expect(ready(plus)).toMatchObject({ stock: 'coated_400', thicknessMm: 0.49, plies: 1, edge: { plyLine: 0 } });
    expect(ready(plus, withKey(plus, 'weight-600gsm'))).toMatchObject({ stock: 'coated_600', thicknessMm: 0.7, plies: 1, core: null, edge: { plyLine: 0, coreFraction: 0 } });
    expect(CARD_MODEL.stocks.coated_600.plies).toBeUndefined();
  });

  it('every BC-1 card keeps its thickness; its edge is its stock colour with its lamination film', () => {
    const expected: Record<string, number> = {
      'business-card-standard': 0.43,
      'business-card-classic': 0.4,
      'business-card-bulk': 0.43,
      'business-card-matte': 0.38,
      'business-card-glossy': 0.43,
      'business-card-premium-matte': 0.5,
      'business-card-velvet-touch': 0.44,
      'business-card-premium-plus': 0.49,
      'business-card-qr-code': 0.43,
      'business-card-rounded-corner': 0.43,
      'business-card-square': 0.43,
      'business-card-linen-textured': 0.42,
    };
    for (const slug of Object.keys(BC1)) {
      const look = ready(readProduct(slug));
      expect(look.thicknessMm, slug).toBe(expected[slug]);
      expect(look, slug).toMatchObject({ plies: 1, core: null, thicknessProvisional: false });
      expect(look.edge.frontRgb, slug).toEqual(CARD_MODEL.stocks[look.stock].edgeRgbLinear);
      expect(look.edge.filmFraction, slug).toBeCloseTo(CARD_MODEL.finishes[look.finish].filmMm / look.thicknessMm, 9);
    }
  });
});

describe('size and shape', () => {
  it('the design’s own print size, in mm', () => {
    const standard = readProfile('business-card-standard');
    expect(cardShape({ ...standard.print, trim: standard.trim }, { cornerRadiusMm: null })).toEqual({ widthMm: 88.9, heightMm: 50.8, cornerRadiusMm: 0 });
    const square = readProfile('business-card-square');
    expect(cardShape({ ...square.print, trim: square.trim }, { cornerRadiusMm: null })).toEqual({ widthMm: 66.04, heightMm: 66.04, cornerRadiusMm: 0 });
  });

  it('the profile’s rounded trim, unless the Corner Radius option names one; never more than the card holds', () => {
    const rounded = readProfile('business-card-rounded-corner');
    const print = { ...rounded.print, trim: rounded.trim };
    expect(cardShape(print, { cornerRadiusMm: null }).cornerRadiusMm).toBeCloseTo((35 / 300) * 25.4, 3);
    expect(cardShape(print, { cornerRadiusMm: 6 }).cornerRadiusMm).toBe(6);
    expect(cardShape(print, { cornerRadiusMm: 80 }).cornerRadiusMm).toBeCloseTo(25.39, 2);
    // A vertical print area (600 × 1050 px) is a vertical card.
    expect(cardShape({ ...print, widthPx: 600, heightPx: 1050 }, { cornerRadiusMm: 3 })).toEqual({ widthMm: 50.8, heightMm: 88.9, cornerRadiusMm: 3 });
  });

  it('describes the card it draws', () => {
    const model = preview3DFor(readProfile('business-card-rounded-corner'))!;
    const product = readProduct('business-card-rounded-corner');
    expect(model.state(product, { ...withKey(product, 'radius-6mm'), studio: {} })).toMatchObject({ status: 'ready', description: '3D preview on a reference 88.9 × 50.8 mm business card, 6 mm rounded corners' });
    expect(preview3DFor(readProfile('business-card-square'))!.state(readProduct('business-card-square'), { options: {}, studio: {} })).toMatchObject({ description: '3D preview on a reference 66 × 66 mm business card, square corners' });
    expect(formatCardSize({ widthMm: 88.9, heightMm: 50.8 })).toBe('88.9 × 50.8 mm');
    expect(formatCorners(0)).toBe('square corners');
  });
});

describe('BC-4: foil and Spot UV on the 3D card', () => {
  const FOIL = readProduct('business-card-foil');
  const UV = readProduct('business-card-spot-uv');
  const MATTE = readProduct('business-card-premium-matte');
  const selectionOf = (product: Product, ids: readonly string[]) =>
    Object.fromEntries(product.optionGroups.flatMap((g) => g.values.filter((v) => ids.includes(v.id)).map((v) => [g.id, v.id])));

  it('Foil (4 colours) and Spot UV (3 placements): coated 350 gsm with matte lamination (F1, F2)', () => {
    for (const key of ['foil-gold', 'foil-silver', 'foil-rose-gold', 'foil-holo']) expect(ready(FOIL, withKey(FOIL, key)), key).toMatchObject({ stock: 'coated_350', finish: 'matte_lam', thicknessMm: 0.43, texture: null, keys: [key] });
    for (const key of ['uv-logo', 'uv-front-full', 'uv-both-sides']) expect(ready(UV, withKey(UV, key)), key).toMatchObject({ stock: 'coated_350', finish: 'matte_lam', thicknessMm: 0.43, keys: [key] });
  });

  it('Premium Matte: Matte + Spot Gloss is coated 400 gsm with matte lamination (F3); Soft-touch unchanged', () => {
    expect(ready(MATTE, withKey(MATTE, 'lam-spot-gloss'))).toMatchObject({ stock: 'coated_400', finish: 'matte_lam', thicknessMm: 0.49 });
    expect(ready(MATTE, withKey(MATTE, 'lam-soft-touch'))).toMatchObject({ stock: 'coated_400', finish: 'soft_touch', thicknessMm: 0.5, finishes: [] });
  });

  it('every variant: the finishes are BC-3’s own offers; its SKU and price unchanged', () => {
    for (const product of [FOIL, UV, MATTE]) {
      const before = JSON.stringify(product);
      for (const variant of product.variants) {
        const selection = selectionOf(product, variant.optionValueIds);
        expect(ready(product, { options: selection }).finishes, variant.sku).toEqual(finishOffers(product, { options: selection }));
        expect(resolveVariant(product, selection), variant.sku).toBe(variant);
        expect(variant.priceCents, variant.sku).toBe(computedPriceCents(product, selection));
      }
      expect(JSON.stringify(product)).toBe(before);
    }
  });

  it('every BC-1 and BC-2 card has no finish: drawn exactly as before (Premium Matte’s spot gloss is the one exception, F3)', () => {
    const withFinish: string[] = [];
    let checked = 0;
    for (const slug of Object.keys({ ...BC1, ...BC2 })) {
      const product = readProduct(slug);
      for (const variant of product.variants) {
        if (/-LAM-SPOT-GLOSS$/.test(variant.sku)) continue;
        const result = cardAppearance(product, { options: selectionOf(product, variant.optionValueIds) });
        if (result?.status !== 'ready') continue;
        checked += 1;
        if (result.appearance.finishes.length > 0) withFinish.push(variant.sku);
      }
    }
    expect(withFinish).toEqual([]);
    expect(checked).toBeGreaterThan(50);
  });

  it('describes the finish, approximate (F12); cards without one keep their description', () => {
    const foil = preview3DFor(readProfile('business-card-foil'))!;
    expect(foil.state(FOIL, { ...withKey(FOIL, 'foil-gold'), studio: {} })).toMatchObject({ status: 'ready', description: '3D preview on a reference 88.9 × 50.8 mm business card, square corners, gold foil (approximate)' });
    const uv = preview3DFor(readProfile('business-card-spot-uv'))!;
    expect(uv.state(UV, { ...withKey(UV, 'uv-logo'), studio: {} })).toMatchObject({ description: expect.stringMatching(/, Spot UV \(approximate\)$/) });
    expect(uv.state(UV, { ...withKey(UV, 'uv-both-sides'), studio: {} })).toMatchObject({ description: expect.stringMatching(/, Spot UV on the front and back \(approximate\)$/) });
    expect(preview3DFor(readProfile('business-card-premium-matte'))!.state(MATTE, { ...withKey(MATTE, 'lam-spot-gloss'), studio: {} })).toMatchObject({ description: expect.stringMatching(/, spot gloss \(approximate\)$/) });
    expect(formatCardFinish([])).toBe('');
  });

  it('every finish value is marked approximate and says where it comes from', () => {
    const layers = CARD_MODEL.finishLayers;
    expect(layers.approximate).toBe(true);
    for (const look of Object.values(layers.foil.looks)) expect([look.approximate, look.source]).toEqual([true, expect.stringMatching(/lab/)]);
    expect([layers.foil.light.approximate, layers.foil.light.source]).toEqual([true, expect.stringMatching(/measured/)]);
    expect([layers.spotUv.approximate, layers.spotUv.source]).toEqual([true, expect.stringMatching(/lab/)]);
    expect(layers.spotUv.raised).toEqual({ heightMm: 0.05, products: ['business-card-spot-uv'] });
  });

  it('rejects finish values that aren’t approximate, are out of range, or copy a BC-3 colour', () => {
    const layers = CARD_MODEL.finishLayers;
    const gold = layers.foil.looks.gold;
    const withFoil = (looks: object) => ({ ...CARD_MODEL, finishLayers: { ...layers, foil: { ...layers.foil, looks: { ...layers.foil.looks, ...looks } } } });
    expect(() => parseCardModel({ ...CARD_MODEL, finishLayers: undefined })).toThrow(/finishLayers/);
    expect(() => parseCardModel({ ...CARD_MODEL, finishLayers: { ...layers, approximate: false } })).toThrow(/approximate/);
    expect(() => parseCardModel(withFoil({ gold: { ...gold, roughness: 1.5 } }))).toThrow(/roughness/);
    expect(() => parseCardModel(withFoil({ gold: { ...gold, approximate: false } }))).toThrow(/approximate/);
    expect(() => parseCardModel(withFoil({ gold: { ...gold, rgbLinear: [1, 0.8, 0.4] } }))).toThrow(/colour/);
    expect(() => parseCardModel(withFoil({ holographic: { ...layers.foil.looks.holographic, iridescence: undefined } }))).toThrow(/iridescence/);
    expect(() => parseCardModel(withFoil({ holographic: { ...layers.foil.looks.holographic, iridescence: { ior: 1.3, thicknessNm: [600, 250], bands: 3 } } }))).toThrow(/range/);
    expect(() => parseCardModel({ ...CARD_MODEL, finishLayers: { ...layers, foil: { ...layers.foil, light: { ...layers.foil.light, environmentIntensity: 0 } } } })).toThrow(/light/);
    expect(() => parseCardModel({ ...CARD_MODEL, finishLayers: { ...layers, spotUv: { ...layers.spotUv, raised: { heightMm: 2, products: [] } } } })).toThrow(/raised/);
    expect(() => parseCardModel({ ...CARD_MODEL, finishLayers: { ...layers, spotUv: { ...layers.spotUv, source: '' } } })).toThrow(/spotUv/);
  });
});
