/**
 * Suggested prices for the new calendar, award and standee products
 * (scripts/catalogue/new-products/pricing.json). The prices live in that file, not in code, so the
 * owner can change them in one place. They are suggestions: no page uses them until the owner
 * confirms them and the products enter the catalogue.
 */

export interface PriceTier {
  minQty: number;
  unitPaise: number;
}

export interface SuggestedProductPricing {
  id: string;
  workingSlug: string;
  name: string;
  basis: string;
  sizes: { size: string; tiers: PriceTier[] }[];
}

export interface SuggestedPricing {
  status: 'suggested' | 'confirmed';
  currency: 'INR';
  products: SuggestedProductPricing[];
}

/** The tier for a quantity: the highest minimum at or below it. Null below the smallest order. */
export function tierFor(tiers: readonly PriceTier[], quantity: number): PriceTier | null {
  let found: PriceTier | null = null;
  for (const tier of tiers) if (quantity >= tier.minQty && (!found || tier.minQty > found.minQty)) found = tier;
  return found;
}

/** Unit price in paise for a product, size and quantity, or null when there is no such price. */
export function unitPricePaise(pricing: SuggestedPricing, slug: string, size: string, quantity: number): number | null {
  if (!Number.isInteger(quantity) || quantity < 1) return null;
  const sized = pricing.products.find((p) => p.workingSlug === slug)?.sizes.find((s) => s.size === size);
  return sized ? (tierFor(sized.tiers, quantity)?.unitPaise ?? null) : null;
}
