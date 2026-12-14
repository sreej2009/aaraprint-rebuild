import { describe, expect, it } from 'vitest';
import type { Product } from '@/lib/catalogue/types';
import { createBlankDesign, createShapeElement, createTextElement } from '../schema/create';
import type { DesignElement, SurfaceDesign } from '../schema/types';
import { cardProfile } from '../testing/fixtures';
import { readProduct } from '../testing/catalogue-fixtures';
import { FINISH_DATA, finishOffers, type FoilLook } from '../finishes/finish-rules';
import { cardSideFinish, describeCardFinishes, foilLayerValues, needsMask, spotCoatValues, type CardSideFinish } from './card-finish-3d';
import { CARD_MODEL } from './card-model';

/** BC-4: which finish each side of the 3D card shows, always BC-3's own plate rule. */

const FOIL = readProduct('business-card-foil');
const UV = readProduct('business-card-spot-uv');
const MATTE = readProduct('business-card-premium-matte');

function withKey(product: Product, key: string): { options: Record<string, string> } {
  const group = product.optionGroups.find((g) => g.values.some((v) => v.key === key))!;
  return { options: { [group.id]: group.values.find((v) => v.key === key)!.id } };
}

const offersOf = (product: Product, key: string) => finishOffers(product, withKey(product, key));
const side = (elements: DesignElement[], id: 'front' | 'back' = 'front'): SurfaceDesign => ({ ...createBlankDesign(cardProfile).surfaces[id === 'front' ? 0 : 1]!, elements });
const box = { x: 100, y: 100, width: 300, height: 100 };
const foil = { kind: 'foil' as const };
const uv = { kind: 'spot-uv' as const };
const plain = createShapeElement('rect', box, { id: 'plain', fill: '#123456' });
const goldMark = createShapeElement('rect', box, { id: 'mark', fill: '#000000', finish: foil });
const uvMark = createTextElement(box, { id: 'uv', text: 'A', color: '#000000', finish: uv });

const kind = (f: CardSideFinish) => (f.kind === 'foil' ? `foil-${f.look}` : f.kind);

describe('cardSideFinish', () => {
  it('foil: each of the four colours on a marked front; nothing marked or nothing offered → none', () => {
    const looks: Record<string, FoilLook> = { 'foil-gold': 'gold', 'foil-silver': 'silver', 'foil-rose-gold': 'rose_gold', 'foil-holo': 'holographic' };
    for (const [key, look] of Object.entries(looks)) {
      const offers = offersOf(FOIL, key);
      expect(kind(cardSideFinish(side([plain, goldMark]), offers)), key).toBe(`foil-${look}`);
      expect(cardSideFinish(side([plain]), offers), key).toEqual({ kind: 'none' });
    }
    expect(cardSideFinish(side([goldMark]), [])).toEqual({ kind: 'none' });
  });

  it('a foil mark on the back prints as ink (D5, U8): the back shows no finish', () => {
    const offers = offersOf(FOIL, 'foil-gold');
    expect(cardSideFinish(side([goldMark], 'back'), offers)).toEqual({ kind: 'none' });
  });

  it('hidden elements and marks under 50 % opacity are left out, as on the plate', () => {
    const offers = offersOf(FOIL, 'foil-gold');
    const hidden = createShapeElement('rect', box, { id: 'hidden', fill: '#000', finish: foil, hidden: true });
    const ghost = createShapeElement('rect', box, { id: 'ghost', fill: '#000', finish: foil, opacity: 0.4 });
    expect(cardSideFinish(side([hidden, ghost]), offers)).toEqual({ kind: 'none' });
    expect(kind(cardSideFinish(side([hidden, ghost, goldMark]), offers))).toBe('foil-gold');
  });

  it('Spot UV logo only: marked elements on the front; the back has none (U1)', () => {
    const offers = offersOf(UV, 'uv-logo');
    expect(kind(cardSideFinish(side([plain, uvMark]), offers))).toBe('spot');
    expect(cardSideFinish(side([uvMark], 'back'), offers)).toEqual({ kind: 'none' });
    // A foil mark on a Spot UV card is normal artwork.
    expect(cardSideFinish(side([goldMark]), offers)).toEqual({ kind: 'none' });
  });

  it('Spot UV front full coverage and front & back: the whole side, nothing to mark', () => {
    const front = offersOf(UV, 'uv-front-full');
    expect(kind(cardSideFinish(side([plain]), front))).toBe('flood');
    expect(cardSideFinish(side([plain], 'back'), front)).toEqual({ kind: 'none' });
    const both = offersOf(UV, 'uv-both-sides');
    expect(kind(cardSideFinish(side([]), both))).toBe('flood');
    expect(kind(cardSideFinish(side([], 'back'), both))).toBe('flood');
  });

  it('Premium Matte: spot gloss on marked front elements; Soft-touch has no finish', () => {
    expect(kind(cardSideFinish(side([uvMark]), offersOf(MATTE, 'lam-spot-gloss')))).toBe('spot');
    expect(offersOf(MATTE, 'lam-soft-touch')).toEqual([]);
    expect(cardSideFinish(side([uvMark]), offersOf(MATTE, 'lam-soft-touch'))).toEqual({ kind: 'none' });
  });

  it('switching the option away and back keeps the marks: the side follows the option', () => {
    const marked = side([goldMark]);
    expect(kind(cardSideFinish(marked, offersOf(FOIL, 'foil-gold')))).toBe('foil-gold');
    expect(kind(cardSideFinish(marked, offersOf(FOIL, 'foil-holo')))).toBe('foil-holographic');
    expect(kind(cardSideFinish(marked, offersOf(FOIL, 'foil-gold')))).toBe('foil-gold');
  });

  it('needsMask: foil and spot elements only; describeCardFinishes names what is drawn', () => {
    const offers = offersOf(FOIL, 'foil-rose-gold');
    const finishes = { front: cardSideFinish(side([goldMark]), offers), back: cardSideFinish(side([goldMark], 'back'), offers) };
    expect([needsMask(finishes.front), needsMask(finishes.back)]).toEqual([true, false]);
    expect(describeCardFinishes(finishes)).toBe('front:foil-rose_gold back:none');
    const both = offersOf(UV, 'uv-both-sides');
    const flood = { front: cardSideFinish(side([]), both), back: cardSideFinish(side([], 'back'), both) };
    expect([needsMask(flood.front), needsMask(flood.back)]).toEqual([false, false]);
    expect(describeCardFinishes(flood)).toBe('front:spot-uv-flood back:spot-uv-flood');
    expect(describeCardFinishes({ front: cardSideFinish(side([uvMark]), offersOf(UV, 'uv-logo')) })).toBe('front:spot-uv');
  });
});

describe('material values (approximate, lab look-dev)', () => {
  it('every BC-3 foil look has a 3D layer, its colour taken from BC-3’s data, never a copy', () => {
    for (const look of Object.keys(FINISH_DATA.foils) as FoilLook[]) {
      const values = foilLayerValues(look);
      expect(values.colour, look).toEqual([...FINISH_DATA.foils[look].rgbLinear]);
      expect(CARD_MODEL.finishLayers.foil.looks[look], look).not.toHaveProperty('rgbLinear');
      expect(CARD_MODEL.finishLayers.foil.looks[look].approximate, look).toBe(true);
    }
  });

  it('the lab’s roughness and holographic thin film (owner-approved values, unchanged)', () => {
    expect(foilLayerValues('gold')).toMatchObject({ roughness: 0.16, iridescence: null });
    expect(foilLayerValues('silver')).toMatchObject({ roughness: 0.14, iridescence: null });
    expect(foilLayerValues('rose_gold')).toMatchObject({ roughness: 0.16, iridescence: null });
    expect(foilLayerValues('holographic')).toMatchObject({ roughness: 0.1, iridescence: { ior: 1.3, thicknessNm: [250, 600], bands: 3 } });
  });

  it('the foil’s own light, measured in step 3 and approved (F6)', () => {
    const { environmentIntensity, environmentRotation } = foilLayerValues('gold');
    expect(environmentIntensity).toBe(1.2);
    expect(environmentRotation.map((r) => Math.round((r * 180) / Math.PI))).toEqual([-50, -30, 0]);
    expect(CARD_MODEL.finishLayers.foil.light.approximate).toBe(true);
  });

  it('Spot UV: the lab’s gloss coat and wet look; raised only on the Spot UV card (F4)', () => {
    expect(spotCoatValues('business-card-spot-uv')).toEqual({ roughness: 0.03, wetLook: { saturation: 1.08, value: 0.95 }, raisedMm: 0.05 });
    expect(spotCoatValues('business-card-premium-matte')).toEqual({ roughness: 0.03, wetLook: { saturation: 1.08, value: 0.95 }, raisedMm: null });
    expect(CARD_MODEL.finishLayers.spotUv.approximate).toBe(true);
    expect(CARD_MODEL.finishLayers.approximate).toBe(true);
  });
});
