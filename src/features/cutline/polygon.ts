import type { CutPoint, PixelRect } from './types';

/**
 * Closed polygons ("rings") for cutlines: tracing a grid region's outline, simplifying it and
 * checking it. A ring is a list of vertices; the last joins the first (it is not repeated).
 */

/** Twice the signed area (positive: clockwise on screen, y down — as `shapes.ts` counts it). */
export function signedArea2(ring: readonly CutPoint[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x0, y0] = ring[i]!;
    const [x1, y1] = ring[(i + 1) % ring.length]!;
    a += x0 * y1 - x1 * y0;
  }
  return a;
}

export function ringBounds(ring: readonly CutPoint[]): PixelRect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

// Directions on the cell-corner lattice: 0 right, 1 down, 2 left, 3 up (y down).
const DX = [1, 0, -1, 0] as const;
const DY = [0, 1, 0, -1] as const;

/**
 * The outer outline of a grid region, along cell edges, clockwise on screen, as grid-corner
 * coordinates with only the corners kept. Starts at the region's top-left cell, so for a region
 * whose holes are filled and that is one 4-connected piece it is that piece's whole outline.
 * Where two cells touch only at a corner, the trace turns right and keeps them apart. Empty when
 * the region is empty.
 */
export function traceOuterBoundary(set: Uint8Array, width: number, height: number): CutPoint[] {
  const start = set.indexOf(1);
  if (start < 0) return [];
  const vw = width + 1;
  // Up to two outgoing boundary edges per lattice vertex (two only where cells meet at a corner).
  const out1 = new Int8Array(vw * (height + 1)).fill(-1);
  const out2 = new Int8Array(vw * (height + 1)).fill(-1);
  const add = (vx: number, vy: number, dir: number) => {
    const v = vy * vw + vx;
    if (out1[v] === -1) out1[v] = dir;
    else out2[v] = dir;
  };
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && set[y * width + x] === 1;
  let edges = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!set[y * width + x]) continue;
      if (!at(x, y - 1)) add(x, y, 0);
      if (!at(x + 1, y)) add(x + 1, y, 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, 2);
      if (!at(x - 1, y)) add(x, y + 1, 3);
      edges += 4;
    }
  }
  const sx = start % width;
  const sy = (start - sx) / width;
  const ring: CutPoint[] = [];
  let x = sx;
  let y = sy;
  let dir = 0;
  for (let step = 0; step <= edges; step += 1) {
    x += DX[dir]!;
    y += DY[dir]!;
    const v = y * vw + x;
    const a = out1[v]!;
    const b = out2[v]!;
    const right = (dir + 1) % 4;
    const next = b === -1 ? a : a === right || b === right ? right : a;
    if (next !== dir) ring.push([x, y]);
    dir = next;
    if (x === sx && y === sy && dir === 0) break;
  }
  // The trace ends on the start corner, which turned from up to right: rotate it to the front.
  const last = ring.pop();
  if (last) ring.unshift(last);
  return ring;
}

function segmentDistance([px, py]: CutPoint, [ax, ay]: CutPoint, [bx, by]: CutPoint): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Ramer–Douglas–Peucker on an open chain, keeping both ends. */
function simplifyChain(chain: readonly CutPoint[], tolerance: number): CutPoint[] {
  if (chain.length <= 2) return [...chain];
  const keep = new Uint8Array(chain.length);
  keep[0] = 1;
  keep[chain.length - 1] = 1;
  const stack: [number, number][] = [[0, chain.length - 1]];
  while (stack.length > 0) {
    const [from, to] = stack.pop()!;
    let worst = -1;
    let index = -1;
    for (let i = from + 1; i < to; i += 1) {
      const d = segmentDistance(chain[i]!, chain[from]!, chain[to]!);
      if (d > worst) {
        worst = d;
        index = i;
      }
    }
    if (index >= 0 && worst > tolerance) {
      keep[index] = 1;
      stack.push([from, index], [index, to]);
    }
  }
  return chain.filter((_, i) => keep[i]);
}

/** A ring simplified so no removed vertex was farther than `tolerance` from the result. */
export function simplifyRing(ring: readonly CutPoint[], tolerance: number): CutPoint[] {
  if (ring.length <= 3 || tolerance <= 0) return [...ring];
  // Split at the vertex farthest from the first, so both halves are well defined.
  const [x0, y0] = ring[0]!;
  let far = 1;
  let best = -1;
  for (let i = 1; i < ring.length; i += 1) {
    const d = Math.hypot(ring[i]![0] - x0, ring[i]![1] - y0);
    if (d > best) {
      best = d;
      far = i;
    }
  }
  const first = simplifyChain(ring.slice(0, far + 1), tolerance);
  const second = simplifyChain([...ring.slice(far), ring[0]!], tolerance);
  return [...first, ...second.slice(1, -1)];
}

/** Chaikin corner cutting: each pass replaces every edge with two points at ¼ and ¾. */
export function smoothRing(ring: readonly CutPoint[], passes: number): CutPoint[] {
  let current = [...ring];
  for (let pass = 0; pass < passes; pass += 1) {
    const next: CutPoint[] = [];
    for (let i = 0; i < current.length; i += 1) {
      const [ax, ay] = current[i]!;
      const [bx, by] = current[(i + 1) % current.length]!;
      next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    current = next;
  }
  return current;
}

const cross = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

function onSegment(ax: number, ay: number, bx: number, by: number, px: number, py: number): boolean {
  return Math.min(ax, bx) <= px && px <= Math.max(ax, bx) && Math.min(ay, by) <= py && py <= Math.max(ay, by);
}

function segmentsIntersect(a: CutPoint, b: CutPoint, c: CutPoint, d: CutPoint): boolean {
  const d1 = cross(c[0], c[1], d[0], d[1], a[0], a[1]);
  const d2 = cross(c[0], c[1], d[0], d[1], b[0], b[1]);
  const d3 = cross(a[0], a[1], b[0], b[1], c[0], c[1]);
  const d4 = cross(a[0], a[1], b[0], b[1], d[0], d[1]);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  if (d1 === 0 && onSegment(c[0], c[1], d[0], d[1], a[0], a[1])) return true;
  if (d2 === 0 && onSegment(c[0], c[1], d[0], d[1], b[0], b[1])) return true;
  if (d3 === 0 && onSegment(a[0], a[1], b[0], b[1], c[0], c[1])) return true;
  if (d4 === 0 && onSegment(a[0], a[1], b[0], b[1], d[0], d[1])) return true;
  return false;
}

/**
 * The first pair of edges that cross or touch (other than neighbours meeting at their shared
 * vertex), as edge indices, or null when the ring is simple. Edge i runs from vertex i to i + 1.
 */
export function firstSelfIntersection(ring: readonly CutPoint[]): [number, number] | null {
  const n = ring.length;
  for (let i = 0; i < n; i += 1) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    for (let j = i + 1; j < n; j += 1) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      const c = ring[j]!;
      const d = ring[(j + 1) % n]!;
      if (adjacent) {
        // Neighbours share one vertex; they only overlap if they fold back along each other.
        const shared = j === i + 1 ? b : a;
        const other1 = j === i + 1 ? a : b;
        const other2 = j === i + 1 ? d : c;
        if (cross(shared[0], shared[1], other1[0], other1[1], other2[0], other2[1]) === 0) {
          const dot = (other1[0] - shared[0]) * (other2[0] - shared[0]) + (other1[1] - shared[1]) * (other2[1] - shared[1]);
          if (dot > 0) return [i, j];
        }
        continue;
      }
      if (segmentsIntersect(a, b, c, d)) return [i, j];
    }
  }
  return null;
}
