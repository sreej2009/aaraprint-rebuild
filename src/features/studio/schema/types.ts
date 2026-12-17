/**
 * Design document (schema version 3) — the only thing the Studio saves.
 *
 * - Application data, not Konva stage JSON: the canvas is rendered *from* this document.
 * - Every surface carries its own explicit print geometry (trim size, DPI, bleed, safe zone,
 *   trim shape), so products whose options change the physical size, and multi-surface products
 *   (envelope flap, folder pockets, notebook covers), fit without schema changes.
 * - Coordinates are print pixels at the surface's DPI, with the origin at the trim's top-left
 *   corner (decision D1). The bleed area has negative coordinates.
 * - Uploaded images are referenced by asset id; the bytes live in a blob store (IndexedDB now,
 *   cloud storage in Phase 6). Documents never embed base64 image data.
 * - Version 1 is the original site's format (imported in Phase 6). Version 2 is the first
 *   version of this app's format. Version 3 (Phase 4 M1) adds the product configuration —
 *   what will be ordered — kept apart from the artwork (`surfaces`, `assets`). Version 4 (BC-3)
 *   adds an optional print finish (foil, spot UV) on any element; the artwork stays editable.
 *   Version 5 (Phase 1 flat products) adds die-cut outlines: a trim may be a `path` (a leaf, a
 *   ticket, a tag…) stored with the surface, so the design always carries the shape it is cut to.
 *   Version 6 (M3 Studio cutline) adds an optional cutline per surface for products cut to the
 *   artwork's own silhouette. It is geometry only, kept apart from the print artwork.
 */
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { ProductFamilyId } from '@/features/product-workflow/types';
import type { Cutline, InkRule } from '@/features/cutline/types';

export const DESIGN_FORMAT = 'aaraprint.design';
export const CURRENT_SCHEMA_VERSION = 6;

/** Lower-case slug, e.g. "front", "back", "flap", "cover-front". */
export type SurfaceId = string;

export type TrimShapeName = 'rectangle' | 'rounded-rectangle' | 'ellipse' | 'path';

/** A point in a trim box's own 0–1 coordinates: x to the right, y down (the canvas's directions). */
export type OutlinePoint = readonly [number, number];

/**
 * A die-cut outline (schema v5): a closed polygon in the trim box's own 0–1 coordinates, so it
 * scales with the trim (and, like an ellipse, with the bleed and safe boxes). `holes` are cut out
 * of it (a tag's string hole). `id` names where it came from (`tag`, `leaf-single`…).
 */
export interface TrimOutline {
  id: string;
  points: readonly OutlinePoint[];
  holes?: readonly (readonly OutlinePoint[])[];
}

export interface SurfaceTrim {
  shape: TrimShapeName;
  cornerRadiusPx: number;
  /** Only (and always) for `shape: 'path'`. */
  outline?: TrimOutline;
}

export interface SurfacePrint {
  /** Finished (trim) size in print px. */
  widthPx: number;
  heightPx: number;
  dpi: number;
  /** Added outside the trim on every side. */
  bleedPx: number;
  /** Inset from the trim edge that important content should stay inside. */
  safeZonePx: number;
  trim: SurfaceTrim;
}

export interface SurfaceBackground {
  /** `#rrggbb`, or null for the unprinted material (paper white, garment colour…). */
  color: string | null;
}

export interface SurfaceDesign {
  id: SurfaceId;
  label: string;
  print: SurfacePrint;
  background: SurfaceBackground;
  /** Bottom to top: the last element is drawn on top. */
  elements: DesignElement[];
  /** Schema v6: the cut around the artwork, on products cut to the artwork's silhouette. Absent elsewhere. */
  cutline?: SurfaceCutline;
}

/**
 * The cutline of a product cut to its artwork's own silhouette (schema v6, M3). It belongs to one
 * uploaded image on the side (the complete artwork) and is drawn with that image's transform, so
 * it moves and turns with it. Its points are in the artwork's analysis pixels: the image as drawn,
 * scaled so its longer side is at most 2048 px. It is geometry only: never part of the print
 * artwork, and never a production file format (decision D8).
 *
 * The offset is in millimetres at print size, so a cutline only fits the artwork at the size it
 * was made for (`elementWidthPx` × `elementHeightPx`); a resized artwork needs a new one.
 */
export interface SurfaceCutline {
  /** The image element the cut follows. */
  elementId: string;
  /** The uploaded file that image showed when the cutline was made. */
  assetId: string;
  /** The image's printed size (print px) when the cutline was made. */
  elementWidthPx: number;
  elementHeightPx: number;
  /** Size of the analysis image the points are in. */
  artworkWidthPx: number;
  artworkHeightPx: number;
  /** How the artwork was told apart from its background (chosen by the customer, never guessed). */
  ink: InkRule;
  /** The editable cutline (M2): points, revision, what detection suggested, and what was confirmed. */
  cutline: Cutline;
}

/** Print finishes an element can carry besides ink (BC-3). */
export const ELEMENT_FINISH_KINDS = ['foil', 'spot-uv'] as const;
export type ElementFinishKind = (typeof ELEMENT_FINISH_KINDS)[number];

/**
 * How an element is printed besides ink (schema v4). Never a colour: a foil's colour is the
 * order's Foil Colour option. Kept when the product, option or side doesn't offer it — then the
 * element prints in normal ink — so changing an option back brings it back.
 */
export interface ElementFinish {
  kind: ElementFinishKind;
}

interface BaseElement {
  id: string;
  /** Layer name chosen by the customer; null = derived from the content. */
  name: string | null;
  /** Unrotated box in print px. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees clockwise around the box centre. */
  rotation: number;
  /** 0–1. */
  opacity: number;
  locked: boolean;
  /** Really hidden: not drawn and not printed (the original used opacity 0). */
  hidden: boolean;
  /** Print finish (v4). Absent = normal print, so a design without finishes stores exactly as v3. */
  finish?: ElementFinish;
}

export const FONT_WEIGHTS = [400, 500, 600, 700, 800] as const;
export type FontWeight = (typeof FONT_WEIGHTS)[number];
export const TEXT_ALIGNS = ['left', 'center', 'right', 'justify'] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  fontFamily: string;
  /** Print px; shown to customers in pt. */
  fontSize: number;
  fontWeight: FontWeight;
  italic: boolean;
  underline: boolean;
  color: string;
  align: TextAlign;
  /** Multiple of the font size. */
  lineHeight: number;
  /** Multiple of the font size (em), so it scales with the text. */
  letterSpacing: number;
  /** Sample text from a template that must be replaced before ordering (Phase 4 preflight). */
  placeholder: boolean;
}

export const SHAPE_KINDS = ['rect', 'circle', 'ellipse', 'line', 'triangle', 'star', 'polygon', 'arrow'] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

export const LINE_CAPS = ['butt', 'round', 'square'] as const;
export type LineCap = (typeof LINE_CAPS)[number];
export const LINE_DASHES = ['solid', 'dashed', 'dotted'] as const;
export type LineDash = (typeof LINE_DASHES)[number];

/**
 * A shape drawn in its box. Closed shapes keep their border inside the box. A circle always keeps
 * width = height (an ellipse is its own kind). A line runs along its box's middle, from the left
 * edge to the right edge (rotation turns it): its length is the width and its height is its
 * thickness, which is `strokeWidth`.
 */
export interface ShapeElement extends BaseElement {
  type: 'shape';
  shape: ShapeKind;
  /** `#rrggbb`, or null for no fill. Lines have none. */
  fill: string | null;
  /** `#rrggbb`, or null for no border. */
  stroke: string | null;
  /** Print px; 0 = no border. A line's thickness. */
  strokeWidth: number;
  /** Print px; rectangles only. */
  cornerRadius: number;
  /** Stars: number of points. Polygons: number of sides. */
  points: number;
  /** Stars: inner radius as a fraction of the outer one (0.1–0.95). */
  innerRadius: number;
  /** Lines and arrows: how the ends look. */
  lineCap: LineCap;
  /** Lines: solid, dashed or dotted. */
  dash: LineDash;
}

export type ImageSource = { kind: 'asset'; assetId: string } | { kind: 'graphic'; graphicId: string };

export interface ImageElement extends BaseElement {
  type: 'image';
  source: ImageSource;
}

export type DesignElement = TextElement | ShapeElement | ImageElement;
export type ElementType = DesignElement['type'];

/** Where an uploaded file's bytes live. Never the bytes themselves. */
export type AssetStorage = { kind: 'local'; blobId: string } | { kind: 'remote'; path: string };

export const UPLOAD_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'] as const;
export type UploadMimeType = (typeof UPLOAD_MIME_TYPES)[number];

export interface DesignAsset {
  id: string;
  kind: 'upload';
  /** Original file name, for layer names and "Recent uploads". */
  name: string;
  mime: UploadMimeType;
  bytes: number;
  naturalWidth: number;
  naturalHeight: number;
  storage: AssetStorage;
}

/**
 * The product a design is for and how it is configured (v3). Artwork lives in `surfaces` and
 * `assets`; this is what will be ordered.
 */
export interface DesignProductRef {
  slug: string;
  productId: string;
  /** Product family (product-workflow registry); null when the registry doesn't know the product. */
  familyId: ProductFamilyId | null;
  /** The catalogue variant the configuration resolves to; null = not resolved (never guessed). */
  variantId: string | null;
  /** That variant's SKU, recorded with it; null when `variantId` is null or not yet looked up. */
  sku: string | null;
  configuration: ProductConfiguration;
}

export interface DesignMeta {
  /** ISO 8601. Set when the document is created and saved, never by editing commands. */
  createdAt: string;
  updatedAt: string;
  /** Incremented on every save; used for conflict detection. */
  revision: number;
}

export interface DesignDocument {
  format: typeof DESIGN_FORMAT;
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  id: string;
  name: string;
  product: DesignProductRef;
  /** In display order (front first). */
  surfaces: SurfaceDesign[];
  /** Uploaded files referenced by image elements, keyed by asset id. */
  assets: Record<string, DesignAsset>;
  meta: DesignMeta;
}

/** Fields an element update may change (identity and type are fixed). */
export type ElementPatch<T extends DesignElement = DesignElement> = Partial<Omit<T, 'id' | 'type'>>;
