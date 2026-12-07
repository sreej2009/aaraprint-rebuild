import { SegmentedControl } from '@/design-system';
import { useViewport, useViewportStoreApi } from '../canvas/viewport-context';
import type { FinishView } from './finish-render';
import { FINISH_DATA, floodOfferFor, type FinishOffer } from './finish-rules';
import { FOIL_APPROXIMATE } from './finish-summary';

const OWN_KEYS = new Set(['Delete', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

const VIEWS: { value: FinishView; label: string }[] = [
  { value: 'look', label: 'Look' },
  { value: 'plate', label: 'Plate' },
  { value: 'ink', label: 'Ink' },
];

/**
 * "Finishes: Look / Plate / Ink" (BC-3), in the canvas footer of finish products only. Look is the
 * approximate finished card; Plate shows the finish plate (black = finish) as it is generated, so
 * knock-outs can be checked; Ink shows what is printed in ink. View state: never saved or undone.
 */
export function FinishViewControl({ offers, surfaceId }: { offers: readonly FinishOffer[]; surfaceId: string }) {
  const view = useViewport((s) => s.finishView);
  const viewport = useViewportStoreApi();
  const foil = offers.some((o) => o.kind === 'foil');
  const flood = floodOfferFor(offers, surfaceId);
  const note =
    view === 'look'
      ? foil
        ? FOIL_APPROXIMATE
        : 'Gloss shown on screen is approximate.'
      : view === 'plate'
        ? `Black = ${offers[0]?.noun ?? 'finish'}.${flood ? ' Hatched edge: pending supplier.' : ''}`
        : foil
          ? FINISH_DATA.inkUnderFoil.knockOut
            ? 'No ink under foil (provisional).'
            : 'Ink is printed under foil.'
          : 'Spot UV goes on top of the ink.';
  return (
    // Plain keys pressed here belong to the choice, never to the selection behind it.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- only keeps a few plain keys inside the radio group
    <div
      className="flex flex-wrap items-center gap-x-2 gap-y-1"
      data-testid="finish-view"
      onKeyDown={(event) => {
        if (!event.ctrlKey && !event.metaKey && !event.altKey && OWN_KEYS.has(event.key)) event.stopPropagation();
      }}
    >
      <SegmentedControl label="Finishes view" size="sm" options={VIEWS} value={view} onValueChange={(next) => viewport.getState().actions.setFinishView(next as FinishView)} className="pointer-coarse:*:h-11" />
      {/* A fixed width and at most two lines, so switching views never changes the footer's height (which would re-fit the canvas). */}
      {note && (
        <span className="w-52 text-caption leading-4 text-fg-muted" data-testid="finish-view-note">
          {note}
        </span>
      )}
    </div>
  );
}
