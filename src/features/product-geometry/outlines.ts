import type { OutlinePoint, TrimOutline } from '@/features/studio/schema/types';

/**
 * Die-cut outlines (Phase 1 flat products), as polygons in the trim box's own 0–1 coordinates
 * (x right, y down). Pure numbers: the 2D canvas clips to them, Print check tests against them,
 * Print check draws them and the 3D slab is extruded from them — one outline, everywhere.
 *
 * Sources:
 * - `ticket`, `arch`, `tag`, `leaf-corners`: the card lab's outlines (aaraprint-3d-lab
 *   business-cards/card-parametric/card-presets.json `outlines` and preset `leaf-matte-350-r6`),
 *   at the lab's sizes and radii. The tag's hole position is not in the lab data: PROVISIONAL.
 * - `leaf-single`, `leaf-double`, `leaf-branch`: PROVISIONAL indicative silhouettes for the Leaf
 *   card's three Leaf Styles. No supplier die line exists yet (BUSINESS_CARD_INTEGRATION_PLAN.md
 *   §1); the printer's die line replaces them.
 */

export type OutlineId = 'ticket' | 'arch' | 'tag' | 'leaf-corners' | 'leaf-single' | 'leaf-double' | 'leaf-branch' | 'award-peak';

export interface OutlineDefinition {
  id: OutlineId;
  label: string;
  /** The outline's own size (mm), at which its radii and notches are defined. */
  widthMm: number;
  heightMm: number;
  provisional: boolean;
  source: string;
}

const LAB = 'card lab card-presets.json';

export const OUTLINES: Readonly<Record<OutlineId, OutlineDefinition>> = {
  ticket: { id: 'ticket', label: 'Ticket', widthMm: 88.9, heightMm: 50.8, provisional: false, source: `${LAB} outlines.ticket_88.9x50.8 (corner 3 mm, notch 4 mm)` },
  arch: { id: 'arch', label: 'Arch', widthMm: 50.8, heightMm: 88.9, provisional: false, source: `${LAB} outlines.arch_50.8x88.9 (corner 3 mm)` },
  tag: { id: 'tag', label: 'Tag', widthMm: 50.8, heightMm: 88.9, provisional: true, source: `${LAB} outlines.tag_50.8x88.9 (chamfer 8 mm, hole 5 mm, corner 3 mm); hole centre 7 mm from the top is PROVISIONAL` },
  'leaf-corners': { id: 'leaf-corners', label: 'Leaf corners', widthMm: 88.9, heightMm: 50.8, provisional: false, source: `${LAB} preset leaf-matte-350-r6 (6 mm radius on two opposite corners)` },
  'leaf-single': { id: 'leaf-single', label: 'Single leaf', widthMm: 76.2, heightMm: 93.13, provisional: true, source: 'PROVISIONAL indicative silhouette; the printer’s die line replaces it' },
  'leaf-double': { id: 'leaf-double', label: 'Double leaf cluster', widthMm: 76.2, heightMm: 93.13, provisional: true, source: 'PROVISIONAL indicative silhouette (two leaves on one stem); the printer’s die line replaces it' },
  'leaf-branch': { id: 'leaf-branch', label: 'Branch silhouette', widthMm: 76.2, heightMm: 93.13, provisional: true, source: 'PROVISIONAL indicative silhouette (three leaves on one stem); the printer’s die line replaces it' },
  'award-peak': { id: 'award-peak', label: 'Peak', widthMm: 140.08, heightMm: 259.4, provisional: true, source: 'PROVISIONAL Blender model BL-15 (scripts/shapes.json, peak), above the base; the supplier’s cut path replaces it' },
};

export function outlineLabel(id: string): string {
  return (OUTLINES as Record<string, OutlineDefinition | undefined>)[id]?.label ?? 'custom';
}

// ------------------------------------------------------------------ Building blocks (mm)

type Pt = [number, number];

/** Points along a circular arc (centre, radius, angles in radians, y down), ends included. */
function arc(cx: number, cy: number, r: number, from: number, to: number, steps: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = from + ((to - from) * i) / steps;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/** A corner: rounded with `r` (> 0), or the bare point. */
function corner(x: number, y: number, r: number, from: number, to: number, cx: number, cy: number): Pt[] {
  return r > 0 ? arc(cx, cy, r, from, to, 10) : [[x, y]];
}

const STEPS = 16;
const HALF_PI = Math.PI / 2;

/** To 0–1 of the outline's own box, rounded to 5 decimals (stable, compact JSON). */
function unit(points: Pt[], w: number, h: number): OutlinePoint[] {
  const r = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1e5) / 1e5;
  const out: OutlinePoint[] = [];
  for (const [x, y] of points) {
    const p: OutlinePoint = [r(x / w), r(y / h)];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (out.length > 1 && first && last && first[0] === last[0] && first[1] === last[1]) out.pop();
  return out;
}

/** A rectangle with each corner's radius (top-left, top-right, bottom-right, bottom-left), clockwise from the top-left. */
function roundedRect(w: number, h: number, [tl, tr, br, bl]: [number, number, number, number]): Pt[] {
  return [
    ...corner(0, 0, tl, Math.PI, Math.PI * 1.5, tl, tl),
    ...corner(w, 0, tr, -HALF_PI, 0, w - tr, tr),
    ...corner(w, h, br, 0, HALF_PI, w - br, h - br),
    ...corner(0, h, bl, HALF_PI, Math.PI, bl, h - bl),
  ];
}

function ticket(w: number, h: number): Pt[] {
  const r = 3;
  const n = 4;
  // Semicircular notches in the middle of the two short sides (the ends of a ticket).
  return [
    ...corner(0, 0, r, Math.PI, Math.PI * 1.5, r, r),
    ...corner(w, 0, r, -HALF_PI, 0, w - r, r),
    ...arc(w, h / 2, n, -HALF_PI, -Math.PI * 1.5, STEPS),
    ...corner(w, h, r, 0, HALF_PI, w - r, h - r),
    ...corner(0, h, r, HALF_PI, Math.PI, r, h - r),
    ...arc(0, h / 2, n, HALF_PI, -HALF_PI, STEPS),
  ];
}

function arch(w: number, h: number): Pt[] {
  const r = 3;
  // A full semicircle across the top, rounded bottom corners.
  return [...arc(w / 2, w / 2, w / 2, Math.PI, Math.PI * 2, STEPS * 2), ...corner(w, h, r, 0, HALF_PI, w - r, h - r), ...corner(0, h, r, HALF_PI, Math.PI, r, h - r)];
}

function tag(w: number, h: number): { outer: Pt[]; hole: Pt[] } {
  const c = 8;
  const r = 3;
  const outer: Pt[] = [[c, 0], [w - c, 0], [w, c], ...corner(w, h, r, 0, HALF_PI, w - r, h - r), ...corner(0, h, r, HALF_PI, Math.PI, r, h - r), [0, c]];
  const hole = arc(w / 2, 7, 2.5, 0, Math.PI * 2, 24).slice(0, -1);
  return { outer, hole };
}

/**
 * One leaf (tip up), as a closed outline in mm: half-width w(t) along the midrib, t from tip (0)
 * to base (1), rotated by `angle` round the base point `(bx, by)`. Convex, so it is star-shaped
 * from any point on its midrib.
 */
function leaf(bx: number, by: number, length: number, width: number, angle: number): Pt[] {
  // Pointed tip (t = 0), widest about a third of the way down, tapering to the stem.
  const half = (t: number) => (width / 2) * Math.sin(Math.PI * Math.pow(t, 0.75));
  const side: Pt[] = [];
  for (let i = 0; i <= 48; i += 1) side.push([half(i / 48), -length * (1 - i / 48)]);
  const ring: Pt[] = [...side.map(([x, y]) => [x, y] as Pt), ...side.reverse().map(([x, y]) => [-x, y] as Pt)];
  const s = Math.sin(angle);
  const k = Math.cos(angle);
  return ring.map(([x, y]) => [bx + x * k - y * s, by + x * s + y * k]);
}

/** Exit distance of a ray from `o` in direction `d` out of a closed ring (largest crossing). */
function exit(ring: Pt[], o: Pt, d: Pt): number {
  let best = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, ay] = ring[i]!;
    const [bx, by] = ring[(i + 1) % ring.length]!;
    const ex = bx - ax;
    const ey = by - ay;
    const det = d[0] * -ey - d[1] * -ex;
    if (Math.abs(det) < 1e-12) continue;
    const t = ((ax - o[0]) * -ey - (ay - o[1]) * -ex) / det;
    const u = (d[0] * (ay - o[1]) - d[1] * (ax - o[0])) / det;
    if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t);
  }
  return best;
}

/**
 * The outline of several leaves joined at one point: every leaf contains `o`, so their union is
 * star-shaped from it and its boundary is the farthest exit along each ray.
 */
function cluster(leaves: Pt[][], o: Pt): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < 360; i += 1) {
    const a = (i / 360) * Math.PI * 2;
    const d: Pt = [Math.cos(a), Math.sin(a)];
    const r = Math.max(...leaves.map((l) => exit(l, o, d)));
    out.push([o[0] + d[0] * r, o[1] + d[1] * r]);
  }
  return out;
}

/** Fit a ring (mm) into a w × h box, keeping its proportions, centred. */
function fit(ring: Pt[], w: number, h: number): Pt[] {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min(w / (x1 - x0), h / (y1 - y0));
  const ox = (w - (x1 - x0) * s) / 2;
  const oy = (h - (y1 - y0) * s) / 2;
  return ring.map(([x, y]) => [ox + (x - x0) * s, oy + (y - y0) * s]);
}

/** A leaf's stem: a short rounded bar below the base, joined to the leaves by the cluster outline. */
function withStem(leaves: Pt[][], base: Pt, stem: number, thickness: number): Pt[][] {
  const t = thickness / 2;
  return [...leaves, [[base[0] - t, base[1] - 2], [base[0] + t, base[1] - 2], [base[0] + t, base[1] + stem], [base[0] - t, base[1] + stem]]];
}

// ------------------------------------------------------------------ Outlines

/** The outline `id` built for a `widthMm × heightMm` trim, in 0–1 of that trim. */
export function buildOutline(id: OutlineId, widthMm: number, heightMm: number): TrimOutline {
  const w = widthMm;
  const h = heightMm;
  switch (id) {
    case 'ticket':
      return { id, points: unit(ticket(w, h), w, h) };
    case 'arch':
      return { id, points: unit(arch(w, h), w, h) };
    case 'tag': {
      const { outer, hole } = tag(w, h);
      return { id, points: unit(outer, w, h), holes: [unit(hole, w, h)] };
    }
    case 'leaf-corners':
      return { id, points: unit(roundedRect(w, h, [6, 0, 6, 0]), w, h) };
    // Stems are short and 6 mm wide, so a die can cut them cleanly.
    case 'leaf-single': {
      const one = leaf(0, 0, 100, 54, 0.12);
      return { id, points: unit(fit(cluster(withStem([one], [0, 0], 7, 6), [0, -10]), w, h), w, h) };
    }
    case 'leaf-double': {
      const pair = [leaf(0, 0, 92, 40, -0.5), leaf(0, 0, 92, 40, 0.5)];
      return { id, points: unit(fit(cluster(withStem(pair, [0, 0], 7, 6), [0, -6]), w, h), w, h) };
    }
    case 'leaf-branch': {
      const three = [leaf(0, 0, 72, 30, -0.95), leaf(0, 0, 96, 38, 0), leaf(0, 0, 72, 30, 0.95)];
      return { id, points: unit(fit(cluster(withStem(three, [0, 0], 9, 6), [0, -5]), w, h), w, h) };
    }
    case 'award-peak':
      return { id, points: unit(awardPeak(w, h), w, h) };
  }
}

/**
 * An award with a sloping roof: its peak left of the middle, the right side taller than the left
 * (BL-15 `peak`: shares of the height). The bottom corners sit in the base, so they stay square.
 */
function awardPeak(w: number, h: number): Pt[] {
  const r = 0.012 * h;
  return [...roundCorner([0, 0.3 * h], [0, h], [w * (0.23 / 0.54), 0], r), ...roundCorner([w * (0.23 / 0.54), 0], [0, 0.3 * h], [w, 0.2 * h], r), ...roundCorner([w, 0.2 * h], [w * (0.23 / 0.54), 0], [w, h], r), [w, h], [0, h]];
}

/** Points rounding the corner at `p` between its neighbours, with radius `r`. */
function roundCorner(p: Pt, from: Pt, to: Pt, r: number): Pt[] {
  const toward = (q: Pt): Pt => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
  };
  const a = toward(from);
  const b = toward(to);
  const half = Math.acos(a[0] * b[0] + a[1] * b[1]) / 2;
  const run = r / Math.tan(half);
  const middle = Math.hypot(a[0] + b[0], a[1] + b[1]);
  const c: Pt = [p[0] + ((a[0] + b[0]) / middle) * (r / Math.sin(half)), p[1] + ((a[1] + b[1]) / middle) * (r / Math.sin(half))];
  const start = Math.atan2(p[1] + a[1] * run - c[1], p[0] + a[0] * run - c[0]);
  let turn = Math.atan2(p[1] + b[1] * run - c[1], p[0] + b[0] * run - c[0]) - start;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  return arc(c[0], c[1], r, start, start + turn, 8);
}

/**
 * The same outline turned a quarter turn clockwise (for a vertical/horizontal swap of its trim):
 * (x, y) in the old box → (1 − y, x) in the new one.
 */
export function rotateOutline(outline: TrimOutline): TrimOutline {
  const turn = (ring: readonly OutlinePoint[]): OutlinePoint[] => ring.map(([x, y]) => [Math.round((1 - y) * 1e5) / 1e5, x] as OutlinePoint);
  return outline.holes ? { id: outline.id, points: turn(outline.points), holes: outline.holes.map(turn) } : { id: outline.id, points: turn(outline.points) };
}
