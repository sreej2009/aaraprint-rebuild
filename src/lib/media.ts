/**
 * Media refs are paths relative to the media root, e.g.
 *   "products/pens-2d/classic-front.png"                      (Studio mockup)
 *   "product-media/visiting-cards/business-card-classic/1.jpg" (product photo)
 *   "product-images/pen-gel-ink.webp"                         (image made for a product, in public/)
 *   "models/polo-shirt.glb"                                    (3D model)
 * In development they are served from the recovered folders by tooling/local-media.ts;
 * in production from object storage / a CDN configured with VITE_MEDIA_BASE_URL.
 */
const MEDIA_BASE = (import.meta.env.VITE_MEDIA_BASE_URL ?? '/media').replace(/\/+$/, '');

/**
 * False when the site is published without the media library (`VITE_MEDIA_BASE_URL=none`): only
 * external images (stock photos) can be shown then, and everything else falls back to its placeholder.
 */
export const MEDIA_AVAILABLE = MEDIA_BASE !== 'none';

/** Images made for the catalogue's own products ship with the app, so they never need the media library. */
export const BUNDLED_IMAGES = 'product-images/';

/** Mockup folders the business owner confirmed full rights to (`ASSET_RIGHTS` in scripts/studio/studio-rules.mjs). */
export const OWNER_CLEARED_FOLDERS = ['products/mugs-2d/', 'products/drinkware-2d/', 'products/umbrellas-rainwear-2d/', 'products/pens-2d/'] as const;

/**
 * Whether a photo may be published: the business's own product photos and the owner-cleared folders.
 * Every other mockup's rights are unconfirmed.
 */
export function isPublicMedia(ref: string): boolean {
  return ref.startsWith('product-media/') || OWNER_CLEARED_FOLDERS.some((folder) => ref.startsWith(folder));
}

/**
 * Set where only publishable photos are hosted (the GitHub Pages preview, which loads them from the
 * aaraprint-media repository): the others keep their placeholder.
 */
const PUBLIC_ONLY = import.meta.env.VITE_MEDIA_PUBLIC_ONLY === 'true';

export function hasMedia(ref: string): boolean {
  if (/^https?:\/\//i.test(ref)) return true;
  if (ref.startsWith(BUNDLED_IMAGES)) return true;
  return MEDIA_AVAILABLE && (!PUBLIC_ONLY || isPublicMedia(ref));
}

export function mediaUrl(ref: string): string {
  if (/^https?:\/\//i.test(ref)) return ref;
  if (ref.startsWith(BUNDLED_IMAGES)) return `${import.meta.env.BASE_URL}${ref}`;
  return `${MEDIA_BASE}/${ref.replace(/^\/+/, '')}`;
}
