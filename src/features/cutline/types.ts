/**
 * Artwork cutline engine (M2, CALENDARS_AWARDS_ORDER_ARTWORK_PLAN.md §4): the types it works in.
 *
 * Everything is in **artwork pixels**: x to the right, y down, (0, 0) at the artwork image's
 * top-left corner. A cutline may extend past the image (it sits outside the artwork by the cut
 * offset), so its points can be negative or larger than the image.
 *
 * The engine never changes the artwork. It reads the artwork into its own ink mask, and a cutline
 * is a separate value that holds only geometry: no pixels, no colours, no link to how it is printed.
 */

/** Pixels as ImageData has them: RGBA, 8 bits per channel, rows top to bottom. */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray | Uint8Array;
}

/**
 * Which pixels count as artwork ("ink").
 * - `alpha`: pixels whose alpha is at least `threshold` (1–255). For PNG or WebP artwork with a
 *   transparent background.
 * - `background`: pixels that differ from a background colour the customer picked by more than
 *   `tolerance` (0–255, per channel), for artwork without transparency. Never chosen
 *   automatically: a white background can't be told apart from white in the artwork.
 */
export type InkRule =
  | { readonly kind: 'alpha'; readonly threshold: number }
  | { readonly kind: 'background'; readonly colour: readonly [number, number, number]; readonly tolerance: number };

/** One bit per artwork pixel: 1 = ink. A copy made by the engine; the artwork is left as it was. */
export interface ArtworkMask {
  readonly width: number;
  readonly height: number;
  readonly ink: Uint8Array;
  /** Artwork pixels per millimetre at the size the artwork will be printed. */
  readonly pxPerMm: number;
  /** False when every pixel is ink (an opaque image with the alpha rule). */
  readonly hasTransparency: boolean;
}

/**
 * How the cutline is made and checked. Distances are in millimetres at print size.
 *
 * `offsetMm` and `safeMarginMm` are product decisions and have no defaults here. `minBridgeMm` and
 * `minInnerRadiusMm` are the cutter's limits: only the supplier can give them (decision D4/D8).
 * When they are missing, those two checks are reported as pending, not passed.
 */
export interface CutlineSettings {
  /** How far outside the artwork the cut runs (≥ 0). */
  readonly offsetMm: number;
  /** The least distance the artwork must keep from the cutline (≥ 0). */
  readonly safeMarginMm: number;
  /** Simplification tolerance; default 0.1 mm. */
  readonly simplifyMm?: number;
  /** Longest side of the analysis grid; default 2048. Larger artwork is analysed at a reduced scale. */
  readonly analysisMaxPx?: number;
  /** Separate ink pieces smaller than this are ignored as specks, and reported; default 1 mm². */
  readonly minPieceAreaMm2?: number;
  /** Supplier limit: the narrowest part of the cut shape that can be made. */
  readonly minBridgeMm?: number;
  /** Supplier limit: the tightest inside corner the cutter can follow. */
  readonly minInnerRadiusMm?: number;
}

/** A cutline vertex in artwork pixels. */
export type CutPoint = readonly [number, number];

export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type CutlineIssueCode =
  | 'invalid-image'
  | 'invalid-settings'
  | 'empty'
  | 'no-transparency'
  | 'touches-edge'
  | 'specks-ignored'
  | 'disconnected'
  | 'offset-below-safe-margin'
  | 'too-complex'
  | 'invalid-cutline'
  | 'self-intersecting'
  | 'artwork-outside-cutline'
  | 'inside-safe-margin'
  | 'narrow-neck'
  | 'tight-inner-corner'
  | 'supplier-limits-pending';

/**
 * - `error`: no usable cutline (detection), or the cutline can't be confirmed (checks).
 * - `warning`: the cutline can be used, but the customer must look at it first.
 * - `info`: something the customer or the team should know; nothing is wrong.
 */
export type CutlineSeverity = 'error' | 'warning' | 'info';

export interface CutlineIssue {
  readonly code: CutlineIssueCode;
  readonly severity: CutlineSeverity;
  readonly message: string;
  /** Where it is, in artwork pixels, when it has a place. */
  readonly at?: PixelRect;
  readonly areaMm2?: number;
}

/** A detected silhouette, before anyone has looked at it. */
export interface CutlineDetection {
  readonly points: readonly CutPoint[];
  readonly settings: CutlineSettings;
  /** Artwork pixels per analysis-grid pixel (1 = full resolution). */
  readonly analysisScale: number;
  readonly issues: readonly CutlineIssue[];
}

export type DetectionResult = { readonly ok: true; readonly detection: CutlineDetection } | { readonly ok: false; readonly issues: readonly CutlineIssue[] };

/**
 * An editable cutline: the geometry the cut follows, kept apart from the print artwork.
 *
 * `detected` keeps what detection suggested so the customer can go back to it. `revision` goes up
 * on every change; `confirmedRevision` records which revision the customer confirmed, so any edit
 * after confirming needs a new confirmation.
 */
export interface Cutline {
  readonly format: 'aaraprint.cutline';
  readonly version: 1;
  readonly points: readonly CutPoint[];
  readonly origin: 'detected' | 'edited';
  readonly revision: number;
  readonly detected: { readonly points: readonly CutPoint[]; readonly settings: CutlineSettings };
  readonly confirmedRevision: number | null;
}

export interface CutlineReport {
  /** True when nothing blocks confirming the cutline. */
  readonly ok: boolean;
  readonly issues: readonly CutlineIssue[];
  /** The least distance from any artwork to the cutline, in mm; negative when artwork crosses it. */
  readonly clearanceMm: number;
  /** Artwork area outside the cutline (it would be cut off), in mm². */
  readonly artworkOutsideMm2: number;
}
