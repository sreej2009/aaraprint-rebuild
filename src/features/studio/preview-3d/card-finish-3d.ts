import { sideFinishDraw } from '../finishes/finish-render';
import { FINISH_DATA, type FinishOffer, type FoilLook } from '../finishes/finish-rules';
import type { SurfaceDesign } from '../schema/types';
import { CARD_MODEL } from './card-model';

/**
 * BC-3's print finishes on the 3D card (BC-4): what each side of the card shows. Pure, no
 * three.js, so every rule is unit-tested. It never decides a finish itself: it reads BC-3's own
 * plate rule (`sideFinishDraw` in plate view), so the 3D card shows exactly what the editor's
 * Plate view, the proof and Print Check show — U8 (a finish on a side that doesn't offer it prints
 * as ink), U10 knock-outs and the 50 % opacity rule included.
 *
 * - `none`: no finish on this side (nothing offered, nothing marked, or marks that print as ink).
 * - `flood`: the whole side is coated (Spot UV front full coverage, front & back): no mask.
 * - `foil` / `spot`: marked elements, drawn from a mask that is the side's plate view.
 */

export type CardSideFinish =
  | { kind: 'none' }
  | { kind: 'flood'; offer: FinishOffer }
  | { kind: 'foil'; offer: FinishOffer; look: FoilLook }
  | { kind: 'spot'; offer: FinishOffer };

const NONE: CardSideFinish = { kind: 'none' };

export function cardSideFinish(surface: SurfaceDesign, offers: readonly FinishOffer[]): CardSideFinish {
  if (offers.length === 0) return NONE;
  const plate = sideFinishDraw(surface, { view: 'plate', offers });
  if (!plate.plate) return NONE;
  if (plate.flood) return { kind: 'flood', offer: plate.plate };
  // Something is on the plate: at least one element is drawn black.
  const marked = [...plate.elements.values()].some((d) => d.mode === 'paint' && d.paint === 'black');
  if (!marked) return NONE;
  if (plate.plate.kind === 'foil') return plate.plate.look ? { kind: 'foil', offer: plate.plate, look: plate.plate.look } : NONE;
  return { kind: 'spot', offer: plate.plate };
}

/** Whether the side's finish is drawn from a mask (its plate view). */
export function needsMask(finish: CardSideFinish): finish is Extract<CardSideFinish, { kind: 'foil' | 'spot' }> {
  return finish.kind === 'foil' || finish.kind === 'spot';
}

/** "front:foil-gold back:none" — what the 3D card draws (its `data-print-finish`), for tests. */
export function describeCardFinishes(finishes: Readonly<Record<string, CardSideFinish>>): string {
  return Object.entries(finishes)
    .map(([id, f]) => `${id}:${f.kind === 'foil' ? `foil-${f.look}` : f.kind === 'spot' ? 'spot-uv' : f.kind === 'flood' ? 'spot-uv-flood' : 'none'}`)
    .join(' ');
}

// ------------------------------------------------------------------ Materials (values only)

export interface FoilLayerValues {
  /** Linear RGB: BC-3's foil colour (never a second copy). */
  colour: [number, number, number];
  roughness: number;
  iridescence: { ior: number; thicknessNm: [number, number]; bands: number } | null;
  environmentIntensity: number;
  /** Radians, XYZ. */
  environmentRotation: [number, number, number];
}

const RAD = Math.PI / 180;

/** The foil layer's material values for a foil colour: BC-3's colour, the lab's roughness and light. */
export function foilLayerValues(look: FoilLook): FoilLayerValues {
  const layer = CARD_MODEL.finishLayers.foil;
  const own = layer.looks[look];
  const [x, y, z] = layer.light.environmentRotationDeg;
  return {
    colour: [...FINISH_DATA.foils[look].rgbLinear],
    roughness: own.roughness,
    iridescence: own.iridescence ?? null,
    environmentIntensity: layer.light.environmentIntensity,
    environmentRotation: [x * RAD, y * RAD, z * RAD],
  };
}

export interface SpotCoatValues {
  /** The coat's own roughness (the paper keeps its lamination's under it). */
  roughness: number;
  /** The print's colour response under the coat (HSV saturation × s, value × v). */
  wetLook: { saturation: number; value: number };
  /** A raised coat's height (mm, visual only) for this product, or null where the coat is flat (F4). */
  raisedMm: number | null;
}

/** Spot UV and spot gloss: the lab's coat values; raised only on the products the data names (F4). */
export function spotCoatValues(productSlug: string): SpotCoatValues {
  const uv = CARD_MODEL.finishLayers.spotUv;
  return {
    roughness: uv.roughness,
    wetLook: { ...uv.wetLook },
    raisedMm: uv.raised.products.includes(productSlug) && uv.raised.heightMm > 0 ? uv.raised.heightMm : null,
  };
}
