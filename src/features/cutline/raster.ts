import type { ArtworkMask, CutPoint, PixelRect } from './types';

/**
 * Raster operations on the analysis grid: a binary grid laid over artwork pixels at `scale` grid
 * cells per artwork pixel (at most 1), with its (0, 0) corner at artwork point (originX, originY).
 * Offsetting, filling holes, opening and closing are done here with an exact Euclidean distance
 * transform, which can't produce the self-intersections that offsetting a polygon can.
 */

export interface Grid {
  readonly originX: number;
  readonly originY: number;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
}

/** A grid covering `bounds` (artwork px) at `scale`, with `pad` empty cells on every side. */
export function gridFor(bounds: PixelRect, scale: number, pad: number): Grid {
  return {
    originX: bounds.x - pad / scale,
    originY: bounds.y - pad / scale,
    scale,
    width: Math.ceil(bounds.width * scale) + 2 * pad,
    height: Math.ceil(bounds.height * scale) + 2 * pad,
  };
}

export const toGrid = (grid: Grid, [x, y]: CutPoint): CutPoint => [(x - grid.originX) * grid.scale, (y - grid.originY) * grid.scale];
export const fromGrid = (grid: Grid, [x, y]: CutPoint): CutPoint => [x / grid.scale + grid.originX, y / grid.scale + grid.originY];

/** A cell rectangle on the grid as artwork pixels. */
export function cellsToArtwork(grid: Grid, minX: number, minY: number, maxX: number, maxY: number): PixelRect {
  const [x, y] = fromGrid(grid, [minX, minY]);
  return { x, y, width: (maxX - minX + 1) / grid.scale, height: (maxY - minY + 1) / grid.scale };
}

/**
 * The mask's ink on the grid. A cell is ink when any ink pixel overlaps it, so a reduced grid
 * never makes the artwork smaller (the cutline never cuts into it because of the reduction).
 */
export function inkOnGrid(mask: ArtworkMask, grid: Grid): Uint8Array {
  const out = new Uint8Array(grid.width * grid.height);
  const { width: w, height: h, ink } = mask;
  const s = grid.scale;
  const cellX0 = new Int32Array(w);
  const cellX1 = new Int32Array(w);
  for (let x = 0; x < w; x += 1) {
    cellX0[x] = Math.floor((x - grid.originX) * s);
    cellX1[x] = Math.ceil((x + 1 - grid.originX) * s) - 1;
  }
  for (let y = 0; y < h; y += 1) {
    const gy0 = Math.max(0, Math.floor((y - grid.originY) * s));
    const gy1 = Math.min(grid.height - 1, Math.ceil((y + 1 - grid.originY) * s) - 1);
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      if (!ink[row + x]) continue;
      const gx0 = Math.max(0, cellX0[x]!);
      const gx1 = Math.min(grid.width - 1, cellX1[x]!);
      for (let gy = gy0; gy <= gy1; gy += 1) out.fill(1, gy * grid.width + gx0, gy * grid.width + gx1 + 1);
    }
  }
  return out;
}

// ------------------------------------------------------------------ Distance transform

const FAR = 1e20;

/** Felzenszwalb–Huttenlocher 1D squared distance transform of `f` (length n) into `d`. */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  const meet = (q: number, p: number) => (f[q]! + q * q - (f[p]! + p * p)) / (2 * q - 2 * p);
  for (let q = 1; q < n; q += 1) {
    let s = meet(q, v[k]!);
    // z[0] is -Infinity, so k never goes below 0.
    while (s <= z[k]!) {
      k -= 1;
      s = meet(q, v[k]!);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1]! < q) k += 1;
    const p = v[k]!;
    d[q] = (q - p) * (q - p) + f[p]!;
  }
}

/** Squared distance (in cells, centre to centre) from every cell to the nearest cell where `set` is 1. */
export function squaredDistanceTo(set: Uint8Array, width: number, height: number): Float64Array {
  const out = new Float64Array(width * height);
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) f[x] = set[y * width + x] ? 0 : FAR;
    edt1d(f, width, d, v, z);
    for (let x = 0; x < width; x += 1) out[y * width + x] = d[x]!;
  }
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) f[y] = out[y * width + x]!;
    edt1d(f, height, d, v, z);
    for (let y = 0; y < height; y += 1) out[y * width + x] = d[y]!;
  }
  return out;
}

/** Cells within `radius` cells of the set (the set grown by `radius`). */
export function dilate(set: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  if (radius <= 0) return set.slice();
  const d2 = squaredDistanceTo(set, width, height);
  const r2 = radius * radius;
  const out = new Uint8Array(set.length);
  for (let i = 0; i < out.length; i += 1) out[i] = d2[i]! <= r2 ? 1 : 0;
  return out;
}

/** Cells of the set farther than `radius` cells from any cell outside it (the set shrunk by `radius`). */
export function erode(set: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  if (radius <= 0) return set.slice();
  const outside = new Uint8Array(set.length);
  for (let i = 0; i < set.length; i += 1) outside[i] = set[i] ? 0 : 1;
  const d2 = squaredDistanceTo(outside, width, height);
  const r2 = radius * radius;
  const out = new Uint8Array(set.length);
  for (let i = 0; i < out.length; i += 1) out[i] = set[i] && d2[i]! > r2 ? 1 : 0;
  return out;
}

// ------------------------------------------------------------------ Regions

/** The set with every enclosed hole filled: only what the outside (4-connected) can reach stays empty. */
export function fillHoles(set: Uint8Array, width: number, height: number): Uint8Array {
  const reached = new Uint8Array(set.length);
  const stack: number[] = [];
  const push = (i: number) => {
    if (!set[i] && !reached[i]) {
      reached[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < width; x += 1) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    push(y * width);
    push(y * width + width - 1);
  }
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % width;
    if (x > 0) push(i - 1);
    if (x < width - 1) push(i + 1);
    if (i >= width) push(i - width);
    if (i < set.length - width) push(i + width);
  }
  const out = new Uint8Array(set.length);
  for (let i = 0; i < out.length; i += 1) out[i] = reached[i] ? 0 : 1;
  return out;
}

export interface Component {
  readonly label: number;
  /** Cells. */
  readonly area: number;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * 4-connected pieces of the set. Cells touching only at a corner are separate pieces: a cut
 * through a single point can't hold two pieces together. `labels` holds each cell's piece (0 = none).
 */
export function components(set: Uint8Array, width: number, height: number): { labels: Int32Array; pieces: Component[] } {
  const labels = new Int32Array(set.length);
  const pieces: Component[] = [];
  const stack: number[] = [];
  for (let start = 0; start < set.length; start += 1) {
    if (!set[start] || labels[start]) continue;
    const label = pieces.length + 1;
    let area = 0;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    labels[start] = label;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      area += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const visit = (j: number) => {
        if (set[j] && !labels[j]) {
          labels[j] = label;
          stack.push(j);
        }
      };
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }
    pieces.push({ label, area, minX, minY, maxX, maxY });
  }
  return { labels, pieces };
}

/** Cells whose centre is inside the polygon (grid coordinates), by the even-odd rule. */
export function rasterisePolygon(points: readonly CutPoint[], width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  const xs: number[] = [];
  for (let gy = 0; gy < height; gy += 1) {
    const cy = gy + 0.5;
    xs.length = 0;
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const [xi, yi] = points[i]!;
      const [xj, yj] = points[j]!;
      if (yi > cy !== yj > cy) xs.push(xi + ((cy - yi) * (xj - xi)) / (yj - yi));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k]! - 0.5));
      const to = Math.min(width - 1, Math.floor(xs[k + 1]! - 0.5));
      if (to >= from) out.fill(1, gy * width + from, gy * width + to + 1);
    }
  }
  return out;
}
