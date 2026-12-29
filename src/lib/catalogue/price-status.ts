import type { ProductSummary } from './types';

/**
 * Products added before the owner confirmed a price carry `priceConfirmed: false` and an amount of
 * 0. That amount is not a price: never show it, sort by it, or count it in a "from" price.
 */
type Priced = Pick<ProductSummary, 'fromPriceCents' | 'priceConfirmed'>;

export function hasConfirmedPrice(product: Pick<ProductSummary, 'priceConfirmed'>): boolean {
  return product.priceConfirmed !== false;
}

/** The lowest confirmed price of these products, or null when none has one. */
export function lowestPriceCents(products: readonly Priced[]): number | null {
  const prices = products.filter(hasConfirmedPrice).map((p) => p.fromPriceCents);
  return prices.length ? Math.min(...prices) : null;
}
