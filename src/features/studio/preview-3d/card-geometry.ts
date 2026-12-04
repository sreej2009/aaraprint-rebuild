/**
 * The business card's geometry, generated in the browser (BC-1). Pure arithmetic into typed
 * arrays, no three.js, so it is tested without WebGL; `card-3d-preview.tsx` wraps it in a
 * BufferGeometry.
 *
 * It follows the card lab's web contract (WEB-HANDOFF.md v1.1 §2) so lab templates can check it:
 * - metres; front faces +Z, top is +Y; centred on the trim; thickness centred on z = 0;
 * - one mesh, three groups in this order: 0 Front, 1 Back, 2 Edge (the side walls);
 * - `uv` (TEXCOORD_0) artwork: the trim box inside the artwork image, `artBleedMm` wide margins
 *   (0 for the Studio's trim-sized canvases, 3 for the lab's print files); v = 0 at the top of the
 *   image. The back is mirrored in u (head-to-head: turned over left to right, it reads upright);
 * - `uv1` (TEXCOORD_1) substrate: (x, 1 − y) / 100 mm, so paper grain is the same physical size on
 *   every card (the edges use (perimeter, 1 − z) / 100 mm);
 * - `uv2` (TEXCOORD_2) edge: u = distance along the outline / 100 mm, v = 0 at the front face and
 *   1 at the back face; the outline starts where the top-right corner begins and runs anticlockwise.
 * - Caps are flat; walls are smooth round the corners (exact radial normals) and hard where they
 *   meet the caps. A square-cornered card has hard corners (each side its own vertices).
 *
 * Artwork is the caps' own texture, so there is no decal layer and nothing to z-fight.
 */

export interface CardGeometryInput {
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  cornerRadiusMm: number;
  /** Margin of the artwork image around the trim, in mm (0: the image is the trim). */
  artBleedMm?: number;
  minCornerSegments?: number;
  maxCornerChordMm?: number;
}

export interface CardGeometryGroup {
  start: number;
  count: number;
  materialIndex: 0 | 1 | 2;
}

export interface CardGeometryData {
  /** xyz in metres. */
  positions: Float32Array;
  normals: Float32Array;
  uv: Float32Array;
  uv1: Float32Array;
  uv2: Float32Array;
  index: Uint32Array;
  groups: [CardGeometryGroup, CardGeometryGroup, CardGeometryGroup];
  /** Outline points in mm (anticlockwise from the top-right corner), and its length. */
  outline: { x: number; y: number }[];
  perimeterMm: number;
  cornerSegments: number;
}

const MM = 0.001;
const UV_MM = 100;

interface OutlinePoint {
  x: number;
  y: number;
  /** Outward normal, for smooth walls (rounded outlines). */
  nx: number;
  ny: number;
}

/** Segments per quarter circle: at least `min`, and chords no longer than `maxChord`. */
export function cornerSegmentsFor(radiusMm: number, min = 12, maxChordMm = 0.5): number {
  if (radiusMm <= 0) return 0;
  return Math.max(min, Math.ceil(((Math.PI / 2) * radiusMm) / maxChordMm));
}

/**
 * The trim outline, anticlockwise seen from the front, starting where the top-right corner begins.
 * Rounded: four quarter circles (their ends join the straight sides). Square: the four corners.
 */
export function cardOutline(widthMm: number, heightMm: number, radiusMm: number, segments: number): OutlinePoint[] {
  const w = widthMm / 2;
  const h = heightMm / 2;
  if (radiusMm <= 0 || segments <= 0) {
    return [
      { x: w, y: h, nx: 0, ny: 0 },
      { x: -w, y: h, nx: 0, ny: 0 },
      { x: -w, y: -h, nx: 0, ny: 0 },
      { x: w, y: -h, nx: 0, ny: 0 },
    ];
  }
  const r = radiusMm;
  const centres: [number, number][] = [
    [w - r, h - r],
    [-w + r, h - r],
    [-w + r, -h + r],
    [w - r, -h + r],
  ];
  const points: OutlinePoint[] = [];
  centres.forEach(([cx, cy], corner) => {
    for (let i = 0; i <= segments; i += 1) {
      const angle = (corner + i / segments) * (Math.PI / 2);
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      points.push({ x: cx + r * nx, y: cy + r * ny, nx, ny });
    }
  });
  return points;
}

/** Build the card. Throws for sizes no card can have (the caller keeps the Preview on 2D). */
export function buildCardGeometry(input: CardGeometryInput): CardGeometryData {
  const { widthMm: W, heightMm: H, thicknessMm: T } = input;
  if (!(W > 0 && H > 0 && T > 0)) throw new Error('A card needs a positive width, height and thickness');
  const bleed = Math.max(0, input.artBleedMm ?? 0);
  const radius = Math.max(0, Math.min(input.cornerRadiusMm, Math.min(W, H) / 2 - 0.01));
  const segments = cornerSegmentsFor(radius, input.minCornerSegments ?? 12, input.maxCornerChordMm ?? 0.5);
  const outline = cardOutline(W, H, radius, segments);
  const rounded = segments > 0;

  const positions: number[] = [];
  const normals: number[] = [];
  const uv: number[] = [];
  const uv1: number[] = [];
  const uv2: number[] = [];
  const index: number[] = [];

  const artU = (x: number, mirrored: boolean) => (mirrored ? W / 2 + bleed - x : x + W / 2 + bleed) / (W + 2 * bleed);
  const artV = (y: number) => (H / 2 + bleed - y) / (H + 2 * bleed);
  const push = (x: number, y: number, z: number, n: [number, number, number], a: [number, number], s: [number, number], e: [number, number]) => {
    positions.push(x * MM, y * MM, z * MM);
    normals.push(...n);
    uv.push(...a);
    uv1.push(...s);
    uv2.push(...e);
    return positions.length / 3 - 1;
  };

  // Caps: convex outlines, so a fan from the first point (front anticlockwise, back reversed).
  const cap = (front: boolean) => {
    const z = front ? T / 2 : -T / 2;
    const first = positions.length / 3;
    for (const p of outline) push(p.x, p.y, z, [0, 0, front ? 1 : -1], [artU(p.x, !front), artV(p.y)], [p.x / UV_MM, 1 - p.y / UV_MM], [0, 1]);
    const start = index.length;
    for (let i = 1; i < outline.length - 1; i += 1) {
      if (front) index.push(first, first + i, first + i + 1);
      else index.push(first, first + i + 1, first + i);
    }
    return { start, count: index.length - start };
  };
  const frontGroup = cap(true);
  const backGroup = cap(false);

  // Walls: one quad per outline segment, from the front face (v 0) to the back face (v 1).
  const edgeStart = index.length;
  const wallVertex = (p: { x: number; y: number }, s: number, front: boolean, n: [number, number, number]) => {
    const z = front ? T / 2 : -T / 2;
    return push(p.x, p.y, z, n, [artU(p.x, false), artV(p.y)], [s / UV_MM, 1 - z / UV_MM], [s / UV_MM, front ? 0 : 1]);
  };
  let perimeter = 0;
  if (rounded) {
    // Smooth round the corners: one pair of vertices per outline point, the first repeated at the
    // end (u = perimeter) so the edge strip's seam is clean.
    const ring = [...outline, outline[0]!];
    const pairs: [number, number][] = [];
    ring.forEach((p, i) => {
      if (i > 0) perimeter += Math.hypot(p.x - ring[i - 1]!.x, p.y - ring[i - 1]!.y);
      const n: [number, number, number] = [p.nx, p.ny, 0];
      pairs.push([wallVertex(p, perimeter, true, n), wallVertex(p, perimeter, false, n)]);
    });
    for (let i = 0; i < pairs.length - 1; i += 1) {
      const [f0, b0] = pairs[i]!;
      const [f1, b1] = pairs[i + 1]!;
      index.push(f0, b0, b1, f0, b1, f1);
    }
  } else {
    // Square corners: each side has its own four vertices and its own flat normal.
    for (let i = 0; i < outline.length; i += 1) {
      const a = outline[i]!;
      const b = outline[(i + 1) % outline.length]!;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const n: [number, number, number] = [(b.y - a.y) / length, -(b.x - a.x) / length, 0];
      const f0 = wallVertex(a, perimeter, true, n);
      const b0 = wallVertex(a, perimeter, false, n);
      perimeter += length;
      const f1 = wallVertex(b, perimeter, true, n);
      const b1 = wallVertex(b, perimeter, false, n);
      index.push(f0, b0, b1, f0, b1, f1);
    }
  }
  const edgeGroup = { start: edgeStart, count: index.length - edgeStart };

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uv: new Float32Array(uv),
    uv1: new Float32Array(uv1),
    uv2: new Float32Array(uv2),
    index: new Uint32Array(index),
    groups: [
      { ...frontGroup, materialIndex: 0 },
      { ...backGroup, materialIndex: 1 },
      { ...edgeGroup, materialIndex: 2 },
    ],
    outline: outline.map(({ x, y }) => ({ x, y })),
    perimeterMm: perimeter,
    cornerSegments: segments,
  };
}
