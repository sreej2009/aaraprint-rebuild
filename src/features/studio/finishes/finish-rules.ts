import finishJson from './finish-data.json';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { Product } from '@/lib/catalogue/types';
import { linearToSrgb } from '../preview-3d/card-edge';
import type { DesignElement, ElementFinishKind } from '../schema/types';

/**
 * Print finishes (BC-3): which finishes a design may use, derived from its product and catalogue
 * options. Never stored: a design stores only which elements carry a finish (`element.finish`),
 * so changing an option (Gold → Silver foil, Logo only → Front full coverage) never touches the
 * artwork. Matching is by catalogue option value **key**, never by label, as in card-model.ts.
 *
 * Owner decisions (docs/research/BUSINESS_CARD_BC3_PLAN.md §0, §12.2):
 * - D1: one foil colour per order, from the Foil Colour option.
 * - D2/U1: Spot UV "Logo only" = the elements the customer marks, front only for now.
 * - D3: "Front full coverage" = the whole front. D4: "Front & back" = both whole sides.
 * - D5: foil and Spot Gloss are front-only until the supplier confirms back-side support.
 * - Raised Foil, Diamond Crystal-Edge Foil and every other product: no finish controls.
 * Nothing here changes the catalogue, a SKU or a price.
 */

// ------------------------------------------------------------------ Data

export type FoilLook = 'gold' | 'silver' | 'rose_gold' | 'holographic';

interface FinishSpecValues {
  minLineMm: number | null;
  minGapMm: number | null;
  minTextPt: number | null;
  maxCoverage: number | null;
  minTrimDistanceMm: number | null;
  registrationMm: number | null;
}

export interface FinishData {
  schema: 'aaraprint.finish-data/1';
  status: 'provisional';
  supplierCertified: false;
  statusNote: string;
  foils: Record<FoilLook, { label: string; rgbLinear: [number, number, number]; approximate: true; iridescent?: boolean; source: string }>;
  /** D6: ink left out under foil. Provisional until the printer confirms. */
  inkUnderFoil: { knockOut: boolean; provisional: boolean; source: string };
  /** U5: where a full-coverage coat stops. null = pending supplier (not assumed). */
  flood: { extent: 'bleed' | 'trim' | null; source: string };
  /** U3: supplier production limits. Every value null until confirmed; a null keeps its check dormant. */
  specs: { foil: FinishSpecValues; 'spot-uv': FinishSpecValues; plate: { format: string | null; dpi: number | null }; source: string };
}

/** The finish data checked before use: its provisional status and missing supplier values can't be lost. */
export function parseFinishData(data: unknown): FinishData {
  const d = data as FinishData;
  const fail = (why: string): never => {
    throw new Error(`Invalid finish data: ${why}`);
  };
  if (!d || typeof d !== 'object' || d.schema !== 'aaraprint.finish-data/1') fail('schema must be aaraprint.finish-data/1');
  if (d.status !== 'provisional' || d.supplierCertified !== false) fail('finish data must say status "provisional" and supplierCertified false');
  for (const look of ['gold', 'silver', 'rose_gold', 'holographic'] as const) {
    const foil = d.foils?.[look];
    if (!foil || foil.rgbLinear?.length !== 3 || !foil.rgbLinear.every((c) => c >= 0 && c <= 1)) fail(`foil "${look}" needs a linear RGB colour`);
    if (foil.approximate !== true || !foil.source) fail(`foil "${look}" must be marked approximate and say where it comes from`);
  }
  if (typeof d.inkUnderFoil?.knockOut !== 'boolean' || (d.inkUnderFoil.provisional && !/provisional/i.test(d.inkUnderFoil.source))) fail('inkUnderFoil needs knockOut and a source that says it is provisional');
  if (d.flood?.extent !== null && d.flood?.extent !== 'bleed' && d.flood?.extent !== 'trim') fail('flood.extent must be "bleed", "trim" or null');
  if (!d.specs?.source) fail('specs must say where their values come from');
  return d;
}

export const FINISH_DATA: FinishData = parseFinishData(finishJson);

// ------------------------------------------------------------------ Offers

export interface FinishOffer {
  kind: ElementFinishKind;
  /** Customer wording, from the order: "Gold foil", "Spot UV", "Spot gloss". */
  label: string;
  /** For sentences: "gold foil", "Spot UV", "spot gloss". */
  noun: string;
  /** Foil colour for the on-screen look (approximate); null for spot UV. */
  look: FoilLook | null;
  /** 'elements': the customer marks elements. 'flood': the whole side is coated, nothing to mark. */
  mode: 'elements' | 'flood';
  /** Sides that receive the finish. */
  sides: readonly string[];
  /** The catalogue option value key the offer comes from. */
  key: string;
  /** Owner decision(s) behind it. */
  source: string;
}

type OfferRule = Omit<FinishOffer, 'key'>;

const FOIL = (look: FoilLook, label: string): OfferRule => ({
  kind: 'foil',
  label: `${label} foil`,
  noun: `${label.toLowerCase()} foil`,
  look,
  mode: 'elements',
  sides: ['front'],
  source: 'Owner decisions D1 (one foil colour per order) and D5 (front only until the supplier confirms)',
});

/** Products with a finish, by catalogue option value key. Every other product and key: no finish. */
export const FINISH_RULES: Readonly<Record<string, Readonly<Record<string, OfferRule>>>> = {
  'business-card-foil': {
    'foil-gold': FOIL('gold', 'Gold'),
    'foil-silver': FOIL('silver', 'Silver'),
    'foil-rose-gold': FOIL('rose_gold', 'Rose gold'),
    'foil-holo': FOIL('holographic', 'Holographic'),
  },
  'business-card-spot-uv': {
    'uv-logo': { kind: 'spot-uv', label: 'Spot UV', noun: 'Spot UV', look: null, mode: 'elements', sides: ['front'], source: 'Owner decisions D2 (marked elements only) and U1 (front only for now)' },
    'uv-front-full': { kind: 'spot-uv', label: 'Spot UV', noun: 'Spot UV', look: null, mode: 'flood', sides: ['front'], source: 'Owner decision D3 (the entire front)' },
    'uv-both-sides': { kind: 'spot-uv', label: 'Spot UV', noun: 'Spot UV', look: null, mode: 'flood', sides: ['front', 'back'], source: 'Owner decision D4 (both complete sides)' },
  },
  'business-card-premium-matte': {
    'lam-spot-gloss': { kind: 'spot-uv', label: 'Spot gloss', noun: 'spot gloss', look: null, mode: 'elements', sides: ['front'], source: 'Owner eligibility (Matte + Spot Gloss) and D5 (front only until the supplier confirms)' },
  },
};

/**
 * The finishes a product offers with its configuration (the catalogue's default variant fills
 * gaps, as for the 3D card). Empty for every product and option without one.
 */
export function finishOffers(product: Pick<Product, 'slug' | 'optionGroups' | 'variants'>, configuration: Pick<ProductConfiguration, 'options'>): FinishOffer[] {
  const rules = FINISH_RULES[product.slug];
  if (!rules) return [];
  const defaults = product.variants.find((v) => v.isDefault)?.optionValueIds ?? [];
  const offers: FinishOffer[] = [];
  for (const group of product.optionGroups) {
    const valueId = configuration.options[group.id] ?? group.values.find((v) => defaults.includes(v.id))?.id;
    const key = group.values.find((v) => v.id === valueId)?.key;
    const rule = key ? rules[key] : undefined;
    if (key && rule) offers.push({ ...rule, key });
  }
  return offers;
}

/** The offer for elements of this kind on this side, or null (the element then prints in normal ink, U8). */
export function offerFor(offers: readonly FinishOffer[], kind: ElementFinishKind, sideId: string): FinishOffer | null {
  return offers.find((o) => o.kind === kind && o.mode === 'elements' && o.sides.includes(sideId)) ?? null;
}

/** The finish customers can mark elements with on this side, or null. */
export function elementOfferFor(offers: readonly FinishOffer[], sideId: string): FinishOffer | null {
  return offers.find((o) => o.mode === 'elements' && o.sides.includes(sideId)) ?? null;
}

/** The product's element offer on any side (to explain "front only" on the back). */
export function elementOffer(offers: readonly FinishOffer[]): FinishOffer | null {
  return offers.find((o) => o.mode === 'elements') ?? null;
}

/** A whole-side coat on this side, or null. */
export function floodOfferFor(offers: readonly FinishOffer[], sideId: string): FinishOffer | null {
  return offers.find((o) => o.mode === 'flood' && o.sides.includes(sideId)) ?? null;
}

/** Whether this element's finish is printed (offered for its kind on its side). */
export function finishPrinted(offers: readonly FinishOffer[], element: Pick<DesignElement, 'finish'>, sideId: string): boolean {
  return element.finish !== undefined && offerFor(offers, element.finish.kind, sideId) !== null;
}

/** "Foil" / "Spot UV" when an element carries a finish the product doesn't name (e.g. after an option change). */
export function finishKindLabel(kind: ElementFinishKind): string {
  return kind === 'foil' ? 'Foil' : 'Spot UV';
}

/** Short badge text for layers: "Foil", "UV", "Gloss". */
export function finishBadge(kind: ElementFinishKind, offer: FinishOffer | null): string {
  if (kind === 'foil') return 'Foil';
  return offer?.label === 'Spot gloss' ? 'Gloss' : 'UV';
}

// ------------------------------------------------------------------ On-screen look

const hex2 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');

/** A foil's approximate on-screen colour (sRGB hex) from the lab's linear value, lightened or darkened. */
export function foilHex(look: FoilLook, shade = 1): string {
  const [r, g, b] = FINISH_DATA.foils[look].rgbLinear;
  return `#${[r, g, b].map((c) => hex2(linearToSrgb(c * shade))).join('')}`;
}

/**
 * Gradient stops (offset, colour, …) for the approximate metallic look across an element: darker
 * edges, a bright band. Holographic gets a soft rainbow, a generic approximation (U11).
 */
export function foilGradientStops(look: FoilLook): (number | string)[] {
  if (FINISH_DATA.foils[look].iridescent) {
    return [0, '#d9d4f5', 0.2, '#c8ecf2', 0.4, '#f4f4f2', 0.55, '#f6dcef', 0.75, '#e8f3c9', 1, '#d6d2f0'];
  }
  return [0, foilHex(look, 0.42), 0.35, foilHex(look, 0.85), 0.5, foilHex(look, 1.15), 0.65, foilHex(look, 0.8), 1, foilHex(look, 0.5)];
}

/** The plain colour used for a foil element where a gradient can't be drawn (stroke-only lines). */
export function foilFlatHex(look: FoilLook): string {
  return foilHex(look, 0.8);
}
