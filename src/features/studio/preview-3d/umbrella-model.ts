import manifestJson from '../../../../assets/3d/umbrellas/umbrella-single-fold/manifest.json';
import mappingJson from '../../../../assets/3d/umbrellas/umbrella-single-fold/print-mapping.json';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { Product } from '@/lib/catalogue/types';
import { chooseColour, productColoursOf } from '../product-view/product-view';
import type { StudioProfile } from '../profile/types';
import type { SurfaceDesign } from '../schema/types';

/**
 * The fresh single-fold umbrella 3D preview (Umbrella Reference V1): which product it serves, where
 * each Studio side goes on it and what colour its canopy takes. Pure data and rules, no three.js:
 * the drawing lives in the lazily loaded `umbrella-3d-preview.tsx`.
 *
 * Reference V1 — supplier dimensions/template pending. The model is a generic open 8-panel
 * single-fold umbrella (manifest `productionStatus: "reference-v1"`), not a certified Aaraprint
 * blank. Its geometry and panel UVs are the manifest's; where the artwork goes is the separate
 * print-mapping.json (Front → Panel_01, Back → the opposite Panel_05, both outside), which a
 * supplier template can replace without touching the model. No full-canopy wrap, no inside print.
 */

// ------------------------------------------------------------------ Manifest

export interface UmbrellaPanel {
  panel: string;
  material: string;
  insideMaterial: string;
  /** Around the shaft: 0 = facing the front (+Z), 180 = the back; increases to the viewer's right. */
  centreAzimuthDeg: number;
  betweenRibs: string[];
  /** Crown to hem, along the panel's centre line. */
  centreLineMm: number;
  hemWidthMm: number;
}

export type UmbrellaMaterialRole = 'canopy-outside' | 'canopy-inside' | 'frame-metal' | 'handle' | 'tips';

export interface UmbrellaMaterialRegion {
  material: string;
  role: UmbrellaMaterialRole;
  baseColorLinear: number[];
  roughness: number;
  metalness: number;
  sheen?: number;
  clearcoat?: number;
}

export interface UmbrellaManifest {
  schemaVersion: 1;
  productId: string;
  modelId: string;
  modelVersion: string;
  productionStatus: 'reference-v1';
  supplierCertified: false;
  label: string;
  statusNote: string;
  artworkMapping: { mode: string; front: { panel: string; surface: string }; back: { panel: string; surface: string } };
  uv: { panel_uv: string; canopy_atlas: string; panelUvMmPerUnit: number };
  dimensionsMm: { openDiameterAtRibTips: number; boundingWidthX: number; overallHeight: number; canopyDepth: number };
  glb: { units: 'metres'; upAxis: '+Y'; origin: string; frontDirection: number[] };
  source: { blend: string; buildScript: string; glb: string; blenderVersion: string };
  panels: UmbrellaPanel[];
  materialRegions: UmbrellaMaterialRegion[];
  metrics: { triangles: number; glbBytes: number; materials: number; textures: number };
}

/** The manifest checked before use: the reference status can't be lost, and the canopy panels and materials exist. */
export function parseUmbrellaManifest(data: unknown): UmbrellaManifest {
  const m = data as UmbrellaManifest;
  const fail = (why: string): never => {
    throw new Error(`Invalid umbrella manifest: ${why}`);
  };
  if (!m || typeof m !== 'object' || m.schemaVersion !== 1) fail('schemaVersion must be 1');
  if (m.productionStatus !== 'reference-v1' || m.supplierCertified !== false) fail('a reference model must say productionStatus "reference-v1" and supplierCertified false');
  if (!m.modelId || !m.modelVersion || !m.source?.glb || !m.source.blend) fail('model id, version and source files are required');
  if (!(m.uv?.panelUvMmPerUnit > 0)) fail('the panel UV scale (mm per UV unit) is required');
  const materials = new Set((m.materialRegions ?? []).map((r) => r.material));
  const roles = new Set((m.materialRegions ?? []).map((r) => r.role));
  for (const role of ['canopy-outside', 'canopy-inside'] as const) if (!roles.has(role)) fail(`a "${role}" material is required`);
  if (!Array.isArray(m.panels) || m.panels.length === 0) fail('at least one canopy panel is required');
  const names = new Set<string>();
  for (const panel of m.panels) {
    if (names.has(panel.panel)) fail(`panel "${panel.panel}" is listed twice`);
    names.add(panel.panel);
    if (!materials.has(panel.material) || !materials.has(panel.insideMaterial)) fail(`panel "${panel.panel}" uses an unknown material`);
    if (!(panel.centreLineMm > 0 && panel.hemWidthMm > 0)) fail(`panel "${panel.panel}" needs its size`);
  }
  return m;
}

// ------------------------------------------------------------------ Print mapping

export interface UmbrellaPrintSide {
  sideId: string;
  label: string;
  /** The canopy panel (GLB node) that shows this side's artwork, on its outside. */
  panel: string;
  centreAzimuthDeg: number;
  widthMm: number;
  heightMm: number;
  /** The artwork's centre, measured from the crown along the panel's centre line. */
  centreFromCrownMm: number;
}

export interface UmbrellaPrintMapping {
  schemaVersion: 1;
  status: 'reference-v1';
  supplierTemplate: false;
  label: string;
  note: string;
  model: string;
  canvas: { widthPx: number; heightPx: number; dpi: number; source: string };
  studioPrintAreaMm: { width: number; height: number; status: string };
  /** V1: one exterior panel per Studio side. A wrap or a per-panel template is a later, supplier-confirmed layout. */
  layout: 'front-back-reference-panels';
  uvSet: 'panel_uv';
  surface: 'exterior';
  placementNote: string;
  sides: UmbrellaPrintSide[];
}

const wrapDeg = (deg: number) => ((deg % 360) + 360) % 360;

/**
 * The print mapping checked against the model before use: each side sits on its own panel of the
 * model, the one the manifest names for that side; it keeps the Studio canvas's proportions (the
 * artwork is never stretched); and it lies wholly on that panel. The panel's width at the
 * artwork's top edge is taken as the straight line from the crown to the hem width — narrower than
 * the domed panel really is there — so passing is on the safe side.
 */
export function parseUmbrellaPrintMapping(data: unknown, manifest: UmbrellaManifest = UMBRELLA_MANIFEST): UmbrellaPrintMapping {
  const m = data as UmbrellaPrintMapping;
  const fail = (why: string): never => {
    throw new Error(`Invalid umbrella print mapping: ${why}`);
  };
  if (!m || typeof m !== 'object' || m.schemaVersion !== 1) fail('schemaVersion must be 1');
  if (m.status !== 'reference-v1' || m.supplierTemplate !== false) fail('a reference mapping must say status "reference-v1" and supplierTemplate false');
  if (m.model !== manifest.modelId) fail(`made for model "${m.model}", not "${manifest.modelId}"`);
  if (m.layout !== 'front-back-reference-panels') fail(`layout "${m.layout}" is not supported in V1`);
  if (m.uvSet !== 'panel_uv') fail('V1 maps artwork through the panel UVs (panel_uv) only');
  if (m.surface !== 'exterior') fail('V1 shows artwork on the outside of the canopy only');
  if (!(m.canvas?.widthPx > 0 && m.canvas.heightPx > 0)) fail('canvas size is required');
  if (!Array.isArray(m.sides) || m.sides.length === 0) fail('at least one side is required');
  const aspect = m.canvas.widthPx / m.canvas.heightPx;
  const ids = new Set<string>();
  const used = new Set<string>();
  for (const side of m.sides) {
    if (ids.has(side.sideId)) fail(`side "${side.sideId}" is listed twice`);
    ids.add(side.sideId);
    const panel = manifest.panels.find((p) => p.panel === side.panel);
    if (!panel) fail(`side "${side.sideId}" uses unknown panel "${side.panel}"`);
    if (used.has(side.panel)) fail(`panel "${side.panel}" is given two sides`);
    used.add(side.panel);
    const named = side.sideId === 'front' || side.sideId === 'back' ? manifest.artworkMapping[side.sideId] : undefined;
    if (named && (named.panel !== side.panel || named.surface !== 'exterior')) fail(`side "${side.sideId}" must be on the model's ${named.panel} (outside)`);
    if (Math.abs(wrapDeg(side.centreAzimuthDeg) - wrapDeg(panel!.centreAzimuthDeg)) > 1e-6) fail(`side "${side.sideId}" faces ${side.centreAzimuthDeg}°, its panel ${panel!.centreAzimuthDeg}°`);
    if (!(side.widthMm > 0 && side.heightMm > 0)) fail(`side "${side.sideId}" needs a size`);
    if (Math.abs(side.widthMm / side.heightMm - aspect) > 1e-3) fail(`side "${side.sideId}" would stretch the artwork`);
    const top = side.centreFromCrownMm - side.heightMm / 2;
    const bottom = side.centreFromCrownMm + side.heightMm / 2;
    if (top < 0 || bottom > panel!.centreLineMm) fail(`side "${side.sideId}" runs off the panel (crown or hem)`);
    if ((panel!.hemWidthMm * top) / panel!.centreLineMm < side.widthMm) fail(`side "${side.sideId}" is wider than its panel near the crown`);
  }
  return m;
}

// ------------------------------------------------------------------ The model

export const UMBRELLA_MANIFEST: UmbrellaManifest = parseUmbrellaManifest(manifestJson);
export const UMBRELLA_PRINT_MAPPING: UmbrellaPrintMapping = parseUmbrellaPrintMapping(mappingJson, UMBRELLA_MANIFEST);

/** Shown wherever the 3D umbrella is: never presented as a certified production model. */
export const UMBRELLA_REFERENCE_LABEL = 'Reference V1 — supplier dimensions/template pending.';
/** The print layout's own status (print-mapping.json). */
export const UMBRELLA_PRINT_LABEL = 'Reference V1 — supplier print template pending.';

/**
 * The only product the reference umbrella stands for. Umbrella V1 is the single-fold umbrella; the
 * other 14 umbrellas (golf, folding, photo, promotional) are other blanks or unconfirmed, so their
 * Preview stays 2D with no 3D choice.
 */
export const UMBRELLA_3D_PRODUCTS: readonly string[] = [UMBRELLA_MANIFEST.productId];

export type Umbrella3DUnsupported = 'not-umbrella' | 'not-supported' | 'canvas-mismatch';

/** Whether this product gets the 3D umbrella: the modelled umbrella, on the canvas its mapping was made for. */
export function umbrella3DSupport(profile: Pick<StudioProfile, 'slug' | 'family' | 'print'>): { supported: true } | { supported: false; reason: Umbrella3DUnsupported } {
  if (profile.family !== 'umbrella') return { supported: false, reason: 'not-umbrella' };
  if (!UMBRELLA_3D_PRODUCTS.includes(profile.slug)) return { supported: false, reason: 'not-supported' };
  const { canvas } = UMBRELLA_PRINT_MAPPING;
  if (profile.print.widthPx !== canvas.widthPx || profile.print.heightPx !== canvas.heightPx) return { supported: false, reason: 'canvas-mismatch' };
  return { supported: true };
}

// ------------------------------------------------------------------ Sides

export interface UmbrellaSideBinding {
  side: UmbrellaPrintSide;
  /** The design's surface for this side, or null (that panel stays the canopy colour). */
  surface: SurfaceDesign | null;
}

/** Front and Back stay separate: each design surface goes to the mapping's side with the same id. */
export function bindUmbrellaSides(surfaces: readonly SurfaceDesign[], mapping: UmbrellaPrintMapping = UMBRELLA_PRINT_MAPPING): UmbrellaSideBinding[] {
  return mapping.sides.map((side) => ({ side, surface: surfaces.find((s) => s.id === side.sideId) ?? null }));
}

/** The mapping's side for an id (falls back to the first side, the front). */
export function umbrellaSideFor(sideId: string, mapping: UmbrellaPrintMapping = UMBRELLA_PRINT_MAPPING): UmbrellaPrintSide {
  return mapping.sides.find((s) => s.sideId === sideId) ?? mapping.sides[0]!;
}

/** Orbit angle (radians, around +Y, 0 = looking from +Z) that faces a side's panel. */
export function umbrellaAzimuth(side: Pick<UmbrellaPrintSide, 'centreAzimuthDeg'>): number {
  return (side.centreAzimuthDeg * Math.PI) / 180;
}

/** "Panel_01_1" (a primitive of the Panel_01 node, as three.js names it) → "Panel_01". */
export function panelNameOf(objectName: string, manifest: UmbrellaManifest = UMBRELLA_MANIFEST): string | null {
  return manifest.panels.map((p) => p.panel).find((panel) => objectName === panel || objectName.startsWith(`${panel}_`) || objectName.startsWith(`${panel}.`)) ?? null;
}

// ------------------------------------------------------------------ Panel textures

/**
 * One printed panel's texture: a canvas spanning the panel's UV island (its panel_uv), the canopy
 * colour with the side's artwork at its place. The GLB's panel_uv runs u 0..1 across the panel's
 * row (0.5 on the centre line, increasing to the viewer's right seen from outside) and v 0..1 from
 * the crown (0, glTF's top of the image) to the hem (1), with one scale (mm per UV unit) for both,
 * so a rectangle on this canvas is a rectangle of the same proportions on the fabric.
 *
 * The canvas covers only the island's width (the hem's, plus a small margin); the texture's
 * repeat and offset stretch it back over u 0..1, so no pixels are spent outside the panel.
 */
export interface UmbrellaPanelLayout {
  sideId: string;
  panel: string;
  /** Canvas size in px (pixels are square on the fabric). */
  width: number;
  height: number;
  /** The texture's UV transform: s = u × repeatU + offsetU (v is used as is). */
  repeatU: number;
  offsetU: number;
  /** Where the artwork goes on the canvas (px). */
  art: { x: number; y: number; width: number; height: number };
}

/** UV margin beyond the hem's width, so the island's edge never samples past the canvas. */
const ISLAND_MARGIN_U = 0.01;

export function umbrellaPanelLayout(side: UmbrellaPrintSide, pxPerUvUnit: number, manifest: UmbrellaManifest = UMBRELLA_MANIFEST): UmbrellaPanelLayout {
  const panel = manifest.panels.find((p) => p.panel === side.panel);
  if (!panel) throw new Error(`No panel "${side.panel}" on the umbrella`);
  const mmPerUnit = manifest.uv.panelUvMmPerUnit;
  const halfU = Math.min(0.5, panel.hemWidthMm / mmPerUnit / 2 + ISLAND_MARGIN_U);
  const u0 = 0.5 - halfU;
  const spanU = 2 * halfU;
  const width = Math.round(spanU * pxPerUvUnit);
  const height = Math.round(pxPerUvUnit);
  const artWidth = (side.widthMm / mmPerUnit) * pxPerUvUnit;
  const artHeight = (side.heightMm / mmPerUnit) * pxPerUvUnit;
  const centreY = (side.centreFromCrownMm / mmPerUnit) * pxPerUvUnit;
  return {
    sideId: side.sideId,
    panel: side.panel,
    width,
    height,
    repeatU: 1 / spanU,
    offsetU: -u0 / spanU,
    art: { x: width / 2 - artWidth / 2, y: centreY - artHeight / 2, width: artWidth, height: artHeight },
  };
}

// ------------------------------------------------------------------ Colours

export type UmbrellaColourSource = 'product-colour' | 'model';

export interface UmbrellaMaterials {
  modelId: string;
  /** #rrggbb: the canopy (outside and inside), or null to keep the model's own neutral fabric. */
  canopy: string | null;
  /** The product colour's name ("Black", "Navy"…), as the Studio shows it; null with the model's fabric. */
  colourLabel: string | null;
  source: UmbrellaColourSource;
}

/**
 * What the umbrella looks like for a design, from existing data only — nothing new is offered:
 * the canopy takes the product colour the design orders (its Canopy Colour, chosen in Product
 * options), resolved exactly as the 2D photo's tint resolves it (the profile's colours: the
 * configuration's choice, else the default variant's, else the product default). Frame, ribs,
 * shaft, tips and handle keep the model's own materials. Null when this isn't the umbrella.
 */
export function umbrellaMaterials(
  profile: Pick<StudioProfile, 'slug' | 'productView' | 'productColours' | 'sides' | 'mode' | 'family'>,
  product: Pick<Product, 'slug' | 'variants'>,
  configuration: Pick<ProductConfiguration, 'options'>,
): UmbrellaMaterials | null {
  if (!UMBRELLA_3D_PRODUCTS.includes(product.slug) || profile.slug !== product.slug) return null;
  const colours = productColoursOf(profile as StudioProfile);
  // The design's own choice first; the default variant's colour only when it has none.
  const chosen = Object.values(configuration.options);
  const chosenId = colours?.options.find((o) => chosen.includes(o.id))?.id ?? null;
  const variant = product.variants.find((v) => v.isDefault)?.optionValueIds ?? [];
  const colour = colours ? chooseColour(colours, chosenId, variant) : null;
  return colour
    ? { modelId: UMBRELLA_MANIFEST.modelId, canopy: colour.hex.toLowerCase(), colourLabel: colour.label, source: 'product-colour' }
    : { modelId: UMBRELLA_MANIFEST.modelId, canopy: null, colourLabel: null, source: 'model' };
}

/** Fabric, metal and plastic settings per material role (three.js physical material), from the manifest. */
export function umbrellaSurface(role: UmbrellaMaterialRole, manifest: UmbrellaManifest = UMBRELLA_MANIFEST): { roughness: number; metalness: number; sheen: number; clearcoat: number } {
  const region = manifest.materialRegions.find((r) => r.role === role);
  return { roughness: region?.roughness ?? 0.8, metalness: region?.metalness ?? 0, sheen: region?.sheen ?? 0, clearcoat: region?.clearcoat ?? 0 };
}

/** Which colour each model material takes: the canopy (both faces) the product colour; everything else its own (null). */
export function umbrellaMaterialColour(role: UmbrellaMaterialRole, materials: Pick<UmbrellaMaterials, 'canopy'>): string | null {
  return role === 'canopy-outside' || role === 'canopy-inside' ? materials.canopy : null;
}
