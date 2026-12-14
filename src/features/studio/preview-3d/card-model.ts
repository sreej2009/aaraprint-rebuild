import modelJson from '../../../../assets/3d/business-cards/card-model.json';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { Product } from '@/lib/catalogue/types';
import { finishOffers, type FinishOffer, type FoilLook } from '../finishes/finish-rules';
import type { StudioProfile } from '../profile/types';
import type { SurfacePrint } from '../schema/types';
import { outlineLabel } from '@/features/product-geometry/outlines';
import type { CardEdgeRecipe } from './card-edge';
import type { SlabOutline } from './card-geometry';

/**
 * Business cards in 3D (BC-1: plain cards; BC-2: thickness and core edges). Which card products the parametric card stands for,
 * and what it looks like for a design's product configuration. Pure data and rules, no three.js:
 * the drawing lives in the lazily loaded `card-3d-preview.tsx`, the geometry in `card-geometry.ts`.
 *
 * Reference V1 — supplier stock and finish specifications pending. Unlike the mug, bottle and
 * umbrella there is no model file: the card is generated from each design's own print size
 * (docs/research/BUSINESS_CARD_INTEGRATION_PLAN.md §5.2). Look-dev values (calipers, films,
 * roughness…) come from the card lab through assets/3d/business-cards/card-model.json, where every
 * value says whether it is the lab's or an estimate.
 *
 * Matching is by catalogue option value **key**, never by label. An option value this module does
 * not know keeps the Preview on 2D (with the reason), so a catalogue change can never draw a card
 * that isn't what will be ordered. Nothing here changes the catalogue or the configuration.
 */

// ------------------------------------------------------------------ Model data

export type CardStockId = 'uncoated_300' | 'uncoated_350' | 'coated_300' | 'coated_350' | 'coated_400' | 'coated_600' | 'linen_300' | 'duplex_350x2';
export type CardCoreId = 'black';
export type CardFinishId = 'uncoated' | 'matte_lam' | 'gloss_lam' | 'uv_gloss' | 'soft_touch';
export type CardTextureId = 'linen';
export type CardSubstrateId = 'paper-white' | 'linen-natural-white' | 'linen-bright-white' | 'linen-ivory';

export interface CardStock {
  label: string;
  gsm: number;
  caliperMm: number;
  coated: boolean;
  texture?: CardTextureId;
  edgeRgbLinear: [number, number, number];
  /** Layers bonded into one card (BC-2); one when absent. */
  plies?: number;
  /** How dark the bond between layers reads on the edge, 0–1. */
  plyLine?: number;
  /** The caliper is a provisional value (catalogue copy), not yet a supplier specification. */
  provisional?: boolean;
  source: string;
}

export interface CardFinish {
  label: string;
  /** Lamination or coating film per side, added to the caliper on both sides. */
  filmMm: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  /** The finish's colour response on the printed image (HSV saturation and value factors). */
  saturation: number;
  value: number;
  source: string;
}

export interface CardTexture {
  file: string;
  tileMm: number;
  depthMm: number;
  normalScale: number;
  uvSet: 1;
  convention: string;
  source: string;
}

/**
 * Look-dev values for BC-3's finishes on the 3D card (BC-4). Approximate: the lab's assumptions
 * or values measured on screen, never supplier data. Which finish goes where, and the foil
 * colours, come from BC-3 (finishes/), never from here.
 */
export interface CardFinishLayers {
  approximate: true;
  source: string;
  foil: {
    looks: Record<FoilLook, { roughness: number; iridescence?: { ior: number; thicknessNm: [number, number]; bands: number }; approximate: true; source: string }>;
    /** The foil layer's own share of the studio environment (the paper keeps BC-1's). */
    light: { environmentIntensity: number; environmentRotationDeg: [number, number, number]; approximate: true; source: string };
  };
  spotUv: {
    roughness: number;
    wetLook: { saturation: number; value: number };
    raised: { heightMm: number; products: string[] };
    approximate: true;
    source: string;
  };
}

export interface CardModel {
  schema: 'aaraprint.card-model/1';
  modelId: string;
  modelVersion: string;
  productionStatus: 'reference-v1';
  supplierCertified: false;
  label: string;
  statusNote: string;
  geometry: { minCornerSegments: number; maxCornerChordMm: number; substrateUvMm: number; edgeUvMm: number };
  stocks: Record<CardStockId, CardStock>;
  finishes: Record<CardFinishId, CardFinish>;
  textures: Record<CardTextureId, CardTexture>;
  substrates: Record<CardSubstrateId, { label: string; hex: string; source: string }>;
  /** The cut edge's strip and its lab defaults (BC-2). */
  edge: { rows: number; cols: number; paperRoughness: number; filmRoughness: number; coatedFilmRoughness: number; source: string };
  /** Coloured cores between a card's layers (BC-2). */
  cores: Record<CardCoreId, { label: string; rgbLinear: [number, number, number]; fraction: number; source: string }>;
  /** BC-3's finishes in 3D (BC-4). */
  finishLayers: CardFinishLayers;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** The model data checked before use: the reference status can't be lost and every value is usable. */
export function parseCardModel(data: unknown): CardModel {
  const m = data as CardModel;
  const fail = (why: string): never => {
    throw new Error(`Invalid card model: ${why}`);
  };
  if (!m || typeof m !== 'object' || m.schema !== 'aaraprint.card-model/1') fail('schema must be aaraprint.card-model/1');
  if (m.productionStatus !== 'reference-v1' || m.supplierCertified !== false) fail('a reference model must say productionStatus "reference-v1" and supplierCertified false');
  for (const [id, stock] of Object.entries(m.stocks ?? {})) {
    if (!(stock.caliperMm > 0 && stock.caliperMm < 2)) fail(`stock "${id}" needs a caliper in mm`);
    if (stock.edgeRgbLinear?.length !== 3) fail(`stock "${id}" needs an edge colour`);
    if (stock.texture && !m.textures?.[stock.texture]) fail(`stock "${id}" uses unknown texture "${stock.texture}"`);
    if (!stock.source) fail(`stock "${id}" must say where its values come from`);
    if (stock.plies !== undefined && !(Number.isInteger(stock.plies) && stock.plies >= 1 && stock.plies <= 3)) fail(`stock "${id}" plies must be 1–3`);
    if (stock.plyLine !== undefined && !(stock.plyLine >= 0 && stock.plyLine <= 1)) fail(`stock "${id}" plyLine must be 0–1`);
    if (stock.provisional && !/provisional/i.test(stock.source)) fail(`stock "${id}" is provisional and its source must say so`);
  }
  const e = m.edge;
  if (!(e?.rows >= 8 && e.cols >= 1) || ![e.paperRoughness, e.filmRoughness, e.coatedFilmRoughness].every((r) => r >= 0 && r <= 1)) fail('edge settings are required');
  for (const [id, core] of Object.entries(m.cores ?? {})) {
    if (core.rgbLinear?.length !== 3 || !(core.fraction > 0 && core.fraction < 1)) fail(`core "${id}" needs a colour and a share of the thickness`);
    if (!core.source) fail(`core "${id}" must say where its values come from`);
  }
  for (const [id, finish] of Object.entries(m.finishes ?? {})) {
    for (const key of ['roughness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness'] as const) {
      if (!(finish[key] >= 0 && finish[key] <= 1)) fail(`finish "${id}" ${key} must be 0–1`);
    }
    if (!(finish.filmMm >= 0 && finish.filmMm < 0.2)) fail(`finish "${id}" film must be in mm`);
    if (!(finish.saturation > 0 && finish.value > 0)) fail(`finish "${id}" needs a colour response`);
    if (!finish.source) fail(`finish "${id}" must say where its values come from`);
  }
  for (const [id, substrate] of Object.entries(m.substrates ?? {})) {
    if (!HEX.test(substrate.hex)) fail(`substrate "${id}" needs a #rrggbb colour`);
  }
  if (!(m.geometry?.minCornerSegments >= 1 && m.geometry.maxCornerChordMm > 0)) fail('geometry settings are required');
  parseFinishLayers(m.finishLayers, fail);
  return m;
}

const unit = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1;

/** The finish layers' values: in range, labelled approximate, each saying where it comes from. */
function parseFinishLayers(f: CardFinishLayers | undefined, fail: (why: string) => never): void {
  if (!f || f.approximate !== true || !f.source) fail('finishLayers must be marked approximate and say where they come from');
  for (const look of ['gold', 'silver', 'rose_gold', 'holographic'] as const) {
    const foil = f.foil?.looks?.[look];
    if (!foil || !unit(foil.roughness)) fail(`finishLayers foil "${look}" needs a roughness 0–1`);
    if (foil.approximate !== true || !foil.source) fail(`finishLayers foil "${look}" must be marked approximate and say where it comes from`);
    // The colour is BC-3's (finish-data.json), never a second copy here.
    if ('colour' in foil || 'rgbLinear' in foil || 'hex' in foil) fail(`finishLayers foil "${look}" must not carry a colour: it comes from BC-3's finish data`);
    const i = foil.iridescence;
    if (i && !(i.ior >= 1 && i.ior <= 2.333 && i.thicknessNm?.length === 2 && i.thicknessNm[0] >= 0 && i.thicknessNm[1] > i.thicknessNm[0] && i.bands >= 0)) fail(`finishLayers foil "${look}" iridescence is out of range`);
  }
  if (!f.foil.looks.holographic.iridescence) fail('holographic foil needs its iridescence');
  const light = f.foil.light;
  if (!light || !(light.environmentIntensity > 0 && light.environmentIntensity <= 4) || light.environmentRotationDeg?.length !== 3) fail('finishLayers foil light needs an environment intensity and rotation');
  if (light.approximate !== true || !light.source) fail('finishLayers foil light must be marked approximate and say where it comes from');
  const uv = f.spotUv;
  if (!uv || !unit(uv.roughness) || !(uv.wetLook?.saturation > 0 && uv.wetLook.value > 0) || !(uv.raised?.heightMm >= 0 && uv.raised.heightMm < 0.5) || !Array.isArray(uv.raised.products)) fail('finishLayers spotUv needs a roughness, a wet look and a raised height');
  if (uv.approximate !== true || !uv.source) fail('finishLayers spotUv must be marked approximate and say where it comes from');
}

export const CARD_MODEL: CardModel = parseCardModel(modelJson);

/** Shown wherever the 3D card is: never presented as a certified production model. */
export const CARD_REFERENCE_LABEL = CARD_MODEL.label;

// ------------------------------------------------------------------ Supported products

/** What a card is made of and how it is finished. */
export interface CardLook {
  stock: CardStockId;
  finish: CardFinishId;
  substrate: CardSubstrateId;
  /** A corner radius the catalogue option names (mm), over the design's own trim radius. */
  cornerRadiusMm: number | null;
  /** A coloured core between the card's layers (BC-2), or none. */
  core: CardCoreId | null;
}

/** One catalogue option value: what it changes, or why the 3D card can't show it yet. */
type OptionEffect = Partial<CardLook> | { unsupported: string };

/** Extra Thick's Painted Colour Edge: the catalogue names no colour, so 3D never guesses one. */
export const CARD_PAINTED_EDGE = 'The 3D preview isn’t available for painted colour edges, so you’re seeing the 2D preview. Your choices are unchanged.';

interface CardProductRule {
  look: CardLook;
  /** Catalogue option value key → its effect. Every non-quantity value must be listed. */
  options: Readonly<Record<string, OptionEffect>>;
}

const LOOK = (stock: CardStockId, finish: CardFinishId, substrate: CardSubstrateId = 'paper-white'): CardLook => ({ stock, finish, substrate, cornerRadiusMm: null, core: null });
const SAME: OptionEffect = {};

/**
 * The 12 BC-1 cards (plan §3.3) and their catalogue options. Stocks and finishes follow each
 * product's description; where it names no finish, the Standard card's default (matte
 * lamination) is used. All values are the lab's look-dev assumptions.
 *
 * BC-2 adds Extra Thick (White Core and Black Core; its Painted Colour Edge stays on 2D, as the
 * catalogue offers no colour). Premium Matte and Premium Plus keep their BC-1 stocks until the
 * supplier confirms their construction.
 *
 * BC-4 adds Foil and Spot UV (and Premium Matte's Matte + Spot Gloss), with BC-3's finishes on them.
 *
 * Phase 1 adds the shaped cards: circle, oval, leaf and custom shape.
 *
 * Not drawn: raised foil, transparent,
 * non-tearable, kraft, eco recycled, pearl, diamond, magnetic and the card holders and services.
 */
export const CARD_3D_PRODUCTS: Readonly<Record<string, CardProductRule>> = {
  // "350gsm smooth card stock" — Finish: Matte / Gloss / Uncoated.
  'business-card-standard': {
    look: LOOK('coated_350', 'matte_lam'),
    options: { 'finish-matte': SAME, 'finish-gloss': { finish: 'gloss_lam' }, 'finish-uncoated': { stock: 'uncoated_350', finish: 'uncoated' } },
  },
  // "single- or two-colour print on our reliable 300gsm card stock" — no lamination named.
  'business-card-classic': {
    look: LOOK('uncoated_300', 'uncoated'),
    options: { 'ink-classic-black': SAME, 'ink-two-colour': SAME, 'ink-full-colour': SAME },
  },
  // "the same full-colour 350gsm print" as the standard card.
  'business-card-bulk': {
    look: LOOK('coated_350', 'matte_lam'),
    options: { 'pack-shrink-wrap': SAME, 'pack-individual-boxes': SAME },
  },
  // "A smooth matte laminate on both sides" — Matte Weight: 300gsm / 350gsm.
  'business-card-matte': {
    look: LOOK('coated_300', 'matte_lam'),
    options: { 'matte-300gsm': SAME, 'matte-350gsm': { stock: 'coated_350' } },
  },
  // "A high-shine gloss laminate on both sides" — Gloss Level: Standard Gloss / High Gloss UV.
  'business-card-glossy': {
    look: LOOK('coated_350', 'gloss_lam'),
    options: { 'gloss-standard': SAME, 'gloss-high-uv': { finish: 'uv_gloss' } },
  },
  // "ultra-thick card with a velvety soft-touch matte laminate" — Lamination: Soft-touch / Matte + Spot Gloss.
  'business-card-premium-matte': {
    look: LOOK('coated_400', 'soft_touch'),
    options: {
      'lam-soft-touch': SAME,
      // BC-4 (owner decision F3): the option names matte lamination, with spot gloss on marked elements.
      'lam-spot-gloss': { finish: 'matte_lam' },
    },
  },
  // "A velvet-soft lamination" — the Texture Colour isn't shown (it may be the stock colour; to confirm).
  'business-card-velvet-touch': {
    look: LOOK('coated_350', 'soft_touch'),
    options: { 'velvet-navy': SAME, 'velvet-charcoal': SAME, 'velvet-ivory': SAME },
  },
  // "Our heaviest, most substantial card" — Card Weight: 400gsm / 600gsm.
  'business-card-premium-plus': {
    look: LOOK('coated_400', 'matte_lam'),
    options: { 'weight-400gsm': SAME, 'weight-600gsm': { stock: 'coated_600' } },
  },
  'business-card-qr-code': {
    look: LOOK('coated_350', 'matte_lam'),
    options: { 'qr-front-corner': SAME, 'qr-back-panel': SAME, 'qr-dynamic': SAME },
  },
  // "The same 350gsm smooth stock with softly rounded corners" — Corner Radius: 3 mm / 6 mm.
  'business-card-rounded-corner': {
    look: LOOK('coated_350', 'matte_lam'),
    options: { 'radius-3mm': { cornerRadiusMm: 3 }, 'radius-6mm': { cornerRadiusMm: 6 } },
  },
  // Paper Stock: 350gsm Matte / 400gsm Matte.
  'business-card-square': {
    look: LOOK('coated_350', 'matte_lam'),
    options: { 'stock-350-matte': SAME, 'stock-400-matte': { stock: 'coated_400' } },
  },
  // "linen-embossed stock with a subtle woven texture" — Colour: the paper's shade.
  'business-card-linen-textured': {
    look: LOOK('linen_300', 'uncoated', 'linen-natural-white'),
    options: { 'colour-natural-white': SAME, 'colour-bright-white': { substrate: 'linen-bright-white' }, 'colour-ivory': { substrate: 'linen-ivory' } },
  },
  // BC-2. "Two layers of 350gsm stock laminated into one substantial 32pt card" (provisional) —
  // no lamination named, so the faces are uncoated. Edge Colour: White Core / Black Core (Duplex) /
  // Painted Colour Edge (no colour offered, so not drawn).
  'business-card-extra-thick': {
    look: LOOK('duplex_350x2', 'uncoated'),
    options: {
      'edge-white': SAME,
      'edge-black': { core: 'black' },
      'edge-painted': { unsupported: CARD_PAINTED_EDGE },
    },
  },
  // BC-4 (owner decision F1). "Metallic foil stamping … over premium matte stock": no weight or
  // lamination named, so the Standard card's default (BC-1 rule). The foil itself is BC-3's.
  'business-card-foil': {
    look: LOOK('coated_350', 'matte_lam'),
    options: { 'foil-gold': SAME, 'foil-silver': SAME, 'foil-rose-gold': SAME, 'foil-holo': SAME },
  },
  // BC-4 (owner decision F2). "Matte card stock with a raised, glossy Spot UV coating".
  'business-card-spot-uv': {
    look: LOOK('coated_350', 'matte_lam'),
    options: { 'uv-logo': SAME, 'uv-front-full': SAME, 'uv-both-sides': SAME },
  },
  // Phase 1: the shaped cards. No stock or lamination named, so the Standard card's default (BC-1
  // rule). The card's outline — round, oval, leaf or the chosen cut — is the design's own trim
  // (product-geometry), so 2D and 3D always have the same shape and size.
  'business-card-circle': { look: LOOK('coated_350', 'matte_lam'), options: { 'diameter-55mm': SAME, 'diameter-65mm': SAME } },
  'business-card-oval': { look: LOOK('coated_350', 'matte_lam'), options: { 'oval-classic': SAME, 'oval-elongated': SAME } },
  'business-card-leaf': { look: LOOK('coated_350', 'matte_lam'), options: { 'leaf-single': SAME, 'leaf-double-cluster': SAME, 'leaf-branch-silhouette': SAME } },
  'business-card-custom-shape': { look: LOOK('coated_350', 'matte_lam'), options: { 'diecut-simple': SAME, 'diecut-multi-curve': SAME, 'diecut-intricate': SAME } },
};

export type Card3DUnsupported = 'not-a-card' | 'not-supported' | 'shape' | 'sides';

/**
 * Whether this product gets the 3D card: a listed card (BC-1, BC-2, BC-4 and the Phase 1 shaped
 * cards) with a rectangular, rounded or round/oval trim and a Front and a Back. A die-cut outline
 * comes from the design itself (product-geometry), not from the profile.
 */
export function card3DSupport(profile: Pick<StudioProfile, 'slug' | 'family' | 'trim' | 'sides'>): { supported: true } | { supported: false; reason: Card3DUnsupported } {
  if (profile.family !== 'visiting-card') return { supported: false, reason: 'not-a-card' };
  if (!CARD_3D_PRODUCTS[profile.slug]) return { supported: false, reason: 'not-supported' };
  // Phase 1: round and oval trims too; die-cut paths come from the design (product-geometry).
  if (profile.trim.shape !== 'rectangle' && profile.trim.shape !== 'rounded-rectangle' && profile.trim.shape !== 'ellipse') return { supported: false, reason: 'shape' };
  const ids = profile.sides.map((s) => s.id);
  if (!ids.includes('front') || !ids.includes('back')) return { supported: false, reason: 'sides' };
  return { supported: true };
}

// ------------------------------------------------------------------ Appearance

/** What the 3D card draws for one design (geometry size comes from the design's own print). */
export interface CardAppearance {
  slug: string;
  stock: CardStockId;
  finish: CardFinishId;
  substrate: CardSubstrateId;
  /** #rrggbb of the unprinted card. */
  substrateHex: string;
  texture: CardTextureId | null;
  /** Caliper plus the finish's film on both sides. */
  thicknessMm: number;
  /** The thickness comes from catalogue copy, not yet from the supplier (BC-2). */
  thicknessProvisional: boolean;
  /** Layers bonded into the card, and the coloured core between them (BC-2). */
  plies: number;
  core: CardCoreId | null;
  /** What the cut edge shows across the thickness. */
  edge: CardEdgeRecipe;
  cornerRadiusMm: number | null;
  /** The catalogue option value keys that decided the look, in group order. */
  keys: string[];
  /** BC-3's print finishes for this product and configuration (BC-4); empty for every other card. */
  finishes: FinishOffer[];
}

export type CardAppearanceResult = { status: 'ready'; appearance: CardAppearance } | { status: 'unavailable'; message: string };

/** A catalogue option value this module doesn't know: never guessed. */
export const CARD_OPTION_UNKNOWN = 'The 3D preview doesn’t show this card’s options yet, so you’re seeing the 2D preview. Your choices are unchanged.';

const round = (n: number, digits = 3) => Math.round(n * 10 ** digits) / 10 ** digits;

/** The card's look for a product and its configuration (the catalogue's default variant fills gaps). */
export function cardAppearance(product: Pick<Product, 'slug' | 'optionGroups' | 'variants'>, configuration: Pick<ProductConfiguration, 'options'>): CardAppearanceResult | null {
  const rule = CARD_3D_PRODUCTS[product.slug];
  if (!rule) return null;
  const look: CardLook = { ...rule.look };
  const keys: string[] = [];
  const defaults = product.variants.find((v) => v.isDefault)?.optionValueIds ?? [];
  for (const group of product.optionGroups) {
    // Quantity tiers never change the card.
    if (group.values.some((v) => typeof v.quantity === 'number')) continue;
    const valueId = configuration.options[group.id] ?? group.values.find((v) => defaults.includes(v.id))?.id;
    const key = group.values.find((v) => v.id === valueId)?.key;
    if (!key) continue;
    const effect = rule.options[key];
    if (!effect) return { status: 'unavailable', message: CARD_OPTION_UNKNOWN };
    if ('unsupported' in effect) return { status: 'unavailable', message: effect.unsupported };
    Object.assign(look, effect);
    keys.push(key);
  }
  const stock = CARD_MODEL.stocks[look.stock];
  const finish = CARD_MODEL.finishes[look.finish];
  const thicknessMm = round(stock.caliperMm + 2 * finish.filmMm);
  return {
    status: 'ready',
    appearance: {
      slug: product.slug,
      stock: look.stock,
      finish: look.finish,
      substrate: look.substrate,
      substrateHex: CARD_MODEL.substrates[look.substrate].hex,
      texture: stock.texture ?? null,
      thicknessMm,
      thicknessProvisional: stock.provisional === true,
      plies: stock.plies ?? 1,
      core: look.core,
      edge: cardEdgeRecipe(look.stock, look.finish, look.core, thicknessMm),
      cornerRadiusMm: look.cornerRadiusMm,
      keys,
      finishes: finishOffers(product, configuration),
    },
  };
}

/**
 * The cut edge for a stock, finish and core, as the card lab builds it (04_presets_scene.py): every
 * layer the stock's edge colour, a coloured core in the middle when there is one, a bond line only
 * where the stock really has layers, and the lamination film's bands at both faces.
 */
export function cardEdgeRecipe(stockId: CardStockId, finishId: CardFinishId, coreId: CardCoreId | null, thicknessMm: number): CardEdgeRecipe {
  const stock = CARD_MODEL.stocks[stockId];
  const finish = CARD_MODEL.finishes[finishId];
  const core = coreId ? CARD_MODEL.cores[coreId] : null;
  const layered = (stock.plies ?? 1) > 1;
  return {
    frontRgb: stock.edgeRgbLinear,
    coreRgb: core?.rgbLinear ?? stock.edgeRgbLinear,
    backRgb: stock.edgeRgbLinear,
    coreFraction: core?.fraction ?? 0,
    plyLine: layered ? (stock.plyLine ?? 0) : 0,
    filmFraction: thicknessMm > 0 ? finish.filmMm / thicknessMm : 0,
    roughness: CARD_MODEL.edge.paperRoughness,
    filmRoughness: finish.clearcoat > 0 ? CARD_MODEL.edge.coatedFilmRoughness : CARD_MODEL.edge.filmRoughness,
  };
}

/**
 * How the card is built, for descriptions, only where BC-2 draws it: ", white core, about 0.81 mm
 * thick (provisional)". Empty for single-sheet cards, whose description is unchanged.
 */
export function formatCardBuild(appearance: Pick<CardAppearance, 'plies' | 'core' | 'thicknessMm' | 'thicknessProvisional'>): string {
  if (appearance.plies <= 1 && !appearance.core) return '';
  const core = appearance.core ? CARD_MODEL.cores[appearance.core].label.toLowerCase() : 'white core';
  const thickness = `about ${Math.round(appearance.thicknessMm * 100) / 100} mm thick${appearance.thicknessProvisional ? ' (provisional)' : ''}`;
  return `, ${core}, ${thickness}`;
}

// ------------------------------------------------------------------ Size and shape

export const MM_PER_INCH = 25.4;

export interface CardShape {
  widthMm: number;
  heightMm: number;
  cornerRadiusMm: number;
  /** Phase 1: a round/oval or die-cut card's outline (absent for rectangles and rounded rectangles). */
  outline?: SlabOutline;
  /** The die-cut outline's id (`leaf-single`, `ticket`…), for descriptions. */
  outlineId?: string;
}

/**
 * The card's trim in mm, from the design's own print geometry (so the vertical orientation, which
 * swaps the print area, is followed), with the corner radius the catalogue option names when there
 * is one. A radius never exceeds what the card can hold.
 */
export function cardShape(print: Pick<SurfacePrint, 'widthPx' | 'heightPx' | 'dpi' | 'trim'>, appearance: Pick<CardAppearance, 'cornerRadiusMm'>): CardShape {
  const widthMm = round((print.widthPx / print.dpi) * MM_PER_INCH);
  const heightMm = round((print.heightPx / print.dpi) * MM_PER_INCH);
  const trimRadius = print.trim.shape === 'rounded-rectangle' ? (print.trim.cornerRadiusPx / print.dpi) * MM_PER_INCH : 0;
  const wanted = appearance.cornerRadiusMm ?? trimRadius;
  const cornerRadiusMm = round(Math.max(0, Math.min(wanted, Math.min(widthMm, heightMm) / 2 - 0.01)));
  if (print.trim.shape === 'ellipse') return { widthMm, heightMm, cornerRadiusMm: 0, outline: { kind: 'ellipse' } };
  const path = print.trim.shape === 'path' ? print.trim.outline : undefined;
  if (path) return { widthMm, heightMm, cornerRadiusMm: 0, outline: path.holes ? { kind: 'path', points: path.points, holes: path.holes } : { kind: 'path', points: path.points }, outlineId: path.id };
  return { widthMm, heightMm, cornerRadiusMm };
}

/** The card's outline for descriptions: "square corners", "3 mm rounded corners", "round", "oval", "ticket die-cut outline". */
export function formatCardOutline(shape: Pick<CardShape, 'cornerRadiusMm' | 'outline' | 'outlineId' | 'widthMm' | 'heightMm'>): string {
  if (shape.outline?.kind === 'ellipse') return Math.abs(shape.widthMm - shape.heightMm) < 0.05 ? 'round' : 'oval';
  if (shape.outline?.kind === 'path') return `${outlineLabel(shape.outlineId ?? '').toLowerCase()} die-cut outline`;
  return formatCorners(shape.cornerRadiusMm);
}

/**
 * The print finish the 3D card shows, for descriptions (BC-4, owner decision F12): ", gold foil
 * (approximate)", ", Spot UV on the front and back (approximate)". Empty for cards without one,
 * whose description is unchanged.
 */
export function formatCardFinish(offers: readonly Pick<FinishOffer, 'noun' | 'mode' | 'sides'>[]): string {
  if (offers.length === 0) return '';
  return `, ${offers.map((o) => (o.mode === 'flood' ? `${o.noun} on the ${o.sides.join(' and ')}` : o.noun)).join(', ')} (approximate)`;
}

/** "88.9 × 50.8 mm", for descriptions. */
export function formatCardSize(shape: Pick<CardShape, 'widthMm' | 'heightMm'>): string {
  const mm = (n: number) => String(Math.round(n * 10) / 10);
  return `${mm(shape.widthMm)} × ${mm(shape.heightMm)} mm`;
}

/** Corner radius for descriptions: "square corners" or "3 mm rounded corners". */
export function formatCorners(radiusMm: number): string {
  return radiusMm > 0.05 ? `${Math.round(radiusMm * 10) / 10} mm rounded corners` : 'square corners';
}
