import { hasMedia, mediaUrl } from '@/lib/media';

/**
 * Every picture the homepage shows, with where its rights come from. Only three kinds are used:
 *
 * - `owner-cleared`: the photo-frame product photos the business owner confirmed full rights to
 *   (13 Nov 2026: `products/mugs-2d/`, `drinkware-2d/`, `umbrellas-rainwear-2d/`, `pens-2d/`;
 *   `ASSET_RIGHTS` in scripts/studio/studio-rules.mjs).
 * - `own-photo`: the business's own product gallery (`product-media/`), recovered from its site and
 *   already shown on the product pages.
 * - `stock`: Unsplash photos the catalogue already uses, credited on /credits. Only where neither
 *   of the above has the subject (apparel, packaging, stickers), and none showing a third-party brand.
 *
 * Mockups whose rights are still unconfirmed (clothing, caps, bags, labels, packaging, signs,
 * gifts, polo) are never used here.
 */
export type ImageRights = 'owner-cleared' | 'own-photo' | 'stock';

export interface HomeImage {
  /** Media ref (see lib/media.ts) or an absolute stock URL. */
  src: string;
  alt: string;
  rights: ImageRights;
  /** A cut-out product photo on white (drawn onto a coloured tile) rather than a full-frame scene. */
  cutout?: boolean;
}

export const OWNER_CLEARED_FOLDERS = ['products/mugs-2d/', 'products/drinkware-2d/', 'products/umbrellas-rainwear-2d/', 'products/pens-2d/'] as const;

/** The rights a media ref or URL carries on the homepage, or null when it may not be used. */
export function rightsOf(src: string): ImageRights | null {
  if (/^https:\/\/images\.unsplash\.com\//.test(src)) return 'stock';
  if (OWNER_CLEARED_FOLDERS.some((folder) => src.startsWith(folder))) return 'owner-cleared';
  if (src.startsWith('product-media/')) return 'own-photo';
  return null;
}

const cleared = (src: string, alt: string): HomeImage => ({ src, alt, rights: 'owner-cleared', cutout: true });
const own = (src: string, alt: string): HomeImage => ({ src, alt, rights: 'own-photo' });
const stock = (src: string, alt: string): HomeImage => ({ src, alt, rights: 'stock' });

export const IMAGES = {
  // Owner-cleared product photos (cut-outs on white).
  mugPersonalised: cleared('products/mugs-2d/personalised.png', 'Two white ceramic mugs, the right one printed with a custom design'),
  bottleSage: cleared('products/drinkware-2d/bottle-vacuum-insulated-front.png', 'A sage green insulated steel bottle'),
  tumbler: cleared('products/drinkware-2d/tumbler-insulated-coffee-front.png', 'A black insulated coffee tumbler'),
  penMetal: cleared('products/pens-2d/metal-front.png', 'A white metal ballpoint pen'),
  umbrellaGolf: cleared('products/umbrellas-rainwear-2d/umbrella-golf-front.webp', 'An open black golf umbrella'),

  // The business's own product photography.
  notebook: own('product-media/stationery-letterheads-notebooks/stationery-notebook-hardcover/1.jpg', 'A green hardcover notebook printed with a gold quote'),
  cardsRaisedFoil: own('product-media/visiting-cards/business-card-raised-foil/1.png', 'Black visiting cards with raised gold foil'),
  cardsFoil: own('product-media/visiting-cards/business-card-foil/1.jpeg', 'Black and white visiting cards with gold foil accents'),
  cardsVelvet: own('product-media/visiting-cards/business-card-velvet-touch/1.jpg', 'Deep green velvet-touch visiting cards with a gold logo, among ferns'),
  envelopes: own('product-media/stationery-letterheads-notebooks/stationery-envelope-seals/1.png', 'Cream envelopes closed with navy wax seals'),
  welcomeKit: own('product-media/stationery-letterheads-notebooks/stationery-employee-welcome-kit/1.png', 'A navy employee welcome kit with a notebook, bottle, ID card and polo shirt'),
  brochure: own('product-media/signs-posters-marketing-materials/brochure-trifold-a4/1.png', 'Tri-fold A4 brochures in blue and white'),
  standee: own('product-media/signs-posters-marketing-materials/standee-rollup-retractable/1.png', 'A printed roll-up standee in a bright lobby'),
  acrylicFrame: own('product-media/mugs-albums-gifts/gift-frame-acrylic-photo/1.webp', 'A fern photograph printed in a clear acrylic block'),
  coaster: own('product-media/mugs-albums-gifts/gift-coaster-customized/1.webp', 'A round wooden coaster engraved with a family name'),
  stampPackaging: own('product-media/stamps-and-ink/stamp-packaging/1.png', 'Kraft boxes and a tote stamped with a round brand logo'),

  // Credited stock (no business photo of these subjects; no third-party brands shown).
  apparel: stock('https://images.unsplash.com/photo-1632194978058-4f2f48bc68c2?fm=jpg&q=80&w=1200&fit=crop&auto=format', 'Colourful t-shirts on a clothes rail'),
  packaging: stock('https://images.unsplash.com/photo-1577705998148-6da4f3963bc8?fm=jpg&q=80&w=1200&fit=crop&auto=format', 'A plain kraft mailer box'),
  stickers: stock('https://images.unsplash.com/photo-1764764138654-9f29a11eed95?fm=jpg&q=80&w=1200&fit=crop&auto=format', 'A red seal sticker on kraft paper tied with twine'),
} as const satisfies Record<string, HomeImage>;

/**
 * Set on the GitHub Pages preview, which can't publish the media library: the homepage's own photos
 * are copied there instead, from scripts/pages/home-media/<ref> (see scripts/pages/prepare-pages.mjs).
 */
const HOME_MEDIA_BUNDLED = import.meta.env.VITE_HOME_MEDIA === 'bundled';

/** Where a homepage photo is served when it comes with the Pages build rather than the media library. */
export function bundledHomeImageUrl(ref: string): string {
  return `${import.meta.env.BASE_URL}home-media/${ref.replace(/^\/+/, '')}`;
}

/** The URL to load, or null when no picture is published (the placeholder is shown). */
export function homeImageUrl(image: Pick<HomeImage, 'src'>): string | null {
  if (hasMedia(image.src)) return mediaUrl(image.src);
  return HOME_MEDIA_BUNDLED ? bundledHomeImageUrl(image.src) : null;
}
