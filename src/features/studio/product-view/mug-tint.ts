import masksJson from '@/data/generated/studio/mug-part-masks.json';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { Product } from '@/lib/catalogue/types';
import { MUG_3D_PRODUCTS, mugMaterials } from '../preview-3d/mug-model';
import type { ProductView } from './product-view';

/**
 * Mug part colours on the 2D mug photo, as the original Studio drew them: the original's own part
 * outlines for each photo (body, handle, inside & rim; `mug-part-masks.json`) and its
 * shading-keeping tint, so highlights and shadows stay. Only pixels inside a part's outline change:
 * the background and anything outside the mug stay as photographed, and the artwork is drawn on
 * top afterwards, never tinted. A visual layer only — nothing here is saved or printed.
 *
 * The colours are the 3D preview's (`mugMaterials`): the catalogue Handle Colour where the mug has
 * one, else the Studio part colours. So 2D and 3D always show the same mug. Only the mugs the 3D
 * preview stands for are recoloured; others keep their photo as taken.
 */

export const MUG_PARTS = ['body', 'handle', 'interior'] as const;
export type MugPart = (typeof MUG_PARTS)[number];

export interface MugPartOutlines {
  body: string;
  handle: string;
  interior: string;
  trim?: readonly string[];
}

const OUTLINES = masksJson.photos as unknown as Readonly<Record<string, readonly [MugPartOutlines, MugPartOutlines]>>;

/** The original's outlines for a mug photo ([front, back], half photo px), if it has them. */
export function mugPartOutlines(photoUrl: string): readonly [MugPartOutlines, MugPartOutlines] | null {
  const name = photoUrl.split('?')[0]!.split('/').pop() ?? '';
  return OUTLINES[name] ?? null;
}

export interface MugTintRequest {
  photoUrl: string;
  /** The colours the photo was taken in, per part (#rrggbb). */
  source: Record<MugPart, string>;
  /** The colours to show, per part (#rrggbb). */
  colours: Record<MugPart, string>;
}

/** True for mugs whose 2D photo shows the chosen part colours (the mugs the 3D preview stands for). */
export function mugPhotoShowsColours(slug: string): boolean {
  return MUG_3D_PRODUCTS[slug] !== undefined;
}

/**
 * What to tint for this mug photo and design, or null when the photo is shown as taken: not a mug
 * photo, no outlines for it, a mug the 3D preview doesn't stand for, or every part already in the
 * colour it was photographed in.
 */
export function mugTintFor(
  view: Pick<ProductView, 'kind' | 'url'>,
  product: Pick<Product, 'slug' | 'optionGroups' | 'variants'>,
  configuration: Pick<ProductConfiguration, 'options' | 'studio'>,
): MugTintRequest | null {
  if (view.kind !== 'mug' || !mugPartOutlines(view.url)) return null;
  const blank = MUG_3D_PRODUCTS[product.slug];
  const materials = mugMaterials(product, configuration);
  if (!blank || !materials) return null;
  const source = { body: blank.body, handle: blank.handle, interior: blank.interior };
  const colours = { body: materials.body, handle: materials.handle, interior: materials.interior };
  if (MUG_PARTS.every((p) => same(colours[p], source[p]))) return null;
  return { photoUrl: view.url, source, colours };
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const rgb = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * Recolour the photo's pixels in place, part by part (the original's tint): each pixel keeps its
 * lightness as shading on the new colour, with a little of the highlight left white. A part whose
 * colour is unchanged, and every pixel outside the masks, stays exactly as photographed.
 * `masks[part]` is that part's coverage (0–255) per pixel.
 */
export function tintMugPixels(pixels: { data: Uint8ClampedArray }, masks: Record<MugPart, Uint8ClampedArray>, source: Record<MugPart, string>, colours: Record<MugPart, string>): void {
  const parts = MUG_PARTS.filter((p) => !same(colours[p], source[p]));
  const targets = parts.map((p) => rgb(colours[p]));
  // Dark blanks (a black mug) keep more of their own shading than light ones.
  const dark = parts.map((p) => Math.max(18, luma(...rgb(source[p]))) < 80);
  const { data } = pixels;
  for (let i = 0, px = 0; i < data.length; i += 4, px++) {
    if (data[i + 3]! < 8) continue;
    const lightness = luma(data[i]!, data[i + 1]!, data[i + 2]!);
    for (let k = 0; k < parts.length; k++) {
      const cover = masks[parts[k]!][px]! / 255;
      if (cover === 0) continue;
      const d = dark[k]!;
      const shade = Math.min(1, Math.max(0, lightness / (d ? 180 : 255)));
      const scale = d ? 0.18 + 0.82 * shade : 0.42 + 0.58 * shade;
      const highlight = Math.max(0, Math.min(0.22, (lightness - (d ? 150 : 225)) / 180));
      const target = targets[k]!;
      for (let c = 0; c < 3; c++) {
        const value = target[c]! * scale * (1 - highlight) + 255 * highlight;
        data[i + c] = data[i + c]! * (1 - cover) + value * cover;
      }
    }
  }
}

/**
 * Split the mug into part masks, as the original did: within the body + handle outlines, trim,
 * inside & rim, then handle take their pixels in that order; what's left is the body. `fill`
 * returns the coverage (0–255 per pixel) of the given outlines on both sides of the paired photo.
 */
export function partitionMug(outlines: readonly [MugPartOutlines, MugPartOutlines], fill: (paths: readonly string[]) => Uint8ClampedArray): Record<MugPart, Uint8ClampedArray> {
  const both = (pick: (o: MugPartOutlines) => readonly string[]) => [...pick(outlines[0]), ...pick(outlines[1])];
  const rest = fill(both((o) => [o.body, o.handle]));
  const take = (paths: readonly string[]) => {
    const drawn = fill(paths);
    const part = new Uint8ClampedArray(rest.length);
    for (let i = 0; i < rest.length; i++) {
      const v = Math.min(drawn[i]!, rest[i]!);
      part[i] = v;
      rest[i] = rest[i]! - v;
    }
    return part;
  };
  take(both((o) => o.trim ?? []));
  const interior = take(both((o) => [o.interior]));
  const handle = take(both((o) => [o.handle]));
  return { body: rest, handle, interior };
}
