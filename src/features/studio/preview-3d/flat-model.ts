import modelJson from '../../../../assets/3d/flat-products/flat-model.json';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { Product } from '@/lib/catalogue/types';
import type { StudioProfile } from '../profile/types';

/**
 * Flat products in 3D (Phase 1): letterheads, product stickers, industrial safety labels and roll
 * labels. Not business cards: a letterhead is a thin sheet of bond paper; a sticker or a label is
 * its cut face on a backing liner; a roll label is that label wound on a core, a short length
 * unrolled. The size and cut shape are always the design's own print area (product-geometry), so
 * the 3D matches the 2D. Pure data and rules; every value is approximate (flat-model.json).
 */

export type FlatPresentation = 'sheet' | 'sticker' | 'roll';
export type FlatPaperId = 'bond_100' | 'bond_120';
export type FlatFaceId = 'paper' | 'vinyl' | 'polyester';
export type FlatFinishId = 'finish-matte' | 'finish-glossy' | 'finish-waterproof-laminate';

interface Approximate {
  approximate: true;
  source: string;
}

export interface FlatPaper extends Approximate {
  label: string;
  caliperMm: number;
  hex: string;
  roughness: number;
  sheen: number;
}

export interface FlatFace extends Approximate {
  label: string;
  thicknessMm: number;
  hex: string;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

export interface FlatFinish extends Approximate {
  label: string;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  extraMm: number;
}

export interface FlatModel {
  schema: 'aaraprint.flat-model/1';
  modelId: string;
  modelVersion: string;
  productionStatus: 'reference-v1';
  supplierCertified: false;
  label: string;
  statusNote: string;
  environmentIntensity: { value: number } & Approximate;
  papers: Record<FlatPaperId, FlatPaper>;
  faces: Record<FlatFaceId, FlatFace>;
  finishes: Record<FlatFinishId, FlatFinish>;
  liner: { thicknessMm: number; hex: string; roughness: number; marginMm: number } & Approximate;
  roll: { coreInnerDiameterMm: number; coreWallMm: number; outerDiameterMm: number; gapMm: number; edgeMarginMm: number; unrolledLabels: number; coreHex: string } & Approximate;
}

const HEX = /^#[0-9a-f]{6}$/i;
const unit = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1;
const positive = (n: unknown) => typeof n === 'number' && n > 0;

export function parseFlatModel(data: unknown): FlatModel {
  const m = data as FlatModel;
  const fail = (why: string): never => {
    throw new Error(`Flat model data: ${why}`);
  };
  if (m?.schema !== 'aaraprint.flat-model/1') fail('unknown schema');
  if (m.productionStatus !== 'reference-v1' || m.supplierCertified !== false || !/^Reference V1/.test(m.label)) fail('must be a reference model, never certified');
  const approximate = (what: string, v: Approximate | undefined) => {
    if (v?.approximate !== true || !v.source) fail(`${what} must be marked approximate and say where it comes from`);
  };
  approximate('environmentIntensity', m.environmentIntensity);
  if (!(m.environmentIntensity.value > 0 && m.environmentIntensity.value <= 2)) fail('environmentIntensity out of range');
  for (const [id, p] of Object.entries(m.papers ?? {})) {
    approximate(`paper "${id}"`, p);
    if (!positive(p.caliperMm) || !HEX.test(p.hex) || !unit(p.roughness) || !unit(p.sheen)) fail(`paper "${id}" values out of range`);
  }
  for (const [id, f] of Object.entries(m.faces ?? {})) {
    approximate(`face "${id}"`, f);
    if (!positive(f.thicknessMm) || !HEX.test(f.hex) || !unit(f.roughness) || !unit(f.clearcoat) || !unit(f.clearcoatRoughness)) fail(`face "${id}" values out of range`);
  }
  for (const [id, f] of Object.entries(m.finishes ?? {})) {
    approximate(`finish "${id}"`, f);
    if (!unit(f.roughness) || !unit(f.clearcoat) || !unit(f.clearcoatRoughness) || !(f.extraMm >= 0)) fail(`finish "${id}" values out of range`);
  }
  approximate('liner', m.liner);
  if (!positive(m.liner.thicknessMm) || !HEX.test(m.liner.hex) || !(m.liner.marginMm >= 0)) fail('liner values out of range');
  approximate('roll', m.roll);
  const r = m.roll;
  if (!positive(r.coreInnerDiameterMm) || !positive(r.coreWallMm) || !(r.outerDiameterMm > r.coreInnerDiameterMm + 2 * r.coreWallMm) || !(r.gapMm >= 0) || !(r.unrolledLabels >= 1) || !HEX.test(r.coreHex)) {
    fail('roll values out of range');
  }
  return m;
}

export const FLAT_MODEL: FlatModel = parseFlatModel(modelJson);
export const FLAT_REFERENCE_LABEL = FLAT_MODEL.label;

// ------------------------------------------------------------------ Products

interface FlatRule {
  presentation: FlatPresentation;
  /** What it's called in descriptions. */
  noun: string;
  /** Default paper (sheet) or face (sticker, roll). */
  paper?: FlatPaperId;
  face?: FlatFaceId;
  finish?: FlatFinishId;
}

/** The Phase 1 flat products and how they're shown. Every other product: no flat 3D. */
export const FLAT_3D_PRODUCTS: Readonly<Record<string, FlatRule>> = {
  'stationery-letterheads-standard': { presentation: 'sheet', noun: 'letterhead', paper: 'bond_100' },
  'stationery-letterhead': { presentation: 'sheet', noun: 'letterhead', paper: 'bond_100' },
  'stationery-letterheads-bulk': { presentation: 'sheet', noun: 'letterhead', paper: 'bond_100' },
  'stationery-letterhead-pads-custom': { presentation: 'sheet', noun: 'letterhead', paper: 'bond_100' },
  'sticker-label-product-packaging': { presentation: 'sticker', noun: 'product sticker', face: 'paper' },
  'sticker-label-industrial': { presentation: 'sticker', noun: 'industrial safety label', face: 'paper', finish: 'finish-matte' },
  // No material option in the catalogue: a paper label face.
  'label-roll-product': { presentation: 'roll', noun: 'roll label', face: 'paper' },
  'packaging-label-roll': { presentation: 'roll', noun: 'roll label', face: 'paper' },
};

/** Catalogue option keys that pick the paper, face or finish. */
const PAPER_KEYS: Readonly<Record<string, FlatPaperId>> = { 'weight-100gsm': 'bond_100', 'weight-120gsm': 'bond_120' };
const FACE_KEYS: Readonly<Record<string, FlatFaceId>> = { 'material-paper': 'paper', 'material-vinyl': 'vinyl', 'material-polyester': 'polyester' };
const FINISH_KEYS: Readonly<Record<string, FlatFinishId>> = { 'finish-matte': 'finish-matte', 'finish-glossy': 'finish-glossy', 'finish-waterproof-laminate': 'finish-waterproof-laminate' };

export interface FlatAppearance {
  slug: string;
  presentation: FlatPresentation;
  noun: string;
  paper: FlatPaperId | null;
  face: FlatFaceId | null;
  finish: FlatFinishId | null;
  /** The printed piece's thickness (sheet: paper caliper; sticker/roll: face + finish film). */
  thicknessMm: number;
}

export function flat3DSupport(profile: Pick<StudioProfile, 'slug' | 'sides'>): { supported: true } | { supported: false; reason: 'not-supported' | 'sides' } {
  if (!FLAT_3D_PRODUCTS[profile.slug]) return { supported: false, reason: 'not-supported' };
  if (!profile.sides.some((s) => s.id === 'front')) return { supported: false, reason: 'sides' };
  return { supported: true };
}

/** The selected catalogue value keys (configuration, else the default variant's). */
function selectedKeys(product: Pick<Product, 'optionGroups' | 'variants'>, configuration: Pick<ProductConfiguration, 'options'>): string[] {
  const defaults = product.variants.find((v) => v.isDefault)?.optionValueIds ?? [];
  return product.optionGroups.flatMap((group) => {
    const valueId = configuration.options[group.id] ?? group.values.find((v) => defaults.includes(v.id))?.id;
    const key = group.values.find((v) => v.id === valueId)?.key;
    return key ? [key] : [];
  });
}

export function flatAppearance(product: Pick<Product, 'slug' | 'optionGroups' | 'variants'>, configuration: Pick<ProductConfiguration, 'options'>): FlatAppearance | null {
  const rule = FLAT_3D_PRODUCTS[product.slug];
  if (!rule) return null;
  const keys = selectedKeys(product, configuration);
  const pick = <T,>(map: Readonly<Record<string, T>>, fallback: T | undefined): T | null => keys.map((k) => map[k]).find((v) => v !== undefined) ?? fallback ?? null;
  const paper = rule.presentation === 'sheet' ? pick(PAPER_KEYS, rule.paper) : null;
  const face = rule.presentation === 'sheet' ? null : pick(FACE_KEYS, rule.face);
  const finish = rule.presentation === 'sheet' ? null : pick(FINISH_KEYS, rule.finish);
  const thicknessMm = paper ? FLAT_MODEL.papers[paper].caliperMm : (face ? FLAT_MODEL.faces[face].thicknessMm : 0.08) + (finish ? FLAT_MODEL.finishes[finish].extraMm : 0);
  return { slug: product.slug, presentation: rule.presentation, noun: rule.noun, paper, face, finish, thicknessMm: Math.round(thicknessMm * 1000) / 1000 };
}

/** "on 100gsm bond", "vinyl, glossy", "paper": what the piece is made of, for descriptions. */
export function formatFlatMaterial(appearance: Pick<FlatAppearance, 'paper' | 'face' | 'finish'>): string {
  if (appearance.paper) return `on ${FLAT_MODEL.papers[appearance.paper].label} paper`;
  const face = appearance.face ? FLAT_MODEL.faces[appearance.face].label.toLowerCase() : 'paper';
  return appearance.finish ? `${face}, ${FLAT_MODEL.finishes[appearance.finish].label.toLowerCase()}` : face;
}

// ------------------------------------------------------------------ Roll layout

export interface RollLayout {
  /** mm. The roll's axis runs along x; its width is the label's width plus the liner margins. */
  rollWidthMm: number;
  outerRadiusMm: number;
  coreInnerRadiusMm: number;
  coreOuterRadiusMm: number;
  /** Label repeat along the liner (label length + gap), and the labels round the outside. */
  pitchMm: number;
  labelsAround: number;
  /** The unrolled length (a whole number of labels). */
  stripMm: number;
}

/** The roll for a label `widthMm × heightMm` (labels run along their height). */
export function rollLayout(widthMm: number, heightMm: number): RollLayout {
  const r = FLAT_MODEL.roll;
  const pitchMm = heightMm + r.gapMm;
  const outerRadiusMm = r.outerDiameterMm / 2;
  const circumference = 2 * Math.PI * outerRadiusMm;
  return {
    rollWidthMm: widthMm + 2 * r.edgeMarginMm,
    outerRadiusMm,
    coreInnerRadiusMm: r.coreInnerDiameterMm / 2,
    coreOuterRadiusMm: r.coreInnerDiameterMm / 2 + r.coreWallMm,
    pitchMm,
    labelsAround: Math.max(1, Math.floor(circumference / pitchMm)),
    stripMm: pitchMm * r.unrolledLabels,
  };
}
