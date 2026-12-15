import { isComingSoon } from '@/lib/catalogue/launch';
import type { ProductSummary } from '@/lib/catalogue/types';
import { rightsOf } from './imagery';

/**
 * The homepage's featured products, in display order (the first is shown large). Each is a featured
 * launch product whose catalogue picture is owner-cleared or the business's own photo, chosen so no
 * picture repeats one used elsewhere on the page.
 */
export const FEATURED_SLUGS = ['gift-mug-magic-colour-change', 'stationery-letterheads-standard', 'banner-vinyl-standard', 'stationery-keychain-acrylic'] as const;

/** Names of third-party brands: products carrying them are never featured on the homepage. */
const BRAND_NAMES = /\b(parker|swissbrand|puma|woodland|jack and jones|mark & spencer|cello)\b/i;

/** Whether a product may be featured: orderable now, flagged as featured, and pictured with an image the homepage may use. */
export function isFeaturable(product: ProductSummary): boolean {
  if (!product.isFeatured || isComingSoon(product.slug) || BRAND_NAMES.test(product.name)) return false;
  const rights = product.image ? rightsOf(product.image.src) : null;
  return rights === 'owner-cleared' || rights === 'own-photo' || rights === 'own-render';
}

/**
 * The curated picks that are still featurable, topped up with one featurable product per other
 * category if any pick has left the catalogue or launch list. Prices and data come from the catalogue unchanged.
 */
export function selectFeatured(summaries: readonly ProductSummary[], limit: number = FEATURED_SLUGS.length): ProductSummary[] {
  const bySlug = new Map(summaries.map((product) => [product.slug, product]));
  const picked = FEATURED_SLUGS.map((slug) => bySlug.get(slug)).filter((product): product is ProductSummary => !!product && isFeaturable(product));
  const categories = new Set(picked.map((product) => product.categorySlug));
  for (const product of summaries) {
    if (picked.length >= limit) break;
    if (picked.includes(product) || categories.has(product.categorySlug) || !isFeaturable(product)) continue;
    picked.push(product);
    categories.add(product.categorySlug);
  }
  return picked.slice(0, limit);
}
