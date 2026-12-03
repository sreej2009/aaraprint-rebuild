import { lazy, type ComponentType } from 'react';
import type { BottleMaterials } from './bottle-model';
import type { MugMaterials } from './mug-model';
import type { SurfaceDesign } from '../schema/types';

/**
 * Where the 3D preview's drawings come from (Phase 4 M7 mug, Drinkware V1 bottle). Each model's
 * drawing is its own lazy chunk: three.js, React Three Fiber and the model load the first time 3D
 * is chosen for that product, never with the page. jsdom has no WebGL, so tests swap in stand-ins
 * with `setMug3DRendererForTests` / `setBottle3DRendererForTests`.
 */

interface Preview3DCommonProps {
  /** The design's sides; each is drawn where the model puts the side with the same id. */
  surfaces: readonly SurfaceDesign[];
  /** The side being looked at: the view turns to face it. */
  sideId: string;
  /** Fonts and images are ready: the artwork can be drawn onto the model. */
  ready: boolean;
  reducedMotion: boolean;
  /** The model is drawn. */
  onLoaded?: () => void;
  /** Rendering failed after loading (lost WebGL context…). */
  onError(error: unknown): void;
}

export interface Mug3DPreviewProps extends Preview3DCommonProps {
  materials: MugMaterials;
}

export interface Bottle3DPreviewProps extends Preview3DCommonProps {
  materials: BottleMaterials;
}

export type Mug3DFallbackReason = 'no-webgl' | 'failed';

export const MUG_3D_NO_WEBGL = 'The 3D preview isn’t available on this device, so you’re seeing the 2D preview.';
export const MUG_3D_FAILED = 'The 3D preview couldn’t be loaded, so you’re seeing the 2D preview. Your design is unchanged.';

const browserMug: ComponentType<Mug3DPreviewProps> = lazy(() => import('./mug-3d-preview'));
const browserBottle: ComponentType<Bottle3DPreviewProps> = lazy(() => import('./bottle-3d-preview'));
let mugOverride: ComponentType<Mug3DPreviewProps> | null = null;
let bottleOverride: ComponentType<Bottle3DPreviewProps> | null = null;

export function mug3DRenderer(): { Preview: ComponentType<Mug3DPreviewProps> } {
  return { Preview: mugOverride ?? browserMug };
}

export function bottle3DRenderer(): { Preview: ComponentType<Bottle3DPreviewProps> } {
  return { Preview: bottleOverride ?? browserBottle };
}

export function setMug3DRendererForTests(next: ComponentType<Mug3DPreviewProps> | null): void {
  mugOverride = next;
}

export function setBottle3DRendererForTests(next: ComponentType<Bottle3DPreviewProps> | null): void {
  bottleOverride = next;
}
