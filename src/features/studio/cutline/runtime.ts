import { useEffect, useMemo, useState } from 'react';
import { createStore } from 'zustand/vanilla';
import { checkCutline, maskFromImage, type ArtworkMask, type CutlineReport, type CutlineSettings, type CutPoint, type InkRule, type MaskResult, type RgbaImage } from '@/features/cutline';
import { useAssetImage } from '../assets/asset-library';

/**
 * The cutline layer at runtime (M3): the artwork's pixels as the canvas draws them, its ink mask
 * and the M2 checks, worked out once and shared by the Cutline panel, the editor and the canvas.
 * The artwork file is only read: its pixels are copied into a separate buffer for analysis.
 * Nothing here is saved; the design keeps only the cutline itself.
 */

// ----------------------------------------------------------------- Pixels

/** Draw an image at `width` × `height` and read its pixels; null when the browser can't. */
export type PixelReader = (image: HTMLImageElement, width: number, height: number) => RgbaImage | null;

function browserPixels(image: HTMLImageElement, width: number, height: number): RgbaImage | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    return { width, height, data };
  } catch {
    return null;
  }
}

let readPixels: PixelReader = browserPixels;

/** At most two analysis images are kept (about 16 MB each at 2048 px). */
const pixelCache = new Map<string, RgbaImage | null>();
const PIXEL_CACHE_SIZE = 2;

/** Tests: read pixels another way (jsdom has no canvas), and forget everything read so far. */
export function setPixelReaderForTests(reader: PixelReader | null): void {
  readPixels = reader ?? browserPixels;
  pixelCache.clear();
}

function pixelsFor(key: string, image: HTMLImageElement, width: number, height: number): RgbaImage | null {
  if (pixelCache.has(key)) return pixelCache.get(key)!;
  const pixels = readPixels(image, width, height);
  pixelCache.set(key, pixels);
  while (pixelCache.size > PIXEL_CACHE_SIZE) pixelCache.delete(pixelCache.keys().next().value!);
  return pixels;
}

export type ArtworkPixels =
  | { status: 'none' }
  | { status: 'loading' }
  /** This device doesn't have the file (or it can't be decoded). */
  | { status: 'missing' }
  /** The file is here but its pixels couldn't be read. */
  | { status: 'unreadable' }
  | { status: 'ready'; pixels: RgbaImage; url: string | null };

/** The pixels of an uploaded artwork drawn at the analysis size. */
export function useArtworkPixels(assetId: string | null, size: { width: number; height: number } | null): ArtworkPixels {
  const state = useAssetImage(assetId);
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;
  return useMemo((): ArtworkPixels => {
    if (!assetId || !state || width < 1 || height < 1) return { status: 'none' };
    if (state.status === 'missing' || state.status === 'error') return { status: 'missing' };
    if (state.status === 'loading') return { status: 'loading' };
    const pixels = pixelsFor(`${assetId}|${width}x${height}`, state.image, width, height);
    return pixels ? { status: 'ready', pixels, url: typeof state.image.src === 'string' && state.image.src ? state.image.src : null } : { status: 'unreadable' };
  }, [assetId, state, width, height]);
}

// ------------------------------------------------------------------- Mask

const masks = new WeakMap<RgbaImage, Map<string, MaskResult>>();

const inkKey = (ink: InkRule) => (ink.kind === 'alpha' ? `a${ink.threshold}` : `b${ink.colour.join(',')}/${ink.tolerance}`);

/** The ink mask for these pixels, rule and print scale (cached per analysis image). */
export function maskFor(pixels: RgbaImage, ink: InkRule, pxPerMm: number): MaskResult {
  let byRule = masks.get(pixels);
  if (!byRule) masks.set(pixels, (byRule = new Map()));
  const key = `${inkKey(ink)}@${pxPerMm}`;
  let result = byRule.get(key);
  if (!result) {
    result = maskFromImage(pixels, { rule: ink, pxPerMm });
    byRule.set(key, result);
  }
  return result;
}

// ----------------------------------------------------------------- Checks

const reports = new WeakMap<ArtworkMask, WeakMap<readonly CutPoint[], Map<string, CutlineReport>>>();

const settingsKey = (settings: CutlineSettings) => JSON.stringify(settings);

export function cachedReport(points: readonly CutPoint[], mask: ArtworkMask, settings: CutlineSettings): CutlineReport | undefined {
  return reports.get(mask)?.get(points)?.get(settingsKey(settings));
}

/** Check a cutline (M2 `checkCutline`) once per points, mask and settings. */
export function reportFor(points: readonly CutPoint[], mask: ArtworkMask, settings: CutlineSettings): CutlineReport {
  const known = cachedReport(points, mask, settings);
  if (known) return known;
  let byPoints = reports.get(mask);
  if (!byPoints) reports.set(mask, (byPoints = new WeakMap()));
  let bySettings = byPoints.get(points);
  if (!bySettings) byPoints.set(points, (bySettings = new Map()));
  const report = checkCutline(points, mask, settings);
  bySettings.set(settingsKey(settings), report);
  return report;
}

/** Long enough for the screen to show "Checking…" before the check takes the main thread. */
const CHECK_DELAY_MS = 40;

export interface CutlineCheck {
  /** The report for the current points; while a new check runs, the previous one (marked `checking`). */
  report: CutlineReport | null;
  checking: boolean;
}

/** The checks for the cutline as it is now, run just after each change. */
export function useCutlineReport(points: readonly CutPoint[] | null, mask: ArtworkMask | null, settings: CutlineSettings | null): CutlineCheck {
  const key = settings ? settingsKey(settings) : '';
  const cached = points && mask && settings ? cachedReport(points, mask, settings) : undefined;
  const [previous, setPrevious] = useState<CutlineReport | null>(null);
  useEffect(() => {
    if (!points || !mask || !settings || cached) return;
    const timer = setTimeout(() => setPrevious(reportFor(points, mask, settings)), CHECK_DELAY_MS);
    return () => clearTimeout(timer);
    // `key` stands for `settings` (a new object on every render).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [points, mask, key, cached]);
  if (!points || !mask || !settings) return { report: null, checking: false };
  return { report: cached ?? previous, checking: !cached };
}

// ------------------------------------------------------------------- View

export interface CutlineViewState {
  /** Draw the cutline over the design on the canvas (view state: never saved, never undone). */
  showOnCanvas: boolean;
}

export const cutlineView = createStore<CutlineViewState>()(() => ({ showOnCanvas: true }));
