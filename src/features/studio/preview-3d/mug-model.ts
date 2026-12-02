import manifestJson from '../../../../assets/3d/mugs/standard-11oz/manifest.json';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import { MUG_PALETTE } from '@/features/product-workflow/options';
import type { Product } from '@/lib/catalogue/types';
import type { StudioProfile } from '../profile/types';
import type { SurfaceDesign } from '../schema/types';

/**
 * The fresh 11oz mug 3D preview (Phase 4 M7): which products it serves, how the design's sides map
 * onto the model, and what colours its parts take. Pure data and rules, no three.js: the 3D
 * drawing itself lives in the lazily loaded `mug-3d-preview.tsx`.
 *
 * Reference V1 — supplier dimensions/template pending. The model is a standard reference 11oz
 * ceramic mug (manifest `productionStatus: "reference-v1"`), not a certified Aaraprint blank. When
 * the supplier drawing arrives, the Blender master and manifest change; this module reads the
 * manifest, so it does not.
 */

// ------------------------------------------------------------------ Manifest

export interface MugArtworkSide {
  sideId: string;
  label: string;
  /** The model material that shows this side's artwork. */
  material: string;
  view: string;
  thetaStartDeg: number;
  thetaEndDeg: number;
  centreThetaDeg: number;
  /** Direction from the mug's axis to the panel centre, in glTF space (+Y up). */
  viewDirection: [number, number, number];
  arcLengthMm: number;
  heightMm: number;
  bottomZMm: number;
  topZMm: number;
  /** Panel arc length ÷ height: equals the artwork canvas aspect, so artwork is never stretched. */
  aspect: number;
  uv: { uvSet: string; u0: number; u1: number; v0: number; v1: number };
  facesInPanel: number;
}

export interface MugMaterialRegion {
  material: string;
  role: 'body' | 'print-front' | 'print-back' | 'rim' | 'interior' | 'handle' | 'base';
  node: string;
  baseColorLinear: number[];
  roughness: number;
  clearcoat: number;
  note: string;
}

export interface MugManifest {
  schemaVersion: 1;
  modelId: string;
  modelVersion: string;
  productionStatus: 'reference-v1';
  supplierCertified: false;
  label: string;
  statusNote: string;
  referenceCapacity: { nominalOz: number; status: string };
  nominalDimensionsMm: Record<string, number>;
  source: { blend: string; buildScript: string; glb: string; blenderVersion: string };
  glb: { units: 'metres'; upAxis: '+Y'; origin: string; handleDirection: number[]; nodes: { root: string; body: string; handle: string } };
  artworkCanvas: { widthPx: number; heightPx: number; source: string; note: string };
  printUv: { uvSet: string; mapping: string; materialUvSet: string; handleClearanceDeg: number; handleClearanceArcMm: number; oppositeGapDeg: number };
  artworkSides: MugArtworkSide[];
  materialRegions: MugMaterialRegion[];
  metrics: { triangles: number; vertices: number; radialSegments: number; glbBytes: number; textures: number };
}

/**
 * The manifest checked before use: the reference status can't be lost, every side has a panel
 * material, and every panel keeps the artwork canvas's proportions (so nothing is stretched).
 */
export function parseMugManifest(data: unknown): MugManifest {
  const m = data as MugManifest;
  const fail = (why: string): never => {
    throw new Error(`Invalid mug manifest: ${why}`);
  };
  if (!m || typeof m !== 'object' || m.schemaVersion !== 1) fail('schemaVersion must be 1');
  if (m.productionStatus !== 'reference-v1' || m.supplierCertified !== false) fail('a reference model must say productionStatus "reference-v1" and supplierCertified false');
  if (!m.modelId || !m.modelVersion || !m.source?.glb || !m.source.blend) fail('model id, version and source files are required');
  const canvas = m.artworkCanvas;
  if (!(canvas?.widthPx > 0 && canvas.heightPx > 0)) fail('artworkCanvas size is required');
  const materials = new Set((m.materialRegions ?? []).map((r) => r.material));
  if (!Array.isArray(m.artworkSides) || m.artworkSides.length === 0) fail('at least one artwork side is required');
  for (const side of m.artworkSides) {
    if (!materials.has(side.material)) fail(`side "${side.sideId}" uses unknown material "${side.material}"`);
    if (!Array.isArray(side.viewDirection) || side.viewDirection.length !== 3) fail(`side "${side.sideId}" needs a 3D view direction`);
    if (Math.abs(side.aspect - canvas.widthPx / canvas.heightPx) > 1e-3) fail(`side "${side.sideId}" would stretch the artwork`);
    if (Math.abs(side.arcLengthMm / side.heightMm - side.aspect) > 1e-3) fail(`side "${side.sideId}" panel size and aspect disagree`);
  }
  return m;
}

export const MUG_MANIFEST: MugManifest = parseMugManifest(manifestJson);

/** Shown wherever the 3D mug is: never presented as a certified production model. */
export const MUG_REFERENCE_LABEL = 'Reference V1 — supplier dimensions/template pending.';

// ------------------------------------------------------------------ Supported products

export type MugFinish = 'gloss' | 'matte';

export interface MugAppearance {
  body: string;
  handle: string;
  /** "Inside & rim" in the Studio's part colours. */
  interior: string;
  finish: MugFinish;
}

const hex = (label: string): string => {
  const value = MUG_PALETTE.find((v) => v.label === label);
  if (!value?.hex) throw new Error(`Mug palette has no "${label}"`);
  return value.hex;
};

export const MUG_WHITE = hex('White');
export const MUG_BLACK = hex('Black');

/**
 * Products the reference 11oz model can stand for: 11oz-class ceramic mugs on the standard
 * 2700 × 1050 px canvas whose look is known from their data. Each starts from its own blank look.
 *
 * Not supported in V1 (documented in docs/research/MUG_3D_V1_REPORT.md): the 15oz mugs (3000 px
 * canvas, a different blank), the insulated travel mug (steel, lid, 2700 × 1350 px), the magic
 * mugs (heat-reactive coating: hidden/revealed states not modelled) and the two-tone mug (which
 * parts carry the colour isn't confirmed).
 */
export const MUG_3D_PRODUCTS: Readonly<Record<string, MugAppearance>> = {
  'gift-mug-personalised': { body: MUG_WHITE, handle: MUG_WHITE, interior: MUG_WHITE, finish: 'gloss' },
  'mug-classic-photo': { body: MUG_WHITE, handle: MUG_WHITE, interior: MUG_WHITE, finish: 'gloss' },
  // "A matte black ceramic mug": black throughout (as on its product photo); Finish picks the glaze.
  'gift-mug-custom-black': { body: MUG_BLACK, handle: MUG_BLACK, interior: MUG_BLACK, finish: 'matte' },
};

export type Mug3DUnsupported = 'not-a-mug' | 'not-supported' | 'canvas-mismatch';

/**
 * Whether this product gets the 3D preview: a supported mug whose Studio canvas is the one the
 * model's panels were proportioned for (so artwork can't be stretched).
 */
export function mug3DSupport(profile: Pick<StudioProfile, 'slug' | 'family' | 'print' | 'sides'>): { supported: true } | { supported: false; reason: Mug3DUnsupported } {
  if (profile.family !== 'mug') return { supported: false, reason: 'not-a-mug' };
  if (!MUG_3D_PRODUCTS[profile.slug]) return { supported: false, reason: 'not-supported' };
  const { widthPx, heightPx } = MUG_MANIFEST.artworkCanvas;
  if (profile.print.widthPx !== widthPx || profile.print.heightPx !== heightPx) return { supported: false, reason: 'canvas-mismatch' };
  return { supported: true };
}

export function hasMug3D(profile: Pick<StudioProfile, 'slug' | 'family' | 'print' | 'sides'>): boolean {
  return mug3DSupport(profile).supported;
}

// ------------------------------------------------------------------ Sides

export interface MugSideBinding {
  side: MugArtworkSide;
  /** The design's surface for this side, or null when the design has none (the panel stays plain). */
  surface: SurfaceDesign | null;
}

/**
 * Front and Back stay separate artwork sides: each of the design's surfaces goes to the model panel
 * with the same id. Nothing is merged, copied or resized; surfaces the model has no panel for are
 * not shown.
 */
export function bindArtworkSides(surfaces: readonly SurfaceDesign[], manifest: MugManifest = MUG_MANIFEST): MugSideBinding[] {
  return manifest.artworkSides.map((side) => ({ side, surface: surfaces.find((s) => s.id === side.sideId) ?? null }));
}

/** The panel for a side id (falls back to the first panel, the front). */
export function panelFor(sideId: string, manifest: MugManifest = MUG_MANIFEST): MugArtworkSide {
  return manifest.artworkSides.find((s) => s.sideId === sideId) ?? manifest.artworkSides[0]!;
}

/** Orbit angle (radians, around +Y, 0 = looking from +Z) that faces a panel. */
export function azimuthFor(side: Pick<MugArtworkSide, 'viewDirection'>): number {
  const [x, , z] = side.viewDirection;
  return Math.atan2(x, z);
}

// ------------------------------------------------------------------ Colours

export type MugColourSource = 'product' | 'catalogue-option' | 'studio-part-colour';

export interface MugMaterials extends MugAppearance {
  sources: Record<'body' | 'handle' | 'interior' | 'finish', MugColourSource>;
}

/** Catalogue option values (by their stable key) that change a part the model has. */
const CATALOGUE_PART_VALUES: Readonly<Record<string, { part: 'handle'; colour: string } | { part: 'finish'; finish: MugFinish }>> = {
  'handle-white': { part: 'handle', colour: MUG_WHITE },
  'handle-black': { part: 'handle', colour: MUG_BLACK },
  'finish-matte': { part: 'finish', finish: 'matte' },
  'finish-glossy': { part: 'finish', finish: 'gloss' },
};

const STUDIO_PARTS = { body: 'part-colour:body', handle: 'part-colour:handle', interior: 'part-colour:interior' } as const;

/**
 * The colour of each model part for a design, from existing data only — nothing new is offered:
 *
 * 1. the product's own blank (white, or black for Custom Mugs Black);
 * 2. its catalogue option where the option names a part (Handle Colour, Finish), as selected;
 * 3. a Studio part colour (Mug body, Inside & rim; Handle where no catalogue option sets it) the
 *    customer chose, which the Studio saves "as the colour to produce". A part a catalogue option
 *    sets keeps that option's colour: it's what the SKU orders, and the only control offered.
 *
 * Options that can't map safely (none among the supported products today) leave the part as is.
 */
export function mugMaterials(product: Pick<Product, 'slug' | 'optionGroups' | 'variants'>, configuration: Pick<ProductConfiguration, 'options' | 'studio'>): MugMaterials | null {
  const blank = MUG_3D_PRODUCTS[product.slug];
  if (!blank) return null;
  const out: MugMaterials = { ...blank, sources: { body: 'product', handle: 'product', interior: 'product', finish: 'product' } };

  const defaults = product.variants.find((v) => v.isDefault)?.optionValueIds ?? [];
  for (const group of product.optionGroups) {
    const valueId = configuration.options[group.id] ?? group.values.find((v) => defaults.includes(v.id))?.id;
    const key = group.values.find((v) => v.id === valueId)?.key;
    const mapped = key ? CATALOGUE_PART_VALUES[key] : undefined;
    if (!mapped) continue;
    if (mapped.part === 'handle') {
      out.handle = mapped.colour;
      out.sources.handle = 'catalogue-option';
    } else {
      out.finish = mapped.finish;
      out.sources.finish = 'catalogue-option';
    }
  }

  for (const part of ['body', 'handle', 'interior'] as const) {
    // A part the catalogue option sets (Handle Colour: its own SKU) is chosen there only; a Studio
    // colour saved for it before that rule doesn't override what's ordered.
    if (out.sources[part] === 'catalogue-option') continue;
    const choice = configuration.studio[STUDIO_PARTS[part]];
    if (choice?.type === 'colour' && /^#[0-9a-f]{6}$/i.test(choice.hex)) {
      out[part] = choice.hex.toLowerCase();
      out.sources[part] = 'studio-part-colour';
    }
  }
  return out;
}

/** Glaze settings per finish (three.js physical material). Gloss is the manifest's ceramic. */
export function finishSettings(finish: MugFinish, manifest: MugManifest = MUG_MANIFEST): { roughness: number; clearcoat: number } {
  const body = manifest.materialRegions.find((m) => m.role === 'body');
  if (finish === 'gloss') return { roughness: body?.roughness ?? 0.12, clearcoat: body?.clearcoat ?? 0.35 };
  return { roughness: 0.62, clearcoat: 0 };
}

/** Which colour each model material takes. Rim follows "Inside & rim"; the foot follows the body. */
export function materialColour(role: MugMaterialRegion['role'], materials: MugAppearance): string {
  switch (role) {
    case 'handle':
      return materials.handle;
    case 'interior':
    case 'rim':
      return materials.interior;
    default:
      return materials.body;
  }
}
