import type { Product, ProductImage as ProductImageData } from '@/lib/catalogue/types';
import { hasMedia } from '@/lib/media';

/** Polos share one Studio mockup in the original site (`/products/polo/*`). */
const POLO_MOCKUPS = { front: 'products/polo/front.png', back: 'products/polo/back.png' };

/**
 * Product photos first, then the Studio mockups (front / back), without duplicates. A product shown
 * by an image made for it (`render`) leaves the mockups out: it was made because they show a different
 * product (a hardback book for a flyer, a plain label for a roll).
 */
export function galleryImages(product: Pick<Product, 'name' | 'images' | 'print' | 'categorySlug'>): ProductImageData[] {
  const images: ProductImageData[] = [...product.images];
  const add = (src: string | null | undefined, side: string) => {
    if (src && !images.some((i) => i.src === src)) images.push({ kind: 'mockup', src, alt: `${product.name} — ${side}` });
  };
  if (images.some((i) => i.kind === 'render')) return images.filter((image) => hasMedia(image.src));
  const polo = product.categorySlug === 'custom-polo-t-shirts';
  add(product.print?.mockups.front ?? (polo ? POLO_MOCKUPS.front : null), 'front');
  add(product.print?.mockups.back ?? (polo ? POLO_MOCKUPS.back : null), 'back');
  return images.filter((image) => hasMedia(image.src));
}
