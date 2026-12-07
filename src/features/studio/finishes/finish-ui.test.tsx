import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/design-system';
import type { Product } from '@/lib/catalogue/types';
import { InspectorContent } from '../shell/inspector';
import { StudioSessionContext, type StudioSession } from '../shell/session-context';
import { StudioApp } from '../shell/studio-app';
import { createBlankDesign, createShapeElement, createTextElement } from '../schema/create';
import { createStudioStore, StudioProvider } from '../store';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { sequentialIds } from '../testing/fixtures';
import { finishOffers } from './finish-rules';

/**
 * BC-3 print finishes in the full Studio (the sample card, `?sample=1`): the Print finish section,
 * layers badge, toolbar toggle, reminder banner, flood notice and Finishes view — only on the
 * products and sides that offer a finish; every other product's Studio is unchanged.
 */

vi.setConfig({ testTimeout: 30_000 });

const realMatchMedia = window.matchMedia;
function setWidth(width: number) {
  window.matchMedia = ((query: string) => ({
    matches: width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

/** The catalogue variant with this option value (other groups: the first value). */
const variantWith = (product: Product, key: string) => {
  const ids = product.optionGroups.map((g) => (g.values.find((v) => v.key === key) ?? g.values[0]!).id);
  return product.variants.find((v) => ids.every((id) => v.optionValueIds.includes(id)))!;
};

function renderStudio(slug: string, key: string | null = null, width = 1440) {
  setWidth(width);
  const product = readProduct(slug);
  const profile = readProfile(slug);
  const variantId = key ? variantWith(product, key).id : null;
  const router = createMemoryRouter(
    [
      {
        path: '/products/:slug/design',
        element: (
          <TooltipProvider>
            <StudioApp product={product} profile={profile} variantId={variantId} initialSurface={null} initialTool={null} sample />
          </TooltipProvider>
        ),
      },
    ],
    { initialEntries: [`/products/${slug}/design?sample=1`] },
  );
  render(<RouterProvider router={router} />);
  return userEvent.setup();
}

const layersList = () => screen.getByRole('list', { name: 'Layers' });
const layer = (name: string) => within(layersList()).getByRole('button', { name: new RegExp(`^${name},`) });
const finishGroup = () => within(screen.getByTestId('print-finish')).getByRole('radiogroup');

describe('foil cards', () => {
  it('marks an element in the order’s foil: radio, badge, accessible name, banner, toolbar toggle, undo', async () => {
    const user = renderStudio('business-card-foil', 'foil-silver');
    // Nothing is foiled yet: the reminder says what to do (D7).
    expect(await screen.findByTestId('finish-missing-banner')).toHaveTextContent('Choose what to print in silver foil');
    await user.click(await screen.findByRole('button', { name: /^Riya Sharma,/ }));
    expect(within(finishGroup()).getByRole('radio', { name: 'Normal print' })).toBeChecked();
    expect(screen.getByTestId('print-finish')).toHaveTextContent('Silver foil is stamped on the card');
    // The floating toolbar offers the same choice as a toggle.
    expect(within(screen.getByTestId('selection-toolbar')).getByRole('button', { name: 'Silver foil' })).toHaveAttribute('aria-pressed', 'false');

    await user.click(within(finishGroup()).getByRole('radio', { name: 'Silver foil' }));
    expect(within(finishGroup()).getByRole('radio', { name: 'Silver foil' })).toBeChecked();
    expect(layer('Riya Sharma')).toHaveAccessibleName(/, silver foil$/);
    expect(within(layer('Riya Sharma')).getByTestId('layer-finish-badge')).toHaveTextContent('Foil');
    expect(screen.queryByTestId('finish-missing-banner')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('selection-toolbar')).getByRole('button', { name: 'Silver foil' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('print-finish-advice')).toHaveTextContent('Provisional: very fine lines');

    await user.click(screen.getByRole('button', { name: /^Undo/ }));
    expect(within(finishGroup()).getByRole('radio', { name: 'Normal print' })).toBeChecked();
    expect(await screen.findByTestId('finish-missing-banner')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Redo/ }));
    expect(within(finishGroup()).getByRole('radio', { name: 'Silver foil' })).toBeChecked();

    // The toolbar toggle removes it again.
    await user.click(within(screen.getByTestId('selection-toolbar')).getByRole('button', { name: 'Silver foil' }));
    expect(within(finishGroup()).getByRole('radio', { name: 'Normal print' })).toBeChecked();
  });

  it('offers no foil on the back (D5): it says where foil is available instead', async () => {
    const user = renderStudio('business-card-foil', 'foil-gold');
    await screen.findByRole('button', { name: /^Riya Sharma,/ });
    await user.click(within(screen.getAllByRole('radiogroup', { name: 'Side' })[0]!).getByRole('radio', { name: /^Back/ }));
    const rows = await within(layersList()).findAllByRole('button', { name: /,/ });
    await user.click(rows[0]!);
    expect(screen.getByTestId('print-finish-unavailable')).toHaveTextContent('Gold foil is available on the front only.');
    expect(within(screen.getByTestId('print-finish')).queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('selection-toolbar')).queryByRole('button', { name: 'Gold foil' })).not.toBeInTheDocument();
  });

  it('shows the Finishes view (Look / Plate / Ink) with the approximate-colour note', async () => {
    const user = renderStudio('business-card-foil', 'foil-gold');
    const view = await screen.findByTestId('finish-view');
    const group = within(view).getByRole('radiogroup', { name: 'Finishes view' });
    expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Look', 'Plate', 'Ink']);
    expect(screen.getByTestId('finish-view-note')).toHaveTextContent('Foil colour on screen is approximate.');
    await user.click(within(group).getByRole('radio', { name: 'Plate' }));
    expect(screen.getByTestId('finish-view-note')).toHaveTextContent('Black = gold foil.');
    await user.click(within(group).getByRole('radio', { name: 'Ink' }));
    expect(screen.getByTestId('finish-view-note')).toHaveTextContent('No ink under foil (provisional).');
  });
});

describe('Spot UV and spot gloss', () => {
  it('Logo only: marks elements as Spot UV, front only (U1)', async () => {
    const user = renderStudio('business-card-spot-uv', 'uv-logo');
    expect(await screen.findByTestId('finish-missing-banner')).toHaveTextContent('Choose what to print in Spot UV');
    await user.click(await screen.findByRole('button', { name: /^Riya Sharma,/ }));
    await user.click(within(finishGroup()).getByRole('radio', { name: 'Spot UV' }));
    expect(layer('Riya Sharma')).toHaveAccessibleName(/, Spot UV$/);
    expect(within(layer('Riya Sharma')).getByTestId('layer-finish-badge')).toHaveTextContent('UV');
  });

  it('full coverage and front & back: a notice, nothing to mark, no reminder', async () => {
    for (const [key, text] of [
      ['uv-front-full', 'Your whole front is coated in Spot UV: there’s nothing to mark.'],
      ['uv-both-sides', 'Both sides are fully coated in Spot UV: there’s nothing to mark.'],
    ] as const) {
      const user = renderStudio('business-card-spot-uv', key);
      expect(await screen.findByTestId('finish-flood-notice')).toHaveTextContent(text);
      expect(screen.queryByTestId('finish-missing-banner')).not.toBeInTheDocument();
      await user.click(await screen.findByRole('button', { name: /^Riya Sharma,/ }));
      expect(screen.getByTestId('print-finish-unavailable')).toHaveTextContent(text);
      expect(within(screen.getByTestId('print-finish')).queryByRole('radiogroup')).not.toBeInTheDocument();
      document.body.innerHTML = '';
    }
  });

  it('Premium Matte with spot gloss offers “Spot gloss”; soft-touch offers nothing', async () => {
    let user = renderStudio('business-card-premium-matte', 'lam-spot-gloss');
    await user.click(await screen.findByRole('button', { name: /^Riya Sharma,/ }));
    expect(within(finishGroup()).getByRole('radio', { name: 'Spot gloss' })).toBeInTheDocument();
    document.body.innerHTML = '';
    user = renderStudio('business-card-premium-matte', 'lam-soft-touch');
    await user.click(await screen.findByRole('button', { name: /^Riya Sharma,/ }));
    expect(screen.queryByTestId('print-finish')).not.toBeInTheDocument();
    expect(screen.queryByTestId('finish-view')).not.toBeInTheDocument();
  });
});

describe('products without finishes are unchanged', () => {
  it('no Print finish, badge, banner or Finishes view on BC-1/BC-2 cards, Raised Foil, Diamond or a mug', async () => {
    for (const slug of ['business-card-classic', 'business-card-extra-thick', 'business-card-raised-foil', 'business-card-diamond', 'mug-classic-photo']) {
      const user = renderStudio(slug);
      const rows = await within(await screen.findByRole('list', { name: 'Layers' })).findAllByRole('button', { name: /,/ });
      await user.click(rows[0]!);
      expect(screen.queryByTestId('print-finish'), slug).not.toBeInTheDocument();
      expect(screen.queryByTestId('finish-view'), slug).not.toBeInTheDocument();
      expect(screen.queryByTestId('finish-missing-banner'), slug).not.toBeInTheDocument();
      expect(screen.queryByTestId('layer-finish-badge'), slug).not.toBeInTheDocument();
      document.body.innerHTML = '';
    }
  });
});

describe('several elements selected', () => {
  it('shows a mixed state and applies to all of them in one undo step', async () => {
    const product = readProduct('business-card-foil');
    const profile = readProfile('business-card-foil');
    const ids = sequentialIds();
    const doc = createBlankDesign(profile, { newId: ids, variantId: variantWith(product, 'foil-rose-gold').id, catalogue: product });
    doc.surfaces[0]!.elements.push(
      createTextElement({ x: 60, y: 60, width: 500, height: 80 }, { id: 'el_name', text: 'Riya Sharma', finish: { kind: 'foil' } }),
      createShapeElement('line', { x: 60, y: 200, width: 500, height: 6 }, { id: 'el_rule', stroke: '#000000', strokeWidth: 6 }),
      createShapeElement('rect', { x: 60, y: 300, width: 200, height: 100 }, { id: 'el_box', fill: '#000000', locked: true }),
    );
    const store = createStudioStore({ document: doc, newId: ids });
    const session = { product, profile, variant: undefined, variantLabel: '', print: {} as StudioSession['print'], productHref: '/' } as StudioSession;
    render(
      <TooltipProvider>
        <StudioSessionContext.Provider value={session}>
          <StudioProvider store={store}>
            <InspectorContent />
          </StudioProvider>
        </StudioSessionContext.Provider>
      </TooltipProvider>,
    );
    const user = userEvent.setup();
    store.getState().actions.select(['el_name', 'el_rule', 'el_box']);
    expect(await screen.findByText('3 items selected')).toBeInTheDocument();
    expect(screen.getByTestId('print-finish-mixed')).toHaveTextContent('Mixed: 1 in rose gold foil, 2 normal');
    const group = finishGroup();
    expect(within(group).getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(0);
    await user.click(within(group).getByRole('radio', { name: 'Rose gold foil' }));
    const kinds = () => store.getState().document.surfaces[0]!.elements.map((e) => `${e.id}:${e.finish?.kind ?? '-'}`);
    // The locked box is left as it is (locked layers can't be edited).
    expect(kinds()).toEqual(['el_name:foil', 'el_rule:foil', 'el_box:-']);
    expect(store.getState().history.past).toHaveLength(1);
    store.getState().actions.undo();
    await waitFor(() => expect(kinds()).toEqual(['el_name:foil', 'el_rule:-', 'el_box:-']));
    expect(finishOffers(product, doc.product.configuration)[0]!.label).toBe('Rose gold foil');
  });
});
