/**
 * Pixel maths for BC-3's finishes on the 3D card (BC-4): plain loops over typed arrays, no
 * canvas and no three.js, so they are unit-tested in jsdom.
 */

/**
 * A finish mask from a side's plate view (black = finish on white): m = how dark the pixel is over
 * white, 0–255, kept fractional at anti-aliased edges so the finish's edge stays smooth (the 50 %
 * rule is already applied per element by the plate). Pixels outside a rounded trim are
 * transparent and read as white. Written to R, G and B (alpha 255), so one texture feeds
 * `alphaMap` (.g), `clearcoatMap` (.r) and `metalnessMap` (.b). Returns the share of pixels at
 * least half covered.
 */
export function maskFromPlate(plate: Uint8ClampedArray | Uint8Array, out: Uint8Array = new Uint8Array(plate.length)): { mask: Uint8Array; coverage: number } {
  let covered = 0;
  for (let i = 0; i < plate.length; i += 4) {
    const alpha = plate[i + 3]! / 255;
    const luminance = (plate[i]! + plate[i + 1]! + plate[i + 2]!) / 3;
    const onWhite = 255 - alpha * (255 - luminance);
    const m = Math.round(255 - onWhite);
    out[i] = m;
    out[i + 1] = m;
    out[i + 2] = m;
    out[i + 3] = 255;
    if (m >= 128) covered += 1;
  }
  return { mask: out, coverage: plate.length > 0 ? covered / (plate.length / 4) : 0 };
}

/**
 * A holographic foil's thin-film thickness across the card (owner decision F5): a smooth,
 * low-frequency variation so the colours change over the foil, not one colour everywhere. In G
 * (`iridescenceThicknessMap` reads .g), 0 = thinnest, 255 = thickest. Generated, deterministic.
 */
export function holographicBands(size: number, bands: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const phase = 2 * Math.PI * bands * (0.8 * u + 0.6 * v) + 0.9 * Math.sin(2 * Math.PI * 1.3 * v + 1.1 * u);
      const g = Math.round(255 * (0.5 + 0.5 * Math.sin(phase)));
      const i = (y * size + x) * 4;
      out[i] = g;
      out[i + 1] = g;
      out[i + 2] = g;
      out[i + 3] = 255;
    }
  }
  return out;
}

/**
 * Spot UV's wet look on the print (lab: HSV saturation × s, value × v under the coat), mixed by the
 * mask so it applies only where the coat is and fades with its anti-aliased edge. `mask` null: the
 * whole side is coated (flood). In place; alpha untouched. m = 0 leaves the pixel exactly as it was.
 */
export function applyWetLook(pixels: Uint8ClampedArray, mask: Uint8Array | null, saturation: number, value: number): void {
  // colourResponse (card-surface.ts) inlined with the same arithmetic: no array and no Math.max /
  // min calls per pixel on a 1.5 Mpx face. Rounding is (x + 0.5) | 0, equal to Math.round wherever
  // the result is then clamped to 0–255 (tests compare with colourResponse).
  // Printed designs are mostly flat colour: the last colour's response is reused.
  let last = -1;
  let wr = 0;
  let wg = 0;
  let wb = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const m = mask ? mask[i]! / 255 : 1;
    if (m === 0) continue;
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    const key = (r << 16) | (g << 8) | b;
    if (key !== last) {
      last = key;
      const max = r > g ? (r > b ? r : b) : g > b ? g : b;
      if (max === 0) {
        wr = wg = wb = 0; // black stays black
      } else {
        const min = r < g ? (r < b ? r : b) : g < b ? g : b;
        const s = (max - min) / max;
        const k = s > 0 && saturation > 1 / s ? 1 / s : s > 0 ? saturation : 1;
        const top = max * value;
        const vk = value * k;
        wr = Math.floor(top - (max - r) * vk + 0.5);
        wg = Math.floor(top - (max - g) * vk + 0.5);
        wb = Math.floor(top - (max - b) * vk + 0.5);
        wr = wr < 0 ? 0 : wr > 255 ? 255 : wr;
        wg = wg < 0 ? 0 : wg > 255 ? 255 : wg;
        wb = wb < 0 ? 0 : wb > 255 ? 255 : wb;
      }
    }
    if (m === 1) {
      pixels[i] = wr;
      pixels[i + 1] = wg;
      pixels[i + 2] = wb;
    } else {
      pixels[i] = Math.floor(r + (wr - r) * m + 0.5);
      pixels[i + 1] = Math.floor(g + (wg - g) * m + 0.5);
      pixels[i + 2] = Math.floor(b + (wb - b) * m + 0.5);
    }
  }
}

/**
 * A raised coat's relief as a tangent-space normal map (owner decision F4, visual only: the card
 * stays flat). Height = `heightMm` × mask, softened with a [¼ ½ ¼] blur each way, then
 * n = normalize(−∂h/∂u, −∂h/∂v, 1) in mm per mm, where u runs along a row and v down the rows (the
 * artwork's uv, `flipY` false). Encoded 0–255 around 128 in R and G, B = n.z; alpha 255.
 * `pxPerMm` is the mask's density on the card.
 */
export function reliefNormals(mask: Uint8Array, width: number, height: number, heightMm: number, pxPerMm: number): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  // Flat everywhere (straight up), then the relief only around what is marked: outside the marked
  // area's box plus the blur and gradient reach (3 px) the height is 0 and the normal flat.
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 128;
    out[i + 1] = 128;
    out[i + 2] = 255;
    out[i + 3] = 255;
  }
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1)
    for (let x = 0, i = y * width * 4; x < width; x += 1, i += 4)
      if (mask[i] !== 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0 || heightMm === 0) return out;
  const M = 3;
  const bx = Math.max(0, x0 - M);
  const by = Math.max(0, y0 - M);
  const w = Math.min(width - 1, x1 + M) - bx + 1;
  const h = Math.min(height - 1, y1 + M) - by + 1;
  // The box's heights, with a 1 px border of the card's own pixels (or its clamped edge) for the blur.
  const hw = w + 2;
  const hh = h + 2;
  const heights = new Float32Array(hw * hh);
  const scale = heightMm / 255;
  for (let y = 0; y < hh; y += 1) {
    const sy = Math.min(height - 1, Math.max(0, by + y - 1));
    for (let x = 0; x < hw; x += 1) heights[y * hw + x] = mask[(sy * width + Math.min(width - 1, Math.max(0, bx + x - 1))) * 4]! * scale;
  }
  const blurred = blur(blur(heights, hw, hh, 1, 0), hw, hh, 0, 1);
  const half = pxPerMm / 2; // central difference over 2 px, in mm per mm
  for (let y = 0; y < h; y += 1) {
    const cy = y + 1;
    const gy = by + y;
    const row = cy * hw;
    const up = (gy > 0 ? cy - 1 : cy) * hw;
    const down = (gy < height - 1 ? cy + 1 : cy) * hw;
    for (let x = 0; x < w; x += 1) {
      const cx = x + 1;
      const gx = bx + x;
      const du = (blurred[row + (gx < width - 1 ? cx + 1 : cx)]! - blurred[row + (gx > 0 ? cx - 1 : cx)]!) * half;
      const dv = (blurred[down + cx]! - blurred[up + cx]!) * half;
      if (du === 0 && dv === 0) continue;
      const inv = 1 / Math.sqrt(du * du + dv * dv + 1);
      const i = (gy * width + gx) * 4;
      out[i] = Math.round((-du * inv * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((-dv * inv * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
    }
  }
  return out;
}

/** One [¼ ½ ¼] pass along x (dx 1) or y (dy 1), edges clamped. */
function blur(src: Float32Array, width: number, height: number, dx: number, dy: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const a = src[Math.max(0, y - dy) * width + Math.max(0, x - dx)]!;
      const b = src[y * width + x]!;
      const c = src[Math.min(height - 1, y + dy) * width + Math.min(width - 1, x + dx)]!;
      out[y * width + x] = 0.25 * a + 0.5 * b + 0.25 * c;
    }
  }
  return out;
}
