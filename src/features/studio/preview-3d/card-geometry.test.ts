/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCardGeometry, cardOutline, cornerSegmentsFor, type CardGeometryData } from './card-geometry';

/**
 * The generated business card (BC-1). Its size, shape, faces, UVs and normals; and, where the card
 * lab is checked out next to this repository, the lab's own validated GLB templates
 * (WEB-HANDOFF.md v1.1): the generated card must be the same card, vertex for vertex. The lab is
 * only read.
 */

const LAB = path.resolve('../aaraprint-3d-lab/business-cards/card-parametric/exports/templates');
const MM = 0.001;

const vertex = (g: CardGeometryData, i: number) => ({
  x: g.positions[i * 3]! / MM,
  y: g.positions[i * 3 + 1]! / MM,
  z: g.positions[i * 3 + 2]! / MM,
  n: [g.normals[i * 3]!, g.normals[i * 3 + 1]!, g.normals[i * 3 + 2]!] as const,
  uv: [g.uv[i * 2]!, g.uv[i * 2 + 1]!] as const,
  uv1: [g.uv1[i * 2]!, g.uv1[i * 2 + 1]!] as const,
  uv2: [g.uv2[i * 2]!, g.uv2[i * 2 + 1]!] as const,
});

/** Vertex ids used by a group. */
function groupVertices(g: CardGeometryData, group: 0 | 1 | 2): number[] {
  const { start, count } = g.groups[group];
  return [...new Set(g.index.slice(start, start + count))];
}

/** Volume by the divergence theorem: positive only for a closed, outward-facing surface. */
function volumeMm3(g: CardGeometryData): number {
  let six = 0;
  for (let t = 0; t < g.index.length; t += 3) {
    const [a, b, c] = [g.index[t]!, g.index[t + 1]!, g.index[t + 2]!].map((i) => vertex(g, i));
    six += a!.x * (b!.y * c!.z - b!.z * c!.y) - a!.y * (b!.x * c!.z - b!.z * c!.x) + a!.z * (b!.x * c!.y - b!.y * c!.x);
  }
  return six / 6;
}

function shoelaceMm2(points: { x: number; y: number }[]): number {
  let twice = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    twice += p.x * q.y - q.x * p.y;
  });
  return twice / 2;
}

function bbox(g: CardGeometryData) {
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (let i = 0; i < g.positions.length / 3; i += 1) {
    const v = vertex(g, i);
    box.minX = Math.min(box.minX, v.x);
    box.maxX = Math.max(box.maxX, v.x);
    box.minY = Math.min(box.minY, v.y);
    box.maxY = Math.max(box.maxY, v.y);
    box.minZ = Math.min(box.minZ, v.z);
    box.maxZ = Math.max(box.maxZ, v.z);
  }
  return box;
}

const STANDARD = { widthMm: 88.9, heightMm: 50.8, thicknessMm: 0.43 };

describe('size and proportions', () => {
  for (const size of [
    { name: 'standard 88.9 × 50.8', widthMm: 88.9, heightMm: 50.8, cornerRadiusMm: 0 },
    { name: 'rounded 3 mm', widthMm: 88.9, heightMm: 50.8, cornerRadiusMm: 3 },
    { name: 'rounded 6 mm', widthMm: 88.9, heightMm: 50.8, cornerRadiusMm: 6 },
    { name: 'square 66.04', widthMm: 66.04, heightMm: 66.04, cornerRadiusMm: 0 },
    { name: 'vertical 50.8 × 88.9', widthMm: 50.8, heightMm: 88.9, cornerRadiusMm: 3 },
    { name: 'EU 85 × 55', widthMm: 85, heightMm: 55, cornerRadiusMm: 0 },
  ]) {
    it(`${size.name}: the trim exactly, centred, the stock’s thickness, closed`, () => {
      const g = buildCardGeometry({ ...size, thicknessMm: 0.49 });
      const box = bbox(g);
      expect(box.maxX - box.minX).toBeCloseTo(size.widthMm, 4);
      expect(box.maxY - box.minY).toBeCloseTo(size.heightMm, 4);
      expect((box.maxX - box.minX) / (box.maxY - box.minY)).toBeCloseTo(size.widthMm / size.heightMm, 4);
      expect(box.minX + box.maxX).toBeCloseTo(0, 5);
      expect(box.minY + box.maxY).toBeCloseTo(0, 5);
      expect(box.maxZ).toBeCloseTo(0.245, 5);
      expect(box.minZ).toBeCloseTo(-0.245, 5);
      // Closed and facing out: the volume is the outline's area × the thickness.
      expect(volumeMm3(g)).toBeCloseTo(shoelaceMm2(g.outline) * 0.49, 3);
    });
  }

  it('rejects sizes no card has', () => {
    expect(() => buildCardGeometry({ widthMm: 0, heightMm: 50, thicknessMm: 0.4, cornerRadiusMm: 0 })).toThrow('positive width, height and thickness');
    expect(() => buildCardGeometry({ widthMm: 88.9, heightMm: 50.8, thicknessMm: 0, cornerRadiusMm: 0 })).toThrow('positive width, height and thickness');
  });
});

describe('corners', () => {
  it('square corners: four corners, hard edges (each side its own flat wall)', () => {
    const g = buildCardGeometry({ ...STANDARD, cornerRadiusMm: 0 });
    expect(g.outline).toEqual([
      { x: 44.45, y: 25.4 },
      { x: -44.45, y: 25.4 },
      { x: -44.45, y: -25.4 },
      { x: 44.45, y: -25.4 },
    ]);
    expect(g.cornerSegments).toBe(0);
    expect(g.positions.length / 3).toBe(4 + 4 + 16);
    const wallNormals = new Set(groupVertices(g, 2).map((i) => vertex(g, i).n.join(',')));
    expect(wallNormals).toEqual(new Set(['0,1,0', '-1,0,0', '0,-1,0', '1,0,0']));
  });

  for (const r of [3, 6]) {
    it(`${r} mm corners stay circular, with ≤ 0.5 mm chords, on a standard and a square card`, () => {
      for (const [w, h] of [
        [88.9, 50.8],
        [66.04, 66.04],
      ] as const) {
        const segments = cornerSegmentsFor(r);
        const points = cardOutline(w, h, r, segments);
        const centres = [
          [w / 2 - r, h / 2 - r],
          [-w / 2 + r, h / 2 - r],
          [-w / 2 + r, -h / 2 + r],
          [w / 2 - r, -h / 2 + r],
        ];
        points.forEach((p, i) => {
          const [cx, cy] = centres[Math.floor(i / (segments + 1))]!;
          expect(Math.hypot(p.x - cx!, p.y - cy!)).toBeCloseTo(r, 9);
          // The wall normal is the radius direction (smooth, round shading).
          expect(Math.hypot(p.nx, p.ny)).toBeCloseTo(1, 9);
          expect((p.x - cx!) * p.ny - (p.y - cy!) * p.nx).toBeCloseTo(0, 9);
        });
        const chord = 2 * r * Math.sin(Math.PI / 4 / segments);
        expect(chord).toBeLessThanOrEqual(0.5 + 1e-9);
      }
      // The lab's 12 segments per corner, more for large radii.
      expect(cornerSegmentsFor(3)).toBe(12);
      expect(cornerSegmentsFor(6)).toBe(19);
    });
  }

  it('the outline length is the rounded rectangle’s (straight sides + one full circle)', () => {
    const r = 6;
    const g = buildCardGeometry({ ...STANDARD, cornerRadiusMm: r });
    expect(g.perimeterMm).toBeCloseTo(2 * (88.9 + 50.8) - 8 * r + 2 * Math.PI * r, 1);
  });

  it('a radius never exceeds what the card holds', () => {
    const g = buildCardGeometry({ widthMm: 20, heightMm: 10, thicknessMm: 0.4, cornerRadiusMm: 50 });
    const box = bbox(g);
    expect(box.maxX - box.minX).toBeCloseTo(20, 4);
    expect(box.maxY - box.minY).toBeCloseTo(10, 4);
  });
});

describe('faces, orientation and UVs', () => {
  const g = buildCardGeometry({ ...STANDARD, cornerRadiusMm: 3 });

  it('three groups in the lab’s order: front, back, edge', () => {
    expect(g.groups.map((x) => x.materialIndex)).toEqual([0, 1, 2]);
    expect(g.groups[0].start).toBe(0);
    expect(g.groups[1].start).toBe(g.groups[0].count);
    expect(g.groups[2].start).toBe(g.groups[0].count + g.groups[1].count);
    expect(g.groups[2].start + g.groups[2].count).toBe(g.index.length);
  });

  it('the front faces +Z, the back −Z, the walls outwards', () => {
    for (const i of groupVertices(g, 0)) expect(vertex(g, i)).toMatchObject({ z: expect.closeTo(0.215, 6), n: [0, 0, 1] });
    for (const i of groupVertices(g, 1)) expect(vertex(g, i)).toMatchObject({ z: expect.closeTo(-0.215, 6), n: [0, 0, -1] });
    for (const i of groupVertices(g, 2)) {
      const v = vertex(g, i);
      expect(v.n[2]).toBe(0);
      expect(v.x * v.n[0] + v.y * v.n[1]).toBeGreaterThan(0);
    }
  });

  it('front artwork: the image’s top-left at the card’s top-left, the trim filling the image', () => {
    const front = groupVertices(g, 0).map((i) => vertex(g, i));
    for (const v of front) {
      expect(v.uv[0]).toBeCloseTo((v.x + 44.45) / 88.9, 5);
      expect(v.uv[1]).toBeCloseTo((25.4 - v.y) / 50.8, 5);
    }
    expect(Math.min(...front.map((v) => v.uv[0]))).toBeCloseTo(0, 5);
    expect(Math.max(...front.map((v) => v.uv[0]))).toBeCloseTo(1, 5);
    expect(Math.min(...front.map((v) => v.uv[1]))).toBeCloseTo(0, 5);
    expect(Math.max(...front.map((v) => v.uv[1]))).toBeCloseTo(1, 5);
  });

  it('back artwork reads upright once the card is turned over left to right (mirrored in u)', () => {
    const back = groupVertices(g, 1).map((i) => vertex(g, i));
    for (const v of back) {
      // Seen from behind, +x is on the viewer’s left: the image's left edge is there.
      expect(v.uv[0]).toBeCloseTo((44.45 - v.x) / 88.9, 5);
      expect(v.uv[1]).toBeCloseTo((25.4 - v.y) / 50.8, 5);
    }
  });

  it('with a print file’s bleed, the trim sits inside the image (the lab’s mapping)', () => {
    const bled = buildCardGeometry({ ...STANDARD, cornerRadiusMm: 0, artBleedMm: 3 });
    const corner = groupVertices(bled, 0)
      .map((i) => vertex(bled, i))
      .find((v) => v.x < 0 && v.y > 0)!;
    expect(corner.uv[0]).toBeCloseTo(3 / 94.9, 5);
    expect(corner.uv[1]).toBeCloseTo(3 / 56.8, 5);
  });

  it('substrate UVs are real millimetres / 100, the same on every card size', () => {
    for (const i of groupVertices(g, 0)) {
      const v = vertex(g, i);
      expect(v.uv1[0]).toBeCloseTo(v.x / 100, 6);
      expect(v.uv1[1]).toBeCloseTo(1 - v.y / 100, 6);
    }
  });

  it('edge UVs run round the outline (seam-safe), 0 at the front face and 1 at the back', () => {
    const walls = groupVertices(g, 2).map((i) => vertex(g, i));
    for (const v of walls) expect(v.uv2[1]).toBe(v.z > 0 ? 0 : 1);
    const us = walls.map((v) => v.uv2[0]);
    expect(Math.min(...us)).toBe(0);
    expect(Math.max(...us)).toBeCloseTo(g.perimeterMm / 100, 6);
  });
});

// ------------------------------------------------------------------ the lab's templates

interface Prim {
  material: string;
  verts: { p: number[]; n: number[]; uv: number[]; uv1: number[]; uv2: number[] }[];
}

/** The lab GLB's three primitives, with the vertices each one uses (metres → mm). */
function readLabTemplate(file: string): Prim[] {
  const data = fs.readFileSync(path.join(LAB, file));
  const jsonLength = data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + jsonLength)) as {
    accessors: { bufferView: number; byteOffset?: number; count: number; type: 'SCALAR' | 'VEC2' | 'VEC3'; componentType: number }[];
    bufferViews: { byteOffset?: number; byteStride?: number }[];
    materials: { name: string }[];
    meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  };
  const bin = 20 + jsonLength + 8;
  const read = (i: number): number[][] => {
    const a = gltf.accessors[i]!;
    const view = gltf.bufferViews[a.bufferView]!;
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const size = a.componentType === 5126 || a.componentType === 5125 ? 4 : 2;
    const stride = view.byteStride || width * size;
    const base = bin + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, k) =>
      Array.from({ length: width }, (__, c) => {
        const at = base + k * stride + c * size;
        return a.componentType === 5126 ? data.readFloatLE(at) : a.componentType === 5125 ? data.readUInt32LE(at) : data.readUInt16LE(at);
      }),
    );
  };
  return gltf.meshes[0]!.primitives.map((prim) => {
    const used = [...new Set(read(prim.indices).map((x) => x[0]!))];
    const [P, N, U0, U1, U2] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1', 'TEXCOORD_2'].map((k) => read(prim.attributes[k]!));
    return { material: gltf.materials[prim.material]!.name, verts: used.map((i) => ({ p: P![i]!.map((c) => c / MM), n: N![i]!, uv: U0![i]!, uv1: U1![i]!, uv2: U2![i]! })) };
  });
}

describe.runIf(fs.existsSync(LAB))('the card lab’s templates (WEB-HANDOFF.md v1.1), vertex for vertex', () => {
  for (const [file, widthMm, heightMm, cornerRadiusMm] of [
    ['card_flat_88.9x50.8_r0.glb', 88.9, 50.8, 0],
    ['card_flat_88.9x50.8_r3.glb', 88.9, 50.8, 3],
    ['card_flat_88.9x50.8_r6.glb', 88.9, 50.8, 6],
    ['card_flat_85x55_r0.glb', 85, 55, 0],
    ['card_flat_63.5x63.5_r3.glb', 63.5, 63.5, 3],
  ] as const) {
    it(`${file}: same faces, positions and artwork, substrate and edge UVs`, () => {
      const lab = readLabTemplate(file);
      // The lab's templates: authored 1 mm thick, a 3 mm print bleed, 12 segments per corner.
      const g = buildCardGeometry({ widthMm, heightMm, thicknessMm: 1, cornerRadiusMm, artBleedMm: 3, minCornerSegments: 12, maxCornerChordMm: Infinity });
      expect(lab.map((p) => p.material)).toEqual(['AP_Front', 'AP_Back', 'AP_Edge']);
      ([0, 1, 2] as const).forEach((group) => {
        const ours = groupVertices(g, group).map((i) => vertex(g, i));
        const theirs = lab[group]!.verts;
        expect(ours.length, `${file} group ${group} vertex count`).toBe(theirs.length);
        for (const t of theirs) {
          // Every lab vertex has a twin here at the same place, with the same UVs (μm / 1e-4).
          const twin = ours.find(
            (o) =>
              Math.abs(o.x - t.p[0]!) < 1e-3 &&
              Math.abs(o.y - t.p[1]!) < 1e-3 &&
              Math.abs(o.z - t.p[2]!) < 1e-3 &&
              Math.abs(o.uv[0] - t.uv[0]!) < 1e-4 &&
              Math.abs(o.uv[1] - t.uv[1]!) < 1e-4 &&
              Math.abs(o.uv1[0] - t.uv1[0]!) < 1e-4 &&
              Math.abs(o.uv1[1] - t.uv1[1]!) < 1e-4 &&
              Math.abs(o.uv2[0] - t.uv2[0]!) < 1e-4 &&
              Math.abs(o.uv2[1] - t.uv2[1]!) < 1e-4 &&
              // The same direction: at a square corner two walls share a place and UVs, not a normal.
              o.n[0] * t.n[0]! + o.n[1] * t.n[1]! + o.n[2] * t.n[2]! > 0.99,
          );
          expect(twin, `${file} group ${group}: no twin for ${JSON.stringify(t)}`).toBeDefined();
        }
      });
    });
  }
});
