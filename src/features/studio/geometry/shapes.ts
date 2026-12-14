import type { Point, Rect } from './boxes';

/** A die-cut outline's ring, in the box's own 0–1 coordinates (x right, y down). */
export type UnitRing = readonly (readonly [number, number])[];

/**
 * Trim outline of a print area. Circles on non-square canvases are ellipses. A `path` (schema v5:
 * leaf, ticket, tag…) is a polygon in its box's 0–1 coordinates, with optional holes; like an
 * ellipse it scales with whatever box it is drawn in (trim, bleed or safe).
 */
export type TrimShape = { kind: 'rectangle' } | { kind: 'rounded-rectangle'; radius: number } | { kind: 'ellipse' } | { kind: 'path'; points: UnitRing; holes?: readonly UnitRing[] };

/** The subset of CanvasRenderingContext2D (and Konva.Context) needed to trace a shape. */
export interface PathTarget {
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void;
  ellipse(x: number, y: number, radiusX: number, radiusY: number, rotation: number, startAngle: number, endAngle: number): void;
  closePath(): void;
}

/** Corner radius that fits the rectangle. */
export function clampRadius(radius: number, rect: Rect): number {
  return Math.max(0, Math.min(radius, rect.width / 2, rect.height / 2));
}

/**
 * The same shape moved inwards (positive) or outwards (negative) by `by` px: used for the safe
 * zone (inset) and the bleed edge (outset). Rounded corners keep a parallel radius.
 */
export function offsetShape(shape: TrimShape, by: number): TrimShape {
  // A path (like an ellipse) is drawn in the offset box, so it grows or shrinks with it: an
  // approximation of a true offset, exact for convex outlines' size and close for gentle ones.
  if (shape.kind !== 'rounded-rectangle') return shape;
  return { kind: 'rounded-rectangle', radius: Math.max(0, shape.radius - by) };
}

/** Start a new path containing the shape (for clipping, filling or stroking). */
export function tracePath(target: PathTarget, shape: TrimShape, rect: Rect): void {
  target.beginPath();
  appendPath(target, shape, rect);
}

/** Add the shape as a closed sub-path of the current path (e.g. to cut one shape out of another). */
export function appendPath(target: PathTarget, shape: TrimShape, rect: Rect): void {
  const { x, y, width: w, height: h } = rect;
  if (shape.kind === 'path') {
    // Holes run the other way round, so a clip (non-zero) leaves them out as well as even-odd fills.
    const outer = signedArea(shape.points) >= 0;
    traceRing(target, shape.points, rect, false);
    for (const hole of shape.holes ?? []) traceRing(target, hole, rect, signedArea(hole) >= 0 === outer);
    return;
  }
  if (shape.kind === 'ellipse') {
    // Start on the ellipse so no connecting line is drawn from a previous sub-path.
    target.moveTo(x + w, y + h / 2);
    target.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else {
    const r = shape.kind === 'rounded-rectangle' ? clampRadius(shape.radius, rect) : 0;
    target.moveTo(x + r, y);
    target.arcTo(x + w, y, x + w, y + h, r);
    target.arcTo(x + w, y + h, x, y + h, r);
    target.arcTo(x, y + h, x, y, r);
    target.arcTo(x, y, x + w, y, r);
  }
  target.closePath();
}

/** Whether a point lies inside (or within `tolerance` px of) the shape drawn in `rect`. */
export function shapeContains(shape: TrimShape, rect: Rect, point: Point, tolerance = 0.5): boolean {
  const { x, y, width: w, height: h } = rect;
  if (shape.kind === 'path') {
    const inside = (ring: UnitRing) => ringContains(ring, rect, point);
    const near = (ring: UnitRing) => ringDistance(ring, rect, point) <= tolerance;
    if (!inside(shape.points) && !near(shape.points)) return false;
    // In a hole (and not on its edge): outside the shape.
    return !(shape.holes ?? []).some((hole) => inside(hole) && !near(hole));
  }
  if (shape.kind === 'ellipse') {
    const rx = w / 2 + tolerance;
    const ry = h / 2 + tolerance;
    const dx = point.x - (x + w / 2);
    const dy = point.y - (y + h / 2);
    return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
  }
  if (point.x < x - tolerance || point.x > x + w + tolerance || point.y < y - tolerance || point.y > y + h + tolerance) return false;
  if (shape.kind === 'rectangle') return true;
  const r = clampRadius(shape.radius, rect);
  // Only the four corner squares can be outside a rounded rectangle.
  const cx = Math.min(Math.max(point.x, x + r), x + w - r);
  const cy = Math.min(Math.max(point.y, y + r), y + h - r);
  return Math.hypot(point.x - cx, point.y - cy) <= r + tolerance;
}

// -------------------------------------------------------------------- Paths

/** Twice the signed area of a 0–1 ring (positive: clockwise on screen, y down). */
export function signedArea(ring: UnitRing): number {
  let a = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x0, y0] = ring[i]!;
    const [x1, y1] = ring[(i + 1) % ring.length]!;
    a += x0 * y1 - x1 * y0;
  }
  return a;
}

function traceRing(target: PathTarget, ring: UnitRing, rect: Rect, reverse: boolean): void {
  const at = (i: number) => ring[reverse ? ring.length - 1 - i : i]!;
  const px = (p: readonly [number, number]) => [rect.x + p[0] * rect.width, rect.y + p[1] * rect.height] as const;
  const [sx, sy] = px(at(0));
  target.moveTo(sx, sy);
  for (let i = 1; i < ring.length; i += 1) {
    const [qx, qy] = px(at(i));
    target.lineTo(qx, qy);
  }
  target.closePath();
}

/** Even-odd ray cast of a point against a ring drawn in `rect`. */
function ringContains(ring: UnitRing, rect: Rect, point: Point): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = rect.x + ring[i]![0] * rect.width;
    const yi = rect.y + ring[i]![1] * rect.height;
    const xj = rect.x + ring[j]![0] * rect.width;
    const yj = rect.y + ring[j]![1] * rect.height;
    if (yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Shortest distance from a point to a ring's edges, in px. */
function ringDistance(ring: UnitRing, rect: Rect, point: Point): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const ax = rect.x + ring[i]![0] * rect.width;
    const ay = rect.y + ring[i]![1] * rect.height;
    const b = ring[(i + 1) % ring.length]!;
    const bx = rect.x + b[0] * rect.width;
    const by = rect.y + b[1] * rect.height;
    const dx = bx - ax;
    const dy = by - ay;
    const length2 = dx * dx + dy * dy;
    const t = length2 > 0 ? Math.max(0, Math.min(1, ((point.x - ax) * dx + (point.y - ay) * dy) / length2)) : 0;
    best = Math.min(best, Math.hypot(point.x - (ax + t * dx), point.y - (ay + t * dy)));
  }
  return best;
}
