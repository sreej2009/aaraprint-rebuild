import {
  DIMENSION_RANGE_MM,
  emptyConfiguration,
  MAX_ORDER_QUANTITY,
  MIN_ORDER_QUANTITY,
  ORIENTATIONS,
  STUDIO_CHOICE_KEY_PATTERN,
  STUDIO_VALUE_ID_PATTERN,
  type ProductConfiguration,
  type StudioChoice,
} from '@/features/product-workflow/configuration';
import { familyIdForSlug } from '@/features/product-workflow/registry';
import { isProductFamilyId } from '@/features/product-workflow/types';
import { MAX_CUTLINE_POINTS, settingsProblem } from '@/features/cutline/settings';
import type { Cutline, CutlineSettings, CutPoint, InkRule } from '@/features/cutline/types';
import {
  CURRENT_SCHEMA_VERSION,
  DESIGN_FORMAT,
  ELEMENT_FINISH_KINDS,
  FONT_WEIGHTS,
  LINE_CAPS,
  LINE_DASHES,
  SHAPE_KINDS,
  TEXT_ALIGNS,
  UPLOAD_MIME_TYPES,
  type AssetStorage,
  type DesignAsset,
  type DesignDocument,
  type DesignElement,
  type ElementFinish,
  type ImageSource,
  type SurfaceCutline,
  type SurfaceDesign,
  type SurfacePrint,
  type OutlinePoint,
  type TrimOutline,
  type TrimShapeName,
} from './types';

/**
 * Parsing and validation for design documents loaded from storage (IndexedDB now, the backend
 * later). Hand-written checks keep the bundle free of a schema library. The result is rebuilt
 * from known fields only, so unknown keys are dropped and the output is always canonical.
 */

export type IssueCode =
  | 'invalid-json'
  | 'not-a-design'
  | 'unsupported-version'
  | 'too-large'
  | 'invalid-field'
  | 'duplicate-id'
  | 'missing-asset'
  | 'embedded-data';

export interface ValidationIssue {
  code: IssueCode;
  /** JSON path, e.g. "surfaces[0].elements[2].fontSize". */
  path: string;
  message: string;
}

export type ParseResult =
  | { ok: true; document: DesignDocument; migratedFrom: number | null; warnings: ValidationIssue[] }
  | { ok: false; errors: ValidationIssue[] };

/** Upgrades a raw document from version N to N + 1. */
export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/**
 * v2 → v3 (Phase 4 M1): add the product configuration. The artwork is untouched. Nothing is
 * invented: the variant id is kept as saved, the family comes from the registry (null for a
 * product it doesn't know), and the selection, SKU, orientation and same-design switch start
 * unknown — the Studio fills the selection and SKU from the saved variant once it has the
 * catalogue product (`syncProductVariant`), as a correction rather than an edit.
 */
export function migrateV2ToV3(raw: Record<string, unknown>): Record<string, unknown> {
  const product = raw.product;
  if (!isRecord(product)) return raw; // reported by validation as a missing product
  return {
    ...raw,
    product: {
      ...product,
      familyId: typeof product.slug === 'string' ? familyIdForSlug(product.slug) : null,
      sku: null,
      configuration: emptyConfiguration(),
    },
  };
}

/**
 * v3 → v4 (BC-3): elements may carry a print finish. A v3 design has none, so nothing changes; the
 * version moves so that a Studio that doesn't know finishes refuses a v4 design ("saved by a newer
 * version") instead of opening it and silently dropping its finishes.
 */
export function migrateV3ToV4(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

/**
 * v4 → v5 (Phase 1 flat products): a surface's trim may be a die-cut `path` with its outline. A v4
 * design has none, so nothing changes; the version moves so that an older Studio refuses a design
 * whose cut shape it can't draw.
 */
export function migrateV4ToV5(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

/**
 * v5 → v6 (M3 Studio cutline): a surface may carry a cutline around its artwork. A v5 design has
 * none, so nothing changes; the version moves so that an older Studio refuses a design whose
 * cutline it would silently drop.
 */
export function migrateV5ToV6(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

/** Registered upgrades, keyed by the version they upgrade *from*. v2 is this app's first format. */
export const MIGRATIONS: ReadonlyMap<number, Migration> = new Map([
  [2, migrateV2ToV3],
  [3, migrateV3ToV4],
  [4, migrateV4ToV5],
  [5, migrateV5ToV6],
]);

/** Generous: a busy design is ~100 KB. Anything near this limit is almost certainly embedded data. */
export const MAX_DOCUMENT_CHARS = 1_000_000;
export const MAX_TEXT_LENGTH = 5_000;
const MAX_COORDINATE = 1_000_000;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;
const SURFACE_ID_PATTERN = /^[a-z][a-z0-9-]{0,39}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const TRIM_SHAPES: readonly TrimShapeName[] = ['rectangle', 'rounded-rectangle', 'ellipse', 'path'];
const OUTLINE_ID_PATTERN = /^[a-z0-9][a-z0-9.-]{0,59}$/;
/** A die-cut outline: enough points for a smooth leaf, few enough to stay small. */
const MAX_OUTLINE_POINTS = 2_000;

interface ParseOptions {
  migrations?: ReadonlyMap<number, Migration>;
}

export function parseDesign(input: unknown, options: ParseOptions = {}): ParseResult {
  let raw: unknown = input;
  let size: number;
  if (typeof input === 'string') {
    size = input.length;
    if (size > MAX_DOCUMENT_CHARS) return failure('too-large', '', `The design is too large to open (${size} characters).`);
    try {
      raw = JSON.parse(input);
    } catch {
      return failure('invalid-json', '', 'The design file is not valid JSON.');
    }
  } else {
    size = JSON.stringify(input)?.length ?? 0;
    if (size > MAX_DOCUMENT_CHARS) return failure('too-large', '', `The design is too large to open (${size} characters).`);
  }

  if (!isRecord(raw)) return failure('not-a-design', '', 'This is not an Aaraprint design.');
  const version = raw.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) return failure('not-a-design', 'schemaVersion', 'This is not an Aaraprint design.');
  if (version === 1) {
    return failure('unsupported-version', 'schemaVersion', 'Designs saved by the previous Aaraprint site can’t be opened yet.');
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return failure('unsupported-version', 'schemaVersion', `This design was saved by a newer version of the Studio (format ${version}). Reload the page to update.`);
  }

  let migratedFrom: number | null = null;
  if (version < CURRENT_SCHEMA_VERSION) {
    const migrations = options.migrations ?? MIGRATIONS;
    let current = raw;
    for (let v = version; v < CURRENT_SCHEMA_VERSION; v += 1) {
      const migrate = migrations.get(v);
      if (!migrate) return failure('unsupported-version', 'schemaVersion', `Design format ${version} is no longer supported.`);
      current = { ...migrate(current), schemaVersion: v + 1 };
    }
    raw = current;
    migratedFrom = version;
  }

  if ((raw as Record<string, unknown>).format !== DESIGN_FORMAT) return failure('not-a-design', 'format', 'This is not an Aaraprint design.');

  const checker = new Checker();
  const document = readDocument(checker, raw as Record<string, unknown>);
  if (checker.errors.length || !document) return { ok: false, errors: checker.errors };
  return { ok: true, document, migratedFrom, warnings: checker.warnings };
}

/** Issues in an in-memory document (e.g. before saving). Empty when valid. */
export function validateDesign(document: DesignDocument): ValidationIssue[] {
  const result = parseDesign(document);
  return result.ok ? [] : result.errors;
}

function failure(code: IssueCode, path: string, message: string): ParseResult {
  return { ok: false, errors: [{ code, path, message }] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

class Checker {
  readonly errors: ValidationIssue[] = [];
  readonly warnings: ValidationIssue[] = [];

  fail(path: string, message: string, code: IssueCode = 'invalid-field'): undefined {
    this.errors.push({ code, path, message });
    return undefined;
  }

  record(path: string, value: unknown): Record<string, unknown> | undefined {
    return isRecord(value) ? value : this.fail(path, 'must be an object');
  }

  array(path: string, value: unknown): unknown[] | undefined {
    return Array.isArray(value) ? value : this.fail(path, 'must be a list');
  }

  string(path: string, value: unknown, { pattern, max = 200, empty = false }: { pattern?: RegExp; max?: number; empty?: boolean } = {}): string | undefined {
    if (typeof value !== 'string') return this.fail(path, 'must be text');
    if (!empty && value.trim() === '') return this.fail(path, 'must not be empty');
    if (/^\s*data:/i.test(value)) return this.fail(path, 'must not contain embedded file data', 'embedded-data');
    if (value.length > max) return this.fail(path, `must be at most ${max} characters`);
    if (pattern && !pattern.test(value)) return this.fail(path, 'has an invalid format');
    return value;
  }

  number(path: string, value: unknown, { min = -Infinity, max = Infinity, integer = false }: { min?: number; max?: number; integer?: boolean } = {}): number | undefined {
    if (typeof value !== 'number' || !Number.isFinite(value)) return this.fail(path, 'must be a number');
    if (integer && !Number.isInteger(value)) return this.fail(path, 'must be a whole number');
    if (value < min || value > max) return this.fail(path, `must be between ${min} and ${max}`);
    return value;
  }

  boolean(path: string, value: unknown): boolean | undefined {
    return typeof value === 'boolean' ? value : this.fail(path, 'must be true or false');
  }

  oneOf<T extends string | number>(path: string, value: unknown, allowed: readonly T[]): T | undefined {
    return allowed.includes(value as T) ? (value as T) : this.fail(path, `must be one of ${allowed.join(', ')}`);
  }

  color(path: string, value: unknown, { nullable = false } = {}): string | null | undefined {
    if (value === null && nullable) return null;
    if (typeof value !== 'string' || !COLOR_PATTERN.test(value)) return this.fail(path, 'must be a colour like #1b1f27');
    return value.toLowerCase();
  }
}

function readDocument(c: Checker, raw: Record<string, unknown>): DesignDocument | undefined {
  const id = c.string('id', raw.id, { pattern: ID_PATTERN });
  const name = c.string('name', raw.name, { max: 120 });

  const product = readProduct(c, raw.product);

  const metaRaw = c.record('meta', raw.meta);
  const meta = metaRaw && {
    createdAt: readTimestamp(c, 'meta.createdAt', metaRaw.createdAt),
    updatedAt: readTimestamp(c, 'meta.updatedAt', metaRaw.updatedAt),
    revision: c.number('meta.revision', metaRaw.revision, { min: 0, integer: true }),
  };

  const assets = readAssets(c, raw.assets);
  // Assets present but invalid are reported on their own; only report references to absent ones.
  const assetKeys = new Set(isRecord(raw.assets) ? Object.keys(raw.assets) : []);

  const surfacesRaw = c.array('surfaces', raw.surfaces);
  const surfaces: SurfaceDesign[] = [];
  if (surfacesRaw) {
    if (surfacesRaw.length === 0) c.fail('surfaces', 'must have at least one surface');
    if (surfacesRaw.length > 24) c.fail('surfaces', 'must have at most 24 surfaces');
    surfacesRaw.forEach((s, i) => {
      const surface = readSurface(c, `surfaces[${i}]`, s);
      if (surface) surfaces.push(surface);
    });
  }

  // Cross-references: unique ids and asset references.
  const surfaceIds = new Set<string>();
  const elementIds = new Set<string>();
  surfaces.forEach((surface, si) => {
    if (surfaceIds.has(surface.id)) c.fail(`surfaces[${si}].id`, `surface "${surface.id}" appears twice`, 'duplicate-id');
    surfaceIds.add(surface.id);
    surface.elements.forEach((element, ei) => {
      const path = `surfaces[${si}].elements[${ei}]`;
      if (elementIds.has(element.id)) c.fail(`${path}.id`, `element "${element.id}" appears twice`, 'duplicate-id');
      elementIds.add(element.id);
      if (element.type === 'image' && element.source.kind === 'asset' && !assetKeys.has(element.source.assetId)) {
        c.fail(`${path}.source.assetId`, `refers to an uploaded file that is missing from the design ("${element.source.assetId}")`, 'missing-asset');
      }
    });
  });

  if (c.errors.length) return undefined;
  return {
    format: DESIGN_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: id!,
    name: name!,
    product: product as DesignDocument['product'],
    surfaces,
    assets: assets!,
    meta: meta as DesignDocument['meta'],
  };
}

const SKU_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const MAX_OPTIONS = 40;
const MAX_STUDIO_CHOICES = 100;

function readProduct(c: Checker, raw: unknown): DesignDocument['product'] | undefined {
  const p = c.record('product', raw);
  if (!p) return undefined;
  const errorsBefore = c.errors.length;
  const slug = c.string('product.slug', p.slug, { pattern: /^[a-z0-9-]{1,120}$/ });
  const productId = c.string('product.productId', p.productId, { pattern: ID_PATTERN });
  const variantId = p.variantId === null ? null : c.string('product.variantId', p.variantId, { pattern: ID_PATTERN });
  const familyId = p.familyId === null ? null : isProductFamilyId(p.familyId) ? p.familyId : c.fail('product.familyId', 'must be a known product family');
  const sku = p.sku === null ? null : c.string('product.sku', p.sku, { pattern: SKU_PATTERN });
  if (sku && variantId === null) c.fail('product.sku', 'needs a variant');
  const configuration = readConfiguration(c, 'product.configuration', p.configuration);
  if (c.errors.length !== errorsBefore) return undefined;
  return { slug: slug!, productId: productId!, familyId: familyId ?? null, variantId: variantId ?? null, sku: sku ?? null, configuration: configuration! };
}

function readConfiguration(c: Checker, path: string, raw: unknown): ProductConfiguration | undefined {
  const r = c.record(path, raw);
  if (!r) return undefined;
  const optionsRaw = c.record(`${path}.options`, r.options);
  const options: Record<string, string> = {};
  if (optionsRaw) {
    const entries = Object.entries(optionsRaw);
    if (entries.length > MAX_OPTIONS) c.fail(`${path}.options`, `must have at most ${MAX_OPTIONS} options`);
    for (const [groupId, valueId] of entries) {
      if (!ID_PATTERN.test(groupId)) c.fail(`${path}.options`, `has an invalid option group id "${groupId.slice(0, 40)}"`);
      const value = c.string(`${path}.options.${groupId}`, valueId, { pattern: ID_PATTERN });
      if (value !== undefined) options[groupId] = value;
    }
  }
  const quantity = c.number(`${path}.quantity`, r.quantity, { min: MIN_ORDER_QUANTITY, max: MAX_ORDER_QUANTITY, integer: true });
  const orientation = r.orientation === null ? null : c.oneOf(`${path}.orientation`, r.orientation, ORIENTATIONS);
  const sameDesignBothSides = r.sameDesignBothSides === null ? null : c.boolean(`${path}.sameDesignBothSides`, r.sameDesignBothSides);
  const studioRaw = c.record(`${path}.studio`, r.studio);
  const studio: Record<string, StudioChoice> = {};
  if (studioRaw) {
    const entries = Object.entries(studioRaw);
    if (entries.length > MAX_STUDIO_CHOICES) c.fail(`${path}.studio`, `must have at most ${MAX_STUDIO_CHOICES} choices`);
    for (const [key, value] of entries) {
      if (!STUDIO_CHOICE_KEY_PATTERN.test(key)) {
        c.fail(`${path}.studio`, `has an invalid option id "${key.slice(0, 60)}"`);
        continue;
      }
      const choice = readStudioChoice(c, `${path}.studio.${key}`, value);
      if (choice) studio[key] = choice;
    }
  }
  if (quantity === undefined || orientation === undefined || sameDesignBothSides === undefined || !optionsRaw || !studioRaw) return undefined;
  return { options, quantity, orientation, studio, sameDesignBothSides };
}

function readStudioChoice(c: Checker, path: string, raw: unknown): StudioChoice | undefined {
  const r = c.record(path, raw);
  if (!r) return undefined;
  const type = c.oneOf(`${path}.type`, r.type, ['choice', 'colour', 'dimensions'] as const);
  if (type === 'choice') {
    const valueId = c.string(`${path}.valueId`, r.valueId, { pattern: STUDIO_VALUE_ID_PATTERN });
    return valueId === undefined ? undefined : { type, valueId };
  }
  if (type === 'colour') {
    const valueId = r.valueId === null ? null : c.string(`${path}.valueId`, r.valueId, { pattern: STUDIO_VALUE_ID_PATTERN });
    const hex = c.color(`${path}.hex`, r.hex);
    return valueId === undefined || !hex ? undefined : { type, valueId, hex };
  }
  if (type === 'dimensions') {
    const widthMm = c.number(`${path}.widthMm`, r.widthMm, DIMENSION_RANGE_MM);
    const heightMm = c.number(`${path}.heightMm`, r.heightMm, DIMENSION_RANGE_MM);
    const presetId = r.presetId === null ? null : c.string(`${path}.presetId`, r.presetId, { pattern: STUDIO_VALUE_ID_PATTERN });
    return widthMm === undefined || heightMm === undefined || presetId === undefined ? undefined : { type, widthMm, heightMm, presetId };
  }
  return undefined;
}

function readTimestamp(c: Checker, path: string, value: unknown): string | undefined {
  const text = c.string(path, value, { max: 40 });
  if (text !== undefined && Number.isNaN(Date.parse(text))) return c.fail(path, 'must be a date and time');
  return text;
}

function readSurface(c: Checker, path: string, raw: unknown): SurfaceDesign | undefined {
  const s = c.record(path, raw);
  if (!s) return undefined;
  const id = c.string(`${path}.id`, s.id, { pattern: SURFACE_ID_PATTERN });
  const label = c.string(`${path}.label`, s.label, { max: 60 });
  const print = readPrint(c, `${path}.print`, s.print);
  const backgroundRaw = c.record(`${path}.background`, s.background);
  const background = backgroundRaw && { color: c.color(`${path}.background.color`, backgroundRaw.color, { nullable: true }) };
  const elementsRaw = c.array(`${path}.elements`, s.elements);
  const elements: DesignElement[] = [];
  if (elementsRaw) {
    if (elementsRaw.length > 500) c.fail(`${path}.elements`, 'must have at most 500 elements');
    elementsRaw.forEach((e, i) => {
      const element = readElement(c, `${path}.elements[${i}]`, e, print);
      if (element) elements.push(element);
    });
  }
  // v6: the cutline around the artwork. Its element may since have been removed or resized; the
  // Studio reports that (the cutline then needs redoing) instead of the design failing to open.
  let cutline: SurfaceCutline | undefined;
  if (s.cutline !== undefined) {
    cutline = readSurfaceCutline(c, `${path}.cutline`, s.cutline);
    if (!cutline) return undefined;
  }
  if (id === undefined || label === undefined || !print || !background || background.color === undefined) return undefined;
  return cutline ? { id, label, print, background: { color: background.color }, elements, cutline } : { id, label, print, background: { color: background.color }, elements };
}

const CUTLINE_ORIGINS: readonly Cutline['origin'][] = ['detected', 'edited'];
const MAX_REVISION = 1_000_000_000;

function readSurfaceCutline(c: Checker, path: string, raw: unknown): SurfaceCutline | undefined {
  const r = c.record(path, raw);
  if (!r) return undefined;
  const elementId = c.string(`${path}.elementId`, r.elementId, { pattern: ID_PATTERN });
  const assetId = c.string(`${path}.assetId`, r.assetId, { pattern: ID_PATTERN });
  const elementWidthPx = c.number(`${path}.elementWidthPx`, r.elementWidthPx, { min: 0.01, max: MAX_COORDINATE });
  const elementHeightPx = c.number(`${path}.elementHeightPx`, r.elementHeightPx, { min: 0.01, max: MAX_COORDINATE });
  const artworkWidthPx = c.number(`${path}.artworkWidthPx`, r.artworkWidthPx, { min: 1, max: 8192, integer: true });
  const artworkHeightPx = c.number(`${path}.artworkHeightPx`, r.artworkHeightPx, { min: 1, max: 8192, integer: true });
  const ink = readInkRule(c, `${path}.ink`, r.ink);
  const cutline = readCutline(c, `${path}.cutline`, r.cutline);
  if ([elementId, assetId, elementWidthPx, elementHeightPx, artworkWidthPx, artworkHeightPx].some((v) => v === undefined) || !ink || !cutline) return undefined;
  return { elementId: elementId!, assetId: assetId!, elementWidthPx: elementWidthPx!, elementHeightPx: elementHeightPx!, artworkWidthPx: artworkWidthPx!, artworkHeightPx: artworkHeightPx!, ink, cutline };
}

function readInkRule(c: Checker, path: string, raw: unknown): InkRule | undefined {
  const r = c.record(path, raw);
  if (!r) return undefined;
  const kind = c.oneOf(`${path}.kind`, r.kind, ['alpha', 'background'] as const);
  if (kind === 'alpha') {
    const threshold = c.number(`${path}.threshold`, r.threshold, { min: 1, max: 255, integer: true });
    return threshold === undefined ? undefined : { kind, threshold };
  }
  if (kind !== 'background') return undefined;
  const list = c.array(`${path}.colour`, r.colour);
  if (!list) return undefined;
  if (list.length !== 3) return c.fail(`${path}.colour`, 'must be [red, green, blue]');
  const colour = list.map((v, i) => c.number(`${path}.colour[${i}]`, v, { min: 0, max: 255, integer: true }));
  const tolerance = c.number(`${path}.tolerance`, r.tolerance, { min: 0, max: 255, integer: true });
  if (colour.some((v) => v === undefined) || tolerance === undefined) return undefined;
  return { kind, colour: [colour[0]!, colour[1]!, colour[2]!], tolerance };
}

/** A cutline ring in artwork px: it may run outside the image by the cut offset. */
function readCutRing(c: Checker, path: string, raw: unknown): CutPoint[] | undefined {
  const list = c.array(path, raw);
  if (!list) return undefined;
  if (list.length < 3 || list.length > MAX_CUTLINE_POINTS) return c.fail(path, `must have 3 to ${MAX_CUTLINE_POINTS} points`);
  const points: CutPoint[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const pair = c.array(`${path}[${i}]`, list[i]);
    if (!pair) return undefined;
    if (pair.length !== 2) return c.fail(`${path}[${i}]`, 'must be [x, y]');
    const x = c.number(`${path}[${i}][0]`, pair[0], { min: -100_000, max: 100_000 });
    const y = c.number(`${path}[${i}][1]`, pair[1], { min: -100_000, max: 100_000 });
    if (x === undefined || y === undefined) return undefined;
    points.push([x, y]);
  }
  return points;
}

const OPTIONAL_SETTINGS = ['simplifyMm', 'analysisMaxPx', 'minPieceAreaMm2', 'minBridgeMm', 'minInnerRadiusMm'] as const;

function readCutlineSettings(c: Checker, path: string, raw: unknown): CutlineSettings | undefined {
  const r = c.record(path, raw);
  if (!r) return undefined;
  const offsetMm = c.number(`${path}.offsetMm`, r.offsetMm, { min: 0, max: 100 });
  const safeMarginMm = c.number(`${path}.safeMarginMm`, r.safeMarginMm, { min: 0, max: 100 });
  if (offsetMm === undefined || safeMarginMm === undefined) return undefined;
  const settings: Record<string, number> = { offsetMm, safeMarginMm };
  for (const key of OPTIONAL_SETTINGS) {
    if (r[key] === undefined) continue;
    const value = c.number(`${path}.${key}`, r[key], { min: 0, max: 10_000 });
    if (value === undefined) return undefined;
    settings[key] = value;
  }
  const problem = settingsProblem(settings as unknown as CutlineSettings);
  return problem ? c.fail(path, problem) : (settings as unknown as CutlineSettings);
}

function readCutline(c: Checker, path: string, raw: unknown): Cutline | undefined {
  const r = c.record(path, raw);
  if (!r) return undefined;
  if (r.format !== 'aaraprint.cutline') return c.fail(`${path}.format`, 'must be "aaraprint.cutline"');
  if (r.version !== 1) return c.fail(`${path}.version`, 'must be 1');
  const points = readCutRing(c, `${path}.points`, r.points);
  const origin = c.oneOf(`${path}.origin`, r.origin, CUTLINE_ORIGINS);
  const revision = c.number(`${path}.revision`, r.revision, { min: 1, max: MAX_REVISION, integer: true });
  const detectedRaw = c.record(`${path}.detected`, r.detected);
  const detectedPoints = detectedRaw && readCutRing(c, `${path}.detected.points`, detectedRaw.points);
  const settings = detectedRaw && readCutlineSettings(c, `${path}.detected.settings`, detectedRaw.settings);
  let confirmedRevision: number | null | undefined = null;
  if (r.confirmedRevision !== null) confirmedRevision = c.number(`${path}.confirmedRevision`, r.confirmedRevision, { min: 1, max: revision ?? MAX_REVISION, integer: true });
  if (!points || !origin || revision === undefined || !detectedPoints || !settings || confirmedRevision === undefined) return undefined;
  return { format: 'aaraprint.cutline', version: 1, points, origin, revision, detected: { points: detectedPoints, settings }, confirmedRevision };
}

function readPrint(c: Checker, path: string, raw: unknown): SurfacePrint | undefined {
  const p = c.record(path, raw);
  if (!p) return undefined;
  const widthPx = c.number(`${path}.widthPx`, p.widthPx, { min: 1, max: 100_000, integer: true });
  const heightPx = c.number(`${path}.heightPx`, p.heightPx, { min: 1, max: 100_000, integer: true });
  // Only range-check bleed, safe zone and radius once the size itself is valid.
  const half = widthPx && heightPx ? Math.floor(Math.min(widthPx, heightPx) / 2) : Infinity;
  const dpi = c.number(`${path}.dpi`, p.dpi, { min: 50, max: 1200, integer: true });
  const bleedPx = c.number(`${path}.bleedPx`, p.bleedPx, { min: 0, max: half, integer: true });
  const safeZonePx = c.number(`${path}.safeZonePx`, p.safeZonePx, { min: 0, max: Math.max(half - 1, 0), integer: true });
  const trimRaw = c.record(`${path}.trim`, p.trim);
  const shape = trimRaw && c.oneOf(`${path}.trim.shape`, trimRaw.shape, TRIM_SHAPES);
  const cornerRadiusPx = trimRaw && c.number(`${path}.trim.cornerRadiusPx`, trimRaw.cornerRadiusPx, { min: 0, max: half });
  // v5: a die-cut path carries its outline; no other shape does.
  let outline: TrimOutline | undefined;
  if (trimRaw && shape === 'path') {
    outline = readOutline(c, `${path}.trim.outline`, trimRaw.outline);
    if (!outline) return undefined;
  } else if (trimRaw && trimRaw.outline !== undefined) {
    return c.fail(`${path}.trim.outline`, 'is only allowed on a path trim');
  }
  if ([widthPx, heightPx, dpi, bleedPx, safeZonePx, shape, cornerRadiusPx].some((v) => v === undefined)) return undefined;
  const trim = outline ? { shape: shape!, cornerRadiusPx: cornerRadiusPx!, outline } : { shape: shape!, cornerRadiusPx: cornerRadiusPx! };
  return { widthPx: widthPx!, heightPx: heightPx!, dpi: dpi!, bleedPx: bleedPx!, safeZonePx: safeZonePx!, trim };
}

function readRing(c: Checker, path: string, raw: unknown): OutlinePoint[] | undefined {
  const list = c.array(path, raw);
  if (!list) return undefined;
  if (list.length < 3 || list.length > MAX_OUTLINE_POINTS) return c.fail(path, `must have 3 to ${MAX_OUTLINE_POINTS} points`);
  const points: OutlinePoint[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const pair = c.array(`${path}[${i}]`, list[i]);
    if (!pair) return undefined;
    if (pair.length !== 2) return c.fail(`${path}[${i}]`, 'must be [x, y]');
    const x = c.number(`${path}[${i}][0]`, pair[0], { min: 0, max: 1 });
    const y = c.number(`${path}[${i}][1]`, pair[1], { min: 0, max: 1 });
    if (x === undefined || y === undefined) return undefined;
    points.push([x, y]);
  }
  return points;
}

function readOutline(c: Checker, path: string, raw: unknown): TrimOutline | undefined {
  const o = c.record(path, raw);
  if (!o) return undefined;
  const id = c.string(`${path}.id`, o.id, { pattern: OUTLINE_ID_PATTERN, max: 60 });
  const points = readRing(c, `${path}.points`, o.points);
  if (id === undefined || !points) return undefined;
  if (o.holes === undefined) return { id, points };
  const list = c.array(`${path}.holes`, o.holes);
  if (!list) return undefined;
  if (list.length > 20) return c.fail(`${path}.holes`, 'must have at most 20 holes');
  const holes: OutlinePoint[][] = [];
  for (let i = 0; i < list.length; i += 1) {
    const ring = readRing(c, `${path}.holes[${i}]`, list[i]);
    if (!ring) return undefined;
    holes.push(ring);
  }
  return { id, points, holes };
}

function readElement(c: Checker, path: string, raw: unknown, print: SurfacePrint | undefined): DesignElement | undefined {
  const e = c.record(path, raw);
  if (!e) return undefined;
  const errorsBefore = c.errors.length;
  const coordinate = { min: -MAX_COORDINATE, max: MAX_COORDINATE };
  const size = { min: Number.MIN_VALUE, max: MAX_COORDINATE };
  const base = {
    id: c.string(`${path}.id`, e.id, { pattern: ID_PATTERN }),
    name: e.name === null ? null : c.string(`${path}.name`, e.name, { max: 80 }),
    x: c.number(`${path}.x`, e.x, coordinate),
    y: c.number(`${path}.y`, e.y, coordinate),
    width: c.number(`${path}.width`, e.width, size),
    height: c.number(`${path}.height`, e.height, size),
    rotation: c.number(`${path}.rotation`, e.rotation, { min: -360, max: 360 }),
    opacity: c.number(`${path}.opacity`, e.opacity, { min: 0, max: 1 }),
    locked: c.boolean(`${path}.locked`, e.locked),
    hidden: c.boolean(`${path}.hidden`, e.hidden),
  };
  // v4: absent = normal print; never stored as null.
  const finish = e.finish === undefined ? undefined : readFinish(c, `${path}.finish`, e.finish);
  const type = c.oneOf(`${path}.type`, e.type, ['text', 'shape', 'image'] as const);
  let element: DesignElement | undefined;
  if (type === 'text') {
    const maxFont = print ? print.heightPx * 4 : MAX_COORDINATE;
    element = {
      ...(base as Omit<DesignElement, 'type'>),
      type,
      text: c.string(`${path}.text`, e.text, { max: MAX_TEXT_LENGTH, empty: true }) ?? '',
      fontFamily: c.string(`${path}.fontFamily`, e.fontFamily, { max: 60, pattern: /^[A-Za-z0-9 ]+$/ }) ?? '',
      fontSize: c.number(`${path}.fontSize`, e.fontSize, { min: 1, max: maxFont }) ?? 0,
      fontWeight: c.oneOf(`${path}.fontWeight`, e.fontWeight, FONT_WEIGHTS) ?? 400,
      italic: c.boolean(`${path}.italic`, e.italic) ?? false,
      underline: c.boolean(`${path}.underline`, e.underline) ?? false,
      color: c.color(`${path}.color`, e.color) ?? '',
      align: c.oneOf(`${path}.align`, e.align, TEXT_ALIGNS) ?? 'left',
      lineHeight: c.number(`${path}.lineHeight`, e.lineHeight, { min: 0.5, max: 3 }) ?? 1,
      letterSpacing: c.number(`${path}.letterSpacing`, e.letterSpacing, { min: -0.5, max: 2 }) ?? 0,
      placeholder: c.boolean(`${path}.placeholder`, e.placeholder) ?? false,
    };
  } else if (type === 'shape') {
    element = {
      ...(base as Omit<DesignElement, 'type'>),
      type,
      shape: c.oneOf(`${path}.shape`, e.shape, SHAPE_KINDS) ?? 'rect',
      fill: c.color(`${path}.fill`, e.fill, { nullable: true }) ?? null,
      stroke: c.color(`${path}.stroke`, e.stroke, { nullable: true }) ?? null,
      strokeWidth: c.number(`${path}.strokeWidth`, e.strokeWidth, { min: 0, max: MAX_COORDINATE }) ?? 0,
      cornerRadius: c.number(`${path}.cornerRadius`, e.cornerRadius, { min: 0, max: MAX_COORDINATE }) ?? 0,
      points: c.number(`${path}.points`, e.points, { min: 3, max: 24, integer: true }) ?? 5,
      // Added in M9; documents made before then don't have them (same schema version).
      innerRadius: e.innerRadius === undefined ? 0.5 : (c.number(`${path}.innerRadius`, e.innerRadius, { min: 0.1, max: 0.95 }) ?? 0.5),
      lineCap: e.lineCap === undefined ? 'round' : (c.oneOf(`${path}.lineCap`, e.lineCap, LINE_CAPS) ?? 'round'),
      dash: e.dash === undefined ? 'solid' : (c.oneOf(`${path}.dash`, e.dash, LINE_DASHES) ?? 'solid'),
    };
  } else if (type === 'image') {
    const source = readImageSource(c, `${path}.source`, e.source);
    if (source) element = { ...(base as Omit<DesignElement, 'type'>), type, source };
  }
  if (element && finish) element.finish = finish;
  return c.errors.length === errorsBefore ? element : undefined;
}

function readFinish(c: Checker, path: string, raw: unknown): ElementFinish | undefined {
  const f = c.record(path, raw);
  if (!f) return undefined;
  const extra = Object.keys(f).filter((key) => key !== 'kind');
  if (extra.length > 0) return c.fail(path, `has an unknown field "${extra[0]}"`);
  const kind = c.oneOf(`${path}.kind`, f.kind, ELEMENT_FINISH_KINDS);
  return kind === undefined ? undefined : { kind };
}

function readImageSource(c: Checker, path: string, raw: unknown): ImageSource | undefined {
  const s = c.record(path, raw);
  if (!s) return undefined;
  const kind = c.oneOf(`${path}.kind`, s.kind, ['asset', 'graphic'] as const);
  if (kind === 'asset') {
    const assetId = c.string(`${path}.assetId`, s.assetId, { pattern: ID_PATTERN });
    return assetId === undefined ? undefined : { kind, assetId };
  }
  if (kind === 'graphic') {
    const graphicId = c.string(`${path}.graphicId`, s.graphicId, { pattern: /^[a-z0-9-]{1,60}$/ });
    return graphicId === undefined ? undefined : { kind, graphicId };
  }
  return undefined;
}

function readAssets(c: Checker, raw: unknown): Record<string, DesignAsset> | undefined {
  const record = c.record('assets', raw);
  if (!record) return undefined;
  const assets: Record<string, DesignAsset> = {};
  for (const [key, value] of Object.entries(record)) {
    const path = `assets.${key}`;
    const a = c.record(path, value);
    if (!a) continue;
    const id = c.string(`${path}.id`, a.id, { pattern: ID_PATTERN });
    if (id !== undefined && id !== key) c.fail(`${path}.id`, 'must match its key');
    const kind = c.oneOf(`${path}.kind`, a.kind, ['upload'] as const);
    const name = c.string(`${path}.name`, a.name, { max: 255 });
    const mime = c.oneOf(`${path}.mime`, a.mime, UPLOAD_MIME_TYPES);
    const bytes = c.number(`${path}.bytes`, a.bytes, { min: 1, max: 20 * 1024 * 1024, integer: true });
    const naturalWidth = c.number(`${path}.naturalWidth`, a.naturalWidth, { min: 1, max: 100_000, integer: true });
    const naturalHeight = c.number(`${path}.naturalHeight`, a.naturalHeight, { min: 1, max: 100_000, integer: true });
    const storage = readStorage(c, `${path}.storage`, a.storage);
    // Any extra field holding file data (e.g. a data: URL or a long base64 string) is refused, not dropped.
    for (const [field, fieldValue] of Object.entries(a)) {
      if (typeof fieldValue === 'string' && (/^\s*data:/i.test(fieldValue) || (fieldValue.length > 1024 && /^[A-Za-z0-9+/=\s]+$/.test(fieldValue)))) {
        c.fail(`${path}.${field}`, 'must not contain embedded file data', 'embedded-data');
      }
    }
    if ([id, kind, name, mime, bytes, naturalWidth, naturalHeight, storage].some((v) => v === undefined)) continue;
    assets[key] = { id: id!, kind: kind!, name: name!, mime: mime!, bytes: bytes!, naturalWidth: naturalWidth!, naturalHeight: naturalHeight!, storage: storage! };
  }
  return assets;
}

function readStorage(c: Checker, path: string, raw: unknown): AssetStorage | undefined {
  const s = c.record(path, raw);
  if (!s) return undefined;
  const kind = c.oneOf(`${path}.kind`, s.kind, ['local', 'remote'] as const);
  if (kind === 'local') {
    const blobId = c.string(`${path}.blobId`, s.blobId, { pattern: ID_PATTERN });
    return blobId === undefined ? undefined : { kind, blobId };
  }
  if (kind === 'remote') {
    // A storage path inside our bucket, never a URL with inline data.
    const path_ = c.string(`${path}.path`, s.path, { max: 500, pattern: /^[A-Za-z0-9][A-Za-z0-9/_.-]*$/ });
    return path_ === undefined ? undefined : { kind, path: path_ };
  }
  return undefined;
}
