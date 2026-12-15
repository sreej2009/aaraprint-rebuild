/**
 * Pictures chosen for Available products after the image audit (product-images.json), applied over
 * the recovered site's own. Only `images` changes: never names, prices, variants or availability.
 */
import fs from 'node:fs/promises';

export async function readProductImages(file = new URL('./product-images.json', import.meta.url)) {
  return JSON.parse(await fs.readFile(file, 'utf8')).products;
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
