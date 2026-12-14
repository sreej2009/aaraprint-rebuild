import { lazy, type ComponentType } from 'react';
import type { BottleMaterials } from './bottle-model';
import type { CardAppearance } from './card-model';
import type { FlatAppearance } from './flat-model';
import type { MugMaterials } from './mug-model';
import type { UmbrellaMaterials } from './umbrella-model';
import type { SurfaceDesign } from '../schema/types';

/**
 * Where the 3D preview's drawings come from (Phase 4 M7 mug, Drinkware V1 bottle, Umbrella
 * Reference V1, business cards BC-1). Each model's drawing is its own lazy chunk: three.js, React Three Fiber and the
 * model load the first time 3D is chosen for that product, never with the page. jsdom has no WebGL, so tests swap in stand-ins
 * with `setMug3DRendererForTests` / `setBottle3DRendererForTests` /
 * `setUmbrella3DRendererForTests` / `setCard3DRendererForTests`.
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

export interface Umbrella3DPreviewProps extends Preview3DCommonProps {
  materials: UmbrellaMaterials;
}

export interface Card3DPreviewProps extends Preview3DCommonProps {
  materials: CardAppearance;
}

/** Phase 1 flat products: letterheads, stickers, labels and roll labels. */
export interface Flat3DPreviewProps extends Preview3DCommonProps {
  materials: FlatAppearance;
}

/** `finish`: a business card's foil or Spot UV couldn't be drawn (BC-4, owner decision F7). */
export type Mug3DFallbackReason = 'no-webgl' | 'failed' | 'finish';

export const MUG_3D_NO_WEBGL = 'The 3D preview isn’t available on this device, so you’re seeing the 2D preview.';
export const MUG_3D_FAILED = 'The 3D preview couldn’t be loaded, so you’re seeing the 2D preview. Your design is unchanged.';
/** F7: never a 3D card without the finish the order pays for. */
export const CARD_3D_FINISH_FAILED = 'The 3D preview couldn’t show your print finish, so you’re seeing the 2D preview. Your design and its finish are unchanged.';

/** Thrown (passed to `onError`) when a card's finish mask can't be drawn: the Preview says so (F7). */
export class Card3DFinishError extends Error {
  override name = 'Card3DFinishError';
}

const browserMug: ComponentType<Mug3DPreviewProps> = lazy(() => import('./mug-3d-preview'));
const browserBottle: ComponentType<Bottle3DPreviewProps> = lazy(() => import('./bottle-3d-preview'));
const browserUmbrella: ComponentType<Umbrella3DPreviewProps> = lazy(() => import('./umbrella-3d-preview'));
const browserCard: ComponentType<Card3DPreviewProps> = lazy(() => import('./card-3d-preview'));
const browserFlat: ComponentType<Flat3DPreviewProps> = lazy(() => import('./flat-3d-preview'));
let mugOverride: ComponentType<Mug3DPreviewProps> | null = null;
let bottleOverride: ComponentType<Bottle3DPreviewProps> | null = null;
let umbrellaOverride: ComponentType<Umbrella3DPreviewProps> | null = null;
let cardOverride: ComponentType<Card3DPreviewProps> | null = null;
let flatOverride: ComponentType<Flat3DPreviewProps> | null = null;

export function mug3DRenderer(): { Preview: ComponentType<Mug3DPreviewProps> } {
  return { Preview: mugOverride ?? browserMug };
}

export function bottle3DRenderer(): { Preview: ComponentType<Bottle3DPreviewProps> } {
  return { Preview: bottleOverride ?? browserBottle };
}

export function umbrella3DRenderer(): { Preview: ComponentType<Umbrella3DPreviewProps> } {
  return { Preview: umbrellaOverride ?? browserUmbrella };
}

export function card3DRenderer(): { Preview: ComponentType<Card3DPreviewProps> } {
  return { Preview: cardOverride ?? browserCard };
}

export function flat3DRenderer(): { Preview: ComponentType<Flat3DPreviewProps> } {
  return { Preview: flatOverride ?? browserFlat };
}

export function setMug3DRendererForTests(next: ComponentType<Mug3DPreviewProps> | null): void {
  mugOverride = next;
}

export function setBottle3DRendererForTests(next: ComponentType<Bottle3DPreviewProps> | null): void {
  bottleOverride = next;
}

export function setUmbrella3DRendererForTests(next: ComponentType<Umbrella3DPreviewProps> | null): void {
  umbrellaOverride = next;
}

export function setCard3DRendererForTests(next: ComponentType<Card3DPreviewProps> | null): void {
  cardOverride = next;
}

export function setFlat3DRendererForTests(next: ComponentType<Flat3DPreviewProps> | null): void {
  flatOverride = next;
}
