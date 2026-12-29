/**
 * Pictures chosen for Available products after the image audit, and for Coming Soon products whose
 * own picture was blank (`comingSoon`), in product-images.json: applied over the recovered site's own. Only `images` changes: never names, prices, variants or availability.
 * Products left without any picture then get their own Studio mockup, if its rights are confirmed.
 */
import fs from 'node:fs/promises';

export async function readProductImages(file = new URL('./product-images.json', import.meta.url)) {
  const { products, comingSoon } = JSON.parse(await fs.readFile(file, 'utf8'));
  return [...products, ...comingSoon];
}

/** Replace the picture of every product with a chosen one. Returns the slugs changed; unknown slugs throw. */
export function applyProductImages(products, records) {
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  const changed = [];
  for (const { slug, image } of records) {
    const product = bySlug.get(slug);
    if (!product) throw new Error(`product-images.json: no product "${slug}"`);
    if (!image) continue;
    product.images = [image];
    changed.push(slug);
  }
  return changed;
}

/** Mockup folders the business owner confirmed full rights to (OWNER_CLEARED_FOLDERS in src/lib/media.ts). */
const CLEARED = ['products/mugs-2d/', 'products/drinkware-2d/', 'products/umbrellas-rainwear-2d/', 'products/pens-2d/'];

/**
 * A product without a picture shows the front mockup its Studio opens on, so the listing and the
 * Studio show the same product. Returns the slugs changed.
 */
export function fillFromStudioMockups(products) {
  const changed = [];
  for (const product of products) {
    const front = product.print?.mockups?.front;
    if (product.images.length || !front || !CLEARED.some((folder) => front.startsWith(folder))) continue;
    product.images = [{ kind: 'mockup', src: front, alt: `${product.name}, front view` }];
    changed.push(product.slug);
  }
  return changed;
}
