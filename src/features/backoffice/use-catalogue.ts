import { useEffect, useState } from 'react';
import { catalogueApi } from '@/lib/api/catalogue';
import type { ProductSummary } from '@/lib/catalogue/types';

let request: Promise<ProductSummary[]> | null = null;

/** The catalogue as published, before the team's edits. Null while it loads. */
export function useCatalogue(): ProductSummary[] | null {
  const [products, setProducts] = useState<ProductSummary[] | null>(null);
  useEffect(() => {
    let live = true;
    request ??= catalogueApi.listProducts().catch((error: unknown) => {
      request = null;
      throw error;
    });
    request.then(
      (list) => live && setProducts(list),
      () => live && setProducts([]),
    );
    return () => {
      live = false;
    };
  }, []);
  return products;
}

export function useCategoryOf(): (slug: string) => string | null {
  const products = useCatalogue();
  return (slug) => products?.find((p) => p.slug === slug)?.categorySlug ?? null;
}
