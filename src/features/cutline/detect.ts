import { checkCutline } from './check';
import { inkTouchesEdge } from './mask';
import { firstSelfIntersection, simplifyRing, traceOuterBoundary } from './polygon';
import { cellsToArtwork, components, dilate, fillHoles, fromGrid, gridFor, inkOnGrid } from './raster';
import { DEFAULT_ANALYSIS_MAX_PX, DEFAULT_MIN_PIECE_AREA_MM2, DEFAULT_SIMPLIFY_MM, MAX_CUTLINE_POINTS, settingsIssue } from './settings';
import type { ArtworkMask, CutlineIssue, CutlineSettings, CutPoint, DetectionResult } from './types';

/**
 * Detecting the outer silhouette of complete artwork (plan §4.1): the cut runs `offsetMm` outside
 * every part of the artwork, inner holes are not cut, and the result is a single closed loop.
 *
 * 1. The ink is laid on an analysis grid (reduced for large artwork; a cell is ink if any ink
 *    pixel overlaps it, so the reduction never shrinks the artwork).
 * 2. Specks below `minPieceAreaMm2` are left out and reported.
 * 3. The ink is grown by the offset (exact Euclidean distance), holes are filled, and the result
 *    must be one piece: pieces that stay apart can't be cut as one product.
 * 4. The outline is traced along cell edges, simplified, and mapped back to artwork pixels.
 * 5. The result is checked like any cutline (`checkCutline`), so detection and manual edits are
 *    held to the same rules.
 *
 * The result is a suggestion for the customer to check and correct, never a final cutline.
 */
export function detectCutline(mask: ArtworkMask, settings: CutlineSettings): DetectionResult {
  const bad = settingsIssue(settings);
  if (bad) return { ok: false, issues: [bad] };

  const { pxPerMm } = mask;
  const offsetPx = settings.offsetMm * pxPerMm;
  const bounds = { x: -offsetPx, y: -offsetPx, width: mask.width + 2 * offsetPx, height: mask.height + 2 * offsetPx };
  const maxPx = settings.analysisMaxPx ?? DEFAULT_ANALYSIS_MAX_PX;
  const scale = Math.min(1, maxPx / Math.max(bounds.width, bounds.height));
  // Simplifying moves the outline by at most `tolerance` cells either way (see below).
  let tolerance = Math.max(0.75, ((settings.simplifyMm ?? DEFAULT_SIMPLIFY_MM) * pxPerMm) * scale);
  const grid = gridFor(bounds, scale, 3 + Math.ceil(tolerance));
  const { width: gw, height: gh } = grid;
  const cellMm = 1 / (pxPerMm * scale);
  const cellArea = cellMm * cellMm;
  const issues: CutlineIssue[] = [];

  const ink = inkOnGrid(mask, grid);
  const { labels, pieces } = components(ink, gw, gh);
  if (pieces.length === 0) return { ok: false, issues: [{ code: 'empty', severity: 'error', message: 'The artwork is empty: there is nothing to cut around.' }] };

  const minPiece = settings.minPieceAreaMm2 ?? DEFAULT_MIN_PIECE_AREA_MM2;
  const kept = new Set(pieces.filter((p) => p.area * cellArea >= minPiece).map((p) => p.label));
  if (kept.size === 0) return { ok: false, issues: [{ code: 'empty', severity: 'error', message: `The artwork has only specks smaller than ${minPiece} mm²: there is nothing to cut around.` }] };
  const specks = pieces.filter((p) => !kept.has(p.label));
  const solid = new Uint8Array(ink.length);
  for (let i = 0; i < ink.length; i += 1) if (ink[i] && kept.has(labels[i]!)) solid[i] = 1;

  // Pieces count as one when the offset joins them (not the simplify tolerance below).
  const offsetCells = settings.offsetMm / cellMm;
  const parts = components(fillHoles(dilate(solid, gw, gh, offsetCells), gw, gh), gw, gh).pieces;
  if (parts.length > 1) {
    return {
      ok: false,
      issues: parts.map((p) => ({
        code: 'disconnected' as const,
        severity: 'error' as const,
        message: `The artwork is in ${parts.length} separate pieces that a single cut can’t hold together. Join them in the design (for example with a background shape) or increase the cut offset.`,
        at: cellsToArtwork(grid, p.minX, p.minY, p.maxX, p.maxY),
        areaMm2: Math.round(p.area * cellArea * 100) / 100,
      })),
    };
  }

  // The traced region is grown by the offset plus the simplify tolerance, so the simplified cut
  // never runs closer to the artwork than the offset.
  const region = fillHoles(dilate(solid, gw, gh, offsetCells + tolerance), gw, gh);

  // Specks the grown region doesn't cover would be cut off.
  const outside = specks.filter((p) => {
    for (let y = p.minY; y <= p.maxY; y += 1) for (let x = p.minX; x <= p.maxX; x += 1) if (labels[y * gw + x] === p.label && !region[y * gw + x]) return true;
    return false;
  });
  if (outside.length > 0) {
    issues.push({
      code: 'specks-ignored',
      severity: 'warning',
      message: `${outside.length === 1 ? 'A small mark' : `${outside.length} small marks`} outside the main artwork ${outside.length === 1 ? 'is' : 'are'} left out of the cutline and would be cut off. Remove ${outside.length === 1 ? 'it' : 'them'} or adjust the cutline.`,
      at: cellsToArtwork(grid, Math.min(...outside.map((p) => p.minX)), Math.min(...outside.map((p) => p.minY)), Math.max(...outside.map((p) => p.maxX)), Math.max(...outside.map((p) => p.maxY))),
    });
  }

  // Trace and simplify. Simplifying can, in a narrow gap, make edges cross: then use less of it.
  const traced = traceOuterBoundary(region, gw, gh);
  let ring = simplifyRing(traced, tolerance);
  while (firstSelfIntersection(ring) && tolerance > 0.1) {
    tolerance /= 2;
    ring = simplifyRing(traced, tolerance);
  }
  if (firstSelfIntersection(ring)) ring = traced;
  const points: CutPoint[] = ring.map((p) => fromGrid(grid, p));

  if (!mask.hasTransparency) {
    issues.push({ code: 'no-transparency', severity: 'warning', message: 'The artwork has no transparent background, so the cutline follows the edges of the image. Upload artwork with a transparent background, or choose its background colour.' });
  } else if (inkTouchesEdge(mask)) {
    issues.push({ code: 'touches-edge', severity: 'warning', message: 'The artwork reaches the edge of the image, so it may have been cropped there and the cut will follow that edge. Check that nothing is missing.' });
  }
  if (settings.offsetMm < settings.safeMarginMm) {
    issues.push({ code: 'offset-below-safe-margin', severity: 'warning', message: `The cut offset (${settings.offsetMm} mm) is smaller than the safe margin (${settings.safeMarginMm} mm), so the cut runs closer to the artwork than is safe.` });
  }
  if (points.length > MAX_CUTLINE_POINTS) {
    issues.push({ code: 'too-complex', severity: 'warning', message: `The silhouette has ${points.length} points, too many to edit comfortably. Smooth it or use a larger cut offset.` });
  }

  const check = checkCutline(points, mask, settings);
  const seen = new Set(issues.map((i) => i.code));
  for (const issue of check.issues) {
    // The offset warning already explains margin hits along the whole outline.
    if (issue.code === 'inside-safe-margin' && seen.has('offset-below-safe-margin')) continue;
    issues.push(issue);
  }
  if (!check.ok) return { ok: false, issues };
  return { ok: true, detection: { points, settings, analysisScale: scale, issues } };
}
