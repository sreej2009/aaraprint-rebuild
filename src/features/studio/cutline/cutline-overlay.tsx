import { useId } from 'react';
import { useStore } from 'zustand';
import type { Viewport } from '../geometry/viewport';
import type { StudioCutlineSpec } from '../profile/types';
import type { SurfaceDesign } from '../schema/types';
import { CUT_COLOUR, SAFE_COLOUR } from './cutline-parts';
import { artworkToDesign, cutlineState, MM_PER_INCH } from './model';
import { cutlineView } from './runtime';

/**
 * The cutline over the design on the canvas (M3): its own layer, an SVG above the Konva stage, so
 * it is never part of the artwork layer and never in an export, proof or print file. Solid when
 * confirmed, dashed until then; a light band inside it shows the safe margin. It follows its
 * artwork's current box and rotation; a stale cutline is drawn faded.
 */
export function CutlineCanvasOverlay({ spec, surface, viewport }: { spec: StudioCutlineSpec | undefined; surface: SurfaceDesign; viewport: Viewport }) {
  const show = useStore(cutlineView, (s) => s.showOnCanvas);
  const id = useId();
  if (!spec || !show || surface.id !== spec.sideId || !surface.cutline) return null;
  const state = cutlineState(surface, spec);
  if (state.kind === 'none' || !state.element) return null;
  const toDesign = artworkToDesign(surface.cutline, state.element);
  const ring = surface.cutline.cutline.points
    .map((p) => {
      const [x, y] = toDesign(p);
      return `${viewport.x + x * viewport.scale},${viewport.y + y * viewport.scale}`;
    })
    .join(' ');
  const safePx = (surface.cutline.cutline.detected.settings.safeMarginMm * surface.print.dpi * viewport.scale) / MM_PER_INCH;
  const confirmed = state.kind === 'confirmed';
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" data-testid="canvas-cutline" data-state={state.kind}>
      <defs>
        <clipPath id={`${id}-inside`}>
          <polygon points={ring} />
        </clipPath>
      </defs>
      <g opacity={state.kind === 'stale' ? 0.45 : 1}>
        {safePx > 0 && <polygon points={ring} fill="none" stroke={SAFE_COLOUR} strokeOpacity={0.22} strokeWidth={safePx * 2} strokeLinejoin="round" clipPath={`url(#${id}-inside)`} />}
        <polygon points={ring} fill="none" stroke="#ffffff" strokeWidth={3.5} strokeLinejoin="round" />
        <polygon points={ring} fill="none" stroke={CUT_COLOUR} strokeWidth={1.75} strokeLinejoin="round" strokeDasharray={confirmed ? undefined : '7 5'} />
      </g>
    </svg>
  );
}
