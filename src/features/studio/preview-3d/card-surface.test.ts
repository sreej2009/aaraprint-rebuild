import { describe, expect, it } from 'vitest';
import { CARD_MODEL } from './card-model';
import { applyColourResponse, cardTextureWidth, colourResponse, CARD_TEXTURE_LONG_EDGE } from './card-surface';

/** The printed face of the 3D business card: texture size and each finish's colour response. */

const hue = (r: number, g: number, b: number) => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const h = max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  return ((h * 60 + 360) % 360);
};

describe('artwork texture size', () => {
  it('keeps each side’s print proportions with a fixed long edge', () => {
    expect(cardTextureWidth({ widthPx: 1050, heightPx: 600 })).toBe(CARD_TEXTURE_LONG_EDGE);
    expect(cardTextureWidth({ widthPx: 600, heightPx: 1050 })).toBe(Math.round((1600 * 600) / 1050));
    expect(cardTextureWidth({ widthPx: 780, heightPx: 780 })).toBe(1600);
    expect(cardTextureWidth({ widthPx: 1050, heightPx: 600 }, 800)).toBe(800);
  });
});

describe('finish colour response', () => {
  it('neutral at 1 × 1: the artwork is untouched', () => {
    expect(colourResponse(200, 40, 90, 1, 1)).toEqual([200, 40, 90]);
    const pixels = new Uint8ClampedArray([200, 40, 90, 128]);
    applyColourResponse(pixels, 1, 1);
    expect([...pixels]).toEqual([200, 40, 90, 128]);
  });

  it('keeps hue, scales saturation and value, never passes full saturation', () => {
    const [r, g, b] = colourResponse(200, 100, 50, 0.88, 0.96);
    expect(hue(r, g, b)).toBeCloseTo(hue(200, 100, 50), 0);
    expect(Math.max(r, g, b)).toBe(Math.round(200 * 0.96));
    const s = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b);
    expect(s).toBeCloseTo(0.75 * 0.88, 2);
    // Already fully saturated: gloss can't push past 1.
    const [rr, gg, bb] = colourResponse(255, 0, 0, 1.05, 1);
    expect([rr, gg, bb]).toEqual([255, 0, 0]);
  });

  it('white stays white on paper at value 1 and greys stay grey; black stays black', () => {
    expect(colourResponse(255, 255, 255, 1.05, 1)).toEqual([255, 255, 255]);
    const [r, g, b] = colourResponse(128, 128, 128, 0.88, 0.96);
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(colourResponse(0, 0, 0, 0.88, 0.96)).toEqual([0, 0, 0]);
  });

  it('applies to RGBA pixels in place, leaving alpha', () => {
    const pixels = new Uint8ClampedArray([200, 100, 50, 77, 255, 255, 255, 255]);
    applyColourResponse(pixels, 0.88, 0.96);
    expect([...pixels.slice(0, 3)]).toEqual(colourResponse(200, 100, 50, 0.88, 0.96));
    expect(pixels[3]).toBe(77);
    expect(pixels[7]).toBe(255);
  });

  it('gloss lifts colour, uncoated and soft-touch soften it (the model’s finishes)', () => {
    const sat = (f: keyof typeof CARD_MODEL.finishes) => {
      const { saturation, value } = CARD_MODEL.finishes[f];
      const [r, g, b] = colourResponse(200, 100, 50, saturation, value);
      return (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b);
    };
    expect(sat('gloss_lam')).toBeGreaterThan(sat('matte_lam'));
    expect(sat('matte_lam')).toBeGreaterThan(sat('soft_touch'));
    expect(sat('soft_touch')).toBeGreaterThan(sat('uncoated'));
  });
});
