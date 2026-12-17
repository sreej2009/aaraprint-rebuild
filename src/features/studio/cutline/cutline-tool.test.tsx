import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RgbaImage } from '@/features/cutline';
import { TooltipProvider } from '@/design-system';
import { resetAssetUrlsForTests } from '../assets/asset-library';
import { setImageLoaderForTests } from '../assets/image-cache';
import type { DecodedImage } from '../assets/uploads';
import { createMemoryRepository, type MemoryRepository } from '../persistence/repository';
import type { StudioProfile } from '../profile/types';
import type { DesignDocument } from '../schema/types';
import { StudioApp } from '../shell/studio-app';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { setPixelReaderForTests } from './runtime';

/**
 * The Cutline tool (M3) in the full Studio, on a product marked as cut to its artwork: upload,
 * detect, check, confirm, edit (which clears the confirmation), and the cutline saved with the
 * design. jsdom has no image decoder or canvas pixels, so both are injected: the "artwork" is a
 * disc on a transparent background at whatever size the Studio asks for.
 */

vi.setConfig({ testTimeout: 60_000 });
configure({ asyncUtilTimeout: 15_000 });

const product = readProduct('business-card-classic');
const cardProfile = readProfile('business-card-classic');
const cutProfile: StudioProfile = { ...cardProfile, cutline: { sideId: 'front', offsetMm: 2, safeMarginMm: 1 } };
const realMatchMedia = window.matchMedia;

const PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
const decode = async (): Promise<DecodedImage> => ({ width: 600, height: 400, thumbnail: null });

function disc(width: number, height: number): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  const r = Math.min(width, height) * 0.3;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((x - width / 2) ** 2 + (y - height / 2) ** 2 <= r * r) data.set([200, 40, 90, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

let reads = 0;

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: 1440 >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  let n = 0;
  resetAssetUrlsForTests({ create: () => `blob:test/${(n += 1)}`, revoke: () => {} });
  setImageLoaderForTests(async (url) => ({ naturalWidth: 600, naturalHeight: 400, src: url }) as HTMLImageElement);
  reads = 0;
  setPixelReaderForTests((_image, width, height) => {
    reads += 1;
    return disc(width, height);
  });
});

afterEach(() => {
  window.matchMedia = realMatchMedia;
  setImageLoaderForTests(null);
  setPixelReaderForTests(null);
  resetAssetUrlsForTests();
});

function renderStudio(profile: StudioProfile = cutProfile, repository = createMemoryRepository() as MemoryRepository) {
  const router = createMemoryRouter(
    [
      {
        path: '/products/:slug/design',
        element: (
          <TooltipProvider>
            <StudioApp product={product} profile={profile} variantId={null} initialSurface={null} initialTool={null} repository={repository} decodeImage={decode} />
          </TooltipProvider>
        ),
      },
    ],
    { initialEntries: ['/products/business-card-classic/design'] },
  );
  render(<RouterProvider router={router} />);
  return { user: userEvent.setup(), repository };
}

const rail = async () => within(await screen.findByRole('navigation', { name: 'Design tools' }));

async function openCutline(user: ReturnType<typeof userEvent.setup>) {
  await user.click((await rail()).getByRole('button', { name: /^Cutline/ }));
  return screen.getByRole('complementary', { name: 'Cutline' });
}

async function uploadAndDetect(user: ReturnType<typeof userEvent.setup>) {
  const panel = await openCutline(user);
  expect(within(panel).getByText('No cutline yet')).toBeInTheDocument();
  await user.upload(within(panel).getByTestId('cutline-upload-input'), new File([PNG_BYTES], 'standee-art.png', { type: 'image/png' }));
  const detect = await within(panel).findByRole('button', { name: 'Detect cutline' });
  await waitFor(() => expect(detect).toBeEnabled());
  await user.click(detect);
  await within(panel).findByText('Not confirmed');
  return panel;
}

describe('Cutline tool', () => {
  it('is only on products cut to their artwork', async () => {
    renderStudio(cardProfile);
    const tools = await rail();
    expect(tools.getByRole('button', { name: /^Uploads/ })).toBeInTheDocument();
    expect(tools.queryByRole('button', { name: /^Cutline/ })).not.toBeInTheDocument();
  });

  it('uploads artwork, detects the cutline, shows offset, safe margin and checks, and confirms only after the check', async () => {
    const { user, repository } = renderStudio();
    const panel = await uploadAndDetect(user);
    expect(within(panel).getByText('Cut around')).toBeInTheDocument();

    const measures = await within(panel).findByTestId('cutline-measures');
    expect(measures).toHaveTextContent('Cut offset2 mm outside the artwork');
    expect(measures).toHaveTextContent('Safe margin1 mm inside the cut');
    await waitFor(() => expect(measures).toHaveTextContent(/Closest artwork to the cut\d+\.\d mm/));
    // The cutter limits are pending the supplier (D4): said, never passed.
    expect(within(panel).getByTestId('cutline-limits-pending')).toHaveTextContent('Not checked yet: the narrowest part and the tightest inside corner');
    expect(within(panel).getByTestId('cutline-limits-pending')).toHaveTextContent('hasn’t confirmed those limits');
    expect(within(panel).queryByText(/passed/i)).not.toBeInTheDocument();

    const confirm = within(panel).getByRole('button', { name: 'Confirm cutline' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);
    expect(await within(panel).findByText('Confirmed')).toBeInTheDocument();
    expect(within(panel).getByText(/Any change to it needs a new confirmation/)).toBeInTheDocument();

    // Saved with the design, beside the artwork: the image element is unchanged.
    const stored = () => [...repository.designs.values()][0]?.document as DesignDocument | undefined;
    await waitFor(() => expect(stored()?.surfaces[0]?.cutline?.cutline.confirmedRevision).toBe(1));
    const front = stored()!.surfaces[0]!;
    expect(stored()!.schemaVersion).toBe(6);
    expect(front.elements).toHaveLength(1);
    expect(front.cutline!.elementId).toBe(front.elements[0]!.id);
    expect(Object.keys(front.elements[0]!)).not.toContain('cutline');
    expect(reads).toBeGreaterThan(0);
  });

  it('the editor shows separate layers and every edit clears the confirmation; undo, reset and the keyboard work', async () => {
    const { user } = renderStudio();
    const panel = await uploadAndDetect(user);
    const confirm = within(panel).getByRole('button', { name: 'Confirm cutline' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);
    await within(panel).findByText('Confirmed');

    await user.click(within(panel).getByRole('button', { name: 'Edit cutline' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit cutline' });
    const editor = within(dialog).getByTestId('cutline-editor');
    // Print artwork and cutline are separate layers, each can be hidden.
    const canvas = within(editor).getByTestId('cutline-canvas');
    expect(canvas.querySelector('[data-layer="artwork"] image')).toHaveAttribute('href', expect.stringMatching(/^blob:test\//));
    expect(canvas.querySelector('[data-layer="cutline"]')).not.toBeNull();
    expect(canvas.querySelector('[data-layer="safe-margin"]')).not.toBeNull();
    await user.click(within(editor).getByRole('switch', { name: 'Print artwork' }));
    expect(canvas.querySelector('[data-layer="artwork"]')).toHaveAttribute('visibility', 'hidden');
    await user.click(within(editor).getByRole('switch', { name: 'Cutline' }));
    expect(canvas.querySelector('[data-layer="cutline"]')).toBeNull();
    await user.click(within(editor).getByRole('switch', { name: 'Cutline' }));
    await user.click(within(editor).getByRole('switch', { name: 'Print artwork' }));

    const count = () => Number(/^(\d+) points/.exec(within(editor).getByTestId('cutline-point-count').textContent ?? '')?.[1]);
    const detectedCount = count();
    expect(detectedCount).toBeGreaterThanOrEqual(3);

    // Smooth: an edit, so the confirmation is gone.
    await user.click(within(editor).getByRole('button', { name: 'Smooth' }));
    expect(count()).toBe(detectedCount * 2);
    expect(within(editor).getByText('Not confirmed')).toBeInTheDocument();
    expect(within(panel).getByText('Not confirmed')).toBeInTheDocument();

    // Undo brings back the confirmed revision; redo the smoothed one.
    await user.click(within(editor).getByRole('button', { name: 'Undo' }));
    expect(within(editor).getByText('Confirmed')).toBeInTheDocument();
    expect(count()).toBe(detectedCount);
    await user.click(within(editor).getByRole('button', { name: 'Redo' }));
    expect(count()).toBe(detectedCount * 2);

    // Choose a point, add one after it, remove it again.
    await user.click(within(editor).getByRole('button', { name: 'Next point' }));
    expect(within(editor).getByTestId('cutline-point-count')).toHaveTextContent('point 1 selected');
    await user.click(within(editor).getByRole('button', { name: 'Add a point after the selected one' }));
    expect(count()).toBe(detectedCount * 2 + 1);
    await user.click(within(editor).getByRole('button', { name: 'Remove the selected point' }));
    expect(count()).toBe(detectedCount * 2);

    // Keyboard: ] chooses, arrows move (one undo step per point), Delete removes.
    canvas.focus();
    await user.keyboard(']');
    await user.keyboard('{ArrowRight}');
    expect(within(editor).getByTestId('cutline-editor-notice')).toHaveTextContent('Move cutline point.');
    await user.keyboard('{Delete}');
    expect(count()).toBe(detectedCount * 2 - 1);

    // Simplify replaces the points; Reset goes back to what detection suggested.
    await user.click(within(editor).getByRole('button', { name: 'Simplify' }));
    await user.click(within(editor).getByRole('button', { name: 'Reset to detected' }));
    expect(count()).toBe(detectedCount);
    expect(within(editor).getByText('Not confirmed')).toBeInTheDocument();

    // Confirming again from the editor, once the check has run.
    const again = within(dialog).getByRole('button', { name: 'Confirm cutline' });
    await waitFor(() => expect(again).toBeEnabled());
    await user.click(again);
    await waitFor(() => expect(within(editor).getByText('Confirmed')).toBeInTheDocument());
  });

  it('asks before replacing an edited cutline, and can remove the cutline without touching the artwork', async () => {
    const { user } = renderStudio();
    const panel = await uploadAndDetect(user);
    await user.click(within(panel).getByRole('button', { name: 'Edit cutline' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit cutline' });
    await user.click(within(dialog).getByRole('button', { name: 'Smooth' }));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));

    // A new offset, then Detect again: the edited cutline is only replaced after asking.
    const offset = within(panel).getByRole('textbox', { name: /^Cut offset/ });
    await user.clear(offset);
    await user.type(offset, '3{Enter}');
    await user.click(within(panel).getByRole('button', { name: 'Detect again' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Replace your edited cutline?' });
    await user.click(within(ask).getByRole('button', { name: 'Detect again' }));
    await waitFor(() => expect(within(panel).getByTestId('cutline-measures')).toHaveTextContent('Cut offset3 mm outside the artwork'));

    await user.click(within(panel).getByRole('button', { name: 'Remove cutline' }));
    const remove = await screen.findByRole('alertdialog', { name: 'Remove the cutline?' });
    await user.click(within(remove).getByRole('button', { name: 'Remove cutline' }));
    expect(await within(panel).findByText('No cutline yet')).toBeInTheDocument();
    // The artwork is still on the side, ready for a new detection.
    expect(within(panel).getByRole('button', { name: 'Detect cutline' })).toBeInTheDocument();
  });
});
