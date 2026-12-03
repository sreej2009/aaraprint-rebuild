import { useSyncExternalStore } from 'react';
import { MUG_PARTS, mugPartOutlines, partitionMug, tintMugPixels, type MugPart, type MugTintRequest } from './mug-tint';
import { loadPixels } from './tint-renderer';

/**
 * Mug photos with their part colours (see `mug-tint.ts`), for the editing workspace and the
 * Preview: one cache, so both show the same pixels and nothing is computed twice. The part masks
 * depend only on the photo; the tinted canvas on the photo and the three colours. Work happens
 * only when a colour is first asked for. If the photo can't be read, the caller shows it as taken.
 */

export type MugTintState = { status: 'loading' } | { status: 'ready'; image: HTMLCanvasElement } | { status: 'error' };

type Renderer = (request: MugTintRequest) => Promise<HTMLCanvasElement>;

const LOADING: MugTintState = { status: 'loading' };
const ERROR: MugTintState = { status: 'error' };

function remember<V>(cache: Map<string, V>, key: string, value: V, limit: number): V {
  while (cache.size >= limit) cache.delete(cache.keys().next().value!);
  cache.set(key, value);
  return value;
}

const maskCache = new Map<string, Promise<Record<MugPart, Uint8ClampedArray>>>();

/** The photo's part masks: the original's outlines (half photo px) drawn at photo size. */
function partMasks(photoUrl: string, width: number, height: number): Promise<Record<MugPart, Uint8ClampedArray>> {
  const known = maskCache.get(photoUrl);
  if (known) return known;
  const making = (async () => {
    const outlines = mugPartOutlines(photoUrl);
    if (!outlines) throw new Error(`No part outlines for ${photoUrl}`);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('No 2D canvas');
    const fill = (paths: readonly string[]) => {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      context.setTransform(2, 0, 0, 2, 0, 0);
      context.fillStyle = '#fff';
      for (const path of paths) context.fill(new Path2D(path));
      const { data } = context.getImageData(0, 0, width, height);
      const alpha = new Uint8ClampedArray(width * height);
      for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]!;
      return alpha;
    };
    return partitionMug(outlines, fill);
  })();
  making.catch(() => maskCache.get(photoUrl) === making && maskCache.delete(photoUrl));
  return remember(maskCache, photoUrl, making, 4);
}

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const browserRenderer: Renderer = async ({ photoUrl, source, colours }) => {
  const photo = await loadPixels(photoUrl);
  const masks = await partMasks(photoUrl, photo.width, photo.height);
  await breathe();
  const pixels = { data: new Uint8ClampedArray(photo.data) };
  tintMugPixels(pixels, masks, source, colours);
  const canvas = document.createElement('canvas');
  canvas.width = photo.width;
  canvas.height = photo.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  context.putImageData(new ImageData(pixels.data, photo.width, photo.height), 0, 0);
  return canvas;
};

let renderer: Renderer = browserRenderer;
const states = new Map<string, MugTintState>();
/** Each photo's most recently finished tint: shown while the next colours are prepared (no flash). */
const latest = new Map<string, HTMLCanvasElement>();
const listeners = new Set<() => void>();

const keyOf = (r: MugTintRequest) => [r.photoUrl, ...MUG_PARTS.map((p) => `${r.source[p]}>${r.colours[p]}`.toLowerCase())].join('|');

export function requestMugTint(request: MugTintRequest): MugTintState {
  const key = keyOf(request);
  const known = states.get(key);
  if (known) return known;
  remember(states, key, LOADING, 12);
  renderer(request).then(
    (image) => {
      if (states.has(key)) states.set(key, { status: 'ready', image });
      latest.delete(request.photoUrl);
      remember(latest, request.photoUrl, image, 4);
      for (const listener of listeners) listener();
    },
    () => {
      if (states.has(key)) states.set(key, ERROR);
      for (const listener of listeners) listener();
    },
  );
  return LOADING;
}

/** The photo's most recently finished part tint, if any. */
export function latestMugTint(photoUrl: string): HTMLCanvasElement | null {
  return latest.get(photoUrl) ?? null;
}

export function useMugTint(request: MugTintRequest | null): MugTintState | null {
  const key = request ? keyOf(request) : null;
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (request && key ? (states.get(key) ?? requestMugTint(request)) : null),
    () => (request ? LOADING : null),
  );
}

/** Tests: swap the renderer (jsdom has no canvas pixels) and clear every cache. */
export function setMugTintRendererForTests(next: Renderer | null): void {
  renderer = next ?? browserRenderer;
  states.clear();
  latest.clear();
  maskCache.clear();
}
