import { useSyncExternalStore } from 'react';

/**
 * What the 3D preview needs from the browser (Phase 4 M7). Checked when 3D is chosen, never on page
 * load: without WebGL the Preview stays 2D and says so.
 */

let webglOverride: boolean | null = null;
let cached: boolean | null = null;

/** Whether this browser can draw WebGL (2, or 1). The probe's context is released straight away. */
export function webglAvailable(): boolean {
  if (webglOverride !== null) return webglOverride;
  if (cached !== null) return cached;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    cached = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}

/** Tests (and the browser tests' fallback check) decide whether WebGL "exists"; null = detect. */
export function setWebglAvailableForTests(value: boolean | null): void {
  webglOverride = value;
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeMotion(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener?.('change', listener);
  return () => query.removeEventListener?.('change', listener);
}

function reducedMotionNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION).matches;
}

/** The visitor's "reduce motion" setting, kept current. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, reducedMotionNow, () => false);
}
