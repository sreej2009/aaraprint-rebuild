import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/design-system';
import type { Product } from '@/lib/catalogue/types';
import { setGraphicsLibraryForTests } from '../assets/graphics';
import { setImageLoaderForTests } from '../assets/image-cache';
import { setPreviewRendererForTests, type PreviewCanvasProps, type PreviewThumbnailProps } from '../preview/renderer';
import type { StudioProfile } from '../profile/types';
import { StudioApp } from '../shell/studio-app';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { CARD_PAINTED_EDGE } from './card-model';
import { bottleNotModelledMessage } from './product-3d';
import {
  CARD_3D_FINISH_FAILED,
  Card3DFinishError,
  MUG_3D_FAILED,
  MUG_3D_NO_WEBGL,
  setBottle3DRendererForTests,
  setCard3DRendererForTests,
  setFlat3DRendererForTests,
  setMug3DRendererForTests,
  setUmbrella3DRendererForTests,
  type Bottle3DPreviewProps,
  type Card3DPreviewProps,
  type Flat3DPreviewProps,
  type Mug3DPreviewProps,
  type Umbrella3DPreviewProps,
} from './renderer-3d';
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

const drawnBottles: Bottle3DPreviewProps[] = [];
function StubBottle(props: Bottle3DPreviewProps) {
  if (failing.on) throw new Error('WebGL went away');
  drawnBottles.push(props);
  return (
    <div
      data-testid="bottle-3d-stub"
      data-side={props.sideId}
      data-sides={props.surfaces.map((s) => `${s.id}:${s.elements.length}`).join(' ')}
      data-body={props.materials.body}
      data-cap={props.materials.cap}
      data-selections={props.materials.selections.map((s) => s.label).join(' ')}
      data-model={props.materials.modelId ?? ''}
    />
  );
}

const drawnUmbrellas: Umbrella3DPreviewProps[] = [];
function StubUmbrella(props: Umbrella3DPreviewProps) {
  if (failing.on) throw new Error('WebGL went away');
  drawnUmbrellas.push(props);
  return (
    <div
      data-testid="umbrella-3d-stub"
      data-side={props.sideId}
      data-sides={props.surfaces.map((s) => `${s.id}:${s.elements.length}`).join(' ')}
      data-canopy={props.materials.canopy ?? 'model'}
      data-colour={props.materials.colourLabel ?? ''}
      data-model={props.materials.modelId}
    />
  );
}

const drawnCards: Card3DPreviewProps[] = [];
/** BC-4, F7: the card's finish mask can't be drawn. */
const finishFailing = { on: false };
function StubCard(props: Card3DPreviewProps) {
  if (failing.on) throw new Error('WebGL went away');
  drawnCards.push(props);
  const { onError } = props;
  useEffect(() => {
    if (!finishFailing.on) return;
    onError(new Card3DFinishError('The front finish mask could not be drawn'));
    // Leaving 3D releases the WebGL context, which reports a lost context afterwards.
    return () => onError(new Error('WebGL context lost'));
  }, [onError]);
  return (
    <div
      data-testid="card-3d-stub"
      data-side={props.sideId}
      data-sides={props.surfaces.map((s) => `${s.id}:${s.elements.length}`).join(' ')}
      data-finish={props.materials.finish}
      data-stock={props.materials.stock}
      data-corner-radius={props.materials.cornerRadiusMm ?? 'profile'}
      data-thickness={props.materials.thicknessMm}
      data-plies={props.materials.plies}
      data-core={props.materials.core ?? 'none'}
      data-print-finishes={props.materials.finishes.map((o) => o.key).join(' ') || 'none'}
    />
  );
}

const drawnFlats: Flat3DPreviewProps[] = [];
/** Phase 1 flat products: reports what it was asked to draw, including each side's print area. */
function StubFlat(props: Flat3DPreviewProps) {
  if (failing.on) throw new Error('WebGL went away');
  drawnFlats.push(props);
  const front = props.surfaces.find((s) => s.id === 'front')!;
  return (
    <div
      data-testid="flat-3d-stub"
      data-side={props.sideId}
      data-sides={props.surfaces.map((s) => `${s.id}:${s.elements.length}`).join(' ')}
      data-presentation={props.materials.presentation}
      data-material={[props.materials.paper, props.materials.face, props.materials.finish].filter(Boolean).join(' ')}
      data-thickness={props.materials.thicknessMm}
      data-print={`${front.print.widthPx}x${front.print.heightPx}@${front.print.dpi}`}
      data-trim={front.print.trim.shape}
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
  finishFailing.on = false;
  drawn.length = 0;
  drawnBottles.length = 0;
  drawnUmbrellas.length = 0;
  drawnCards.length = 0;
  drawnFlats.length = 0;
  setPreviewRendererForTests(stub2d);
  setMug3DRendererForTests(Stub3D);
  setBottle3DRendererForTests(StubBottle);
  setUmbrella3DRendererForTests(StubUmbrella);
  setCard3DRendererForTests(StubCard);
  setFlat3DRendererForTests(StubFlat);
  setWebglAvailableForTests(true);
  setGraphicsLibraryForTests({ status: 'ready', library: { graphics: [], withheld: 0 } });
  // jsdom loads no images: the mug photo (2D on the product) resolves at once.
  setImageLoaderForTests(async () => new Image());
});
afterEach(() => {
  window.matchMedia = realMatchMedia;
  setPreviewRendererForTests(null);
  setMug3DRendererForTests(null);
  setBottle3DRendererForTests(null);
  setUmbrella3DRendererForTests(null);
  setCard3DRendererForTests(null);
  setFlat3DRendererForTests(null);
  setWebglAvailableForTests(null);
  setGraphicsLibraryForTests(null);
  setImageLoaderForTests(null);
});

function renderStudio(slug: string, { sample = true, width = 1440, variantId = null }: { sample?: boolean; width?: number; variantId?: string | null } = {}) {
  setWidth(width);
  const product: Product = readProduct(slug);
  const profile: StudioProfile = readProfile(slug);
  const router = createMemoryRouter(
    [
      {
        path: '/products/:slug/design',
        element: (
          <TooltipProvider>
            <StudioApp product={product} profile={profile} variantId={variantId} initialSurface={null} initialTool={null} sample={sample} />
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
    for (const slug of ['business-card-kraft', 'flyer-a5-standard', 'mug-large-latte-15oz']) {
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

describe('the aluminium bottle (Drinkware V1)', () => {
  const SLUG = 'drinkware-bottle-aluminium';
  const bottleProduct = readProduct(SLUG);
  const variant = (lid: string, capacity: string) =>
    bottleProduct.variants.find((v) =>
      bottleProduct.optionGroups.every((g) => {
        const wanted = g.name === 'Lid Type' ? lid : capacity;
        return g.values.some((value) => value.label === wanted && v.optionValueIds.includes(value.id));
      }),
    )!;

  it('offers 2D | 3D, starts on 2D and draws nothing 3D until chosen', async () => {
    const user = renderStudio(SLUG);
    await openPreview(user);
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
    expect(within(dialog()).queryByTestId('bottle-3d-stub')).not.toBeInTheDocument();
    expect(drawnBottles).toHaveLength(0);
    expect(drawn).toHaveLength(0);
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  });

  it('draws both sides on the bottle, faces the side chosen, says it is a reference, and goes back to the same 2D preview', async () => {
    const user = renderStudio(SLUG);
    await openPreview(user);
    const before = within(dialog()).getByTestId('preview-area').getAttribute('aria-label');
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('bottle-3d-stub');
    // The bottle's own drawing, never the mug's.
    expect(within(dialog()).queryByTestId('mug-3d-stub')).not.toBeInTheDocument();
    expect(drawn).toHaveLength(0);
    expect(stub).toHaveAttribute('data-side', 'front');
    expect(stub.dataset.sides).toMatch(/^front:\d+ back:\d+$/);
    expect(stub).toHaveAttribute('data-selections', '500ml Screw Cap');
    expect(stub).toHaveAttribute('data-model', 'aluminium-bottle-500ml');
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', '3d');
    expect(within(dialog()).getByTestId('preview-area').getAttribute('aria-label')).toMatch(/^Front side on the 3D bottle: /);
    expect(dialog()).toHaveAccessibleDescription(/could look on a bottle, in 3D\. Reference V1 — supplier dimensions\/template pending\./);
    expect(within(dialog()).getByText(/· 3D preview on a reference 500 ml aluminium bottle · Reference V1 — supplier dimensions\/template pending\. Colours and print area approximate\./)).toBeInTheDocument();

    const sides = within(dialog()).getByRole('radiogroup', { name: 'Side to preview' });
    await user.click(within(sides).getByRole('radio', { name: /^Back/ }));
    expect(within(dialog()).getByTestId('bottle-3d-stub')).toHaveAttribute('data-side', 'back');

    await user.click(choose('2D'));
    expect(within(dialog()).queryByTestId('bottle-3d-stub')).not.toBeInTheDocument();
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
    await user.click(within(sides).getByRole('radio', { name: /^Front/ }));
    expect(within(dialog()).getByTestId('preview-area').getAttribute('aria-label')).toBe(before);
  });

  it('shows the body and cap colours chosen in Product options (Studio part colours)', async () => {
    const user = renderStudio(SLUG);
    // Drinkware opens on Product options (registry); otherwise open it from the rail.
    await screen.findByRole('region', { name: /^Design canvas: / });
    if (!screen.queryByTestId('studio-product-facts')) await user.click(within(screen.getByRole('navigation', { name: 'Design tools' })).getByRole('button', { name: 'Product options' }));
    const body = await screen.findByRole('textbox', { name: 'Bottle body colour, hex code' });
    await user.clear(body);
    await user.type(body, '#1E3A8A{Enter}');
    const cap = screen.getByRole('textbox', { name: 'Cap / lid colour, hex code' });
    await user.clear(cap);
    await user.type(cap, '#DC2626{Enter}');
    await openPreview(user);
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('bottle-3d-stub');
    expect(stub).toHaveAttribute('data-body', '#1e3a8a');
    expect(stub).toHaveAttribute('data-cap', '#dc2626');
  });

  it('draws the 1 L bottle for 1 L: its own model, its own footer, the same sides and colours', async () => {
    const user = renderStudio(SLUG, { variantId: variant('Screw Cap', '1L').id });
    await screen.findByRole('region', { name: /^Design canvas: / });
    if (!screen.queryByTestId('studio-product-facts')) await user.click(within(screen.getByRole('navigation', { name: 'Design tools' })).getByRole('button', { name: 'Product options' }));
    const body = await screen.findByRole('textbox', { name: 'Bottle body colour, hex code' });
    await user.clear(body);
    await user.type(body, '#14532D{Enter}');
    await openPreview(user);
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('bottle-3d-stub');
    expect(stub).toHaveAttribute('data-model', 'aluminium-bottle-1l');
    expect(stub).toHaveAttribute('data-selections', '1L Screw Cap');
    expect(stub).toHaveAttribute('data-body', '#14532d');
    expect(stub.dataset.sides).toMatch(/^front:\d+ back:\d+$/);
    expect(within(dialog()).getByText(/· 3D preview on a reference 1 L aluminium bottle · Reference V1 — supplier dimensions\/template pending\. Colours and print area approximate\./)).toBeInTheDocument();
    // Only the 1 L model was ever asked for.
    expect(drawnBottles.map((p) => p.materials.modelId)).toEqual(drawnBottles.map(() => 'aluminium-bottle-1l'));
  });

  it('stays on 2D, and says why, for a lid or capacity no reference model is', async () => {
    for (const [lid, capacity] of [
      ['Flip Cap', '500ml'],
      ['Sipper Cap', '1L'],
      ['Screw Cap', '750ml'],
    ] as const) {
      const user = renderStudio(SLUG, { variantId: variant(lid, capacity).id });
      await openPreview(user);
      await user.click(choose('3D'));
      expect(choose('2D'), `${lid} ${capacity}`).toHaveAttribute('aria-checked', 'true');
      expect(within(dialog()).queryByTestId('bottle-3d-stub')).not.toBeInTheDocument();
      expect(within(dialog()).getByRole('status')).toHaveTextContent(
        bottleNotModelledMessage([
          ['500ml', 'Screw Cap'],
          ['1L', 'Screw Cap'],
        ]),
      );
      expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      document.body.innerHTML = '';
    }
    expect(drawnBottles).toHaveLength(0);
  });

  it('is not offered for other drinkware', async () => {
    const user = renderStudio('drinkware-bottle-gym');
    await openPreview(user);
    expect(within(dialog()).queryByRole('radiogroup', { name: '2D or 3D preview' })).not.toBeInTheDocument();
  });

  it('falls back to 2D when the drawing fails, and without WebGL', async () => {
    failing.on = true;
    const user = renderStudio(SLUG);
    await openPreview(user);
    await user.click(choose('3D'));
    await waitFor(() => expect(choose('2D')).toHaveAttribute('aria-checked', 'true'));
    expect(within(dialog()).getByTestId('preview-3d-notice')).toHaveTextContent(MUG_3D_FAILED);
    failing.on = false;
    setWebglAvailableForTests(false);
    await user.click(choose('3D'));
    expect(within(dialog()).getByRole('status')).toHaveTextContent(MUG_3D_NO_WEBGL);
    expect(within(dialog()).queryByTestId('bottle-3d-stub')).not.toBeInTheDocument();
  });
});

describe('the single-fold umbrella (Umbrella Reference V1)', () => {
  const SLUG = 'umbrella-single-fold';
  const umbrellaProduct = readProduct(SLUG);
  const variantIn = (colour: string) => {
    const value = umbrellaProduct.optionGroups.find((g) => g.name === 'Canopy Colour')!.values.find((v) => v.label === colour)!;
    const quantity = umbrellaProduct.optionGroups.find((g) => g.name === 'Quantity')!.values[0]!;
    return umbrellaProduct.variants.find((v) => v.optionValueIds.includes(value.id) && v.optionValueIds.includes(quantity.id))!;
  };

  it('offers 2D | 3D, starts on 2D and draws nothing 3D until chosen', async () => {
    const user = renderStudio(SLUG);
    await openPreview(user);
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
    expect(within(dialog()).queryByTestId('umbrella-3d-stub')).not.toBeInTheDocument();
    expect(drawnUmbrellas).toHaveLength(0);
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
  });

  it('draws both sides on the umbrella, faces the side chosen, says it is a reference, and goes back to the same 2D preview', async () => {
    const user = renderStudio(SLUG);
    await openPreview(user);
    const before = within(dialog()).getByTestId('preview-area').getAttribute('aria-label');
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('umbrella-3d-stub');
    // The umbrella's own drawing, never the mug's or a bottle's.
    expect(drawn).toHaveLength(0);
    expect(drawnBottles).toHaveLength(0);
    expect(stub).toHaveAttribute('data-side', 'front');
    expect(stub.dataset.sides).toMatch(/^front:\d+ back:\d+$/);
    expect(stub).toHaveAttribute('data-model', 'umbrella-single-fold-reference-v1');
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', '3d');
    expect(within(dialog()).getByTestId('preview-area').getAttribute('aria-label')).toMatch(/^Front side on the 3D umbrella: /);
    expect(dialog()).toHaveAccessibleDescription(/could look on an umbrella, in 3D\. Reference V1 — supplier dimensions\/template pending\./);
    expect(within(dialog()).getByText(/· 3D preview on a reference single-fold umbrella · Reference V1 — supplier dimensions\/template pending\. Colours and print area approximate\./)).toBeInTheDocument();

    const sides = within(dialog()).getByRole('radiogroup', { name: 'Side to preview' });
    for (const side of ['Back', 'Front', 'Back'] as const) {
      await user.click(within(sides).getByRole('radio', { name: new RegExp(`^${side}`) }));
      expect(within(dialog()).getByTestId('umbrella-3d-stub')).toHaveAttribute('data-side', side.toLowerCase());
    }

    await user.click(choose('2D'));
    expect(within(dialog()).queryByTestId('umbrella-3d-stub')).not.toBeInTheDocument();
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
    await user.click(within(sides).getByRole('radio', { name: /^Front/ }));
    expect(within(dialog()).getByTestId('preview-area').getAttribute('aria-label')).toBe(before);
  });

  it('colours the canopy with the design’s Canopy Colour (the catalogue variant, then Product options)', async () => {
    const user = renderStudio(SLUG, { variantId: variantIn('Navy').id });
    await openPreview(user);
    await user.click(choose('3D'));
    expect(await within(dialog()).findByTestId('umbrella-3d-stub')).toHaveAttribute('data-canopy', '#243052');
    expect(within(dialog()).getByTestId('umbrella-3d-stub')).toHaveAttribute('data-colour', 'Navy');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Preview' })).not.toBeInTheDocument());

    const rail = screen.getByRole('navigation', { name: 'Design tools' });
    if (!screen.queryByRole('complementary', { name: 'Product options' })) await user.click(within(rail).getByRole('button', { name: 'Product options' }));
    const canopy = await screen.findByRole('radiogroup', { name: /^Canopy Colour/ });
    await user.click(within(canopy).getByRole('radio', { name: /^Green/ }));
    await openPreview(user);
    await user.click(choose('3D'));
    expect(await within(dialog()).findByTestId('umbrella-3d-stub')).toHaveAttribute('data-canopy', '#1f6a3d');
    expect(within(dialog()).getByTestId('umbrella-3d-stub')).toHaveAttribute('data-colour', 'Green');
  });

  it('is not offered for other umbrellas or rainwear', async () => {
    for (const slug of ['umbrella-golf', 'umbrella-single-fold-bulk', 'rainwear-waterproof-jacket-standard']) {
      const user = renderStudio(slug);
      await openPreview(user);
      expect(within(dialog()).queryByRole('radiogroup', { name: '2D or 3D preview' }), slug).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      document.body.innerHTML = '';
    }
    expect(drawnUmbrellas).toHaveLength(0);
  });

  it('falls back to 2D when the drawing fails, and without WebGL', async () => {
    failing.on = true;
    const user = renderStudio(SLUG);
    await openPreview(user);
    await user.click(choose('3D'));
    await waitFor(() => expect(choose('2D')).toHaveAttribute('aria-checked', 'true'));
    expect(within(dialog()).getByTestId('preview-3d-notice')).toHaveTextContent(MUG_3D_FAILED);
    expect(within(dialog()).getByTestId('preview-area')).toHaveAttribute('data-view', 'product');
    failing.on = false;
    setWebglAvailableForTests(false);
    await user.click(choose('3D'));
    expect(within(dialog()).getByRole('status')).toHaveTextContent(MUG_3D_NO_WEBGL);
    expect(within(dialog()).queryByTestId('umbrella-3d-stub')).not.toBeInTheDocument();
  });
});

/** The catalogue variant with this option value (other groups: the first value). */
const variantWith = (slug: string, key: string) => {
  const product = readProduct(slug);
  const ids = product.optionGroups.map((g) => (g.values.find((v) => v.key === key) ?? g.values[0]!).id);
  return product.variants.find((v) => ids.every((id) => v.optionValueIds.includes(id)))!;
};

describe('plain business cards (BC-1)', () => {
  const SLUG = 'business-card-standard';

  it('offers 2D | 3D, starts on 2D and draws nothing 3D until chosen', async () => {
    const user = renderStudio(SLUG);
    await openPreview(user);
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
    expect(within(dialog()).queryByTestId('card-3d-stub')).not.toBeInTheDocument();
    expect(drawnCards).toHaveLength(0);
  });

  it('draws the front and back on the card, faces the side chosen, says what it is, and goes back to the same 2D preview', async () => {
    const user = renderStudio(SLUG);
    await openPreview(user);
    const area = () => within(dialog()).getByTestId('preview-area');
    const view2d = area().getAttribute('data-view');
    const before = area().getAttribute('aria-label');
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('card-3d-stub');
    // The card's own drawing, no other model's.
    expect(drawn).toHaveLength(0);
    expect(drawnBottles).toHaveLength(0);
    expect(drawnUmbrellas).toHaveLength(0);
    expect(stub).toHaveAttribute('data-side', 'front');
    // The sample design's artwork on both sides, as the 2D editor has it.
    expect(stub.dataset.sides).toMatch(/^front:[1-9]\d* back:[1-9]\d*$/);
    expect(stub).toHaveAttribute('data-finish', 'matte_lam');
    expect(stub).toHaveAttribute('data-stock', 'coated_350');
    // BC-1 cards keep their single sheet and thickness.
    expect(stub).toHaveAttribute('data-plies', '1');
    expect(stub).toHaveAttribute('data-core', 'none');
    expect(stub).toHaveAttribute('data-thickness', '0.43');
    expect(area()).toHaveAttribute('data-view', '3d');
    expect(area().getAttribute('aria-label')).toMatch(/^Front side on the 3D business card: /);
    expect(
      within(dialog()).getByText(/· 3D preview on a reference 88\.9 × 50\.8 mm business card, square corners · Reference V1 — supplier stock and finish specifications pending\. Colours and print area approximate\./),
    ).toBeInTheDocument();

    const sides = within(dialog()).getByRole('radiogroup', { name: 'Side to preview' });
    for (const side of ['Back', 'Front', 'Back'] as const) {
      await user.click(within(sides).getByRole('radio', { name: new RegExp(`^${side}`) }));
      expect(within(dialog()).getByTestId('card-3d-stub')).toHaveAttribute('data-side', side.toLowerCase());
    }
    // The design drawn is the same design every time.
    const artwork = drawnCards.map((p) => p.surfaces.map((s) => s.elements.length).join());
    expect(new Set(artwork).size).toBe(1);

    // Back to 2D: the side chosen in 3D stays chosen, then the same 2D preview as before.
    await user.click(choose('2D'));
    expect(within(dialog()).queryByTestId('card-3d-stub')).not.toBeInTheDocument();
    expect(area()).toHaveAttribute('data-view', view2d);
    expect(within(sides).getByRole('radio', { name: /^Back/ })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(sides).getByRole('radio', { name: /^Front/ }));
    expect(area().getAttribute('aria-label')).toBe(before);
  });

  it('never changes the design: no undo step', async () => {
    const user = renderStudio(SLUG);
    const undo = () => screen.getByRole('button', { name: /^Undo/ });
    const undoBefore = undo().hasAttribute('disabled') || undo().getAttribute('aria-disabled') === 'true';
    await openPreview(user);
    await user.click(choose('3D'));
    await within(dialog()).findByTestId('card-3d-stub');
    await user.click(choose('2D'));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(undo().hasAttribute('disabled') || undo().getAttribute('aria-disabled') === 'true').toBe(undoBefore);
  });

  it('follows the finish chosen', async () => {
    const user = renderStudio('business-card-glossy');
    await openPreview(user);
    await user.click(choose('3D'));
    expect(await within(dialog()).findByTestId('card-3d-stub')).toHaveAttribute('data-finish', 'gloss_lam');
  });

  it('follows the Corner Radius chosen', async () => {
    const user = renderStudio('business-card-rounded-corner', { variantId: variantWith('business-card-rounded-corner', 'radius-6mm').id });
    await openPreview(user);
    await user.click(choose('3D'));
    expect(await within(dialog()).findByTestId('card-3d-stub')).toHaveAttribute('data-corner-radius', '6');
    expect(within(dialog()).getByText(/business card, 6 mm rounded corners ·/)).toBeInTheDocument();
  });

  it('draws spot gloss in 3D since BC-4 (F9): Matte + Spot Gloss on coated 400 gsm with matte lamination', async () => {
    const user = renderStudio('business-card-premium-matte', { variantId: variantWith('business-card-premium-matte', 'lam-spot-gloss').id });
    await openPreview(user);
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('card-3d-stub');
    expect(stub).toHaveAttribute('data-print-finishes', 'lam-spot-gloss');
    expect(stub).toHaveAttribute('data-stock', 'coated_400');
    expect(stub).toHaveAttribute('data-finish', 'matte_lam');
  });

  it('is not offered for cards outside BC-1, BC-2 and BC-4 (Raised Foil stays 2D, F11)', async () => {
    // Raised foil and kraft, diamond and pearl cards: not drawn in 3D (shaped cards are, since Phase 1).
    for (const slug of ['business-card-raised-foil', 'business-card-kraft', 'business-card-diamond', 'business-card-pearl']) {
      const user = renderStudio(slug);
      await openPreview(user);
      expect(within(dialog()).queryByRole('radiogroup', { name: '2D or 3D preview' }), slug).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      document.body.innerHTML = '';
    }
    expect(drawnCards).toHaveLength(0);
  });

  it('falls back to 2D when the drawing fails, and without WebGL', async () => {
    failing.on = true;
    const user = renderStudio(SLUG);
    await openPreview(user);
    await user.click(choose('3D'));
    await waitFor(() => expect(choose('2D')).toHaveAttribute('aria-checked', 'true'));
    expect(within(dialog()).getByTestId('preview-3d-notice')).toHaveTextContent(MUG_3D_FAILED);
    failing.on = false;
    setWebglAvailableForTests(false);
    await user.click(choose('3D'));
    expect(within(dialog()).getByRole('status')).toHaveTextContent(MUG_3D_NO_WEBGL);
    expect(within(dialog()).queryByTestId('card-3d-stub')).not.toBeInTheDocument();
  });
});

describe('Extra Thick business cards (BC-2)', () => {
  const SLUG = 'business-card-extra-thick';

  it('offers 2D | 3D for White Core, starts on 2D and draws nothing 3D until chosen', async () => {
    const user = renderStudio(SLUG);
    await openPreview(user);
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
    expect(drawnCards).toHaveLength(0);
  });

  it('White Core: two layers, about 0.81 mm (provisional), both sides, and back to the same 2D preview with the side kept', async () => {
    const user = renderStudio(SLUG);
    await openPreview(user);
    const area = () => within(dialog()).getByTestId('preview-area');
    const view2d = area().getAttribute('data-view');
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('card-3d-stub');
    expect(stub).toHaveAttribute('data-stock', 'duplex_350x2');
    expect(stub).toHaveAttribute('data-finish', 'uncoated');
    expect(stub).toHaveAttribute('data-plies', '2');
    expect(stub).toHaveAttribute('data-core', 'none');
    expect(stub).toHaveAttribute('data-thickness', '0.813');
    expect(stub.dataset.sides).toMatch(/^front:\d+ back:\d+$/);
    expect(
      within(dialog()).getByText(/· 3D preview on a reference 88\.9 × 50\.8 mm business card, square corners, white core, about 0\.81 mm thick \(provisional\) ·/),
    ).toBeInTheDocument();

    const sides = within(dialog()).getByRole('radiogroup', { name: 'Side to preview' });
    await user.click(within(sides).getByRole('radio', { name: /^Back/ }));
    expect(within(dialog()).getByTestId('card-3d-stub')).toHaveAttribute('data-side', 'back');
    await user.click(choose('2D'));
    expect(within(dialog()).queryByTestId('card-3d-stub')).not.toBeInTheDocument();
    expect(area()).toHaveAttribute('data-view', view2d);
    expect(within(sides).getByRole('radio', { name: /^Back/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('Black Core (Duplex): the black core between the layers', async () => {
    const user = renderStudio(SLUG, { variantId: variantWith(SLUG, 'edge-black').id });
    await openPreview(user);
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('card-3d-stub');
    expect(stub).toHaveAttribute('data-core', 'black');
    expect(stub).toHaveAttribute('data-plies', '2');
    expect(stub).toHaveAttribute('data-thickness', '0.813');
    expect(within(dialog()).getByText(/business card, square corners, black core, about 0\.81 mm thick \(provisional\) ·/)).toBeInTheDocument();
  });

  it('Painted Colour Edge stays on 2D and says why', async () => {
    const user = renderStudio(SLUG, { variantId: variantWith(SLUG, 'edge-painted').id });
    await openPreview(user);
    await user.click(choose('3D'));
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
    expect(within(dialog()).getByRole('status')).toHaveTextContent(CARD_PAINTED_EDGE);
    expect(within(dialog()).queryByTestId('card-3d-stub')).not.toBeInTheDocument();
    expect(drawnCards).toHaveLength(0);
  });

  it('falls back to 2D when the drawing fails, and without WebGL', async () => {
    failing.on = true;
    const user = renderStudio(SLUG, { variantId: variantWith(SLUG, 'edge-black').id });
    await openPreview(user);
    await user.click(choose('3D'));
    await waitFor(() => expect(choose('2D')).toHaveAttribute('aria-checked', 'true'));
    expect(within(dialog()).getByTestId('preview-3d-notice')).toHaveTextContent(MUG_3D_FAILED);
    failing.on = false;
    setWebglAvailableForTests(false);
    await user.click(choose('3D'));
    expect(within(dialog()).getByRole('status')).toHaveTextContent(MUG_3D_NO_WEBGL);
    expect(within(dialog()).queryByTestId('card-3d-stub')).not.toBeInTheDocument();
  });
});

describe('foil and Spot UV business cards (BC-4)', () => {
  const legend = () => within(dialog()).queryByTestId('preview-finish-legend');

  it('Foil: 2D | 3D, the order’s foil colour handed to the card, and BC-3’s reminder while nothing is marked (F8)', async () => {
    const user = renderStudio('business-card-foil', { variantId: variantWith('business-card-foil', 'foil-rose-gold').id });
    await openPreview(user);
    expect(choose('2D')).toHaveAttribute('aria-checked', 'true');
    expect(drawnCards).toHaveLength(0);
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('card-3d-stub');
    expect(stub).toHaveAttribute('data-print-finishes', 'foil-rose-gold');
    expect(stub).toHaveAttribute('data-stock', 'coated_350');
    expect(stub).toHaveAttribute('data-finish', 'matte_lam');
    expect(drawnCards.at(-1)!.materials.finishes[0]).toMatchObject({ kind: 'foil', look: 'rose_gold', sides: ['front'] });
    // The description names the finish, approximate (F12).
    expect(within(dialog()).getByText(/business card, square corners, rose gold foil \(approximate\) · Reference V1/)).toBeInTheDocument();
    expect(legend()).toHaveTextContent('Choose what to print in rose gold foil: select text, a shape or a logo, then choose Rose gold foil under Print finish.');
  });

  it('Spot UV front & back: the whole-side line in 3D, on each side', async () => {
    const user = renderStudio('business-card-spot-uv', { variantId: variantWith('business-card-spot-uv', 'uv-both-sides').id });
    await openPreview(user);
    await user.click(choose('3D'));
    expect(await within(dialog()).findByTestId('card-3d-stub')).toHaveAttribute('data-print-finishes', 'uv-both-sides');
    expect(legend()).toHaveTextContent('Spot UV on the front: the whole side · gloss approximate');
    expect(within(dialog()).getByText(/Spot UV on the front and back \(approximate\)/)).toBeInTheDocument();
    const sides = within(dialog()).getByRole('radiogroup', { name: 'Side to preview' });
    await user.click(within(sides).getByRole('radio', { name: /^Back/ }));
    expect(legend()).toHaveTextContent('Spot UV on the back: the whole side · gloss approximate');
  });

  it('cards without a finish: no finish line in 3D, as before', async () => {
    const user = renderStudio('business-card-standard');
    await openPreview(user);
    await user.click(choose('3D'));
    expect(await within(dialog()).findByTestId('card-3d-stub')).toHaveAttribute('data-print-finishes', 'none');
    expect(legend()).not.toBeInTheDocument();
  });

  it('a finish that can’t be drawn goes back to 2D and says so (F7)', async () => {
    finishFailing.on = true;
    const user = renderStudio('business-card-foil');
    await openPreview(user);
    await user.click(choose('3D'));
    await waitFor(() => expect(choose('2D')).toHaveAttribute('aria-checked', 'true'));
    // The finish's own message stays: the lost context while leaving 3D doesn't replace it.
    expect(within(dialog()).getByTestId('preview-3d-notice')).toHaveTextContent(CARD_3D_FINISH_FAILED);
    expect(within(dialog()).queryByTestId('card-3d-stub')).not.toBeInTheDocument();
    // Choosing 3D again starts afresh: a later failure says what it is.
    finishFailing.on = false;
    failing.on = true;
    await user.click(choose('3D'));
    await waitFor(() => expect(within(dialog()).getByTestId('preview-3d-notice')).toHaveTextContent(MUG_3D_FAILED));
  });
});

describe('Phase 1 flat products and shaped cards', () => {
  const mm = (px: number, dpi: number) => Math.round(((px * 25.4) / dpi) * 10) / 10;
  const printMm = (el: HTMLElement) => {
    const [size, dpi] = el.dataset.print!.split('@');
    const [w, h] = size!.split('x').map(Number);
    return [mm(w!, Number(dpi)), mm(h!, Number(dpi))];
  };

  it('letterheads: an A4 sheet of the chosen bond, both sides, the design’s own print area', async () => {
    for (const [key, paper, thickness] of [
      ['weight-100gsm', 'bond_100', '0.11'],
      ['weight-120gsm', 'bond_120', '0.135'],
    ] as const) {
      const user = renderStudio('stationery-letterheads-standard', { variantId: variantWith('stationery-letterheads-standard', key).id });
      await openPreview(user);
      await user.click(choose('3D'));
      const stub = await within(dialog()).findByTestId('flat-3d-stub');
      expect(stub).toHaveAttribute('data-presentation', 'sheet');
      expect(stub).toHaveAttribute('data-material', paper);
      expect(stub).toHaveAttribute('data-thickness', thickness);
      expect(stub.dataset.sides).toMatch(/^front:\d+ back:\d+$/);
      expect(printMm(stub)).toEqual([210, 297]);
      expect(within(dialog()).getByText(new RegExp(`3D preview on a reference 210 × 297 mm letterhead, on ${key.slice(7, 13)} bond paper \\(approximate\\) · Reference V1`))).toBeInTheDocument();
      const sides = within(dialog()).getByRole('radiogroup', { name: 'Side to preview' });
      await user.click(within(sides).getByRole('radio', { name: /^Back/ }));
      expect(stub).toHaveAttribute('data-side', 'back');
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      document.body.innerHTML = '';
    }
  });

  it('roll labels: a round label is round on the roll, never a rectangle', async () => {
    const user = renderStudio('label-roll-product', { variantId: variantWith('label-roll-product', 'shape-circle').id });
    await openPreview(user);
    await user.click(choose('3D'));
    const stub = await within(dialog()).findByTestId('flat-3d-stub');
    expect(stub).toHaveAttribute('data-presentation', 'roll');
    expect(stub).toHaveAttribute('data-trim', 'ellipse');
    const [w, h] = printMm(stub);
    expect(w).toBe(h);
    expect(within(dialog()).getByText(/roll label on a roll, round, paper \(approximate\)/)).toBeInTheDocument();
  });

  it('product stickers and industrial labels: a label on its liner, in the chosen material and finish', async () => {
    let user = renderStudio('sticker-label-product-packaging', { variantId: variantWith('sticker-label-product-packaging', 'material-vinyl').id });
    await openPreview(user);
    await user.click(choose('3D'));
    let stub = await within(dialog()).findByTestId('flat-3d-stub');
    expect(stub).toHaveAttribute('data-presentation', 'sticker');
    expect(stub).toHaveAttribute('data-material', 'vinyl');
    // Shape: the first listed (Rectangle) until the customer chooses.
    expect(stub).toHaveAttribute('data-trim', 'rectangle');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    document.body.innerHTML = '';

    user = renderStudio('sticker-label-industrial');
    await openPreview(user);
    await user.click(choose('3D'));
    stub = await within(dialog()).findByTestId('flat-3d-stub');
    expect(stub).toHaveAttribute('data-material', 'paper finish-matte');
    // The standard size (the catalogue's own print area) until a size is chosen.
    expect(printMm(stub)).toEqual([150.1, 152.4]);
  });

  it('shaped cards draw on the 3D card with the design’s own outline', async () => {
    const user = renderStudio('business-card-circle', { variantId: variantWith('business-card-circle', 'diameter-65mm').id });
    await openPreview(user);
    await user.click(choose('3D'));
    await within(dialog()).findByTestId('card-3d-stub');
    const front = drawnCards.at(-1)!.surfaces.find((s) => s.id === 'front')!;
    expect(front.print.trim.shape).toBe('ellipse');
    expect(mm(front.print.widthPx, front.print.dpi)).toBe(65);
    expect(mm(front.print.heightPx, front.print.dpi)).toBe(65);
    expect(within(dialog()).getByText(/3D preview on a reference 65 × 65 mm business card, round/)).toBeInTheDocument();
    expect(drawnFlats).toHaveLength(0);
  });

  it('leaf cards: the leaf style’s die-cut outline', async () => {
    const user = renderStudio('business-card-leaf', { variantId: variantWith('business-card-leaf', 'leaf-double-cluster').id });
    await openPreview(user);
    await user.click(choose('3D'));
    await within(dialog()).findByTestId('card-3d-stub');
    const front = drawnCards.at(-1)!.surfaces.find((s) => s.id === 'front')!;
    expect(front.print.trim).toMatchObject({ shape: 'path', outline: { id: 'leaf-double' } });
    expect(within(dialog()).getByText(/double leaf cluster die-cut outline · Reference V1/)).toBeInTheDocument();
  });
});
