import { describe, expect, it } from 'vitest';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import { MUG_3D_PRODUCTS, MUG_BLACK, MUG_WHITE } from '../preview-3d/mug-model';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { mugPartOutlines, mugPhotoShowsColours, mugTintFor, partitionMug, tintMugPixels, type MugPart } from './mug-tint';

/**
 * Mug part colours on the 2D photo: the original's outlines and tint, and the same colours as the
 * 3D preview (catalogue Handle Colour where the mug has one, else the Studio part colours).
 */

const config = (over: Partial<Pick<ProductConfiguration, 'options' | 'studio'>> = {}) => ({ options: {}, studio: {}, ...over }) as Pick<ProductConfiguration, 'options' | 'studio'>;
const photoOf = (slug: string) => `/media/${readProfile(slug).sides[0]!.mockup!.ref}`;
const mugView = (slug: string) => ({ kind: 'mug' as const, url: photoOf(slug) });
const NAVY = { type: 'colour', valueId: 'navy', hex: '#172554' } as const;
const TEAL = { type: 'colour', valueId: 'teal', hex: '#0d9488' } as const;
const RED = { type: 'colour', valueId: 'red', hex: '#dc2626' } as const;

describe('which mug photos show part colours', () => {
  it('the mugs the 3D preview stands for, each with the original’s outlines for its photo (front and back)', () => {
    expect(Object.keys(MUG_3D_PRODUCTS).filter(mugPhotoShowsColours).sort()).toEqual(['gift-mug-custom-black', 'gift-mug-personalised', 'mug-classic-photo']);
    for (const slug of Object.keys(MUG_3D_PRODUCTS)) {
      const outlines = mugPartOutlines(photoOf(slug));
      expect(outlines, slug).not.toBeNull();
      for (const side of outlines!) for (const part of ['body', 'handle', 'interior'] as const) expect(side[part]).toMatch(/^M[MCLHVQZa0-9 .-]+Z$/);
    }
    // The Classic Photo Mug shows Personalised's cleared photo, so it uses that photo's outlines.
    expect(photoOf('mug-classic-photo')).toBe('/media/products/mugs-2d/personalised.png');
    expect(mugPhotoShowsColours('gift-mug-custom-decorative')).toBe(false);
  });
});

describe('mugTintFor: the same colours as 3D', () => {
  const classic = readProduct('mug-classic-photo');
  const handleGroup = classic.optionGroups.find((g) => g.name === 'Handle Colour')!;
  const handle = (label: string) => ({ [handleGroup.id]: handleGroup.values.find((v) => v.label === label)!.id });

  it('nothing to tint while every part is the colour it was photographed in', () => {
    expect(mugTintFor(mugView('mug-classic-photo'), classic, config())).toBeNull();
    expect(mugTintFor(mugView('mug-classic-photo'), classic, config({ options: handle('White') }))).toBeNull();
  });

  it('body and inside & rim from the Studio; the handle from the catalogue Handle Colour', () => {
    const request = mugTintFor(mugView('mug-classic-photo'), classic, config({ options: handle('Black'), studio: { 'part-colour:body': NAVY, 'part-colour:interior': TEAL } }));
    expect(request).toEqual({
      photoUrl: '/media/products/mugs-2d/personalised.png',
      source: { body: MUG_WHITE, handle: MUG_WHITE, interior: MUG_WHITE },
      colours: { body: '#172554', handle: MUG_BLACK, interior: '#0d9488' },
    });
  });

  it('a Studio handle colour never overrides the catalogue Handle Colour', () => {
    expect(mugTintFor(mugView('mug-classic-photo'), classic, config({ options: handle('White'), studio: { 'part-colour:handle': RED } }))).toBeNull();
  });

  it('Custom Mugs Black (no catalogue handle option): the Studio handle colour shows, on the black photo', () => {
    const black = readProduct('gift-mug-custom-black');
    expect(mugTintFor(mugView('gift-mug-custom-black'), black, config({ studio: { 'part-colour:handle': RED } }))).toEqual({
      photoUrl: '/media/products/mugs-2d/custom-black.png',
      source: { body: MUG_BLACK, handle: MUG_BLACK, interior: MUG_BLACK },
      colours: { body: MUG_BLACK, handle: '#dc2626', interior: MUG_BLACK },
    });
  });

  it('other mugs and other products keep their photo as taken', () => {
    expect(mugTintFor(mugView('gift-mug-custom-decorative'), readProduct('gift-mug-custom-decorative'), config({ studio: { 'part-colour:body': NAVY } }))).toBeNull();
    expect(mugTintFor({ kind: 'pen', url: photoOf('mug-classic-photo') }, classic, config({ studio: { 'part-colour:body': NAVY } }))).toBeNull();
  });
});

describe('the tint (the original’s)', () => {
  const masks = (cover: Record<MugPart, number[]>) =>
    Object.fromEntries(Object.entries(cover).map(([part, values]) => [part, Uint8ClampedArray.from(values)])) as Record<MugPart, Uint8ClampedArray>;
  // Pixels: 0 body, 1 handle, 2 inside & rim, 3 background (no part), 4 a darker (shadowed) body pixel.
  const photo = () => ({ data: Uint8ClampedArray.from([240, 240, 240, 255, 240, 240, 240, 255, 230, 230, 230, 255, 250, 250, 250, 255, 150, 150, 150, 255]) });
  const cover = masks({ body: [255, 0, 0, 0, 255], handle: [0, 255, 0, 0, 0], interior: [0, 0, 255, 0, 0] });
  const white = { body: MUG_WHITE, handle: MUG_WHITE, interior: MUG_WHITE };
  const px = (data: Uint8ClampedArray, i: number) => [...data.slice(i * 4, i * 4 + 3)];

  it('recolours only the parts whose colour changed; background and other parts stay as photographed', () => {
    const pixels = photo();
    tintMugPixels(pixels, cover, white, { ...white, body: '#172554' });
    expect(px(pixels.data, 1)).toEqual([240, 240, 240]); // handle
    expect(px(pixels.data, 2)).toEqual([230, 230, 230]); // inside & rim
    expect(px(pixels.data, 3)).toEqual([250, 250, 250]); // background
    const [r, g, b] = px(pixels.data, 0);
    expect(b! > r! + 40 && b! > g! + 40, `navy body ${[r, g, b]}`).toBe(true);
  });

  it('keeps the shading: a shadowed body pixel stays darker than a lit one', () => {
    const pixels = photo();
    tintMugPixels(pixels, cover, white, { ...white, body: '#dc2626' });
    const lit = px(pixels.data, 0);
    const shadow = px(pixels.data, 4);
    expect(lit[0]! > shadow[0]!).toBe(true);
    expect(lit[0]! > lit[1]! + 60).toBe(true); // red
  });

  it('each part takes its own colour: handle black, inside & rim teal', () => {
    const pixels = photo();
    tintMugPixels(pixels, cover, white, { body: MUG_WHITE, handle: MUG_BLACK, interior: '#0d9488' });
    expect(Math.max(...px(pixels.data, 1))).toBeLessThan(80); // black handle
    const [r, g, b] = px(pixels.data, 2);
    expect(g! > r! + 40 && b! > r! + 40, `teal ${[r, g, b]}`).toBe(true);
    expect(px(pixels.data, 0)).toEqual([240, 240, 240]);
  });
});

describe('partitionMug (the original’s order)', () => {
  it('inside & rim, then handle take their pixels within the mug outline; the rest is the body; nothing outside the mug', () => {
    // Five pixels; each "path" is the list of pixels it covers.
    const outline = (pixels: number[]) => pixels.join(',');
    const side = { body: outline([0, 1, 2]), handle: outline([3]), interior: outline([0, 4]) };
    const fill = (paths: readonly string[]) => {
      const out = new Uint8ClampedArray(5);
      for (const path of paths) for (const p of path.split(',').filter(Boolean)) out[Number(p)] = 255;
      return out;
    };
    const parts = partitionMug([side, { body: '', handle: '', interior: '' }], fill);
    expect([...parts.interior]).toEqual([255, 0, 0, 0, 0]); // pixel 4 is outside the mug
    expect([...parts.handle]).toEqual([0, 0, 0, 255, 0]);
    expect([...parts.body]).toEqual([0, 255, 255, 0, 0]);
  });
});
