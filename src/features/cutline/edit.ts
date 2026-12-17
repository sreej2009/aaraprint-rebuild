import { checkCutline } from './check';
import { smoothRing } from './polygon';
import type { ArtworkMask, Cutline, CutlineDetection, CutlineReport, CutlineSettings, CutPoint } from './types';

/**
 * The editable cutline (plan §4.2): manual correction of a detected silhouette. Every operation
 * returns a new frozen cutline and leaves the old one as it was, so undo, saving and comparing
 * revisions are straightforward. Any change after confirming clears the confirmation.
 *
 * Operations check only what they need (a valid index, a finite point, at least three points).
 * Whether the result is a good cutline is `checkCutline`'s job, which `confirmCutline` requires.
 */

export type EditResult = { readonly ok: true; readonly cutline: Cutline } | { readonly ok: false; readonly reason: string };

function freezePoints(points: readonly CutPoint[]): readonly CutPoint[] {
  return Object.freeze(points.map((p) => Object.freeze([p[0], p[1]] as const)));
}

function freeze(cutline: Cutline): Cutline {
  return Object.freeze({ ...cutline, detected: Object.freeze({ ...cutline.detected }) });
}

const finitePoint = (p: unknown): p is CutPoint => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** A cutline from a detection: the detected outline, revision 1, not confirmed. */
export function createCutline(detection: CutlineDetection): Cutline {
  const points = freezePoints(detection.points);
  return freeze({ format: 'aaraprint.cutline', version: 1, points, origin: 'detected', revision: 1, detected: { points, settings: Object.freeze({ ...detection.settings }) }, confirmedRevision: null });
}

function withPoints(cutline: Cutline, points: readonly CutPoint[], origin: Cutline['origin'] = 'edited'): EditResult {
  if (points.length < 3) return { ok: false, reason: 'A cutline needs at least three points.' };
  if (!points.every(finitePoint)) return { ok: false, reason: 'Every point needs a position.' };
  return { ok: true, cutline: freeze({ ...cutline, points: freezePoints(points), origin, revision: cutline.revision + 1, confirmedRevision: null }) };
}

const badIndex = (cutline: Cutline, index: number) => !Number.isInteger(index) || index < 0 || index >= cutline.points.length;

export function movePoint(cutline: Cutline, index: number, to: CutPoint): EditResult {
  if (badIndex(cutline, index)) return { ok: false, reason: 'There is no such point.' };
  if (!finitePoint(to)) return { ok: false, reason: 'The new position is not a number.' };
  return withPoints(cutline, cutline.points.map((p, i) => (i === index ? to : p)));
}

/** Insert `point` after vertex `afterIndex` (on the edge from it to the next one). */
export function insertPoint(cutline: Cutline, afterIndex: number, point: CutPoint): EditResult {
  if (badIndex(cutline, afterIndex)) return { ok: false, reason: 'There is no such point.' };
  if (!finitePoint(point)) return { ok: false, reason: 'The new position is not a number.' };
  const points = [...cutline.points];
  points.splice(afterIndex + 1, 0, point);
  return withPoints(cutline, points);
}

export function removePoint(cutline: Cutline, index: number): EditResult {
  if (badIndex(cutline, index)) return { ok: false, reason: 'There is no such point.' };
  if (cutline.points.length <= 3) return { ok: false, reason: 'A cutline needs at least three points.' };
  return withPoints(cutline, cutline.points.filter((_, i) => i !== index));
}

/** Replace every point (a redrawn cutline, or one from a re-detection at another offset). */
export function replacePoints(cutline: Cutline, points: readonly CutPoint[]): EditResult {
  return withPoints(cutline, points);
}

/**
 * Round the corners (Chaikin, 1–3 passes; each doubles the number of points). Corner cutting
 * moves the outline inward at corners, so check it again afterwards.
 */
export function smoothCutline(cutline: Cutline, passes = 1): EditResult {
  if (!Number.isInteger(passes) || passes < 1 || passes > 3) return { ok: false, reason: 'Smoothing takes 1 to 3 passes.' };
  return withPoints(cutline, smoothRing(cutline.points, passes));
}

/** Back to the detected outline (a new revision, so an earlier confirmation doesn't carry over). */
export function resetToDetected(cutline: Cutline): EditResult {
  return withPoints(cutline, cutline.detected.points, 'detected');
}

/**
 * The customer confirms this revision of the cutline. It is checked against the artwork here, so
 * a confirmation always matches the points it confirms; refused when the check has errors.
 */
export function confirmCutline(cutline: Cutline, mask: ArtworkMask, settings: CutlineSettings): EditResult & { readonly report: CutlineReport } {
  const report = checkCutline(cutline.points, mask, settings);
  if (!report.ok) return { ok: false, reason: 'Fix the problems with the cutline before confirming it.', report };
  return { ok: true, cutline: freeze({ ...cutline, confirmedRevision: cutline.revision }), report };
}

/** Whether the current revision is the one the customer confirmed. */
export function isConfirmed(cutline: Cutline): boolean {
  return cutline.confirmedRevision === cutline.revision;
}
