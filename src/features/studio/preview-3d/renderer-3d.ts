import { lazy, type ComponentType } from 'react';
import type { MugMaterials } from './mug-model';
import type { SurfaceDesign } from '../schema/types';

/**
 * Where the 3D preview's drawing comes from (Phase 4 M7). The browser's is a lazy chunk: three.js,
 * React Three Fiber and the mug model load the first time 3D is chosen, never with the page. jsdom
 * has no WebGL, so tests swap in a stand-in with `setMug3DRendererForTests`.
 */

export interface Mug3DPreviewProps {
  /** The design's sides; each is drawn on the model panel with the same id. */
  surfaces: readonly SurfaceDesign[];
  /** The side being looked at: the view turns to face it. */
  sideId: string;
  materials: MugMaterials;
  /** Fonts and images are ready: the artwork can be drawn onto the mug. */
  ready: boolean;
  reducedMotion: boolean;
  /** The model is drawn. */
  onLoaded?: () => void;
  /** Rendering failed after loading (lost WebGL context…). */
  onError(error: unknown): void;
}

export type Mug3DFallbackReason = 'no-webgl' | 'failed';

export const MUG_3D_NO_WEBGL = 'The 3D preview isn’t available on this device, so you’re seeing the 2D preview.';
export const MUG_3D_FAILED = 'The 3D preview couldn’t be loaded, so you’re seeing the 2D preview. Your design is unchanged.';

const browser: ComponentType<Mug3DPreviewProps> = lazy(() => import('./mug-3d-preview'));
let override: ComponentType<Mug3DPreviewProps> | null = null;

export function mug3DRenderer(): { Preview: ComponentType<Mug3DPreviewProps> } {
  return { Preview: override ?? browser };
}

export function setMug3DRendererForTests(next: ComponentType<Mug3DPreviewProps> | null): void {
  override = next;
}
