/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { bakeCardEdge, edgeAt, linearToSrgb, type CardEdgeRecipe } from './card-edge';
import { CARD_MODEL, cardEdgeRecipe } from './card-model';

/**
 * The cut edge's strip (BC-2): layers, core, bond line and film across the thickness. Where the
 * card lab is checked out next to this repository, its exported strips are the reference: the
 * port must bake the same pixels from the same recipe. The lab is only read.
 */

const LAB = path.resolve('../aaraprint-3d-lab/business-cards/card-parametric');
const ROWS = 256;

/** sRGB bytes of row `r`, and its roughness byte. */
const row = (strip: ReturnType<typeof bakeCardEdge>, r: number) => ({
  rgb: [...strip.colour.slice(r * strip.width * 4, r * strip.width * 4 + 3)],
  roughness: strip.roughness[r * strip.width * 4 + 1]!,
});
const srgbByte = (linear: number) => Math.round(linearToSrgb(linear) * 255);

const PLAIN: CardEdgeRecipe = {
  frontRgb: [0.9, 0.9, 0.89],
  coreRgb: [0.9, 0.9, 0.89],
  backRgb: [0.9, 0.9, 0.89],
  coreFraction: 0,
  plyLine: 0,
  filmFraction: 0,
  roughness: 0.9,
  filmRoughness: 0.35,
};

describe('the edge strip', () => {
  it('is 8 × 256, every column the same, opaque, never metallic', () => {
    const strip = bakeCardEdge({ ...PLAIN, coreRgb: [0.02, 0.02, 0.02], coreFraction: 0.2, plyLine: 0.15 });
    expect([strip.width, strip.height]).toEqual([8, 256]);
    expect(strip.colour).toHaveLength(8 * 256 * 4);
    for (let r = 0; r < ROWS; r += 1) {
      const first = [...strip.colour.slice(r * 32, r * 32 + 4)];
      for (let c = 1; c < 8; c += 1) expect([...strip.colour.slice(r * 32 + c * 4, r * 32 + c * 4 + 4)]).toEqual(first);
      expect(first[3]).toBe(255);
      expect(strip.roughness[r * 32 + 2]).toBe(0); // B: metalness
    }
  });

  it('one sheet: the stock colour all through, no line', () => {
    const strip = bakeCardEdge(PLAIN);
    const colours = new Set(Array.from({ length: ROWS }, (_, r) => row(strip, r).rgb.join()));
    expect([...colours]).toEqual([[srgbByte(0.9), srgbByte(0.9), srgbByte(0.89)].join()]);
  });

  it('two layers: one faint bond line, in the middle of the thickness only', () => {
    const strip = bakeCardEdge({ ...PLAIN, plyLine: 0.15 });
    const darker = Array.from({ length: ROWS }, (_, r) => r).filter((r) => row(strip, r).rgb[0]! < srgbByte(0.9));
    expect(darker.length).toBeGreaterThan(0);
    expect(darker.every((r) => Math.abs(r + 0.5 - ROWS / 2) <= 0.012 * ROWS + 0.5)).toBe(true);
    // Faint: 15 % of the way to the lab's 0.05 grey, nowhere near black.
    expect(Math.min(...darker.map((r) => row(strip, r).rgb[0]!))).toBe(srgbByte(0.9 + (0.05 - 0.9) * 0.15));
  });

  it('a black core: centred, its share of the thickness, white layers either side', () => {
    const strip = bakeCardEdge({ ...PLAIN, coreRgb: [0.02, 0.02, 0.022], coreFraction: 0.2, plyLine: 0.15 });
    const black = Array.from({ length: ROWS }, (_, r) => r).filter((r) => row(strip, r).rgb[0]! < 60);
    expect(black.length).toBeGreaterThanOrEqual(Math.floor(0.2 * ROWS) - 1);
    expect(black.length).toBeLessThanOrEqual(Math.ceil(0.2 * ROWS) + 8); // + the bond lines at its sides
    expect((Math.min(...black) + Math.max(...black) + 1) / 2).toBeCloseTo(ROWS / 2, 0);
    expect(row(strip, 10).rgb).toEqual([srgbByte(0.9), srgbByte(0.9), srgbByte(0.89)]);
    expect(row(strip, ROWS - 10).rgb).toEqual([srgbByte(0.9), srgbByte(0.9), srgbByte(0.89)]);
  });

  it('row 0 is the front face: a front layer of its own colour shows there', () => {
    const strip = bakeCardEdge({ ...PLAIN, frontRgb: [0.07, 0.12, 0.24] });
    expect(row(strip, 0).rgb).toEqual([srgbByte(0.07), srgbByte(0.12), srgbByte(0.24)]);
    expect(row(strip, ROWS - 1).rgb).toEqual([srgbByte(0.9), srgbByte(0.9), srgbByte(0.89)]);
    expect(edgeAt({ ...PLAIN, frontRgb: [1, 0, 0] }, 0.99).rgb).toEqual([1, 0, 0]);
  });

  it('lamination film: smoother bands at both faces, film / thickness wide; colour unchanged', () => {
    const strip = bakeCardEdge({ ...PLAIN, filmFraction: 0.025 / 0.43, filmRoughness: 0.08 });
    const film = Array.from({ length: ROWS }, (_, r) => r).filter((r) => row(strip, r).roughness === Math.round(0.08 * 255));
    expect(film.length).toBe(2 * Math.round((0.025 / 0.43) * ROWS));
    expect(film.filter((r) => r < ROWS / 2).length).toBe(film.length / 2);
    expect(row(strip, ROWS / 2).roughness).toBe(Math.round(0.9 * 255));
    expect(new Set(Array.from({ length: ROWS }, (_, r) => row(strip, r).rgb.join())).size).toBe(1);
  });
});

describe('each card’s edge', () => {
  it('single-sheet BC-1 cards: their stock colour, no bond line, no core; film bands when laminated', () => {
    const gloss = cardEdgeRecipe('coated_350', 'gloss_lam', null, 0.43);
    expect(gloss).toEqual({
      frontRgb: [0.9, 0.9, 0.89],
      coreRgb: [0.9, 0.9, 0.89],
      backRgb: [0.9, 0.9, 0.89],
      coreFraction: 0,
      plyLine: 0,
      filmFraction: 0.025 / 0.43,
      roughness: 0.9,
      filmRoughness: 0.08,
    });
    expect(cardEdgeRecipe('coated_350', 'matte_lam', null, 0.43).filmRoughness).toBe(0.35);
    expect(cardEdgeRecipe('uncoated_300', 'uncoated', null, 0.4).filmFraction).toBe(0);
    expect(cardEdgeRecipe('linen_300', 'uncoated', null, 0.42).frontRgb).toEqual([0.88, 0.86, 0.8]);
    // Premium Plus 600gsm stays one sheet until the supplier confirms its layers: no guessed bond line.
    expect(cardEdgeRecipe('coated_600', 'matte_lam', null, 0.7)).toMatchObject({ plyLine: 0, coreFraction: 0 });
  });

  it('Extra Thick: two layers with a bond line; Black Core adds the black core', () => {
    expect(cardEdgeRecipe('duplex_350x2', 'uncoated', null, 0.813)).toMatchObject({ plyLine: 0.15, coreFraction: 0, filmFraction: 0 });
    expect(cardEdgeRecipe('duplex_350x2', 'uncoated', 'black', 0.813)).toMatchObject({
      plyLine: 0.15,
      coreFraction: CARD_MODEL.cores.black.fraction,
      coreRgb: CARD_MODEL.cores.black.rgbLinear,
      frontRgb: [0.9, 0.9, 0.89],
      backRgb: [0.9, 0.9, 0.89],
    });
  });
});

// ------------------------------------------------------------------ the lab's exported strips

/** An 8-bit RGB PNG's pixels (the lab's strips), rows top to bottom. */
function decodeRgbPng(png: Buffer): { width: number; height: number; rows: number[][][] } {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (png[24] !== 8 || png[25] !== 2) throw new Error('expected 8-bit RGB');
  const chunks: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.toString('ascii', at + 4, at + 8) === 'IDAT') chunks.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const stride = width * 3;
  const rows: number[][][] = [];
  let previous = new Array<number>(stride).fill(0);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]!;
    const line = Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    const out: number[] = [];
    for (let i = 0; i < stride; i += 1) {
      const a = i >= 3 ? out[i - 3]! : 0;
      const b = previous[i]!;
      const c = i >= 3 ? previous[i - 3]! : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const predictor = [0, a, b, (a + b) >> 1, paeth][filter]!;
      out.push((line[i]! + predictor) & 255);
    }
    rows.push(Array.from({ length: width }, (_, x) => out.slice(x * 3, x * 3 + 3)));
    previous = out;
  }
  return { width, height, rows };
}

/** The edge material's two strips inside a lab reference GLB. */
function labEdgeStrips(file: string) {
  const data = fs.readFileSync(path.join(LAB, 'exports/reference', file));
  const jsonLength = data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + jsonLength)) as {
    materials: { name: string; pbrMetallicRoughness: { baseColorTexture: { index: number; texCoord: number }; metallicRoughnessTexture: { index: number } } }[];
    textures: { source: number }[];
    images: { bufferView: number }[];
    bufferViews: { byteOffset?: number; byteLength: number }[];
  };
  const bin = 20 + jsonLength + 8;
  const image = (textureIndex: number) => {
    const view = gltf.bufferViews[gltf.images[gltf.textures[textureIndex]!.source]!.bufferView]!;
    return decodeRgbPng(data.subarray(bin + (view.byteOffset ?? 0), bin + (view.byteOffset ?? 0) + view.byteLength));
  };
  const edge = gltf.materials.find((m) => m.name.startsWith('AP_Edge'))!;
  expect(edge.pbrMetallicRoughness.baseColorTexture.texCoord).toBe(2); // uv2, as ours
  return { colour: image(edge.pbrMetallicRoughness.baseColorTexture.index), mr: image(edge.pbrMetallicRoughness.metallicRoughnessTexture.index) };
}

/** A lab preset's edge recipe, built exactly as 04_presets_scene.py builds it (no paint). */
function labRecipe(presetId: string): CardEdgeRecipe {
  type Lab = {
    stocks: Record<string, { caliper_mm: number; edge_rgb: [number, number, number] }>;
    finishes: Record<string, { film_mm: number; coat_weight: number }>;
    edges: Record<string, { top_rgb?: number[]; core_rgb?: number[]; bottom_rgb?: number[]; core_fraction?: number; ply_line?: number }>;
    presets: { id: string; stock: string; finish: string; edge?: string }[];
  };
  const lab = JSON.parse(fs.readFileSync(path.join(LAB, 'card-presets.json'), 'utf8')) as Lab;
  const preset = lab.presets.find((p) => p.id === presetId)!;
  const stock = lab.stocks[preset.stock]!;
  const finish = lab.finishes[preset.finish]!;
  const thickness = Math.round((stock.caliper_mm + (finish.film_mm > 0 ? 2 : 0) * finish.film_mm) * 1e4) / 1e4;
  const edge = { top_rgb: stock.edge_rgb, core_rgb: stock.edge_rgb, bottom_rgb: stock.edge_rgb, core_fraction: 0, ply_line: 0, ...(preset.edge ? lab.edges[preset.edge] : {}) };
  return {
    frontRgb: edge.top_rgb as unknown as [number, number, number],
    coreRgb: edge.core_rgb as unknown as [number, number, number],
    backRgb: edge.bottom_rgb as unknown as [number, number, number],
    coreFraction: edge.core_fraction,
    plyLine: edge.ply_line,
    filmFraction: finish.film_mm / thickness,
    roughness: 0.9,
    filmRoughness: finish.coat_weight > 0 ? 0.08 : 0.35,
  };
}

describe.runIf(fs.existsSync(LAB))('the card lab’s exported edge strips, pixel for pixel', () => {
  for (const [file, preset] of [
    // Three layers, a red core, bond lines (the core and bond-line logic Black Core uses).
    ['card_edge-triplex-red-1000.glb', 'edge-triplex-red-1000'],
    // A plain 350gsm gloss card: its stock colour and the lamination film's glossy bands.
    ['card_std-gloss-350-r6.glb', 'std-gloss-350-r6'],
  ] as const) {
    it(`${file}: the same colour and roughness in every row (±1)`, () => {
      const lab = labEdgeStrips(file);
      const ours = bakeCardEdge(labRecipe(preset), lab.colour.height, lab.colour.width);
      expect([ours.width, ours.height]).toEqual([lab.colour.width, lab.colour.height]);
      for (let r = 0; r < ours.height; r += 1) {
        const mine = row(ours, r);
        mine.rgb.forEach((v, c) => expect(Math.abs(v - lab.colour.rows[r]![0]![c]!), `${file} row ${r} colour`).toBeLessThanOrEqual(1));
        expect(Math.abs(mine.roughness - lab.mr.rows[r]![0]![1]!), `${file} row ${r} roughness`).toBeLessThanOrEqual(1);
        expect(lab.mr.rows[r]![0]![2], `${file} row ${r} metal`).toBe(0);
      }
    });
  }

  it('the app’s own recipe for the Glossy card is the lab’s plain-gloss edge', () => {
    const lab = labRecipe('std-gloss-350-r6');
    const ours = cardEdgeRecipe('coated_350', 'gloss_lam', null, 0.43);
    expect(ours).toEqual({ ...lab, filmFraction: expect.closeTo(lab.filmFraction, 9) });
  });
});
