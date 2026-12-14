import { Component, Suspense, type ReactNode } from 'react';
import { Spinner } from '@/design-system';
import type { Preview3DAppearance } from './product-3d';
import { bottle3DRenderer, Card3DFinishError, card3DRenderer, flat3DRenderer, mug3DRenderer, umbrella3DRenderer, type Mug3DFallbackReason } from './renderer-3d';
import type { SurfaceDesign } from '../schema/types';

/**
 * The 3D preview in Preview and Review (Phase 4 M7 mug, Drinkware V1 bottle, Umbrella
 * Reference V1, BC-1 business cards). Only this small wrapper is in the Studio's bundle (each model's drawing is a lazy
 * chunk, see renderer-3d.ts).
 * Anything that goes wrong — the model or a texture fails, the drawing throws, WebGL is lost —
 * calls `onFallback`, and the Preview goes back to 2D: the design, its approval and the cart never
 * depend on 3D.
 */
export interface Preview3DSlotProps {
  appearance: Preview3DAppearance;
  surfaces: readonly SurfaceDesign[];
  sideId: string;
  ready: boolean;
  reducedMotion: boolean;
  onFallback(reason: Mug3DFallbackReason): void;
}

export function Preview3DSlot({ appearance, onFallback, ...rest }: Preview3DSlotProps) {
  // A card's finish that can't be drawn says so (BC-4, F7); anything else couldn't be loaded.
  const fail = (error?: unknown) => onFallback(error instanceof Card3DFinishError ? 'finish' : 'failed');
  let drawing: ReactNode;
  if (appearance.kind === 'mug') {
    const { Preview } = mug3DRenderer();
    drawing = <Preview {...rest} materials={appearance.materials} onError={fail} />;
  } else if (appearance.kind === 'bottle') {
    const { Preview } = bottle3DRenderer();
    drawing = <Preview {...rest} materials={appearance.materials} onError={fail} />;
  } else if (appearance.kind === 'card') {
    const { Preview } = card3DRenderer();
    drawing = <Preview {...rest} materials={appearance.materials} onError={fail} />;
  } else if (appearance.kind === 'flat') {
    const { Preview } = flat3DRenderer();
    drawing = <Preview {...rest} materials={appearance.materials} onError={fail} />;
  } else {
    const { Preview } = umbrella3DRenderer();
    drawing = <Preview {...rest} materials={appearance.materials} onError={fail} />;
  }
  return (
    // A new model (another product, or another bottle size) starts a fresh boundary.
    <Preview3DBoundary key={appearance.kind === 'bottle' ? `bottle:${appearance.materials.modelId ?? ''}` : appearance.kind} onError={fail}>
      <Suspense fallback={<Loading3D />}>{drawing}</Suspense>
    </Preview3DBoundary>
  );
}

function Loading3D() {
  return (
    <output className="absolute inset-0 flex items-center justify-center gap-3 text-body-sm text-fg-muted" data-testid="preview-3d-loading">
      <Spinner size="sm" /> Loading 3D preview…
    </output>
  );
}

/** Errors while loading or drawing stay inside the 3D view and send the Preview back to 2D. */
class Preview3DBoundary extends Component<{ children: ReactNode; onError(error: unknown): void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
