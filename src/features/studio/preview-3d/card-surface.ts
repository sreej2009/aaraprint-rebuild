import type { SurfacePrint } from '../schema/types';

/**
 * The printed face of the 3D business card (BC-1): how large each side's artwork texture is, and
 * the finish's colour response on the print (card lab WEB-HANDOFF.md §4: HSV saturation × s,
 * value × v — gloss lifts colour a little, uncoated paper softens it). Pure, so it is tested
 * without a canvas.
 */

/** Long edge of a side's artwork texture: ≈ 18 px/mm on a standard card, sharp on a 2× screen. */
export const CARD_TEXTURE_LONG_EDGE = 1600;

/** The artwork texture width for a side, keeping its print proportions (long edge fixed). */
export function cardTextureWidth(print: Pick<SurfacePrint, 'widthPx' | 'heightPx'>, longEdge = CARD_TEXTURE_LONG_EDGE): number {
  const { widthPx: w, heightPx: h } = print;
  return Math.max(1, Math.round(w >= h ? longEdge : (longEdge * w) / h));
}

/**
 * Scale one sRGB colour's HSV saturation and value. Hue is kept: each channel keeps its place
 * between the darkest and the brightest. Saturation never passes 1.
 */
export function colourResponse(r: number, g: number, b: number, saturation: number, value: number): [number, number, number] {
  const max = Math.max(r, g, b);
  if (max <= 0) return [0, 0, 0];
  const min = Math.min(r, g, b);
  const s = (max - min) / max;
  const k = s > 0 ? Math.min(saturation, 1 / s) : 1;
  const top = max * value;
  const at = (c: number) => Math.max(0, Math.min(255, Math.round(top - (max - c) * value * k)));
  return [at(r), at(g), at(b)];
}

/** Apply the colour response to RGBA pixels in place (alpha untouched). */
export function applyColourResponse(pixels: Uint8ClampedArray, saturation: number, value: number): void {
  if (saturation === 1 && value === 1) return;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = colourResponse(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!, saturation, value);
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
  }
}
