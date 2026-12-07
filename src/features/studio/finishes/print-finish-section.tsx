import { Sparkles } from 'lucide-react';
import { Button, Callout, IconToggle, RadioGroup } from '@/design-system';
import { describeElements } from '../naming';
import type { DesignElement, SurfaceDesign } from '../schema/types';
import { selectDocument, useStudio, useStudioActions } from '../store';
import { elementOffer, elementOfferFor, finishPrinted, floodOfferFor, offerFor, type FinishOffer } from './finish-rules';
import { FINISH_PHOTO_TEXT, FINISH_PROVISIONAL_ADVICE, FINISH_TRANSPARENCY_TEXT, finishExplainer, finishSideOnlyText, floodNoticeText, isOpaquePhoto, notPrintedText } from './finish-summary';
import { useFinishOffers } from './use-finishes';

/** Apply (or remove) the side's finish on elements, as one undo step with a readable label. */
function useApplyFinish() {
  const actions = useStudioActions();
  const document = useStudio(selectDocument);
  return (elements: readonly DesignElement[], offer: FinishOffer | null) => {
    const ids = elements.map((e) => e.id);
    const what = describeElements(elements, document);
    return actions.setFinish(ids, offer ? { kind: offer.kind } : null, { label: offer ? `Apply ${offer.noun} to ${what}` : `Apply normal print to ${what}` });
  };
}

/**
 * "Print finish" (BC-3): Normal print or the order's finish (Gold foil, Spot UV, Spot gloss) for
 * the selected element(s), between the style sections and Position & size. Shown only on finish
 * products; on a side without the finish it says where the finish is available instead (D5, U1).
 * A finish kept where it isn't printed is reported, never removed silently (U8).
 */
export function PrintFinishSection({ elements, surface }: { elements: readonly DesignElement[]; surface: SurfaceDesign }) {
  const offers = useFinishOffers();
  const document = useStudio(selectDocument);
  const apply = useApplyFinish();
  if (offers.length === 0 || elements.length === 0) return null;
  const offer = elementOfferFor(offers, surface.id);
  const anyOffer = elementOffer(offers);
  const flood = floodOfferFor(offers, surface.id);
  const notPrinted = elements.filter((e) => e.finish !== undefined && !finishPrinted(offers, e, surface.id));
  const printed = elements.filter((e) => finishPrinted(offers, e, surface.id));
  const editable = elements.filter((e) => !e.locked);
  const allLocked = editable.length === 0;
  const finished = offer ? elements.filter((e) => e.finish?.kind === offer.kind).length : 0;
  const value = !offer ? '' : finished === 0 ? 'normal' : finished === elements.length ? 'finish' : '';
  const mixed = offer !== null && finished > 0 && finished < elements.length;

  return (
    <section aria-labelledby="studio-finish-heading" className="flex flex-col gap-3" data-testid="print-finish">
      <h3 id="studio-finish-heading" className="text-caption font-semibold tracking-wide text-fg-muted uppercase">
        Print finish
      </h3>
      {offer ? (
        <>
          <RadioGroup
            label="Print finish"
            hideLabel
            options={[
              { value: 'normal', label: 'Normal print', disabled: allLocked },
              { value: 'finish', label: offer.label, disabled: allLocked },
            ]}
            value={value}
            onValueChange={(next) => apply(editable, next === 'finish' ? offer : null)}
          />
          {mixed && (
            <p className="text-caption text-fg-muted" data-testid="print-finish-mixed">
              Mixed: {finished} in {offer.noun}, {elements.length - finished} normal
            </p>
          )}
          <p className="text-caption text-fg-muted">{finishExplainer(offer)}</p>
        </>
      ) : (
        <p className="text-body-sm text-fg-muted" data-testid="print-finish-unavailable">
          {flood ? floodNoticeText(flood, document.surfaces) : anyOffer ? finishSideOnlyText(anyOffer, document.surfaces) : 'This side has no print finish.'}
        </p>
      )}
      {notPrinted.length > 0 && (
        <Callout
          tone="warning"
          className="p-3"
          actions={
            notPrinted.some((e) => !e.locked) ? (
              <Button variant="secondary" size="sm" className="pointer-coarse:h-11" onClick={() => apply(notPrinted.filter((e) => !e.locked), null)}>
                Use normal print
              </Button>
            ) : undefined
          }
        >
          <span data-testid="print-finish-not-printed">{notPrintedText(anyOffer ?? offerFor(offers, notPrinted[0]!.finish!.kind, surface.id), surface.label)}</span>
        </Callout>
      )}
      {printed.length > 0 && (
        <ul className="flex flex-col gap-2 text-caption text-fg-muted" data-testid="print-finish-advice">
          {printed.some((e) => isOpaquePhoto(e, document)) && <li className="text-warning-strong">{FINISH_PHOTO_TEXT}</li>}
          {printed.some((e) => e.opacity < 1) && <li>{FINISH_TRANSPARENCY_TEXT}</li>}
          <li>{FINISH_PROVISIONAL_ADVICE}</li>
        </ul>
      )}
    </section>
  );
}

/**
 * The finish as a one-tap toggle in the floating selection toolbar (touch), labelled with the
 * order's finish ("Gold foil") and aria-pressed. Only where the side offers element finishes.
 */
export function FinishToolbarToggle({ element, surface }: { element: DesignElement; surface: SurfaceDesign }) {
  const offers = useFinishOffers();
  const apply = useApplyFinish();
  const offer = elementOfferFor(offers, surface.id);
  if (!offer || element.locked) return null;
  return (
    <IconToggle
      label={offer.label}
      icon={<Sparkles />}
      pressed={element.finish?.kind === offer.kind}
      onPressedChange={(on) => apply([element], on ? offer : null)}
      tooltip={element.finish?.kind === offer.kind ? `Remove ${offer.noun}` : `Print in ${offer.noun}`}
    />
  );
}
