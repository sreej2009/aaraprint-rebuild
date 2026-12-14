import { describe, expect, it } from 'vitest';
import { buildOutline } from '@/features/product-geometry/outlines';
import { buildCardGeometry, type CardGeometryData } from './card-geometry';

/**
 * Outlined slabs (Phase 1): circle and oval cards, die-cut cards (leaf, ticket, tag…), round
 * stickers and labels. The same contract as the rectangular card (front, back, edge groups; front
 * art upright; back mirrored), with any outline and holes. Rectangles and rounded rectangles are
 * not touched by this (card-geometry.test.ts checks them against the card lab, vertex for vertex).
 */

const MM = 0.001;
const T = 0.43;

const at = (g: CardGeometryData, i: number) => ({ x: g.positions[i * 3]! / MM, y: g.positions[i * 3 + 1]! / MM, z: g.positions[i * 3 + 2]! / MM });

/**
 * Signed area (mm², +Z facing positive) and how many triangles face the wrong way, per group.
 * Slivers between nearly collinear outline points (~1e-7 mm², float32 rounding) don't count.
 */
function faces(g: CardGeometryData, group: 0 | 1) {
  const { start, count } = g.groups[group];
  let area = 0;
  let wrong = 0;
  for (let t = start; t < start + count; t += 3) {
    const [a, b, c] = [g.index[t]!, g.index[t + 1]!, g.index[t + 2]!].map((i) => at(g, i));
    const z = ((b!.x - a!.x) * (c!.y - a!.y) - (b!.y - a!.y) * (c!.x - a!.x)) / 2;
    area += z;
    if (group === 0 ? z < -1e-4 : z > 1e-4) wrong += 1;
  }
  return { area, wrong };
}

function volumeMm3(g: CardGeometryData): number {
  let six = 0;
  for (let t = 0; t < g.index.length; t += 3) {
    const [a, b, c] = [g.index[t]!, g.index[t + 1]!, g.index[t + 2]!].map((i) => at(g, i));
    six += a!.x * (b!.y * c!.z - b!.z * c!.y) - a!.y * (b!.x * c!.z - b!.z * c!.x) + a!.z * (b!.x * c!.y - b!.y * c!.x);
  }
  return six / 6;
}

function box(g: CardGeometryData) {
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (let i = 0; i < g.positions.length / 3; i += 1) {
    const v = at(g, i);
    b.minX = Math.min(b.minX, v.x);
    b.maxX = Math.max(b.maxX, v.x);
    b.minY = Math.min(b.minY, v.y);
    b.maxY = Math.max(b.maxY, v.y);
    b.minZ = Math.min(b.minZ, v.z);
    b.maxZ = Math.max(b.maxZ, v.z);
  }
  return b;
}

/** Shoelace area of a unit ring scaled to W × H mm. */
function ringArea(points: readonly (readonly [number, number])[], W: number, H: number): number {
  let twice = 0;
  points.forEach(([u, v], i) => {
    const [u2, v2] = points[(i + 1) % points.length]!;
    twice += u * W * (v2 * H) - u2 * W * (v * H);
  });
  return Math.abs(twice / 2);
}

function closedAndConsistent(g: CardGeometryData, capArea: number) {
  const front = faces(g, 0);
  const back = faces(g, 1);
  expect(front.wrong, 'front triangles face +Z').toBe(0);
  expect(back.wrong, 'back triangles face −Z').toBe(0);
  expect(front.area).toBeCloseTo(capArea, 0);
  expect(-back.area).toBeCloseTo(capArea, 0);
  // A closed, outward-facing slab: volume = cap area × thickness.
  expect(volumeMm3(g) / (capArea * T)).toBeCloseTo(1, 2);
  for (const i of g.index) expect(i).toBeLessThan(g.positions.length / 3);
}

describe('ellipse outlines', () => {
  it('a 65 mm circle card: round, the size asked for, closed, faces the right way', () => {
    const g = buildCardGeometry({ widthMm: 65, heightMm: 65, thicknessMm: T, cornerRadiusMm: 0, outline: { kind: 'ellipse' } });
    const b = box(g);
    expect(b.maxX - b.minX).toBeCloseTo(65, 1);
    expect(b.maxY - b.minY).toBeCloseTo(65, 1);
    expect(b.maxZ - b.minZ).toBeCloseTo(T, 3);
    closedAndConsistent(g, (Math.PI * 65 * 65) / 4);
    // Every outline point on the circle; chords short enough to look round.
    for (const p of g.outline) expect(Math.hypot(p.x, p.y)).toBeCloseTo(32.5, 3);
    expect(g.outline.length).toBeGreaterThanOrEqual(64);
    expect(g.perimeterMm).toBeCloseTo(Math.PI * 65, 0);
  });

  it('an elongated oval 101.6 × 50.8', () => {
    const g = buildCardGeometry({ widthMm: 101.6, heightMm: 50.8, thicknessMm: T, cornerRadiusMm: 0, outline: { kind: 'ellipse' } });
    const b = box(g);
    expect(b.maxX - b.minX).toBeCloseTo(101.6, 1);
    expect(b.maxY - b.minY).toBeCloseTo(50.8, 1);
    closedAndConsistent(g, (Math.PI * 101.6 * 50.8) / 4);
  });

  it('front art: the trim box’s top-left is uv (0, 0); the back is mirrored left to right', () => {
    const g = buildCardGeometry({ widthMm: 60, heightMm: 40, thicknessMm: T, cornerRadiusMm: 0, outline: { kind: 'ellipse' } });
    const { start, count } = g.groups[0];
    for (const i of new Set(g.index.slice(start, start + count))) {
      const p = at(g, i);
      expect(g.uv[i * 2]!).toBeCloseTo((p.x + 30) / 60, 5);
      expect(g.uv[i * 2 + 1]!).toBeCloseTo((20 - p.y) / 40, 5);
    }
    const back = g.groups[1];
    for (const i of new Set(g.index.slice(back.start, back.start + back.count))) expect(g.uv[i * 2]!).toBeCloseTo((30 - at(g, i).x) / 60, 5);
  });
});

describe('die-cut path outlines (card lab and leaf outlines)', () => {
  for (const [id, W, H] of [
    ['leaf-single', 50.8, 88.9],
    ['leaf-double', 76.2, 93.1],
    ['leaf-branch', 88.9, 50.8],
    ['ticket', 88.9, 50.8],
    ['arch', 50.8, 88.9],
    ['leaf-corners', 88.9, 50.8],
  ] as const) {
    it(`${id}: the outline’s own area, closed, inside the trim box`, () => {
      const outline = buildOutline(id, W, H);
      const g = buildCardGeometry({ widthMm: W, heightMm: H, thicknessMm: T, cornerRadiusMm: 0, outline: { kind: 'path', points: outline.points } });
      const b = box(g);
      expect(b.minX).toBeGreaterThanOrEqual(-W / 2 - 1e-3);
      expect(b.maxX).toBeLessThanOrEqual(W / 2 + 1e-3);
      expect(b.minY).toBeGreaterThanOrEqual(-H / 2 - 1e-3);
      expect(b.maxY).toBeLessThanOrEqual(H / 2 + 1e-3);
      // It fills the box in at least one direction (fitted, centred).
      expect(Math.max((b.maxX - b.minX) / W, (b.maxY - b.minY) / H)).toBeGreaterThan(0.99);
      closedAndConsistent(g, ringArea(outline.points, W, H));
    });
  }

  it('tag: the string hole is cut through (front, back and its own wall)', () => {
    const outline = buildOutline('tag', 50.8, 88.9);
    expect(outline.holes).toHaveLength(1);
    const g = buildCardGeometry({ widthMm: 50.8, heightMm: 88.9, thicknessMm: T, cornerRadiusMm: 0, outline: { kind: 'path', points: outline.points, holes: outline.holes } });
    const hole = ringArea(outline.holes![0]!, 50.8, 88.9);
    expect(hole).toBeCloseTo(Math.PI * 2.5 * 2.5, 0);
    closedAndConsistent(g, ringArea(outline.points, 50.8, 88.9) - hole);
    // No front triangle covers the hole's centre (7 mm below the top edge, centred).
    const cy = 88.9 / 2 - 7;
    const { start, count } = g.groups[0];
    for (let t = start; t < start + count; t += 3) {
      const [a, b, c] = [g.index[t]!, g.index[t + 1]!, g.index[t + 2]!].map((i) => at(g, i));
      const sign = (p: { x: number; y: number }, q: { x: number; y: number }) => (q.x - p.x) * (cy - p.y) - (q.y - p.y) * (0 - p.x);
      const s = [sign(a!, b!), sign(b!, c!), sign(c!, a!)];
      expect(s.every((v) => v > 0) || s.every((v) => v < 0), 'a triangle over the hole').toBe(false);
    }
  });
});

describe('rectangles are unchanged', () => {
  it('no outline: the same geometry as before Phase 1 (outline undefined is not an outline)', () => {
    const a = buildCardGeometry({ widthMm: 88.9, heightMm: 50.8, thicknessMm: T, cornerRadiusMm: 3 });
    const b = buildCardGeometry({ widthMm: 88.9, heightMm: 50.8, thicknessMm: T, cornerRadiusMm: 3, outline: undefined });
    expect(Array.from(b.positions)).toEqual(Array.from(a.positions));
    expect(Array.from(b.index)).toEqual(Array.from(a.index));
    expect(a.cornerSegments).toBeGreaterThan(0);
  });
});
