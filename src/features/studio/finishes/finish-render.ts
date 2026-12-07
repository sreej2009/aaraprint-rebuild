import type { SurfaceDesign } from '../schema/types';
import { FINISH_DATA, finishPrinted, floodOfferFor, foilGradientStops, offerFor, type FinishData, type FinishOffer, type FoilLook } from './finish-rules';

/**
 * How `Artwork` draws a side with print finishes (BC-3). Pure decisions, no Konva, so every rule
 * is unit-tested; canvas/artwork.tsx turns them into nodes. Without a finish prop `Artwork` draws
 * exactly as before.
 *
 * Views:
 * - **look**: the approximate finished card. Printed foil elements in a metallic gradient of the
 *   order's foil colour (lab look-dev values, approximate, U11); printed spot UV elements keep their
 *   ink with a gloss sheen; a flood coat sheens the whole trim.
 * - **plate**: the side's finish plate, black = finish on white. Elements are drawn bottom to top
 *   from the first printed finish element: printed → black, anything else → white, so normal
 *   artwork placed above a finish cuts it out (U10). Elements below the first finish never touch
 *   it. A flood coat fills the trim; the bleed band is hatched because its extent is pending the
 *   supplier (U5) — never assumed.
 * - **ink**: what the press prints in ink. Printed foil elements are left out (paper) when the
 *   provisional knock-out switch is on (D6), which also clears any ink beneath them.
 * In plate and ink, a finish is solid: an element at 50 % opacity or more is drawn fully, below
 * that it isn't part of the plate (the 50 % rendering threshold, not a supplier limit).
 * A finish the product, option or side doesn't offer prints in normal ink (U8) and behaves like
 * any other artwork, knock-outs included.
 */

export type FinishView = 'look' | 'plate' | 'ink';

export interface ArtworkFinish {
  view: FinishView;
  offers: readonly FinishOffer[];
}

/** A paint that replaces an element's own colours: solid black/paper, or a foil gradient. */
export type PaintKey = 'black' | 'paper' | `foil:${FoilLook}`;

export type ElementMode = 'normal' | 'skip' | 'sheen' | 'paint';

export interface ElementDraw {
  mode: ElementMode;
  paint?: PaintKey;
}

export interface SideFinishDraw {
  /** Draw the side's background colour (or paper), or a plain white plate. */
  background: 'normal' | 'plate';
  /** A whole-side coat: sheen (look) or black trim with a hatched, pending bleed band (plate). */
  flood: 'sheen' | 'plate' | null;
  /** Per visible element id. Absent = normal. */
  elements: Map<string, ElementDraw>;
  /** The finish shown in plate view, or null when the side has none. */
  plate: FinishOffer | null;
}

const SOLID = 0.5;

export function sideFinishDraw(surface: SurfaceDesign, finish: ArtworkFinish, data: Pick<FinishData, 'inkUnderFoil'> = FINISH_DATA): SideFinishDraw {
  const { view, offers } = finish;
  const side = surface.id;
  const elements = new Map<string, ElementDraw>();
  const visible = surface.elements.filter((e) => !e.hidden);
  const flood = floodOfferFor(offers, side);

  if (view === 'look') {
    for (const e of visible) {
      if (!finishPrinted(offers, e, side)) continue;
      const offer = offerFor(offers, e.finish!.kind, side)!;
      if (offer.kind === 'foil' && offer.look && e.opacity >= SOLID) elements.set(e.id, { mode: 'paint', paint: `foil:${offer.look}` });
      else if (offer.kind === 'spot-uv') elements.set(e.id, { mode: 'sheen' });
    }
    return { background: 'normal', flood: flood ? 'sheen' : null, elements, plate: null };
  }

  if (view === 'ink') {
    if (data.inkUnderFoil.knockOut)
      for (const e of visible) {
        if (e.finish?.kind === 'foil' && finishPrinted(offers, e, side) && e.opacity >= SOLID) elements.set(e.id, { mode: 'paint', paint: 'paper' });
      }
    return { background: 'normal', flood: null, elements, plate: null };
  }

  // Plate.
  const plateOffer = flood ?? offers.find((o) => o.mode === 'elements' && o.sides.includes(side)) ?? null;
  const onPlate = (e: SurfaceDesign['elements'][number]) => plateOffer !== null && e.finish?.kind === plateOffer.kind && finishPrinted(offers, e, side) && e.opacity >= SOLID;
  const first = flood ? -1 : visible.findIndex(onPlate);
  visible.forEach((e, i) => {
    if (flood || first < 0 || i < first) elements.set(e.id, { mode: 'skip' });
    else if (onPlate(e)) elements.set(e.id, { mode: 'paint', paint: 'black' });
    else if (e.opacity >= SOLID) elements.set(e.id, { mode: 'paint', paint: 'paper' });
    else elements.set(e.id, { mode: 'skip' });
  });
  return { background: 'plate', flood: flood ? 'plate' : null, elements, plate: plateOffer };
}

export const PLATE_INK = '#000000';
export const PLATE_PAPER = '#ffffff';

/** A paint as either a plain colour or gradient stops across the element's box. */
export function paintOf(key: PaintKey): { color: string } | { stops: (number | string)[] } {
  if (key === 'black') return { color: PLATE_INK };
  if (key === 'paper') return { color: PLATE_PAPER };
  return { stops: foilGradientStops(key.slice('foil:'.length) as FoilLook) };
}

/** Spot UV gloss sheen stops, drawn over the element's own ink (look view; approximate). */
export const SHEEN_STOPS: (number | string)[] = [0, 'rgba(255,255,255,0.05)', 0.42, 'rgba(255,255,255,0.55)', 0.5, 'rgba(255,255,255,0.75)', 0.58, 'rgba(255,255,255,0.55)', 1, 'rgba(255,255,255,0.05)'];
/** A faint cool tint under the sheen so a coat on white paper still reads on screen. */
export const SHEEN_TINT = 'rgba(120,150,190,0.22)';
