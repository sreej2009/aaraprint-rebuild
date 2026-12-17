import { createCutline, type Cutline, type CutlineDetection, type CutlineIssue, type CutlineSettings, type CutPoint, type InkRule } from '@/features/cutline';
import type { StudioCutlineSpec } from '../profile/types';
import type { DesignAsset, DesignDocument, ImageElement, SurfaceCutline, SurfaceDesign } from '../schema/types';

/**
 * The Studio's cutline layer (M3) on top of the M2 engine: which artwork a side's cutline follows,
 * how its points map onto the design, and whether it still fits that artwork. Pure functions; the
 * React parts live beside this file.
 *
 * Nothing here decides a supplier value. The offset and safe margin come from the product profile
 * (PROVISIONAL until the supplier confirms them, D4), the cutter limits are absent until then, and
 * no production file format is written (D8).
 */

/** Longest side of the analysis image: the M2 engine's own default grid, so nothing is lost. */
export const ANALYSIS_MAX_PX = 2048;
/**
 * Alpha at or above which a pixel counts as artwork (of 255). Low, so thin lines that soften when
 * the artwork is scaled down for analysis still count; fainter than this barely prints.
 */
export const ALPHA_THRESHOLD = 32;
/** Default per-channel difference from the chosen background colour that still counts as background. */
export const DEFAULT_BACKGROUND_TOLERANCE = 32;
/** Customer range for the cut offset, in mm. */
export const OFFSET_RANGE_MM = { min: 0.5, max: 20 } as const;

export const MM_PER_INCH = 25.4;

/** An image element showing an uploaded file: the only artwork a cutline can follow. */
export type UploadImage = ImageElement & { source: { kind: 'asset'; assetId: string } };

export function isUploadImage(element: SurfaceDesign['elements'][number]): element is UploadImage {
  return element.type === 'image' && element.source.kind === 'asset';
}

/** The side a product is cut around, if the product is cut to its artwork and the side exists. */
export function cutlineSide(document: Pick<DesignDocument, 'surfaces'>, spec: StudioCutlineSpec | undefined): SurfaceDesign | null {
  if (!spec) return null;
  return document.surfaces.find((s) => s.id === spec.sideId) ?? null;
}

/**
 * The analysis image for an artwork as drawn: the element's own proportions (the canvas stretches
 * an image to its box), at the file's resolution but at most `ANALYSIS_MAX_PX` on the longer side.
 */
export function analysisSize(element: Pick<ImageElement, 'width' | 'height'>, asset: Pick<DesignAsset, 'naturalWidth' | 'naturalHeight'>): { width: number; height: number } {
  const longest = Math.max(1, Math.min(ANALYSIS_MAX_PX, Math.max(asset.naturalWidth, asset.naturalHeight)));
  const scale = longest / Math.max(element.width, element.height);
  return { width: Math.max(1, Math.round(element.width * scale)), height: Math.max(1, Math.round(element.height * scale)) };
}

/** Analysis pixels per millimetre at the artwork's printed size. */
export function analysisPxPerMm(element: Pick<ImageElement, 'width'>, analysisWidth: number, dpi: number): number {
  return analysisWidth / ((element.width / dpi) * MM_PER_INCH);
}

/** Millimetres for a distance in analysis pixels. */
export function analysisPxToMm(px: number, element: Pick<ImageElement, 'width'>, analysisWidth: number, dpi: number): number {
  return px / analysisPxPerMm(element, analysisWidth, dpi);
}

/** The engine settings for this product and offset: the cutter limits only when the supplier gave them. */
export function cutlineSettings(spec: StudioCutlineSpec, offsetMm: number): CutlineSettings {
  return {
    offsetMm,
    safeMarginMm: spec.safeMarginMm,
    ...(spec.minBridgeMm !== undefined ? { minBridgeMm: spec.minBridgeMm } : {}),
    ...(spec.minInnerRadiusMm !== undefined ? { minInnerRadiusMm: spec.minInnerRadiusMm } : {}),
  };
}

/** Whether the supplier has given both cutter limits (D4). Until then the Studio says they're unchecked. */
export function supplierLimitsKnown(spec: StudioCutlineSpec): boolean {
  return spec.minBridgeMm !== undefined && spec.minInnerRadiusMm !== undefined;
}

/** The engine's issues for the customer: its "limits pending" note is shown on its own (`LimitsPendingNote`). */
export function customerIssues(issues: readonly CutlineIssue[]): CutlineIssue[] {
  return issues.filter((i) => i.code !== 'supplier-limits-pending');
}

/** Stored to 0.01 artwork px, like element positions: far finer than any cutter, and small to save. */
const round2 = (value: number) => Math.round(value * 100) / 100 || 0;

export function roundPoints(points: readonly CutPoint[]): CutPoint[] {
  return points.map((p) => [round2(p[0]), round2(p[1])] as const);
}

/** A cutline with its points rounded for storage; revision and confirmation unchanged. */
export function rounded(cutline: Cutline): Cutline {
  // The detected outline is rounded once, when it is made; edits only ever round the new points.
  // Points that are already rounded keep their identity (the checks are cached per points).
  const exact = cutline.points.every((p) => p[0] === round2(p[0]) && p[1] === round2(p[1]));
  if (exact) return cutline;
  const points = roundPoints(cutline.points);
  return { ...cutline, points, detected: cutline.detected.points === cutline.points ? { ...cutline.detected, points } : cutline.detected };
}

/** A new side cutline from a detection for this artwork, not confirmed. */
export function surfaceCutlineFrom(detection: CutlineDetection, element: UploadImage, size: { width: number; height: number }, ink: InkRule): SurfaceCutline {
  return {
    elementId: element.id,
    assetId: element.source.assetId,
    elementWidthPx: element.width,
    elementHeightPx: element.height,
    artworkWidthPx: size.width,
    artworkHeightPx: size.height,
    ink,
    cutline: rounded(createCutline({ ...detection, points: roundPoints(detection.points) })),
  };
}

// ------------------------------------------------------------------ State

export type StaleReason = 'element-missing' | 'element-hidden' | 'artwork-replaced' | 'artwork-resized' | 'rules-changed';

export type CutlineState =
  | { kind: 'none' }
  | { kind: 'stale'; reason: StaleReason; element: UploadImage | null }
  | { kind: 'unconfirmed'; element: UploadImage }
  | { kind: 'confirmed'; element: UploadImage };

const SIZE_TOLERANCE_PX = 0.01;

/** The engine settings a side cutline was made with must still be the product's rules. */
function sameRules(settings: CutlineSettings, spec: StudioCutlineSpec): boolean {
  return settings.safeMarginMm === spec.safeMarginMm && settings.minBridgeMm === spec.minBridgeMm && settings.minInnerRadiusMm === spec.minInnerRadiusMm;
}

/**
 * Where a side's cutline stands. It is stale — it must be detected again — when its artwork was
 * removed, hidden, swapped for another file or resized (the offset is in mm at print size), or
 * when the product's cutting rules changed since it was made.
 */
export function cutlineState(surface: SurfaceDesign, spec: StudioCutlineSpec): CutlineState {
  const saved = surface.cutline;
  if (!saved) return { kind: 'none' };
  const found = surface.elements.find((e) => e.id === saved.elementId);
  const element = found && isUploadImage(found) ? found : null;
  if (!element) return { kind: 'stale', reason: 'element-missing', element: null };
  if (element.source.assetId !== saved.assetId) return { kind: 'stale', reason: 'artwork-replaced', element };
  if (Math.abs(element.width - saved.elementWidthPx) > SIZE_TOLERANCE_PX || Math.abs(element.height - saved.elementHeightPx) > SIZE_TOLERANCE_PX) return { kind: 'stale', reason: 'artwork-resized', element };
  if (element.hidden) return { kind: 'stale', reason: 'element-hidden', element };
  if (!sameRules(saved.cutline.detected.settings, spec)) return { kind: 'stale', reason: 'rules-changed', element };
  return saved.cutline.confirmedRevision === saved.cutline.revision ? { kind: 'confirmed', element } : { kind: 'unconfirmed', element };
}

export const STALE_MESSAGES: Record<StaleReason, string> = {
  'element-missing': 'The artwork this cutline was made for is no longer on this side.',
  'element-hidden': 'The artwork this cutline follows is hidden.',
  'artwork-replaced': 'The artwork was replaced with another image.',
  'artwork-resized': 'The artwork was resized, so the cut offset no longer matches.',
  'rules-changed': 'The product’s cutting rules changed since this cutline was made.',
};

/** Why a design can't be approved because of its cutline, in customer words; null when it can. */
export function cutlineBlocker(document: Pick<DesignDocument, 'surfaces'>, spec: StudioCutlineSpec | undefined): string | null {
  if (!spec) return null;
  const side = cutlineSide(document, spec);
  if (!side) return null;
  const state = cutlineState(side, spec);
  if (state.kind === 'confirmed') return null;
  if (state.kind === 'none') return `This product is cut around your artwork. Make and confirm the cutline on the ${side.label} (Cutline) before approving.`;
  if (state.kind === 'stale') return `${STALE_MESSAGES[state.reason]} Detect the cutline on the ${side.label} again and confirm it before approving.`;
  return `Confirm the cutline on the ${side.label} (Cutline) before approving. Any change after confirming needs a new confirmation.`;
}

// ---------------------------------------------------------------- Mapping

/**
 * Artwork (analysis) px → design (print) px through the element's current box and rotation, so
 * the cut moves and turns with its artwork. Elements rotate clockwise around their box centre.
 */
export function artworkToDesign(saved: Pick<SurfaceCutline, 'artworkWidthPx' | 'artworkHeightPx'>, element: Pick<ImageElement, 'x' | 'y' | 'width' | 'height' | 'rotation'>): (p: CutPoint) => [number, number] {
  const sx = element.width / saved.artworkWidthPx;
  const sy = element.height / saved.artworkHeightPx;
  const cx = element.x + element.width / 2;
  const cy = element.y + element.height / 2;
  const rad = (element.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return (p) => {
    const lx = p[0] * sx - element.width / 2;
    const ly = p[1] * sy - element.height / 2;
    return [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];
  };
}

/** The point on segment a–b nearest to p (where a click on the cutline adds a point). */
export function nearestOnSegment(p: CutPoint, a: CutPoint, b: CutPoint): CutPoint {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2));
  return [a[0] + t * dx, a[1] + t * dy];
}

// ------------------------------------------------------------- Background

/** `#rrggbb` → [r, g, b]. */
export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : null;
}

export function rgbToHex([r, g, b]: readonly [number, number, number]): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The colour of the image's top-left pixel: offered as a starting point, never applied by itself. */
export function cornerColour(data: ArrayLike<number>): [number, number, number] {
  return [data[0] ?? 255, data[1] ?? 255, data[2] ?? 255];
}
