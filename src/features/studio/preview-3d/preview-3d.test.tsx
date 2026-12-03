import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/design-system';
import type { Product } from '@/lib/catalogue/types';
import { setGraphicsLibraryForTests } from '../assets/graphics';
import { setImageLoaderForTests } from '../assets/image-cache';
import { setPreviewRendererForTests, type PreviewCanvasProps, type PreviewThumbnailProps } from '../preview/renderer';
import type { StudioProfile } from '../profile/types';
import { StudioApp } from '../shell/studio-app';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { MUG_3D_FAILED, MUG_3D_NO_WEBGL, setMug3DRendererForTests, type Mug3DPreviewProps } from './renderer-3d';
import { setWebglAvailableForTests } from './support';

/**
 * 2D | 3D in Preview (Phase 4 M7), in the full Studio. jsdom has no WebGL, so the 3D drawing is a
 * stand-in that reports what it was asked to draw (the browser tests check the real one); the 2D
 * drawings are stand-ins too, as in preview-dialog.test.tsx.
 */

vi.setConfig({ testTimeout: 20_000 });
configure({ asyncUtilTimeout: 3000 });

const stub2d = {
  Canvas: ({ surface }: PreviewCanvasProps) => <div data-testid="preview-canvas" data-side={surface.id} />,
  ProductCanvas: () => <div data-testid="product-canvas" />,
  PrintCanvas: () => <div data-testid="print-canvas" />,
  Thumbnail: ({ surface }: PreviewThumbnailProps) => <div data-testid="thumbnail-drawing" data-side={surface.id} />,
  size: { width: 1000, height: 600 },
};

const failing = { on: false };
const drawn: Mug3DPreviewProps[] = [];
function Stub3D(props: Mug3DPreviewProps) {
  if (failing.on) throw new Error('WebGL went away');
  drawn.push(props);
  return (
    <div
      data-testid="mug-3d-stub"
      data-side={props.sideId}
      data-sides={props.surfaces.map((s) => `${s.id}:${s.elements.length}`).join(' ')}
      data-body={props.materials.body}
      data-handle={props.materials.handle}
      data-reduced-motion={String(props.reducedMotion)}
    />
  );
}

const realMatchMedia = window.matchMedia;
function setWidth(width: number) {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('reduced-motion') ? false : width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  failing.on = false;
  drawn.length = 0;
  setPreviewRendererForTests(stub2d);
  setMug3DRendererForTests(Stub3D);
  setWebglAvailableForTests(true);
  setGraphicsLibraryForTests({ status: 'ready', library: { graphics: [], withheld: 0 } });
  // jsdom loads no images: the mug photo (2D on the product) resolves at once.
  setImageLoaderForTests(async () => new Image());
});
afterEach(() => {
  window.matchMedia = realMatchMedia;
  setPreviewRendererForTests(null);
  setMug3DRendererForTests(null);
  setWebglAvailableForTests(null);
  setGraphicsLibraryForTests(null);
  setImageLoaderForTests(null);
});

function renderStudio(slug: string, { sample = true, width = 1440 }: { sample?: boolean; width?: number } = {}) {
  setWidth(width);
  const product: Product = readProduct(slug);
  const profile: StudioProfile = readProfile(slug);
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
    { initialEntries: [`/products/${slug}/design`] },
  );
  render(<RouterProvider router={router} />);
  return userEvent.setup();
}

const dialog = () => screen.getByRole('dialog', { name: 'Preview' });
const dimension = () => within(dialog()).getByRole('radiogroup', { name: '2D or 3D preview' });
const choose = (name: '2D' | '3D') => within(dimension()).getByRole('radio', { name });

async function openPreview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Preview' }));
  await screen.findByRole('dialog', { name: 'Preview' });
}

describe('2D | 3D', () => {
  it('is offered for a supported mug, starts on 2D and loads nothing 3D until chosen', async () => {
    const user = renderStudio('mug-classic-photo');
    await openPreview(user);
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
    expect(choose('3D')).toHaveAttribute('aria-checked', 'false');
    expect(within(dialog()).queryByTestId('mug-3d-stub')).not.toBeInTheDocument();
    expect(drawn).toHaveLength(0);
    expect(within(dialog()).getByTestId('preview-area')).not.toHaveAttribute('data-view', '3d');
  });

  it('is not offered for other products or for mugs the model does not stand for', async () => {
    for (const slug of ['business-card-classic', 'mug-large-latte-15oz']) {
      const user = renderStudio(slug);
      await openPreview(user);
      expect(within(dialog()).queryByRole('radiogroup', { name: '2D or 3D preview' }), slug).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      document.body.innerHTML = '';
    }
  });

  it('draws both sides on the mug, faces the side chosen, and goes back to the same 2D preview', async () => {
    const user = renderStudio('mug-classic-photo');
    await openPreview(user);
    const before = within(dialog()).getByTestId('preview-area').getAttribute('aria-label');
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('mug-3d-stub');
    expect(choose('3D')).toHaveAttribute('aria-checked', 'true');
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', '3d');
    expect(stub).toHaveAttribute('data-side', 'front');
    expect(stub.dataset.sides).toMatch(/^front:\d+ back:\d+$/);
    expect(dialog()).toHaveAccessibleDescription(/in 3D\. Reference V1 — supplier dimensions\/template pending\./);
    expect(within(dialog()).getByText(/· 3D preview on a reference 11oz mug · Reference V1 — supplier dimensions\/template pending\./)).toBeInTheDocument();
    // 2D zoom has no meaning in 3D: the 3D view has its own controls.
    expect(within(dialog()).queryByRole('group', { name: 'Preview zoom' })).not.toBeInTheDocument();

    const sides = within(dialog()).getByRole('radiogroup', { name: 'Side to preview' });
    await user.click(within(sides).getByRole('radio', { name: /^Back/ }));
    expect(within(dialog()).getByTestId('mug-3d-stub')).toHaveAttribute('data-side', 'back');

    await user.click(choose('2D'));
    expect(within(dialog()).queryByTestId('mug-3d-stub')).not.toBeInTheDocument();
    // The side chosen in 3D is kept; 2D is the mug photo again (Phase 4: the Classic Photo Mug's 2D view).
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
    expect(within(dialog()).getByTestId('preview-area').getAttribute('aria-label')).toMatch(/^Back side on the product: /);
    await user.click(within(sides).getByRole('radio', { name: /^Front/ }));
    expect(within(dialog()).getByTestId('preview-area').getAttribute('aria-label')).toBe(before);
  });

  it('passes the design’s product colours to the model', async () => {
    const user = renderStudio('gift-mug-custom-black');
    await openPreview(user);
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('mug-3d-stub');
    expect(stub).toHaveAttribute('data-body', '#171717');
    expect(stub).toHaveAttribute('data-handle', '#171717');
  });

  it('never changes the design: no undo step, nothing to save', async () => {
    const user = renderStudio('mug-classic-photo');
    const undo = screen.getByRole('button', { name: /^Undo/ });
    const undoable = undo.getAttribute('aria-disabled') ?? String((undo as HTMLButtonElement).disabled);
    await openPreview(user);
    await user.click(choose('3D'));
    await within(dialog()).findByTestId('mug-3d-stub');
    await user.click(choose('2D'));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /^Undo/ }).getAttribute('aria-disabled') ?? String((screen.getByRole('button', { name: /^Undo/ }) as HTMLButtonElement).disabled)).toBe(undoable);
  });
});

describe('fallback', () => {
  it('without WebGL stays on 2D and says why, without blocking anything', async () => {
    setWebglAvailableForTests(false);
    const user = renderStudio('mug-classic-photo');
    await openPreview(user);
    await user.click(choose('3D'));
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
    expect(within(dialog()).queryByTestId('mug-3d-stub')).not.toBeInTheDocument();
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
    expect(within(dialog()).getByRole('status')).toHaveTextContent(MUG_3D_NO_WEBGL);
  });

  it('when the 3D drawing fails, goes back to 2D with a message; the preview keeps working', async () => {
    failing.on = true;
    const user = renderStudio('mug-classic-photo');
    await openPreview(user);
    await user.click(choose('3D'));
    await waitFor(() => expect(choose('2D')).toHaveAttribute('aria-checked', 'true'));
    expect(within(dialog()).getByTestId('preview-3d-notice')).toHaveTextContent(MUG_3D_FAILED);
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
    // Trying again works once the problem is gone.
    failing.on = false;
    await user.click(choose('3D'));
    expect(await within(dialog()).findByTestId('mug-3d-stub')).toBeInTheDocument();
    expect(within(dialog()).queryByTestId('preview-3d-notice')).not.toBeInTheDocument();
  });

  it('opens on 2D again next time', async () => {
    const user = renderStudio('mug-classic-photo');
    await openPreview(user);
    await user.click(choose('3D'));
    await within(dialog()).findByTestId('mug-3d-stub');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await openPreview(user);
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
  });
});
