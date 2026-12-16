import { isComingSoon } from '@/lib/catalogue/launch';
import type { ProductSummary } from '@/lib/catalogue/types';
import { rightsOf, type HomeImage } from '../imagery';

/** A product the homepage 3D showcase can turn around: one with a Studio 3D preview. */
export interface ShowcaseItem {
  slug: string;
  /** The tab's label. */
  label: string;
  /** A Studio template (templates/data) to show on it; without one, a plain placeholder mark. */
  template?: string;
}

export const SHOWCASE_ITEMS: readonly ShowcaseItem[] = [
  { slug: 'business-card-standard', label: 'Business cards', template: 'card-classic-emblem' },
  { slug: 'gift-mug-personalised', label: 'Mugs' },
  { slug: 'sticker-label-product-packaging', label: 'Labels', template: 'label-product' },
  { slug: 'drinkware-bottle-aluminium', label: 'Bottles' },
];

/** What the showcase shows of each product, straight from the catalogue. */
export interface ShowcaseProduct {
  item: ShowcaseItem;
  name: string;
  fromPriceCents: number;
  comingSoon: boolean;
  /** The product's own picture, when the homepage may use it (shown until, or instead of, 3D). */
  picture: HomeImage | null;
}

export function selectShowcase(summaries: readonly ProductSummary[]): ShowcaseProduct[] {
  return SHOWCASE_ITEMS.flatMap((item) => {
    const product = summaries.find((p) => p.slug === item.slug);
    if (!product) return [];
    const rights = product.image ? rightsOf(product.image.src) : null;
    const picture: HomeImage | null =
      product.image && rights && rights !== 'stock'
        ? { src: product.image.src, alt: product.image.alt || product.name, rights, cutout: product.image.kind === 'mockup' || product.image.kind === 'render' }
        : null;
    return [{ item, name: product.name, fromPriceCents: product.fromPriceCents, comingSoon: isComingSoon(product.slug), picture }];
  });
}
