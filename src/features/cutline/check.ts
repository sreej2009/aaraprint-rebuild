import { firstSelfIntersection, ringBounds, signedArea2 } from './polygon';
import { cellsToArtwork, components, dilate, erode, gridFor, inkOnGrid, rasterisePolygon, squaredDistanceTo, toGrid, type Grid } from './raster';
import { DEFAULT_ANALYSIS_MAX_PX, MAX_CUTLINE_POINTS, settingsIssue } from './settings';
import type { ArtworkMask, CutlineIssue, CutlineReport, CutlineSettings, CutPoint, PixelRect } from './types';

/**
 * Checking a cutline against its artwork: whatever drew it (detection or the customer's edits).
 * Errors stop the cutline being confirmed. Warnings (artwork cut off, artwork closer to the cut
 * than the safe margin, parts too narrow for the cutter) are for the customer to look at. The
 * cutter limits are the supplier's; without them those checks are reported as pending.
 */

const error = (code: CutlineIssue['code'], message: string, at?: PixelRect): CutlineIssue => ({ code, severity: 'error', message, ...(at ? { at } : {}) });

function report(issues: CutlineIssue[], clearanceMm = Number.NaN, artworkOutsideMm2 = 0): CutlineReport {
  return { ok: !issues.some((i) => i.severity === 'error'), issues, clearanceMm, artworkOutsideMm2 };
}

/** Geometry problems that make a cutline unusable, before looking at the artwork. */
export function cutlineShapeIssues(points: readonly CutPoint[]): CutlineIssue[] {
  if (!Array.isArray(points) || points.length < 3) return [error('invalid-cutline', 'A cutline needs at least three points.')];
  if (!points.every((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return [error('invalid-cutline', 'The cutline has a point without a position.')];
  if (points.length > MAX_CUTLINE_POINTS) return [error('too-complex', `The cutline has ${points.length} points; at most ${MAX_CUTLINE_POINTS} can be checked. Simplify or smooth it.`)];
  const crossing = firstSelfIntersection(points);
  if (crossing) {
    const [i, j] = crossing;
    const at = ringBounds([points[i]!, points[(i + 1) % points.length]!, points[j]!, points[(j + 1) % points.length]!]);
    return [error('self-intersecting', 'The cutline crosses itself. Move the points so it forms a single loop.', at)];
  }
  if (Math.abs(signedArea2(points)) < 1) return [error('invalid-cutline', 'The cutline encloses no area.')];
  return [];
}

/** Cells of `set` grouped into pieces, each worth reporting if it has at least `minArea` cells. */
function regions(set: Uint8Array, grid: Grid, minArea: number): { at: PixelRect; area: number }[] {
  return components(set, grid.width, grid.height)
    .pieces.filter((p) => p.area >= minArea)
    .map((p) => ({ at: cellsToArtwork(grid, p.minX, p.minY, p.maxX, p.maxY), area: p.area }));
}

function unionRect(a: PixelRect, b: PixelRect): PixelRect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** The full check of a cutline (artwork pixels) against the artwork's mask. The mask isn't changed. */
export function checkCutline(points: readonly CutPoint[], mask: ArtworkMask, settings: CutlineSettings): CutlineReport {
  const bad = settingsIssue(settings);
  if (bad) return report([bad]);
  const shape = cutlineShapeIssues(points);
  if (shape.length > 0) return report(shape);

  const pxPerMm = mask.pxPerMm;
  const reach = Math.max(settings.safeMarginMm, settings.minBridgeMm ?? 0, settings.minInnerRadiusMm ?? 0) * pxPerMm;
  const area = unionRect({ x: 0, y: 0, width: mask.width, height: mask.height }, ringBounds(points));
  const maxPx = settings.analysisMaxPx ?? DEFAULT_ANALYSIS_MAX_PX;
  const scale = Math.min(1, maxPx / (Math.max(area.width, area.height) + 2 * reach));
  const cellMm = 1 / (pxPerMm * scale);
  const grid = gridFor(area, scale, 2 + Math.ceil(reach * scale));
  const { width: gw, height: gh } = grid;

  const ink = inkOnGrid(mask, grid);
  const inside = rasterisePolygon(points.map((p) => toGrid(grid, p)), gw, gh);
  const issues: CutlineIssue[] = [];

  // Artwork outside the cutline would be cut off.
  const outsideInk = new Uint8Array(ink.length);
  let outsideCells = 0;
  for (let i = 0; i < ink.length; i += 1) {
    if (ink[i] && !inside[i]) {
      outsideInk[i] = 1;
      outsideCells += 1;
    }
  }
  const artworkOutsideMm2 = round2(outsideCells * cellMm * cellMm);
  if (outsideCells > 0) {
    for (const piece of regions(outsideInk, grid, 1)) {
      issues.push({ code: 'artwork-outside-cutline', severity: 'warning', message: 'Part of the artwork is outside the cutline and would be cut off.', at: piece.at, areaMm2: round2(piece.area * cellMm * cellMm) });
    }
  }

  // Clearance: how far the artwork stays inside the cut (cell centre to the cut ≈ distance − ½ cell).
  const notInside = new Uint8Array(inside.length);
  for (let i = 0; i < inside.length; i += 1) notInside[i] = inside[i] ? 0 : 1;
  const toEdge = squaredDistanceTo(notInside, gw, gh);
  let nearest = Infinity;
  const margin = new Uint8Array(ink.length);
  let marginCells = 0;
  const marginCellsLimit = settings.safeMarginMm / cellMm;
  for (let i = 0; i < ink.length; i += 1) {
    if (!ink[i] || !inside[i]) continue;
    const d = Math.sqrt(toEdge[i]!) - 0.5;
    if (d < nearest) nearest = d;
    if (d < marginCellsLimit) {
      margin[i] = 1;
      marginCells += 1;
    }
  }
  let clearanceMm = nearest === Infinity ? 0 : nearest * cellMm;
  if (outsideCells > 0) {
    const toInside = squaredDistanceTo(inside, gw, gh);
    let deepest = 0;
    for (let i = 0; i < ink.length; i += 1) if (outsideInk[i]) deepest = Math.max(deepest, Math.sqrt(toInside[i]!) - 0.5);
    clearanceMm = -deepest * cellMm;
  }
  if (settings.safeMarginMm > 0 && marginCells > 0) {
    for (const piece of regions(margin, grid, 1)) {
      issues.push({ code: 'inside-safe-margin', severity: 'warning', message: `Part of the artwork is closer than ${settings.safeMarginMm} mm to the cutline and may be clipped by the cut.`, at: piece.at, areaMm2: round2(piece.area * cellMm * cellMm) });
    }
  }

  // Cutter limits (supplier): parts narrower than the narrowest cuttable width, and gaps or
  // inside corners tighter than the cutter can follow. Opening and closing also leave small
  // slivers at ordinary corners (about 0.21 r² at a right angle); those aren't reported.
  if (settings.minBridgeMm !== undefined) {
    const r = (settings.minBridgeMm / 2) / cellMm;
    const opened = dilate(erode(inside, gw, gh, r), gw, gh, r);
    const thin = new Uint8Array(inside.length);
    for (let i = 0; i < inside.length; i += 1) thin[i] = inside[i] && !opened[i] ? 1 : 0;
    for (const piece of regions(thin, grid, Math.max(4, 3 * r * r))) {
      issues.push({ code: 'narrow-neck', severity: 'warning', message: `Part of the cut shape is narrower than ${settings.minBridgeMm} mm and may break or not cut cleanly.`, at: piece.at });
    }
  }
  if (settings.minInnerRadiusMm !== undefined) {
    const r = settings.minInnerRadiusMm / cellMm;
    const closed = erode(dilate(inside, gw, gh, r), gw, gh, r);
    const tight = new Uint8Array(inside.length);
    for (let i = 0; i < inside.length; i += 1) tight[i] = closed[i] && !inside[i] ? 1 : 0;
    for (const piece of regions(tight, grid, Math.max(4, r * r))) {
      issues.push({ code: 'tight-inner-corner', severity: 'warning', message: `A gap or inside corner is tighter than ${settings.minInnerRadiusMm} mm; the cutter will round it off.`, at: piece.at });
    }
  }
  const pending = [settings.minBridgeMm === undefined ? 'the narrowest cuttable width' : null, settings.minInnerRadiusMm === undefined ? 'the tightest inside corner' : null].filter(Boolean);
  if (pending.length > 0) {
    const what = pending.join(' and ');
    issues.push({ code: 'supplier-limits-pending', severity: 'info', message: `${what[0]!.toUpperCase()}${what.slice(1)} ${pending.length === 1 ? 'isn’t' : 'aren’t'} confirmed by the supplier yet, so ${pending.length === 1 ? 'that check wasn’t' : 'those checks weren’t'} run.` });
  }

  return report(issues, round2(clearanceMm), artworkOutsideMm2);
}
