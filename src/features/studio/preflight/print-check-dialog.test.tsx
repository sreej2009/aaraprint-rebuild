import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/design-system';
import { setGraphicsLibraryForTests } from '../assets/graphics';
import { StudioApp } from '../shell/studio-app';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';

/** Print check (M15) in the full Studio. */

vi.setConfig({ testTimeout: 20_000 });
configure({ asyncUtilTimeout: 3000 });

const product = readProduct('business-card-classic');
const profile = readProfile('business-card-classic');
const realMatchMedia = window.matchMedia;

function setWidth(width: number) {
  window.matchMedia = ((query: string) => ({
    matches: width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  setGraphicsLibraryForTests({ status: 'ready', library: { graphics: [], withheld: 0 } });
});
afterEach(() => {
  window.matchMedia = realMatchMedia;
  setGraphicsLibraryForTests(null);
});

function renderStudio({ sample = true, width = 1440 } = {}) {
  setWidth(width);
  const router = createMemoryRouter(
    [
      {
        path: '/products/:slug/design',
        element: (
          <TooltipProvider>
            <StudioApp product={product} profile={profile} variantId={null} initialSurface={null} initialTool={null} sample={sample} />
          </TooltipProvider>
        ),
      },
    ],
    { initialEntries: ['/products/business-card-classic/design'] },
  );
  render(<RouterProvider router={router} />);
  return userEvent.setup();
}

const button = () => screen.getByTestId('print-check-button');
const dialog = () => screen.getByRole('dialog', { name: 'Print check' });

async function openChecks(user: ReturnType<typeof userEvent.setup>) {
  await user.click(button());
  return screen.findByRole('dialog', { name: 'Print check' });
}

describe('the button', () => {
  it('shows how many things to check, once editing settles', async () => {
    renderStudio({ sample: false });
    expect(button()).toHaveAccessibleName('Print check design is empty');
    renderStudio(); // the sample: a band past the trim, and a logo that was never uploaded
    await waitFor(() => expect(screen.getAllByTestId('print-check-button')[1]).toHaveAccessibleName('Print check 2 warnings'));
  });
});

describe('print check', () => {
  it('lists each side’s warnings and what’s fine; Escape closes and focus returns', async () => {
    const user = renderStudio();
    await openChecks(user);
    expect(within(dialog()).getByTestId('print-check-summary')).toHaveTextContent('2 things to check before you print.');
    const front = within(dialog()).getByRole('region', { name: 'Front · 2 warnings' });
    expect(
      within(front)
        .getAllByRole('listitem')
        .map((li) => li.querySelector('p')?.textContent ?? li.textContent),
    ).toEqual(['Warning: Past the trim edge', 'Warning: Image unavailable', 'All fonts are available']);
    const back = within(dialog()).getByRole('region', { name: 'Back · no warnings' });
    expect(within(back).getByRole('list', { name: 'Back: fine' })).toHaveTextContent('Nothing is past the trim edgeEverything is inside the safe zoneAll fonts are available');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(button()).toHaveFocus();
  });

  it('Show selects the layer on its side for the customer to fix — nothing is changed for them', async () => {
    const user = renderStudio();
    await openChecks(user);
    await user.click(within(dialog()).getByRole('button', { name: 'Show logo.png' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('list', { name: 'Layers' }).querySelector('[aria-pressed="true"]')).toHaveAccessibleName(/^logo\.png, image/);
    expect(document.getElementById('studio-canvas')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled(); // no edit was made
  });

  it('editing shortcuts don’t reach the design while the dialog is open (M16)', async () => {
    const user = renderStudio();
    await user.click(screen.getByRole('button', { name: /^Star, star/ }));
    await user.click(within(screen.getByTestId('selected-properties')).getByRole('button', { name: 'Delete' }));
    await openChecks(user);
    await user.keyboard('{Control>}z{/Control}');
    await user.keyboard('{Control>}d{/Control}');
    await user.keyboard('{Delete}');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('list', { name: 'Layers' })).not.toHaveTextContent('Star');
    // Once it's closed, Ctrl Z works again.
    await user.keyboard('{Control>}z{/Control}');
    expect(screen.getByRole('list', { name: 'Layers' })).toHaveTextContent('Star');
  });

  it('an empty design says so, and what to do next', async () => {
    const user = renderStudio({ sample: false });
    await openChecks(user);
    expect(within(dialog()).getByTestId('print-check-summary')).toHaveTextContent('Your design is empty.');
    expect(dialog()).toHaveTextContent('Add text, shapes, images or a template, then check again.');
  });
});

describe('no proof to download (owner’s decision, 19 Dec 2026)', () => {
  it('checks the current design, unsaved changes included, and offers no file', async () => {
    const user = renderStudio();
    // An unsaved edit: the star goes.
    await user.click(screen.getByRole('button', { name: /^Star, star/ }));
    await user.click(within(screen.getByTestId('selected-properties')).getByRole('button', { name: 'Delete' }));
    await openChecks(user);
    const front = within(within(dialog()).getByTestId('print-details')).getByRole('list', { name: 'Front artwork' });
    expect(front.querySelector('[data-element="el_name"]')).toBeInTheDocument();
    expect(front.querySelector('[data-element="el_star"]')).not.toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: /proof|download/i })).not.toBeInTheDocument();
    expect(dialog()).not.toHaveTextContent(/proof/i);
    // Checking is no edit: the deletion is still the step to undo.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('list', { name: 'Layers' })).toHaveTextContent('Star');
  });

  it('a side without artwork says so', async () => {
    const user = renderStudio({ sample: false });
    await user.click(screen.getByRole('button', { name: 'Add text' }));
    await user.click(screen.getByRole('button', { name: 'Add heading' }));
    await user.keyboard('{Control>}{Enter}{/Control}');
    await openChecks(user);
    expect(within(dialog()).getByRole('region', { name: 'Back · no artwork' })).toHaveTextContent('No artwork on this side');
    expect(within(dialog()).queryByRole('list', { name: 'Back artwork' })).not.toBeInTheDocument();
  });
});

describe('phones', () => {
  it('the button is an icon with the same name; the dialog works as a bottom sheet', async () => {
    const user = renderStudio({ width: 390 });
    await waitFor(() => expect(button()).toHaveAccessibleName('Print check 2 warnings'));
    await openChecks(user);
    expect(within(dialog()).getByTestId('print-check-summary')).toHaveTextContent('2 things to check before you print.');
  });
});

describe('status and details (Phase 4 M6)', () => {
  it('says the sample Needs attention (its logo is missing, so approval is blocked), with print facts and each element’s placement and resolution', async () => {
    const user = renderStudio();
    await openChecks(user);
    const status = within(dialog()).getByTestId('print-check-status');
    expect(status).toHaveAttribute('data-status', 'blocked');
    expect(status).toHaveTextContent('Needs attention');
    expect(within(status).getByRole('list', { name: 'Print check by side' })).toHaveTextContent('Front: Needs attention A file is missingBack: Ready No warnings');
    const details = within(dialog()).getByTestId('print-details');
    expect(details.textContent!.replaceAll(String.fromCharCode(0xa0), ' ')).toContain('Print size (trim)88.9 × 50.8 mmWith bleed91.9 × 53.8 mmBleed1.5 mm each side');
    const front = within(details).getByRole('list', { name: 'Front artwork' });
    expect(front.querySelector('[data-element="el_logo"]')).toHaveTextContent('Not available: the file is missing');
    expect(front.querySelector('[data-element="el_star"]')).toHaveAttribute('data-resolution', 'vector');
    expect(front.querySelector('[data-element="el_band"]')).toHaveTextContent('Past the trim, in the bleed');
    expect(front.querySelector('[data-element="el_name"]')).toHaveTextContent('Vector text: sharp at any size');
  });
});
