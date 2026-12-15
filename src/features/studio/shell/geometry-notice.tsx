import { Ruler } from 'lucide-react';
import { useContext, useMemo, useState } from 'react';
import { Button } from '@/design-system';
import { geometryRuleFor } from '@/features/product-geometry/rules';
import { productGeometry } from '@/features/product-geometry/session';
import { finishedSizeMm } from '../geometry/boxes';
import { printShapeLabel } from '../preflight/print-status';
import { formatSize } from '../profile/describe';
import type { SurfacePrint } from '../schema/types';
import { useStudio, useStudioStoreApi, type StudioStore } from '../store';
import { StudioSessionContext } from './session-context';

/**
 * A saved design whose size or cut shape differs from what its options now resolve to (Phase 1's
 * sizing rules: a circle card saved at the old 59.3 mm canvas, a vertical card saved unrotated, a
 * 6 mm corner saved at 3 mm…), or whose product's own size was corrected (A5 flyers). The design is never changed on its own: this says what differs and
 * offers Apply (one undo step, artwork fitted) or Keep current size (nothing changes; the design
 * and its approval stay exactly as saved). Kept for this Studio session once dismissed; it shows
 * again if the difference itself changes (an undone Apply, another option).
 */

/** Dismissed differences, per Studio store (not saved in the design). */
const dismissed = new WeakMap<StudioStore, string>();

const MM_PER_INCH = 25.4;

/** "59.3 × 59.3 mm, round" · "88.9 × 50.8 mm, rounded corners (3 mm)". */
function describeGeometry(print: SurfacePrint): string {
  const size = finishedSizeMm(print);
  const shape = printShapeLabel(print);
  const corner = print.trim.shape === 'rounded-rectangle' ? ` (${Math.round(((print.trim.cornerRadiusPx / print.dpi) * MM_PER_INCH) * 10) / 10} mm)` : '';
  return `${formatSize(size.width, size.height)}, ${shape.charAt(0).toLowerCase()}${shape.slice(1)}${corner}`;
}

export function GeometryNotice() {
  const session = useContext(StudioSessionContext);
  const store = useStudioStoreApi();
  const configuration = useStudio((s) => s.document.product.configuration);
  const surfaces = useStudio((s) => s.document.surfaces);
  const geometry = useMemo(() => (session ? productGeometry(session.product, session.profile) : null), [session]);
  const mismatch = useMemo(() => {
    if (!geometry) return [];
    const document = store.getState().document;
    return geometry.mismatch({ ...document, surfaces, product: { ...document.product, configuration } });
  }, [geometry, store, surfaces, configuration]);
  const signature = mismatch.length > 0 ? JSON.stringify(mismatch.map((m) => [m.surfaceId, m.current, m.target])) : null;
  const [hidden, setHidden] = useState<string | null>(() => dismissed.get(store) ?? null);
  if (!signature || hidden === signature) return null;
  const first = mismatch[0]!;
  const sides = mismatch.length > 1 ? 'Each side of this saved design' : mismatch.length === 1 && surfaces.length > 1 ? `The ${first.label.toLowerCase()} of this saved design` : 'This saved design';
  // Without a sizing rule no option sets the size: the product's own size changed.
  const byOptions = !session || geometryRuleFor(session.profile.slug) !== null;
  const keep = () => {
    dismissed.set(store, signature);
    setHidden(signature);
  };
  return (
    <section
      aria-labelledby="studio-geometry-notice-title"
      data-no-pan=""
      data-testid="geometry-notice"
      className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-accent-soft px-3 py-2 md:px-4"
    >
      <div className="flex min-w-0 flex-[1_1_18rem] items-start gap-2">
        <Ruler aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-muted" />
        <div className="min-w-0">
          <h2 id="studio-geometry-notice-title" className="text-body-sm font-semibold text-fg">
            {byOptions ? 'Your options now use a different size' : 'This product now has a different size'}
          </h2>
          <p className="text-caption text-fg-muted" data-testid="geometry-notice-text">
            {sides} is {describeGeometry(first.current)}. {byOptions ? 'Your options make it' : 'The product is now'} {describeGeometry(first.target)}. Apply fits your artwork to the new size; you can undo it.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">
        <Button size="sm" className="pointer-coarse:h-10" onClick={() => store.getState().actions.applyGeometry()}>
          Apply new size
        </Button>
        <Button variant="secondary" size="sm" className="pointer-coarse:h-10" onClick={keep}>
          Keep current size
        </Button>
      </div>
    </section>
  );
}
