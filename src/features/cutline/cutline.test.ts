import { describe, expect, it } from 'vitest';
import {
  checkCutline,
  confirmCutline,
  createCutline,
  detectCutline,
  insertPoint,
  isConfirmed,
  maskFromImage,
  movePoint,
  removePoint,
  replacePoints,
  resetToDetected,
  smoothCutline,
  toTrimOutline,
  type ArtworkMask,
  type CutlineSettings,
  type CutPoint,
  type RgbaImage,
} from './index';
import { traceOuterBoundary } from './polygon';

// 10 px per mm (254 DPI) keeps the numbers readable: 1 mm = 10 artwork px.
const PX_PER_MM = 10;
const SETTINGS: CutlineSettings = { offsetMm: 2, safeMarginMm: 1 };

/** A transparent RGBA image with ink wherever `paint(x, y)` is true. */
function image(width: number, height: number, paint: (x: number, y: number) => boolean, colour: [number, number, number, number] = [20, 40, 160, 255]): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!paint(x + 0.5, y + 0.5)) continue;
      data.set(colour, (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

const disc = (cx: number, cy: number, r: number) => (x: number, y: number) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

function mask(img: RgbaImage): ArtworkMask {
  const result = maskFromImage(img, { rule: { kind: 'alpha', threshold: 128 }, pxPerMm: PX_PER_MM });
  if (!result.ok) throw new Error(result.issues[0]!.message);
  return result.mask;
}

function detected(img: RgbaImage, settings: CutlineSettings = SETTINGS) {
  const result = detectCutline(mask(img), settings);
  if (!result.ok) throw new Error(result.issues.map((i) => i.message).join(' '));
  return result.detection;
}

const codes = (issues: readonly { code: string }[]) => issues.map((i) => i.code);
const radii = (points: readonly CutPoint[], cx: number, cy: number) => points.map(([x, y]) => Math.hypot(x - cx, y - cy));

describe('reading artwork', () => {
  it('rejects input that is not usable artwork, with the reason', () => {
    const good = image(4, 4, () => true);
    const cases: [RgbaImage, number][] = [
      [{ width: 0, height: 4, data: new Uint8ClampedArray(0) }, PX_PER_MM],
      [{ width: 4, height: 4, data: new Uint8ClampedArray(10) }, PX_PER_MM],
      [{ width: 4, height: 4, data: [1, 2, 3] as unknown as Uint8ClampedArray }, PX_PER_MM],
      [{ width: 2.5, height: 4, data: new Uint8ClampedArray(40) }, PX_PER_MM],
      [{ width: 30_000, height: 1, data: new Uint8ClampedArray(4) }, PX_PER_MM],
      [good, 0],
      [good, Number.NaN],
    ];
    for (const [img, pxPerMm] of cases) {
      const result = maskFromImage(img, { rule: { kind: 'alpha', threshold: 128 }, pxPerMm });
      expect(result, JSON.stringify({ w: img.width, pxPerMm })).toMatchObject({ ok: false, issues: [{ code: 'invalid-image', severity: 'error' }] });
    }
    expect(maskFromImage(good, { rule: { kind: 'alpha', threshold: 0 }, pxPerMm: PX_PER_MM }).ok).toBe(false);
    expect(maskFromImage(good, { rule: { kind: 'background', colour: [255, 255, 300], tolerance: 10 }, pxPerMm: PX_PER_MM }).ok).toBe(false);
  });

  it('finds ink by transparency, or by a background colour the customer chose', () => {
    const img = image(3, 1, (x) => x < 2);
    img.data[7] = 100; // second pixel is half transparent
    const byAlpha = maskFromImage(img, { rule: { kind: 'alpha', threshold: 128 }, pxPerMm: PX_PER_MM });
    expect(byAlpha.ok && [...byAlpha.mask.ink]).toEqual([1, 0, 0]);

    // An opaque image on white: only the pixels that differ from white are ink.
    const onWhite = image(3, 1, () => true, [255, 255, 255, 255]);
    onWhite.data.set([0, 0, 0, 255], 4);
    onWhite.data.set([250, 252, 255, 255], 8);
    const byColour = maskFromImage(onWhite, { rule: { kind: 'background', colour: [255, 255, 255], tolerance: 8 }, pxPerMm: PX_PER_MM });
    expect(byColour.ok && [...byColour.mask.ink]).toEqual([0, 1, 0]);
  });

  it('never changes the artwork it reads', () => {
    const img = image(300, 300, disc(150, 150, 100));
    const before = img.data.slice();
    const m = mask(img);
    const result = detectCutline(m, SETTINGS);
    expect(result.ok).toBe(true);
    if (result.ok) checkCutline(result.detection.points, m, SETTINGS);
    expect(img.data).toEqual(before);
    expect(m.ink).not.toBe(img.data);
  });
});

describe('detecting the silhouette', () => {
  it('runs the offset outside a round artwork, all the way round', () => {
    // A 20 mm radius disc, cut 2 mm outside it.
    const d = detected(image(500, 500, disc(250, 250, 200)));
    const r = radii(d.points, 250, 250);
    expect(Math.min(...r)).toBeGreaterThanOrEqual(220 - 2);
    expect(Math.max(...r)).toBeLessThanOrEqual(220 + 3);
    expect(d.points.length).toBeGreaterThan(20);
    expect(d.analysisScale).toBe(1);
    expect(codes(d.issues)).toEqual(['supplier-limits-pending']);
  });

  it('follows the outer edge only: holes in the artwork are not cut', () => {
    const ring = (x: number, y: number) => disc(200, 200, 150)(x, y) && !disc(200, 200, 80)(x, y);
    const d = detected(image(400, 400, ring));
    expect(Math.min(...radii(d.points, 200, 200))).toBeGreaterThan(165);
  });

  it('keeps the cut outside the artwork at zero offset', () => {
    const img = image(300, 300, disc(150, 150, 100));
    const settings = { offsetMm: 0, safeMarginMm: 0 };
    const d = detected(img, settings);
    const report = checkCutline(d.points, mask(img), settings);
    expect(report.artworkOutsideMm2).toBe(0);
    expect(report.clearanceMm).toBeGreaterThanOrEqual(0);
    expect(Math.max(...radii(d.points, 150, 150))).toBeLessThan(100 + 3);
  });

  it('keeps the offset on large artwork analysed at a reduced scale', () => {
    // 240 × 240 mm at 10 px/mm, analysed on a 512 px grid (about 0.5 mm per cell).
    const img = image(2400, 2400, disc(1200, 1200, 1000));
    const settings = { ...SETTINGS, analysisMaxPx: 512 };
    const d = detected(img, settings);
    expect(d.analysisScale).toBeLessThan(0.25);
    const report = checkCutline(d.points, mask(img), settings);
    expect(report.artworkOutsideMm2).toBe(0);
    expect(report.clearanceMm).toBeGreaterThanOrEqual(2 - 0.6);
  });

  it('refuses empty artwork and artwork that is only specks', () => {
    expect(detectCutline(mask(image(100, 100, () => false)), SETTINGS)).toMatchObject({ ok: false, issues: [{ code: 'empty', severity: 'error' }] });
    // 0.25 mm² specks only (5 × 5 px).
    const specks = image(100, 100, (x, y) => x < 5 && y < 5);
    expect(detectCutline(mask(specks), SETTINGS)).toMatchObject({ ok: false, issues: [{ code: 'empty' }] });
  });

  it('refuses artwork in separate pieces, and says where they are', () => {
    const two = image(600, 300, (x, y) => disc(150, 150, 100)(x, y) || disc(450, 150, 100)(x, y));
    const result = detectCutline(mask(two), SETTINGS);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(codes(result.issues)).toEqual(['disconnected', 'disconnected']);
    expect(result.issues[0]!.at!.x).toBeLessThan(300);
    expect(result.issues[1]!.at!.x).toBeGreaterThan(300);
    // The same pieces 10 mm apart join when the cut offset is more than half the gap.
    expect(detectCutline(mask(two), { ...SETTINGS, offsetMm: 6 }).ok).toBe(true);
  });

  it('treats pieces that touch only at a corner as separate', () => {
    const corner = image(80, 80, (x, y) => (x < 40 && y < 40) || (x > 40 && y > 40));
    expect(detectCutline(mask(corner), { offsetMm: 0, safeMarginMm: 0, minPieceAreaMm2: 0 })).toMatchObject({ ok: false, issues: [{ code: 'disconnected' }, { code: 'disconnected' }] });
  });

  it('leaves out stray specks and warns that they would be cut off', () => {
    const withSpeck = image(500, 300, (x, y) => disc(150, 150, 100)(x, y) || (x > 450 && x < 454 && y > 140 && y < 144));
    const d = detected(withSpeck);
    const speck = d.issues.find((i) => i.code === 'specks-ignored');
    expect(speck?.severity).toBe('warning');
    expect(speck?.at?.x).toBeGreaterThan(440);
    expect(Math.max(...d.points.map((p) => p[0]))).toBeLessThan(300);
  });

  it('warns when the artwork has no transparent background or reaches the image edge', () => {
    const opaque = detected(image(200, 100, () => true));
    expect(codes(opaque.issues)).toContain('no-transparency');
    // The cut is the image rectangle plus the offset.
    const xs = opaque.points.map((p) => p[0]);
    expect(Math.min(...xs)).toBeLessThanOrEqual(-19);
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(219);

    const cropped = detected(image(200, 200, disc(100, 200, 80)));
    expect(codes(cropped.issues)).toContain('touches-edge');
  });

  it('warns when the offset is smaller than the safe margin', () => {
    const d = detected(image(300, 300, disc(150, 150, 100)), { offsetMm: 0.5, safeMarginMm: 2 });
    expect(codes(d.issues)).toContain('offset-below-safe-margin');
    expect(codes(d.issues)).not.toContain('inside-safe-margin');
  });

  it('rejects unusable settings', () => {
    const m = mask(image(50, 50, disc(25, 25, 20)));
    for (const bad of [{ offsetMm: -1, safeMarginMm: 0 }, { offsetMm: 1, safeMarginMm: Number.NaN }, { offsetMm: 1, safeMarginMm: 0, analysisMaxPx: 10 }, { offsetMm: 1, safeMarginMm: 0, minBridgeMm: 0 }]) {
      expect(detectCutline(m, bad)).toMatchObject({ ok: false, issues: [{ code: 'invalid-settings' }] });
    }
  });

  it('gives the same cutline for the same artwork', () => {
    const img = image(300, 300, (x, y) => disc(120, 150, 90)(x, y) || (x > 150 && x < 260 && y > 100 && y < 200));
    expect(detected(img).points).toEqual(detected(img).points);
  });
});

describe('checking a cutline', () => {
  const img = image(400, 400, disc(200, 200, 150));
  const m = mask(img);
  const square = (half: number): CutPoint[] => [
    [200 - half, 200 - half],
    [200 + half, 200 - half],
    [200 + half, 200 + half],
    [200 - half, 200 + half],
  ];

  it('measures clearance and the safe margin', () => {
    const roomy = checkCutline(square(190), m, SETTINGS);
    expect(roomy.ok).toBe(true);
    expect(roomy.clearanceMm).toBeCloseTo(4, 0);
    expect(codes(roomy.issues)).toEqual(['supplier-limits-pending']);

    const tight = checkCutline(square(155), m, SETTINGS);
    expect(tight.ok).toBe(true);
    expect(tight.clearanceMm).toBeLessThan(1);
    expect(codes(tight.issues)).toContain('inside-safe-margin');
  });

  it('warns, with the area, when an edit cuts into the artwork', () => {
    const report = checkCutline(square(120), m, SETTINGS);
    expect(report.ok).toBe(true);
    expect(report.clearanceMm).toBeLessThan(0);
    expect(report.artworkOutsideMm2).toBeGreaterThan(10);
    expect(report.issues.filter((i) => i.code === 'artwork-outside-cutline').length).toBe(4);
  });

  it('refuses cutlines that are not a single closed loop', () => {
    expect(checkCutline([[0, 0], [10, 0]], m, SETTINGS).issues[0]!.code).toBe('invalid-cutline');
    expect(checkCutline([[0, 0], [10, 0], [Number.NaN, 4]], m, SETTINGS).issues[0]!.code).toBe('invalid-cutline');
    // Three points on a line fold back along themselves.
    expect(checkCutline([[0, 0], [10, 0], [20, 0]], m, SETTINGS).issues[0]!.code).toBe('self-intersecting');
    expect(checkCutline([[0, 0], [10, 0], [10, 0.01]], m, SETTINGS).issues[0]!.code).toBe('invalid-cutline');
    const bowtie = checkCutline([[0, 0], [400, 400], [400, 0], [0, 400]], m, SETTINGS);
    expect(bowtie.ok).toBe(false);
    expect(bowtie.issues[0]).toMatchObject({ code: 'self-intersecting', severity: 'error' });
  });

  it('finds parts narrower than the supplier’s narrowest cut, only when the supplier gives it', () => {
    // Two 15 mm discs joined by a 1 mm bar.
    const dumbbell = mask(image(700, 300, (x, y) => disc(150, 150, 150)(x, y) || disc(550, 150, 150)(x, y) || (y > 145 && y < 155)));
    const outline: CutPoint[] = traceOuterBoundary(dumbbell.ink, dumbbell.width, dumbbell.height);
    const strict = checkCutline(outline, dumbbell, { offsetMm: 0, safeMarginMm: 0, minBridgeMm: 3, minInnerRadiusMm: 0.5 });
    const neck = strict.issues.find((i) => i.code === 'narrow-neck');
    expect(neck).toBeDefined();
    expect(neck!.at!.x).toBeGreaterThan(250);
    expect(neck!.at!.x + neck!.at!.width).toBeLessThan(450);
    expect(codes(strict.issues)).not.toContain('supplier-limits-pending');

    const round = checkCutline(square(190), m, { ...SETTINGS, minBridgeMm: 3, minInnerRadiusMm: 1 });
    expect(codes(round.issues)).not.toContain('narrow-neck');
    expect(codes(round.issues)).not.toContain('tight-inner-corner');

    const pending = checkCutline(outline, dumbbell, { offsetMm: 0, safeMarginMm: 0 });
    expect(codes(pending.issues)).toEqual(['supplier-limits-pending']);
  });

  it('finds gaps tighter than the supplier’s tightest inside corner', () => {
    // A 30 mm square with a 1 mm wide, 12 mm deep slot cut into it.
    const slotted = mask(image(400, 400, (x, y) => x > 50 && x < 350 && y > 50 && y < 350 && !(x > 195 && x < 205 && y < 170)));
    const outline: CutPoint[] = traceOuterBoundary(slotted.ink, slotted.width, slotted.height);
    const report = checkCutline(outline, slotted, { offsetMm: 0, safeMarginMm: 0, minBridgeMm: 0.5, minInnerRadiusMm: 2 });
    const tight = report.issues.find((i) => i.code === 'tight-inner-corner');
    expect(tight).toBeDefined();
    expect(tight!.at!.x).toBeGreaterThan(180);
    expect(tight!.at!.x + tight!.at!.width).toBeLessThan(220);
  });
});

describe('editing a cutline', () => {
  const img = image(400, 400, disc(200, 200, 150));
  const m = mask(img);
  const start = () => createCutline(detected(img));
  const ok = <T extends { ok: boolean }>(r: T) => {
    if (!r.ok) throw new Error((r as unknown as { reason: string }).reason);
    return (r as unknown as { cutline: ReturnType<typeof createCutline> }).cutline;
  };

  it('starts from the detection, unconfirmed, and frozen', () => {
    const c = start();
    expect(c).toMatchObject({ format: 'aaraprint.cutline', version: 1, origin: 'detected', revision: 1, confirmedRevision: null });
    expect(c.detected.points).toBe(c.points);
    expect(Object.isFrozen(c)).toBe(true);
    expect(Object.isFrozen(c.points)).toBe(true);
    expect(Object.isFrozen(c.points[0])).toBe(true);
  });

  it('moves, inserts and removes points without changing the earlier revision', () => {
    const c = start();
    const before = JSON.stringify(c);
    const moved = ok(movePoint(c, 0, [10, 10]));
    expect(moved.points[0]).toEqual([10, 10]);
    expect(moved).toMatchObject({ origin: 'edited', revision: 2 });
    const inserted = ok(insertPoint(moved, 0, [5, 5]));
    expect(inserted.points.length).toBe(c.points.length + 1);
    expect(inserted.points[1]).toEqual([5, 5]);
    const removed = ok(removePoint(inserted, 1));
    expect(removed.points).toEqual(moved.points);
    expect(removed.revision).toBe(4);
    expect(JSON.stringify(c)).toBe(before);
  });

  it('refuses edits that make no sense', () => {
    const c = start();
    expect(movePoint(c, c.points.length, [0, 0]).ok).toBe(false);
    expect(movePoint(c, 0, [Number.NaN, 0]).ok).toBe(false);
    expect(insertPoint(c, -1, [0, 0]).ok).toBe(false);
    const triangle = ok(replacePoints(c, [[0, 0], [10, 0], [0, 10]]));
    expect(removePoint(triangle, 0).ok).toBe(false);
    expect(replacePoints(c, [[0, 0], [1, 1]]).ok).toBe(false);
    expect(smoothCutline(c, 4).ok).toBe(false);
  });

  it('smooths and resets to the detected outline', () => {
    const c = start();
    const smooth = ok(smoothCutline(c, 1));
    expect(smooth.points.length).toBe(c.points.length * 2);
    const reset = ok(resetToDetected(ok(movePoint(smooth, 0, [1, 1]))));
    expect(reset.points).toEqual(c.detected.points);
    expect(reset).toMatchObject({ origin: 'detected', revision: 4 });
  });

  it('is confirmed for one revision only, and only when it passes the check', () => {
    const c = start();
    const confirmed = confirmCutline(c, m, SETTINGS);
    expect(confirmed.ok).toBe(true);
    const cut = ok(confirmed);
    expect(isConfirmed(cut)).toBe(true);
    expect(isConfirmed(ok(movePoint(cut, 0, [cut.points[0]![0] - 1, cut.points[0]![1]])))).toBe(false);

    const bowtie = ok(replacePoints(c, [[0, 0], [400, 400], [400, 0], [0, 400]]));
    const refused = confirmCutline(bowtie, m, SETTINGS);
    expect(refused.ok).toBe(false);
    expect(refused.report.issues[0]!.code).toBe('self-intersecting');
    expect(isConfirmed(bowtie)).toBe(false);
  });

  it('converts to a die-cut outline in a box without touching the artwork', () => {
    const c = ok(replacePoints(start(), [[0, 0], [100, 0], [100, 50], [0, 50]]));
    expect(toTrimOutline(c, { x: 0, y: 0, width: 100, height: 50 })).toEqual({ id: 'artwork-silhouette', points: [[0, 0], [1, 0], [1, 1], [0, 1]] });
    expect(() => toTrimOutline(c, { x: 0, y: 0, width: 0, height: 50 })).toThrow(RangeError);
  });
});

describe('tracing a region', () => {
  it('traces a pixel region clockwise along cell edges with only the corners', () => {
    // An L shape: 2 × 2 block with one cell missing.
    const set = new Uint8Array([1, 1, 1, 0]);
    expect(traceOuterBoundary(set, 2, 2)).toEqual([
      [0, 0],
      [2, 0],
      [2, 1],
      [1, 1],
      [1, 2],
      [0, 2],
    ]);
    expect(traceOuterBoundary(new Uint8Array(4), 2, 2)).toEqual([]);
  });
});
