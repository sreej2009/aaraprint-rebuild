import modelJson from '../../../../assets/3d/business-cards/card-model.json';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { Product } from '@/lib/catalogue/types';
import type { StudioProfile } from '../profile/types';
import type { SurfacePrint } from '../schema/types';
import type { CardEdgeRecipe } from './card-edge';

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
  return m;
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
 * Not drawn: foil, raised foil, spot UV, circle, oval, leaf, custom shape, transparent,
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
      'lam-spot-gloss': { unsupported: 'The 3D preview doesn’t show spot gloss yet, so you’re seeing the 2D preview. Your choices are unchanged.' },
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
};

export type Card3DUnsupported = 'not-a-card' | 'not-supported' | 'shape' | 'sides';

/**
 * Whether this product gets the 3D card: a BC-1 card with a rectangular or rounded trim and a
 * Front and a Back. Oval and circle trims are BC-5.
 */
export function card3DSupport(profile: Pick<StudioProfile, 'slug' | 'family' | 'trim' | 'sides'>): { supported: true } | { supported: false; reason: Card3DUnsupported } {
  if (profile.family !== 'visiting-card') return { supported: false, reason: 'not-a-card' };
  if (!CARD_3D_PRODUCTS[profile.slug]) return { supported: false, reason: 'not-supported' };
  if (profile.trim.shape !== 'rectangle' && profile.trim.shape !== 'rounded-rectangle') return { supported: false, reason: 'shape' };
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
  return { widthMm, heightMm, cornerRadiusMm };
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
