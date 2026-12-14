import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/design-system';
import { printFromProfile } from '@/features/product-geometry/resolve';
import { setGraphicsLibraryForTests } from '../assets/graphics';
import { setImageLoaderForTests } from '../assets/image-cache';
import { designFingerprint, toStoredDocument } from '../persistence/fingerprint';
import { createMemoryRepository, type MemoryRepository } from '../persistence/repository';
import { setPreviewRendererForTests } from '../preview/renderer';
import { createBlankDesign, createShapeElement } from '../schema/create';
import type { DesignDocument } from '../schema/types';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { StudioApp } from './studio-app';

/**
 * A saved design whose size differs from Phase 1's sizing rule (owner requirement): a circle card
 * saved at 7fe5137 on the old 700 px canvas (59.3 mm), with its approval. It opens exactly as
 * saved, with a notice; Keep current size changes nothing (the approval stays valid); Apply new
 * size resizes it as one undo step; Undo puts back the saved design and its approval.
 */

vi.setConfig({ testTimeout: 20_000 });
configure({ asyncUtilTimeout: 4000 });

const product = readProduct('business-card-circle');
const profile = readProfile('business-card-circle');
const realMatchMedia = window.matchMedia;
/** Sizes use no-break spaces; labels are compared as plain text (canvasLabel). */
const mm = (text: string) => text;

beforeEach(() => {
  setGraphicsLibraryForTests({ status: 'ready', library: { graphics: [], withheld: 0 } });
  setImageLoaderForTests(async () => new Image());
  setPreviewRendererForTests({
    Canvas: () => <div data-testid="preview-canvas" />,
    PrintCanvas: () => <div data-testid="print-canvas" />,
    ProductCanvas: () => <div data-testid="product-canvas" />,
    Thumbnail: () => <div />,
    size: { width: 800, height: 600 },
  });
});
afterEach(() => {
  window.matchMedia = realMatchMedia;
  setImageLoaderForTests(null);
  setGraphicsLibraryForTests(null);
  setPreviewRendererForTests(null);
});

/** The circle card as saved before Phase 1: schema v4, the profile's 700 px canvas, a disc on the front, approved. */
function seedOldCircleDesign(repository: MemoryRepository): DesignDocument {
  const variantId = (product.variants.find((v) => v.isDefault) ?? product.variants[0]!).id;
  const blank = createBlankDesign(profile, { newId: () => 'design_old_circle', variantId, catalogue: product });
  const disc = createShapeElement('circle', { x: 50, y: 50, width: 600, height: 600 }, { id: 'el_disc' });
  const doc = { ...blank, schemaVersion: 4, surfaces: blank.surfaces.map((s, i) => ({ ...s, print: printFromProfile(profile), elements: i === 0 ? [disc] : [] })) } as unknown as DesignDocument;
  const fingerprint = designFingerprint(doc);
  repository.versions.set('version_approved', { versionId: 'version_approved', designId: doc.id, createdAt: 1, reason: 'approved', schemaVersion: 4, fingerprint, document: toStoredDocument(doc, doc.meta), thumbnail: null });
  repository.designs.set(doc.id, {
    designId: doc.id,
    productSlug: product.slug,
    productId: doc.product.productId,
    variantId,
    name: doc.name,
    schemaVersion: 4,
    createdAt: 1,
    updatedAt: Date.now(),
    revision: 1,
    fingerprint,
    currentVersionId: 'version_approved',
    document: toStoredDocument(doc, doc.meta),
    approval: { versionId: 'version_approved', fingerprint, approvedAt: 1, variantId, sku: null, quantity: 100 },
  });
  return doc;
}

function renderStudio(repository: MemoryRepository, width = 1440) {
  window.matchMedia = ((query: string) => ({
    matches: width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  const router = createMemoryRouter(
    [
      {
        path: '/products/:slug/design',
        element: (
          <TooltipProvider>
            <StudioApp product={product} profile={profile} variantId={null} initialSurface={null} initialTool={null} repository={repository} />
          </TooltipProvider>
        ),
      },
    ],
    { initialEntries: [`/products/${product.slug}/design`] },
  );
  render(<RouterProvider router={router} />);
  return userEvent.setup();
}

const canvasLabel = async () => (await screen.findByRole('region', { name: /^Design canvas: / })).getAttribute('aria-label')?.replace(/\u00a0/g, ' ');
const notice = () => screen.queryByTestId('geometry-notice');
const undoButton = () => screen.getByRole('button', { name: 'Undo' });

async function approvalInReview(user: ReturnType<typeof userEvent.setup>): Promise<string | null> {
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  const review = await screen.findByRole('dialog', { name: 'Review your design' });
  const status = within(review).getByTestId('review-panel').getAttribute('data-approval');
  await user.click(within(review).getByRole('button', { name: 'Back to design' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  return status;
}

describe('a saved design whose size differs from its options', () => {
  it('opens exactly as saved, says what differs, and changes nothing on its own', async () => {
    const repository = createMemoryRepository();
    seedOldCircleDesign(repository);
    renderStudio(repository);
    expect(await canvasLabel()).toBe(mm('Design canvas: Front, 59.3 × 59.3 mm'));
    const shown = await screen.findByTestId('geometry-notice');
    expect(within(shown).getByRole('heading', { name: 'Your options now use a different size' })).toBeInTheDocument();
    expect(within(shown).getByTestId('geometry-notice-text')).toHaveTextContent(mm('Each side of this saved design is 59.3 × 59.3 mm, round. Your options make it 55 × 55 mm, round.'));
    expect(undoButton()).toBeDisabled();
    // Nothing was written on opening: the record keeps its fingerprint and approval.
    await new Promise((r) => setTimeout(r, 1500));
    const record = repository.designs.get('design_old_circle')!;
    expect(record.fingerprint).toBe(designFingerprint(seedOldCircleDesign(createMemoryRepository())));
  });

  it('Keep current size: the notice goes, the design and its approval stay exactly as saved', async () => {
    const repository = createMemoryRepository();
    const saved = seedOldCircleDesign(repository);
    const user = renderStudio(repository);
    await user.click(await screen.findByRole('button', { name: 'Keep current size' }));
    expect(notice()).toBeNull();
    expect(await canvasLabel()).toBe(mm('Design canvas: Front, 59.3 × 59.3 mm'));
    expect(undoButton()).toBeDisabled();
    expect(await approvalInReview(user)).toBe('approved');
    await new Promise((r) => setTimeout(r, 1500));
    expect(repository.designs.get(saved.id)!.fingerprint).toBe(designFingerprint(saved));
  });

  it('Apply new size: 55 mm as one undo step (the approval goes stale); Undo brings back the saved design, its approval and the notice', async () => {
    const repository = createMemoryRepository();
    seedOldCircleDesign(repository);
    const user = renderStudio(repository);
    await user.click(await screen.findByRole('button', { name: 'Apply new size' }));
    await waitFor(async () => expect(await canvasLabel()).toBe(mm('Design canvas: Front, 55 × 55 mm')));
    expect(notice()).toBeNull();
    expect(undoButton()).toBeEnabled();
    expect(await approvalInReview(user)).toBe('changed');
    await user.click(undoButton());
    await waitFor(async () => expect(await canvasLabel()).toBe(mm('Design canvas: Front, 59.3 × 59.3 mm')));
    expect(await screen.findByTestId('geometry-notice')).toBeInTheDocument();
    expect(undoButton()).toBeDisabled();
    expect(await approvalInReview(user)).toBe('approved');
  });

  it('a new circle design has no notice', async () => {
    renderStudio(createMemoryRepository());
    expect(await canvasLabel()).toBe(mm('Design canvas: Front, 55 × 55 mm'));
    expect(notice()).toBeNull();
  });

  it('on a phone the notice fits and both choices are there', async () => {
    const repository = createMemoryRepository();
    seedOldCircleDesign(repository);
    renderStudio(repository, 390);
    const shown = await screen.findByTestId('geometry-notice');
    expect(within(shown).getByRole('button', { name: 'Apply new size' })).toBeInTheDocument();
    expect(within(shown).getByRole('button', { name: 'Keep current size' })).toBeInTheDocument();
  });
});
