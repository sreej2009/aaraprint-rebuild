import type { ElementFinishKind } from '../schema/types';
import { FINISH_DATA, type FinishData } from './finish-rules';

/**
 * Finish plates as 1-bit bitmaps (BC-3), and the maths on them. Pure: no canvas, so it is
 * unit-tested directly. A plate is rendered by `Artwork` (finish view "plate"): black = finish,
 * white = none, on the side's print grid. Nothing here is a supplier limit: the measured checks
 * take their limits from finish-data.json, where every value is null until the supplier confirms
 * it (owner decision U3), and a null keeps the check dormant.
 */

export interface Bitmap {
  width: number;
  height: number;
  /** 1 = finish, 0 = none; row-major. */
  bits: Uint8Array;
}

/**
 * Threshold RGBA pixels into a plate: a pixel is finish when it is dark and opaque, so anti-aliased
 * edges, opacity and soft image edges are decided at 50 % (the rendering threshold, not a supplier
 * limit). White or transparent = none.
 */
export function plateFromRgba(rgba: ArrayLike<number>, width: number, height: number): Bitmap {
  const bits = new Uint8Array(width * height);
  for (let i = 0; i < bits.length; i += 1) {
    const a = rgba[i * 4 + 3]!;
    const lum = (rgba[i * 4]! + rgba[i * 4 + 1]! + rgba[i * 4 + 2]!) / 3;
    // Composite over white, then threshold at mid-grey.
    const onWhite = 255 - (a / 255) * (255 - lum);
    bits[i] = onWhite < 128 ? 1 : 0;
  }
  return { width, height, bits };
}

/** Share (0–1) of a region (default: the whole bitmap) covered by the plate. */
export function plateCoverage(plate: Bitmap, region: { x: number; y: number; width: number; height: number } = { x: 0, y: 0, width: plate.width, height: plate.height }): number {
  const x0 = Math.max(0, Math.floor(region.x));
  const y0 = Math.max(0, Math.floor(region.y));
  const x1 = Math.min(plate.width, Math.ceil(region.x + region.width));
  const y1 = Math.min(plate.height, Math.ceil(region.y + region.height));
  const area = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  if (area === 0) return 0;
  let on = 0;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) on += plate.bits[y * plate.width + x]!;
  return on / area;
}

/** "6.2 %" — one decimal; "under 0.1 %" for a trace, so a marked element never reads as none. */
export function formatCoverage(share: number): string {
  if (share <= 0) return '0 %';
  if (share < 0.001) return 'under 0.1 %';
  return `${(Math.round(share * 1000) / 10).toLocaleString('en-IN', { maximumFractionDigits: 1 })} %`;
}

function morph(src: Bitmap, radius: number, op: 'erode' | 'dilate'): Bitmap {
  // Separable square structuring element (2r + 1): rows, then columns.
  const { width, height } = src;
  const pass = (input: Uint8Array, horizontal: boolean) => {
    const out = new Uint8Array(input.length);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1) {
        let v = op === 'erode' ? 1 : 0;
        for (let k = -radius; k <= radius; k += 1) {
          const xx = horizontal ? x + k : x;
          const yy = horizontal ? y : y + k;
          // Outside the bitmap counts as no finish.
          const bit = xx < 0 || yy < 0 || xx >= width || yy >= height ? 0 : input[yy * width + xx]!;
          if (op === 'erode' ? bit === 0 : bit === 1) {
            v = op === 'erode' ? 0 : 1;
            break;
          }
        }
        out[y * width + x] = v;
      }
    return out;
  };
  return { width, height, bits: pass(pass(src.bits, true), false) };
}

/**
 * Finish thinner than `minPx` (a line or stroke the die can't hold): what a morphological opening
 * with a (minPx)-wide square removes. Returns the count of plate pixels that disappear.
 */
export function thinPixels(plate: Bitmap, minPx: number): number {
  const radius = Math.floor((minPx - 1) / 2);
  if (radius < 1) return 0;
  const opened = morph(morph(plate, radius, 'erode'), radius, 'dilate');
  let lost = 0;
  for (let i = 0; i < plate.bits.length; i += 1) if (plate.bits[i] === 1 && opened.bits[i] === 0) lost += 1;
  return lost;
}

/** Gaps narrower than `minPx` (between finish areas that would fill in): what a closing adds. */
export function narrowGapPixels(plate: Bitmap, minPx: number): number {
  const radius = Math.floor((minPx - 1) / 2);
  if (radius < 1) return 0;
  const closed = morph(morph(plate, radius, 'dilate'), radius, 'erode');
  let filled = 0;
  for (let i = 0; i < plate.bits.length; i += 1) if (plate.bits[i] === 0 && closed.bits[i] === 1) filled += 1;
  return filled;
}

/** Millimetres to print px at a DPI. */
export const mmToPx = (mm: number, dpi: number) => (mm / 25.4) * dpi;

export type MeasuredCheck = 'thin-line' | 'narrow-gap' | 'small-text' | 'near-trim' | 'coverage-high';

/**
 * The measured checks that can run for a finish: only those whose supplier value is known. With
 * the shipped data (every value null, U3) this is empty, and Print Check shows the provisional
 * advice instead.
 */
export function activeMeasuredChecks(kind: ElementFinishKind, data: Pick<FinishData, 'specs'> = FINISH_DATA): MeasuredCheck[] {
  const s = data.specs[kind];
  const out: MeasuredCheck[] = [];
  if (s.minLineMm !== null) out.push('thin-line');
  if (s.minGapMm !== null) out.push('narrow-gap');
  if (s.minTextPt !== null) out.push('small-text');
  if (s.minTrimDistanceMm !== null) out.push('near-trim');
  if (s.maxCoverage !== null) out.push('coverage-high');
  return out;
}
