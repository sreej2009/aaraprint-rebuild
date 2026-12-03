import manifest1lJson from '../../../../assets/3d/drinkware/aluminium-bottle-1l/manifest.json';
import mapping1lJson from '../../../../assets/3d/drinkware/aluminium-bottle-1l/print-mapping.json';
import manifest500Json from '../../../../assets/3d/drinkware/aluminium-bottle-500ml/manifest.json';
import mapping500Json from '../../../../assets/3d/drinkware/aluminium-bottle-500ml/print-mapping.json';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { OptionGroup, Product } from '@/lib/catalogue/types';
import type { StudioProfile } from '../profile/types';
import type { SurfaceDesign } from '../schema/types';

/**
 * The fresh reference aluminium bottle 3D preview (Drinkware V1): which products it serves, which
 * product configuration it can honestly draw, where each Studio side goes on it and what colours
 * its parts take. Pure data and rules, no three.js: the drawing lives in the lazily loaded
 * `bottle-3d-preview.tsx`.
 *
 * Reference V1 — supplier dimensions/template pending. There are two reference models, a generic
 * 500 ml and a generic 1 L aluminium screw-cap bottle (manifest `productionStatus: "reference-v1"`),
 * built by the same Blender builder; neither is a certified Aaraprint blank. Each has its own
 * geometry (its manifest.json) and its own print mapping (its print-mapping.json, which can change
 * without rebuilding the model). The design's Capacity and Lid Type pick the model; no model is
 * ever drawn for a configuration it isn't.
 */

// ------------------------------------------------------------------ Manifest

export interface BottleMaterialRegion {
  material: string;
  role: 'body' | 'print-wall' | 'base' | 'neck' | 'cap';
  node: string;
  baseColorLinear: number[];
  roughness: number;
  metalness: number;
  clearcoat: number;
  note: string;
}

export interface BottleManifest {
  schemaVersion: 1;
  modelId: string;
  modelVersion: string;
  productionStatus: 'reference-v1';
  supplierCertified: false;
  label: string;
  statusNote: string;
  represents: { lid: string; capacity: string; note: string };
  referenceCapacity: { nominalMl: number; brimfulMl: number; status: string };
  nominalDimensionsMm: Record<string, number>;
  source: { blend: string; buildScript: string; glb: string; blenderVersion: string };
  glb: { units: 'metres'; upAxis: '+Y'; origin: string; frontDirection: number[]; nodes: { root: string; body: string; cap: string } };
  printSurface: {
    material: string;
    uvSet: string;
    zBottomMm: number;
    zTopMm: number;
    heightMm: number;
    circumferenceMm: number;
    /** u = 0 at this azimuth, increasing to the viewer's right. */
    uvSeamAzimuthDeg: number;
    mapping: string;
    facesInSurface: number;
  };
  materialRegions: BottleMaterialRegion[];
  metrics: { triangles: number; vertices: number; radialSegments: number; glbBytes: number; textures: number };
}

/** The manifest checked before use: the reference status can't be lost, and the print surface exists. */
export function parseBottleManifest(data: unknown): BottleManifest {
  const m = data as BottleManifest;
  const fail = (why: string): never => {
    throw new Error(`Invalid bottle manifest: ${why}`);
  };
  if (!m || typeof m !== 'object' || m.schemaVersion !== 1) fail('schemaVersion must be 1');
  if (m.productionStatus !== 'reference-v1' || m.supplierCertified !== false) fail('a reference model must say productionStatus "reference-v1" and supplierCertified false');
  if (!m.modelId || !m.modelVersion || !m.source?.glb || !m.source.blend) fail('model id, version and source files are required');
  const roles = new Set((m.materialRegions ?? []).map((r) => r.role));
  for (const role of ['body', 'print-wall', 'cap'] as const) if (!roles.has(role)) fail(`a "${role}" material is required`);
  const surface = m.printSurface;
  if (!surface || !(m.materialRegions ?? []).some((r) => r.material === surface.material && r.role === 'print-wall')) fail('the print surface must use the print-wall material');
  if (!(surface.heightMm > 0 && surface.circumferenceMm > 0) || Math.abs(surface.zTopMm - surface.zBottomMm - surface.heightMm) > 1e-6) fail('the print surface needs a height and circumference');
  return m;
}


// ------------------------------------------------------------------ Print mapping

export interface BottlePrintSide {
  sideId: string;
  label: string;
  /** Around the bottle: 0 = facing the front (+Z), 180 = the back; increases to the viewer's right. */
  centreAzimuthDeg: number;
  widthMm: number;
  heightMm: number;
  /** Panel centre above the base. */
  centreZMm: number;
}

export interface BottlePrintMapping {
  schemaVersion: 1;
  status: 'reference-v1';
  supplierTemplate: false;
  label: string;
  note: string;
  model: string;
  canvas: { widthPx: number; heightPx: number; dpi: number; source: string };
  studioPrintAreaMm: { width: number; height: number; status: string };
  /** V1: separate panels only. A continuous wrap is a later, supplier-confirmed layout. */
  layout: 'separate-panels';
  layoutNote: string;
  minimumSeamGapMm: number;
  sides: BottlePrintSide[];
}

const wrapDeg = (deg: number) => ((deg % 360) + 360) % 360;

/**
 * The print mapping checked against the model before use: every side keeps the Studio canvas's
 * proportions (artwork is never stretched), fits on the print surface, and — as separate panels —
 * leaves at least the minimum gap at each seam between neighbouring sides.
 */
export function parseBottlePrintMapping(data: unknown, manifest: BottleManifest = bottleModel(DEFAULT_BOTTLE_MODEL).manifest): BottlePrintMapping {
  const m = data as BottlePrintMapping;
  const fail = (why: string): never => {
    throw new Error(`Invalid bottle print mapping: ${why}`);
  };
  if (!m || typeof m !== 'object' || m.schemaVersion !== 1) fail('schemaVersion must be 1');
  if (m.status !== 'reference-v1' || m.supplierTemplate !== false) fail('a reference mapping must say status "reference-v1" and supplierTemplate false');
  if (m.model !== manifest.modelId) fail(`made for model "${m.model}", not "${manifest.modelId}"`);
  if (m.layout !== 'separate-panels') fail(`layout "${m.layout}" is not supported in V1`);
  if (!(m.canvas?.widthPx > 0 && m.canvas.heightPx > 0)) fail('canvas size is required');
  if (!Array.isArray(m.sides) || m.sides.length === 0) fail('at least one side is required');
  const surface = manifest.printSurface;
  const aspect = m.canvas.widthPx / m.canvas.heightPx;
  const ids = new Set<string>();
  for (const side of m.sides) {
    if (ids.has(side.sideId)) fail(`side "${side.sideId}" is listed twice`);
    ids.add(side.sideId);
    if (!(side.widthMm > 0 && side.heightMm > 0)) fail(`side "${side.sideId}" needs a size`);
    if (Math.abs(side.widthMm / side.heightMm - aspect) > 1e-3) fail(`side "${side.sideId}" would stretch the artwork`);
    if (side.centreZMm - side.heightMm / 2 < surface.zBottomMm - 1e-6 || side.centreZMm + side.heightMm / 2 > surface.zTopMm + 1e-6) fail(`side "${side.sideId}" runs off the print surface`);
    if (side.widthMm > surface.circumferenceMm) fail(`side "${side.sideId}" is wider than the bottle`);
  }
  // Separate panels: walking round the bottle, each panel ends at least the seam gap before the next.
  const spans = m.sides
    .map((s) => ({ id: s.sideId, centre: wrapDeg(s.centreAzimuthDeg), half: ((s.widthMm / surface.circumferenceMm) * 360) / 2 }))
    .sort((a, b) => a.centre - b.centre);
  const gapDeg = (m.minimumSeamGapMm / surface.circumferenceMm) * 360;
  if (spans.length === 1 && spans[0]!.half * 2 > 360 - gapDeg + 1e-6) fail(`side "${spans[0]!.id}" leaves no seam`);
  for (let i = 0; i < spans.length && spans.length > 1; i++) {
    const a = spans[i]!;
    const b = spans[(i + 1) % spans.length]!;
    const between = wrapDeg(b.centre - a.centre) || 360;
    if (between - a.half - b.half < gapDeg - 1e-6) fail(`sides "${a.id}" and "${b.id}" overlap or leave less than ${m.minimumSeamGapMm} mm between them`);
  }
  return m;
}

// ------------------------------------------------------------------ Models

export interface BottleModel {
  manifest: BottleManifest;
  /** Where each Studio side goes on this model (checked against this model's print surface). */
  mapping: BottlePrintMapping;
}

/** The 500 ml reference: the model for callers that don't name one. */
export const DEFAULT_BOTTLE_MODEL = 'aluminium-bottle-500ml';

function loadModel(manifestData: unknown, mappingData: unknown): [string, BottleModel] {
  const manifest = parseBottleManifest(manifestData);
  return [manifest.modelId, { manifest, mapping: parseBottlePrintMapping(mappingData, manifest) }];
}

/** Every reference bottle model, by model id. Each brings its own manifest and print mapping. */
export const BOTTLE_MODELS: Readonly<Record<string, BottleModel>> = Object.fromEntries([loadModel(manifest500Json, mapping500Json), loadModel(manifest1lJson, mapping1lJson)]);

export function bottleModel(modelId: string): BottleModel {
  const model = BOTTLE_MODELS[modelId];
  if (!model) throw new Error(`No reference bottle model "${modelId}"`);
  return model;
}

/** The 500 ml reference's manifest and print mapping (kept for callers that don't name a model). */
export const BOTTLE_MANIFEST: BottleManifest = bottleModel(DEFAULT_BOTTLE_MODEL).manifest;
export const BOTTLE_PRINT_MAPPING: BottlePrintMapping = bottleModel(DEFAULT_BOTTLE_MODEL).mapping;

/** "500 ml", "1 L": a model's nominal capacity in words. */
export function capacityText(nominalMl: number): string {
  return nominalMl >= 1000 && nominalMl % 1000 === 0 ? `${nominalMl / 1000} L` : `${nominalMl} ml`;
}

/** Shown wherever the 3D bottle is: never presented as a certified production model. */
export const BOTTLE_REFERENCE_LABEL = 'Reference V1 — supplier dimensions/template pending.';
/** The print layout's own status (print-mapping.json). */
export const BOTTLE_PRINT_LABEL = 'Reference V1 — supplier print template pending.';

/** Where each side's artwork goes on the print surface texture (px; x may run past either edge: it wraps). */
export interface BottlePanelRect {
  sideId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The print surface texture's size for a width, and each side's rectangle on it. The texture spans
 * the whole straight wall: x once around from the UV seam (to the viewer's right), y from the top
 * of the wall down — so pixels are square and artwork keeps its proportions.
 */
export function printSurfaceLayout(textureWidth: number, mapping: BottlePrintMapping = BOTTLE_PRINT_MAPPING, manifest: BottleManifest = BOTTLE_MANIFEST): { width: number; height: number; panels: BottlePanelRect[] } {
  const surface = manifest.printSurface;
  const pxPerMm = textureWidth / surface.circumferenceMm;
  const height = Math.round(surface.heightMm * pxPerMm);
  const panels = mapping.sides.map((side) => {
    const u = wrapDeg(side.centreAzimuthDeg - surface.uvSeamAzimuthDeg) / 360;
    const width = side.widthMm * pxPerMm;
    const h = side.heightMm * pxPerMm;
    const top = surface.zTopMm - (side.centreZMm + side.heightMm / 2);
    return { sideId: side.sideId, x: u * textureWidth - width / 2, y: top * pxPerMm, width, height: h };
  });
  return { width: textureWidth, height, panels };
}

// ------------------------------------------------------------------ Supported products

export interface BottleAppearance {
  body: string;
  cap: string;
}

export interface Bottle3DModelChoice {
  modelId: string;
  /** The catalogue option values (stable keys) this model draws, all of them together. */
  represents: readonly string[];
}

export interface Bottle3DProduct {
  /** The blank as photographed (product photo, rights cleared): the "Original" colours. */
  blank: BottleAppearance;
  /** Which model draws which configuration. A configuration no model represents isn't modelled. */
  models: readonly Bottle3DModelChoice[];
}

/**
 * Products the reference bottles stand for. Drinkware V1 covers the aluminium bottle only, in the
 * configurations the models are: 500 ml and 1 L, each with a screw cap. 750 ml and the flip and
 * sipper lids are not modelled; Preview stays 2D for them and says so.
 */
export const BOTTLE_3D_PRODUCTS: Readonly<Record<string, Bottle3DProduct>> = {
  // A white coated body and a black screw cap, as on its cleared product photo.
  'drinkware-bottle-aluminium': {
    blank: { body: '#f2f2f0', cap: '#1c1c1c' },
    models: [
      { modelId: 'aluminium-bottle-500ml', represents: ['cap-500ml', 'lid-screw'] },
      { modelId: 'aluminium-bottle-1l', represents: ['cap-1l', 'lid-screw'] },
    ],
  },
};

export type Bottle3DUnsupported = 'not-drinkware' | 'not-supported' | 'canvas-mismatch';

/** Whether this product gets the 3D bottle: a supported bottle on the canvas every one of its models' mappings was made for. */
export function bottle3DSupport(profile: Pick<StudioProfile, 'slug' | 'family' | 'print'>): { supported: true } | { supported: false; reason: Bottle3DUnsupported } {
  if (profile.family !== 'drinkware') return { supported: false, reason: 'not-drinkware' };
  const entry = BOTTLE_3D_PRODUCTS[profile.slug];
  if (!entry) return { supported: false, reason: 'not-supported' };
  for (const choice of entry.models) {
    const { canvas } = bottleModel(choice.modelId).mapping;
    if (profile.print.widthPx !== canvas.widthPx || profile.print.heightPx !== canvas.heightPx) return { supported: false, reason: 'canvas-mismatch' };
  }
  return { supported: true };
}

// ------------------------------------------------------------------ Sides

export interface BottleSideBinding {
  side: BottlePrintSide;
  /** The design's surface for this side, or null (that panel stays the body colour). */
  surface: SurfaceDesign | null;
}

/** Front and Back stay separate: each design surface goes to the mapping's side with the same id. */
export function bindBottleSides(surfaces: readonly SurfaceDesign[], mapping: BottlePrintMapping = BOTTLE_PRINT_MAPPING): BottleSideBinding[] {
  return mapping.sides.map((side) => ({ side, surface: surfaces.find((s) => s.id === side.sideId) ?? null }));
}

/** The mapping's side for an id (falls back to the first side, the front). */
export function bottleSideFor(sideId: string, mapping: BottlePrintMapping = BOTTLE_PRINT_MAPPING): BottlePrintSide {
  return mapping.sides.find((s) => s.sideId === sideId) ?? mapping.sides[0]!;
}

/** Orbit angle (radians, around +Y, 0 = looking from +Z) that faces a side. */
export function bottleAzimuth(side: Pick<BottlePrintSide, 'centreAzimuthDeg'>): number {
  return (side.centreAzimuthDeg * Math.PI) / 180;
}

// ------------------------------------------------------------------ Configuration and colours

export type BottleColourSource = 'product' | 'studio-part-colour';

export interface BottleSelection {
  /** The catalogue group (Lid Type, Capacity) and the value chosen in it. */
  group: OptionGroup;
  key: string;
  label: string;
}

export interface BottleMaterials extends BottleAppearance {
  sources: Record<'body' | 'cap', BottleColourSource>;
  /** The selected catalogue value of each group the models depend on (Capacity, Lid Type). */
  selections: BottleSelection[];
  /** The model that draws this configuration (e.g. "aluminium-bottle-1l"), or null when none does. */
  modelId: string | null;
  /** Whether a model draws this configuration; when not, which selections no model draws. */
  modelled: boolean;
  notModelled: BottleSelection[];
}

const STUDIO_PARTS = { body: 'part-colour:body', cap: 'part-colour:cap' } as const;

/**
 * What the bottle looks like for a design, from existing data only — nothing new is offered:
 *
 * - Body and cap: the product's blank ("Original"), or the Studio part colour the customer chose
 *   (Bottle body colour, Cap / lid colour), which the Studio saves as the colour to produce.
 * - Capacity and Lid Type: read from the catalogue selection (or the default variant), through the
 *   same option values the variant resolver uses. They pick the model (500 ml + screw cap → the
 *   500 ml model, 1 L + screw cap → the 1 L model); for any other configuration `modelId` is null,
 *   `modelled` false and the preview stays 2D.
 */
export function bottleMaterials(product: Pick<Product, 'slug' | 'optionGroups' | 'variants'>, configuration: Pick<ProductConfiguration, 'options' | 'studio'>): BottleMaterials | null {
  const entry = BOTTLE_3D_PRODUCTS[product.slug];
  if (!entry) return null;
  const out: BottleMaterials = { ...entry.blank, sources: { body: 'product', cap: 'product' }, selections: [], modelId: null, modelled: false, notModelled: [] };

  for (const part of ['body', 'cap'] as const) {
    const choice = configuration.studio[STUDIO_PARTS[part]];
    if (choice?.type === 'colour' && /^#[0-9a-f]{6}$/i.test(choice.hex)) {
      out[part] = choice.hex.toLowerCase();
      out.sources[part] = 'studio-part-colour';
    }
  }

  const keys = new Set(entry.models.flatMap((m) => m.represents));
  const defaults = product.variants.find((v) => v.isDefault)?.optionValueIds ?? [];
  for (const group of product.optionGroups) {
    if (!group.values.some((v) => keys.has(v.key))) continue;
    const valueId = configuration.options[group.id] ?? group.values.find((v) => defaults.includes(v.id))?.id;
    const value = group.values.find((v) => v.id === valueId);
    if (value) out.selections.push({ group, key: value.key, label: value.label });
  }
  const chosen = new Set(out.selections.map((s) => s.key));
  const model = entry.models.find((m) => m.represents.every((key) => chosen.has(key)));
  out.modelId = model?.modelId ?? null;
  out.modelled = model !== undefined;
  // What no model draws: a value no model has (750ml, Flip Cap), or — if each value has a model but
  // not together — the whole selection.
  if (!out.modelled) {
    const unknown = out.selections.filter((s) => !keys.has(s.key));
    out.notModelled = unknown.length > 0 ? unknown : [...out.selections];
  }
  return out;
}

/** Each model's catalogue values (e.g. ["500ml", "Screw Cap"], ["1L", "Screw Cap"]), in the product's own words. */
export function bottleModelledLabels(product: Pick<Product, 'slug' | 'optionGroups'>): string[][] {
  const entry = BOTTLE_3D_PRODUCTS[product.slug];
  if (!entry) return [];
  return entry.models.map((model) => model.represents.flatMap((key) => product.optionGroups.flatMap((g) => g.values.filter((v) => v.key === key).map((v) => v.label))));
}

/** Coated-aluminium settings per material role (three.js physical material). */
export function bottleSurface(role: BottleMaterialRegion['role'], manifest: BottleManifest = BOTTLE_MANIFEST): { roughness: number; metalness: number; clearcoat: number } {
  const region = manifest.materialRegions.find((r) => r.role === role);
  return { roughness: region?.roughness ?? 0.4, metalness: region?.metalness ?? 0, clearcoat: region?.clearcoat ?? 0 };
}

/** Which colour each model material takes: the cap its own, the bare neck none (null), the rest the body. */
export function bottleMaterialColour(role: BottleMaterialRegion['role'], materials: BottleAppearance): string | null {
  switch (role) {
    case 'cap':
      return materials.cap;
    case 'neck':
      return null;
    default:
      return materials.body;
  }
}
