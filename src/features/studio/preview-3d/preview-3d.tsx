import { Component, Suspense, type ReactNode } from 'react';
import { Spinner } from '@/design-system';
import { mug3DRenderer, type Mug3DFallbackReason, type Mug3DPreviewProps } from './renderer-3d';

/**
 * The 3D preview in Preview and Review (Phase 4 M7). Only this small wrapper is in the Studio's
 * bundle (the drawing is a lazy chunk, see renderer-3d.ts). Anything that goes wrong — the model
 * or a texture fails, the drawing throws, WebGL is lost — calls `onFallback`, and the Preview
 * goes back to 2D: the design, its approval and the cart never depend on 3D.
 */
export function Mug3DPreviewSlot(props: Omit<Mug3DPreviewProps, 'onError'> & { onFallback(reason: Mug3DFallbackReason): void }) {
  const { onFallback, ...rest } = props;
  const { Preview } = mug3DRenderer();
  return (
    <Mug3DBoundary onError={() => onFallback('failed')}>
      <Suspense fallback={<Loading3D />}>
        <Preview {...rest} onError={() => onFallback('failed')} />
      </Suspense>
    </Mug3DBoundary>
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
class Mug3DBoundary extends Component<{ children: ReactNode; onError(): void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
