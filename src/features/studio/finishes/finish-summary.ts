import type { DesignDocument, DesignElement, SurfaceDesign } from '../schema/types';
import { elementOffer, FINISH_DATA, finishPrinted, floodOfferFor, type FinishOffer } from './finish-rules';

/**
 * What a design's finishes come to, side by side (BC-3): which elements print with the finish,
 * which carry one that isn't printed there (U8), and whether a finish the order pays for is
 * unused. Pure, so Print Check, approval, the proof and the Studio all read the same answer.
 */

export interface SideFinish {
  surfaceId: string;
  label: string;
  /** The finish customers mark elements with on this side, or null. */
  offer: FinishOffer | null;
  /** A whole-side coat on this side, or null. */
  flood: FinishOffer | null;
  /** Visible elements printed with the finish. */
  printed: DesignElement[];
  /** Visible elements with a finish this product, option or side doesn't print (U8: normal ink). */
  notPrinted: DesignElement[];
}

export interface DesignFinishes {
  /** The product's element finish (any side), or null. */
  offer: FinishOffer | null;
  sides: SideFinish[];
  /** The order includes an element finish (foil, Spot UV logo only, spot gloss) but nothing is marked (D7, U2). */
  missing: boolean;
}

export function designFinishes(document: Pick<DesignDocument, 'surfaces'>, offers: readonly FinishOffer[]): DesignFinishes {
  const offer = elementOffer(offers);
  const sides = document.surfaces.map((surface) => sideFinish(surface, offers));
  const missing = offer !== null && !sides.some((s) => s.printed.length > 0);
  return { offer, sides, missing };
}

export function sideFinish(surface: SurfaceDesign, offers: readonly FinishOffer[]): SideFinish {
  const visible = surface.elements.filter((e) => !e.hidden && e.finish !== undefined);
  const offer = offers.find((o) => o.mode === 'elements' && o.sides.includes(surface.id)) ?? null;
  return {
    surfaceId: surface.id,
    label: surface.label,
    offer,
    flood: floodOfferFor(offers, surface.id),
    printed: visible.filter((e) => finishPrinted(offers, e, surface.id)),
    notPrinted: visible.filter((e) => !finishPrinted(offers, e, surface.id)),
  };
}

// ------------------------------------------------------------------ Customer wording

/** "front" / "front and back" from side ids, with their labels. */
export function sidesText(offer: FinishOffer, surfaces: readonly Pick<SurfaceDesign, 'id' | 'label'>[]): string {
  const labels = offer.sides.map((id) => surfaces.find((s) => s.id === id)?.label ?? id).map((l) => l.toLowerCase());
  return labels.length > 1 ? `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}` : (labels[0] ?? '');
}

/** The banner and approval reason when nothing is marked yet (D7, U2). */
export function finishMissingText(offer: FinishOffer): string {
  return `Choose what to print in ${offer.noun}: select text, a shape or a logo, then choose ${offer.label} under Print finish.`;
}

export function finishMissingBlocker(offer: FinishOffer): string {
  return `Choose what to print in ${offer.noun} before approving: nothing on the design is marked yet.`;
}

/** A whole-side coat (D3, D4): nothing to mark. */
export function floodNoticeText(offer: FinishOffer, surfaces: readonly Pick<SurfaceDesign, 'id' | 'label'>[]): string {
  return offer.sides.length > 1 ? `Both sides are fully coated in ${offer.noun}: there’s nothing to mark.` : `Your whole ${sidesText(offer, surfaces)} is coated in ${offer.noun}: there’s nothing to mark.`;
}

/** The explanation under the Print finish choice. */
export function finishExplainer(offer: FinishOffer): string {
  return offer.kind === 'foil'
    ? `${offer.label} is stamped on the card in place of the element’s colours. Its own colours aren’t printed.`
    : `A clear gloss coat over the printed colours of the elements you mark.`;
}

/** On a side the finish isn't offered (D5, U1). */
export function finishSideOnlyText(offer: FinishOffer, surfaces: readonly Pick<SurfaceDesign, 'id' | 'label'>[]): string {
  return `${offer.label} is available on the ${sidesText(offer, surfaces)} only.`;
}

/** U8: a finish kept where it isn't printed. */
export function notPrintedText(offer: FinishOffer | null, surfaceLabel: string): string {
  return offer
    ? `Not printed on the ${surfaceLabel.toLowerCase()}: ${offer.noun} is on the ${offer.sides.join(' and ')} only, so this prints in normal ink.`
    : `This product’s options don’t include this finish, so it prints in normal ink.`;
}

/**
 * A finish on an uploaded photo (JPEG: never transparent) foils or coats the whole rectangle (U4:
 * a warning, never a block). Other uploads can't be told apart without decoding them.
 */
export function isOpaquePhoto(element: DesignElement, document: Pick<DesignDocument, 'assets'>): boolean {
  return element.type === 'image' && element.source.kind === 'asset' && document.assets[element.source.assetId]?.mime === 'image/jpeg';
}

export const FINISH_PHOTO_TEXT = 'This is a photo without transparency: the whole rectangle gets the finish, as a solid block.';
export const FINISH_TRANSPARENCY_TEXT = 'A finish can’t be partly transparent: it is solid where the element is at least half visible, and left out where it is less.';

/** The labelled provisional production advice (U3): general, no numbers. */
export const FINISH_PROVISIONAL_ADVICE =
  'Provisional: very fine lines, small text and finishes close to the edge may not stamp or coat cleanly. Your printer will confirm the limits before production.';

/** Shown wherever the foil look appears (U11). */
export const FOIL_APPROXIMATE = 'Foil colour on screen is approximate.';

/** D6, everywhere ink knock-out shows. */
export function inkUnderFoilText(): string | null {
  return FINISH_DATA.inkUnderFoil.knockOut ? 'Ink is left out under foil (provisional, pending printer confirmation).' : null;
}

/** "2 elements" */
export function countText(n: number): string {
  return `${n} element${n === 1 ? '' : 's'}`;
}

/** "Gold foil on the front: 2 elements" */
export function sideFinishLine(side: SideFinish): string | null {
  if (side.flood) return `${side.flood.label} on the ${side.label.toLowerCase()}: the whole side`;
  if (!side.offer || side.printed.length === 0) return null;
  return `${side.offer.label} on the ${side.label.toLowerCase()}: ${countText(side.printed.length)}`;
}

