import { useMemo, useSyncExternalStore } from 'react';
import { availabilityOf, type Availability } from '@/lib/catalogue/launch';
import type { Product, ProductSummary } from '@/lib/catalogue/types';

/**
 * Changes the team makes to catalogue products on the admin page: words, prices and availability.
 * The catalogue files are never touched; an edit is laid over the product wherever it is shown,
 * priced or designed. Like orders and vendors, edits are kept in this browser for now.
 */

export interface ProductEdit {
  readonly name?: string;
  readonly shortDescription?: string;
  readonly description?: string;
  readonly availability?: Availability;
  /** Price of every variant in paise, by variant id. All of them, or none. */
  readonly prices?: Readonly<Record<string, number>>;
}
export type ProductEdits = Readonly<Record<string, ProductEdit>>;

export const PRODUCT_EDITS_KEY = 'aaraprint-product-edits';
const NONE: ProductEdits = {};

const price = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

/** A stored edit checked field by field (localStorage is untrusted); unusable parts are left out. */
export function readEdit(value: unknown): ProductEdit | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const text = (key: string, max: number) => (typeof v[key] === 'string' && (v[key] as string).trim() && (v[key] as string).length <= max ? { [key]: v[key] as string } : {});
  const prices = v.prices && typeof v.prices === 'object' && Object.keys(v.prices).length > 0 && Object.values(v.prices).every(price) ? { prices: v.prices as Record<string, number> } : {};
  const edit: ProductEdit = { ...text('name', 120), ...text('shortDescription', 300), ...text('description', 2000), ...(v.availability === 'available' || v.availability === 'coming-soon' ? { availability: v.availability as Availability } : {}), ...prices };
  return Object.keys(edit).length > 0 ? edit : null;
}

let cache: ProductEdits | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== PRODUCT_EDITS_KEY && event.key !== null) return;
    cache = null;
    notify();
  });
}

export function productEdits(): ProductEdits {
  if (cache) return cache;
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(PRODUCT_EDITS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    cache = Object.fromEntries(Object.entries(parsed).flatMap(([slug, value]) => (readEdit(value) ? [[slug, readEdit(value)!]] : [])));
  } catch {
    cache = NONE;
  }
  return cache;
}

/** Save a product's edit, or null to go back to the catalogue. Throws when the browser can't store it. */
export function saveProductEdit(slug: string, edit: ProductEdit | null): void {
  const { [slug]: _old, ...rest } = productEdits();
  const checked = edit ? readEdit(edit) : null;
  const next = checked ? { ...rest, [slug]: checked } : rest;
  localStorage.setItem(PRODUCT_EDITS_KEY, JSON.stringify(next));
  cache = next;
  notify();
}

export function resetProductEditsForTests(): void {
  cache = null;
}

function words(edit: ProductEdit) {
  return { ...(edit.name ? { name: edit.name } : {}), ...(edit.shortDescription ? { shortDescription: edit.shortDescription } : {}), ...(edit.availability ? { availability: edit.availability } : {}) };
}

function range(prices: Readonly<Record<string, number>>) {
  const amounts = Object.values(prices);
  return { fromPriceCents: Math.min(...amounts), toPriceCents: Math.max(...amounts) };
}

export function editedSummary(summary: ProductSummary, edit: ProductEdit | undefined): ProductSummary {
  if (!edit) return summary;
  const { priceConfirmed, ...rest } = summary;
  return { ...rest, ...words(edit), ...(edit.prices ? range(edit.prices) : priceConfirmed === false ? { priceConfirmed } : {}) };
}

export function editedProduct(product: Product, edit: ProductEdit | undefined): Product {
  if (!edit) return product;
  // Prices saved for other variants (the catalogue changed since) can't be used.
  const prices = edit.prices && product.variants.every((v) => edit.prices![v.id]) ? edit.prices : null;
  const { priceConfirmed, ...rest } = product;
  return {
    ...rest,
    ...words(edit),
    ...(edit.description ? { description: edit.description } : {}),
    ...(prices
      ? {
          ...range(prices),
          variants: product.variants.map((v) => ({ ...v, priceCents: prices[v.id]!, compareAtPriceCents: null })),
          // The "+₹120" beside an option described the old prices.
          optionGroups: product.optionGroups.map((g) => ({ ...g, values: g.values.map((v) => ({ ...v, priceDeltaCents: 0 })) })),
        }
      : priceConfirmed === false
        ? { priceConfirmed }
        : {}),
  };
}

/** Whether the product can be ordered: the team's choice, else the launch list. */
export function availabilityOfProduct(product: Pick<ProductSummary, 'slug' | 'availability'>): Availability {
  return product.availability ?? availabilityOf(product.slug);
}

/** The edits, live. None while pre-rendering and hydrating, so the page matches its HTML. */
export function useProductEdits(): ProductEdits {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    productEdits,
    () => NONE,
  );
}

export function useEditedSummaries(products: ProductSummary[]): ProductSummary[] {
  const edits = useProductEdits();
  return useMemo(() => (Object.keys(edits).length === 0 ? products : products.map((p) => editedSummary(p, edits[p.slug]))), [products, edits]);
}
