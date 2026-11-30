import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { TooltipProvider } from '@/design-system';
import { ProductCard } from '@/features/catalogue/product-card';
import { useProductDesignSession } from '@/features/product-options/session';
import { createMemoryRepository } from '@/features/studio/persistence/repository';
import { readProduct, readProfile } from '@/features/studio/testing/catalogue-fixtures';
import type { Product, ProductSummary } from '@/lib/catalogue/types';
import { PurchasePanel } from './purchase-panel';

/**
 * Launch catalogue (Phase 4): a Coming Soon product can be browsed, but its page offers no way to
 * start a design or an order; a launch product's page is unchanged. Availability comes from the
 * launch list (lib/catalogue/launch.ts) — no override is passed here.
 */

vi.setConfig({ testTimeout: 20_000 });

function Page({ product }: { product: Product }) {
  const session = useProductDesignSession({ product, profile: product.isCustomizable ? readProfile(product.slug) : null, linkedVariantId: null, repository: createMemoryRepository() });
  return (
    <MemoryRouter>
      <TooltipProvider>
        <PurchasePanel product={product} categoryName="Category" session={session} />
      </TooltipProvider>
    </MemoryRouter>
  );
}

const summaries = JSON.parse(fs.readFileSync(path.resolve('public/api/v1/catalogue/products.json'), 'utf8')) as ProductSummary[];
const summary = (slug: string) => summaries.find((p) => p.slug === slug)!;

describe('a Coming Soon product page', () => {
  it('says Coming Soon, lists its options read-only and has no Start designing, Upload or Add to cart', async () => {
    render(<Page product={readProduct('umbrella-golf')} />);
    const panel = await screen.findByTestId('coming-soon-panel');
    expect(within(panel).getByText('Coming Soon')).toBeInTheDocument();
    expect(panel).toHaveTextContent('Coming soon — this product can’t be designed or ordered yet.');
    expect(within(panel).getByRole('link', { name: 'Browse products available now' })).toHaveAttribute('href', '/categories/view-all?availability=available');
    expect(within(panel).getByText('Canopy Colour')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Start designing/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Start designing/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Upload your file/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add to cart/ })).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull(); // no live options to save
    expect(document.querySelector('a[href*="/design"]')).toBeNull();
  });

  it('a launch product keeps its normal page: options and Start designing', async () => {
    render(<Page product={readProduct('mug-classic-photo')} />);
    expect(await screen.findByRole('link', { name: /Start designing/ })).toHaveAttribute('href', expect.stringContaining('/products/mug-classic-photo/design'));
    expect(screen.queryByTestId('coming-soon-panel')).toBeNull();
  });
});

describe('product cards', () => {
  const card = (slug: string) =>
    render(
      <MemoryRouter>
        <ProductCard product={summary(slug)} />
      </MemoryRouter>,
    );

  it('a Coming Soon product is marked and shows no "from" price or Bestseller badge; its link still works', () => {
    card('umbrella-golf');
    expect(screen.getByTestId('coming-soon-badge')).toHaveTextContent('Coming Soon');
    expect(screen.getByText('Coming soon · not yet available to order')).toBeInTheDocument();
    expect(screen.queryByText('Bestseller')).toBeNull();
    expect(screen.getByRole('link', { name: summary('umbrella-golf').name })).toHaveAttribute('href', '/products/umbrella-golf');
  });

  it('a launch product card is unchanged', () => {
    card('business-card-classic');
    expect(screen.queryByTestId('coming-soon-badge')).toBeNull();
    expect(screen.getByText('from')).toBeInTheDocument();
  });
});
