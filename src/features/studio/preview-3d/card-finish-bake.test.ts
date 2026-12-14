import { describe, expect, it } from 'vitest';
import { applyWetLook, holographicBands, maskFromPlate, reliefNormals } from './card-finish-bake';
import { colourResponse } from './card-surface';

/** BC-4 pixel maths: plate → mask, holographic thickness, Spot UV wet look and raised relief. */

const rgba = (...pixels: [number, number, number, number][]) => new Uint8ClampedArray(pixels.flat());

describe('maskFromPlate', () => {
  it('black is the finish (255), white none (0), grey and anti-aliased edges in between', () => {
    const { mask, coverage } = maskFromPlate(rgba([0, 0, 0, 255], [255, 255, 255, 255], [128, 128, 128, 255], [0, 0, 0, 128]));
    expect([...mask]).toEqual([255, 255, 255, 255, 0, 0, 0, 255, 127, 127, 127, 255, 128, 128, 128, 255]);
    expect(coverage).toBe(0.5);
  });

  it('transparent pixels (outside a rounded trim) read as white: no finish', () => {
    expect([...maskFromPlate(rgba([0, 0, 0, 0])).mask]).toEqual([0, 0, 0, 255]);
  });

  it('an all-white plate has no coverage; R, G and B carry the same value', () => {
    const { mask, coverage } = maskFromPlate(rgba([255, 255, 255, 255], [255, 255, 255, 255]));
    expect(coverage).toBe(0);
    expect(mask.every((v, i) => (i % 4 === 3 ? v === 255 : v === 0))).toBe(true);
  });
});

describe('holographicBands', () => {
  it('a smooth, deterministic thickness variation over the full range', () => {
    const a = holographicBands(64, 3);
    expect(a).toEqual(holographicBands(64, 3));
    const g = [...a].filter((_, i) => i % 4 === 1);
    expect(Math.min(...g)).toBeLessThan(10);
    expect(Math.max(...g)).toBeGreaterThan(245);
    // Low frequency: neighbours never jump.
    for (let i = 1; i < 64; i += 1) expect(Math.abs(g[i]! - g[i - 1]!)).toBeLessThan(40);
  });
});

describe('applyWetLook', () => {
  const ink = () => rgba([40, 90, 160, 255], [200, 60, 30, 255]);

  it('mask 0 leaves the print exactly as it was', () => {
    const pixels = ink();
    applyWetLook(pixels, new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255]), 1.08, 0.95);
    expect(pixels).toEqual(ink());
  });

  it('mask 255 (and a flood) gives the lab’s response; a half mask lands between', () => {
    const full = ink();
    applyWetLook(full, null, 1.08, 0.95);
    expect([...full.slice(0, 3)]).toEqual(colourResponse(40, 90, 160, 1.08, 0.95));
    const masked = ink();
    applyWetLook(masked, new Uint8Array([255, 255, 255, 255, 128, 128, 128, 255]), 1.08, 0.95);
    expect([...masked.slice(0, 3)]).toEqual(colourResponse(40, 90, 160, 1.08, 0.95));
    const wet = colourResponse(200, 60, 30, 1.08, 0.95);
    for (const [c, i] of [
      [200, 0],
      [60, 1],
      [30, 2],
    ] as const)
      expect(masked[4 + i]).toBe(Math.round(c + (wet[i]! - c) * (128 / 255)));
    expect(masked[3]).toBe(255);
  });
});

describe('reliefNormals', () => {
  // A raised square in the middle of a 9 × 9 mask.
  const size = 9;
  const mask = new Uint8Array(size * size * 4);
  for (let y = 3; y < 6; y += 1) for (let x = 3; x < 6; x += 1) mask.fill(255, (y * size + x) * 4, (y * size + x) * 4 + 3);
  const normals = reliefNormals(mask, size, size, 0.05, 18);
  const at = (x: number, y: number) => [...normals.slice((y * size + x) * 4, (y * size + x) * 4 + 4)];

  it('flat paper and the flat top point straight up', () => {
    expect(at(0, 0)).toEqual([128, 128, 255, 255]);
    expect(at(4, 4)[0]).toBe(128);
    expect(at(4, 4)[1]).toBe(128);
  });

  it('a raised edge tilts away from the raised area: left edge to −u, right to +u, top to −v, bottom to +v', () => {
    expect(at(2, 4)[0]).toBeLessThan(128);
    expect(at(6, 4)[0]).toBeGreaterThan(128);
    expect(at(4, 2)[1]).toBeLessThan(128);
    expect(at(4, 6)[1]).toBeGreaterThan(128);
  });

  it('no height, no relief', () => {
    expect(reliefNormals(mask, size, size, 0, 18).every((v, i) => [128, 128, 255, 255][i % 4] === v)).toBe(true);
  });
});

describe('the fast paths give exactly the plain maths’ result', () => {
  // A seeded generator: the same pixels every run.
  const random = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

  /** The relief computed over the whole image, with no shortcuts (the definition). */
  function reference(mask: Uint8Array, width: number, height: number, heightMm: number, pxPerMm: number): Uint8Array {
    const h = Float32Array.from({ length: width * height }, (_, i) => (heightMm * mask[i * 4]!) / 255);
    const pass = (src: Float32Array, dx: number, dy: number) =>
      Float32Array.from({ length: src.length }, (_, i) => {
        const x = i % width;
        const y = Math.floor(i / width);
        const at = (xx: number, yy: number) => src[Math.min(height - 1, Math.max(0, yy)) * width + Math.min(width - 1, Math.max(0, xx))]!;
        return 0.25 * at(x - dx, y - dy) + 0.5 * at(x, y) + 0.25 * at(x + dx, y + dy);
      });
    const b = pass(pass(h, 1, 0), 0, 1);
    const at = (x: number, y: number) => b[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))]!;
    const out = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1) {
        const du = ((at(x + 1, y) - at(x - 1, y)) * pxPerMm) / 2;
        const dv = ((at(x, y + 1) - at(x, y - 1)) * pxPerMm) / 2;
        const len = Math.hypot(du, dv, 1);
        out.set([Math.round((-du / len / 2 + 0.5) * 255), Math.round((-dv / len / 2 + 0.5) * 255), Math.round((1 / len / 2 + 0.5) * 255), 255], (y * width + x) * 4);
      }
    return out;
  }

  it('relief: only around the marks, identical to the whole-image relief (marks inside and on the card’s edges)', () => {
    const next = random(7);
    const [w, h] = [48, 30];
    for (const [x0, y0, x1, y1] of [
      [10, 8, 20, 15],
      [0, 0, 6, 4],
      [40, 20, 47, 29],
      [0, 10, 47, 12],
    ] as const) {
      const mask = new Uint8Array(w * h * 4);
      for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) mask.fill(next() < 0.8 ? 255 : Math.round(next() * 255), (y * w + x) * 4, (y * w + x) * 4 + 3);
      expect(reliefNormals(mask, w, h, 0.05, 18)).toEqual(reference(mask, w, h, 0.05, 18));
    }
  });

  it('wet look: identical to colourResponse mixed by the mask, for any pixel', () => {
    const next = random(11);
    const n = 20_000;
    const pixels = Uint8ClampedArray.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 255 : Math.floor(next() * 256)));
    // Some greys and blacks, too.
    pixels.set([0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255], 0);
    const mask = Uint8Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 255 : [0, 255, Math.floor(next() * 256)][Math.floor(i / 4) % 3]!));
    for (let i = 0; i < mask.length; i += 4) mask[i + 1] = mask[i + 2] = mask[i]!;
    const fast = pixels.slice();
    applyWetLook(fast, mask, 1.08, 0.95);
    const flood = pixels.slice();
    applyWetLook(flood, null, 1.08, 0.95);
    for (let i = 0; i < pixels.length; i += 4) {
      const wet = colourResponse(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!, 1.08, 0.95);
      const m = mask[i]! / 255;
      for (let c = 0; c < 3; c += 1) {
        expect(fast[i + c], `pixel ${i / 4}`).toBe(Math.round(pixels[i + c]! + (wet[c]! - pixels[i + c]!) * m));
        expect(flood[i + c], `pixel ${i / 4}`).toBe(wet[c]);
      }
    }
  });
});
