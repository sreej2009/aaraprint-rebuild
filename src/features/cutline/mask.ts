import type { ArtworkMask, CutlineIssue, InkRule, RgbaImage } from './types';

/**
 * Reading artwork into an ink mask. The input is RGBA pixels (a decoded PNG, JPEG or WebP, or a
 * design side rendered to pixels). Vector artwork (PDF, SVG) must be rendered to pixels first, at
 * a resolution that matches print size. The artwork's pixels are only read, never written.
 */

/** The largest artwork side and pixel count the engine accepts (an 18 × 12 in side at 600 DPI fits). */
export const MAX_ARTWORK_SIDE_PX = 20_000;
export const MAX_ARTWORK_PIXELS = 120_000_000;

export type MaskResult = { readonly ok: true; readonly mask: ArtworkMask } | { readonly ok: false; readonly issues: readonly CutlineIssue[] };

function invalid(message: string): MaskResult {
  return { ok: false, issues: [{ code: 'invalid-image', severity: 'error', message }] };
}

const isByte = (v: number) => Number.isInteger(v) && v >= 0 && v <= 255;

/** Why the input can't be read, or null. Checks the shape of the data, not what it shows. */
export function imageProblem(image: RgbaImage, pxPerMm: number): string | null {
  if (!image || typeof image !== 'object') return 'No artwork was provided.';
  const { width, height, data } = image;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return 'The artwork has no pixels.';
  if (width > MAX_ARTWORK_SIDE_PX || height > MAX_ARTWORK_SIDE_PX || width * height > MAX_ARTWORK_PIXELS) return 'The artwork is too large to analyse. Use a smaller image at print resolution.';
  if (!(data instanceof Uint8ClampedArray || data instanceof Uint8Array)) return 'The artwork isn’t in a supported pixel format (8-bit RGBA).';
  if (data.length !== width * height * 4) return 'The artwork’s pixel data doesn’t match its size.';
  if (!Number.isFinite(pxPerMm) || pxPerMm <= 0) return 'The artwork’s print size is unknown.';
  return null;
}

function ruleProblem(rule: InkRule): string | null {
  if (rule.kind === 'alpha') return Number.isInteger(rule.threshold) && rule.threshold >= 1 && rule.threshold <= 255 ? null : 'The transparency threshold must be between 1 and 255.';
  if (rule.kind === 'background') {
    if (!Array.isArray(rule.colour) || rule.colour.length !== 3 || !rule.colour.every(isByte)) return 'The background colour must be three values between 0 and 255.';
    return isByte(rule.tolerance) ? null : 'The background tolerance must be between 0 and 255.';
  }
  return 'Unknown way of finding the artwork.';
}

/**
 * The ink mask of an artwork image. `pxPerMm` is the artwork's resolution at print size (for
 * example, 300 DPI = 300 / 25.4). The returned mask is a new array; `image.data` is not changed.
 */
export function maskFromImage(image: RgbaImage, { rule, pxPerMm }: { rule: InkRule; pxPerMm: number }): MaskResult {
  const problem = imageProblem(image, pxPerMm) ?? ruleProblem(rule);
  if (problem) return invalid(problem);
  const { width, height, data } = image;
  const ink = new Uint8Array(width * height);
  let count = 0;
  if (rule.kind === 'alpha') {
    for (let i = 0, p = 3; i < ink.length; i += 1, p += 4) {
      if (data[p]! >= rule.threshold) {
        ink[i] = 1;
        count += 1;
      }
    }
  } else {
    const [r, g, b] = rule.colour;
    const t = rule.tolerance;
    for (let i = 0, p = 0; i < ink.length; i += 1, p += 4) {
      // Transparent pixels are never ink; otherwise ink when any channel differs by more than t.
      if (data[p + 3]! === 0) continue;
      if (Math.abs(data[p]! - r) > t || Math.abs(data[p + 1]! - g) > t || Math.abs(data[p + 2]! - b) > t) {
        ink[i] = 1;
        count += 1;
      }
    }
  }
  return { ok: true, mask: { width, height, ink, pxPerMm, hasTransparency: count < ink.length } };
}

/** Whether any ink touches the image's outer edge (the artwork may have been cropped there). */
export function inkTouchesEdge(mask: ArtworkMask): boolean {
  const { width: w, height: h, ink } = mask;
  for (let x = 0; x < w; x += 1) if (ink[x] || ink[(h - 1) * w + x]) return true;
  for (let y = 0; y < h; y += 1) if (ink[y * w] || ink[y * w + w - 1]) return true;
  return false;
}
