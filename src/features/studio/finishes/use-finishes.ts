import { useContext, useMemo } from 'react';
import { useViewport } from '../canvas/viewport-context';
import { StudioSessionContext } from '../shell/session-context';
import { useStudio } from '../store';
import type { ArtworkFinish, FinishView } from './finish-render';
import { finishOffers, type FinishOffer } from './finish-rules';

const NONE: readonly FinishOffer[] = [];

/** The finishes this design's product and options offer (empty for every other product). */
export function useFinishOffers(): readonly FinishOffer[] {
  const product = useContext(StudioSessionContext)?.product ?? null;
  const options = useStudio((s) => s.document.product.configuration.options);
  return useMemo(() => (product ? finishOffers(product, { options }) : NONE), [product, options]);
}

/**
 * The `Artwork` finish prop for the editor canvas, in the chosen Finishes view; undefined on
 * products without a finish, so their canvas draws exactly as before BC-3.
 */
export function useArtworkFinish(): ArtworkFinish | undefined {
  const offers = useFinishOffers();
  const view = useViewport((s) => s.finishView);
  return useMemo(() => artworkFinish(offers, view), [offers, view]);
}

export function artworkFinish(offers: readonly FinishOffer[], view: FinishView): ArtworkFinish | undefined {
  return offers.length > 0 ? { view, offers } : undefined;
}
