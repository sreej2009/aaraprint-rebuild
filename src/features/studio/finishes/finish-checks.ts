import { elementDisplayName } from '../naming';
import type { DesignDocument, SurfaceDesign } from '../schema/types';
import type { IssueLevel } from '../preflight/print-checks';
import { elementOffer, type FinishOffer } from './finish-rules';
import { designFinishes, FINISH_PHOTO_TEXT, FINISH_PROVISIONAL_ADVICE, FINISH_TRANSPARENCY_TEXT, finishMissingText, isOpaquePhoto, notPrintedText, sideFinish } from './finish-summary';

/**
 * Print Check for finishes (BC-3). Advice only, except `finish-missing`, which approval also
 * blocks (D7, U2: approval/approval.ts). No production limit is invented (U3): the measured checks
 * (thin lines, narrow gaps, small text, near the trim, coverage) stay dormant while the supplier's
 * values are null in finish-data.json, and one labelled provisional note stands in for them.
 */

export type FinishIssueKind = 'finish-missing' | 'finish-provisional-advice' | 'finish-photo' | 'finish-transparency' | 'finish-not-printed';

export interface FinishIssue {
  kind: FinishIssueKind;
  level: IssueLevel;
  elementId: string | null;
  subject: string;
  title: string;
  detail: string;
}

/** The finish issues of one side; the design-wide `finish-missing` goes on the finish's first side. */
export function finishIssues(surface: SurfaceDesign, document: DesignDocument, offers: readonly FinishOffer[]): FinishIssue[] {
  if (offers.length === 0 && !surface.elements.some((e) => e.finish !== undefined && !e.hidden)) return [];
  const issues: FinishIssue[] = [];
  const side = sideFinish(surface, offers);
  const offer = elementOffer(offers);
  const name = (id: string) => `“${elementDisplayName(surface.elements.find((e) => e.id === id)!, document)}”`;

  const all = designFinishes(document, offers);
  if (all.missing && offer && offer.sides[0] === surface.id) {
    issues.push({ kind: 'finish-missing', level: 'serious', elementId: null, subject: surface.label, title: `Nothing marked for ${offer.noun}`, detail: finishMissingText(offer) });
  }
  for (const element of side.notPrinted) {
    issues.push({ kind: 'finish-not-printed', level: 'warning', elementId: element.id, subject: elementDisplayName(element, document), title: 'Finish not printed here', detail: `${name(element.id)}: ${notPrintedText(offer, surface.label)}` });
  }
  for (const element of side.printed) {
    if (isOpaquePhoto(element, document)) issues.push({ kind: 'finish-photo', level: 'warning', elementId: element.id, subject: elementDisplayName(element, document), title: 'Finish on a photo', detail: `${name(element.id)}: ${FINISH_PHOTO_TEXT}` });
    if (element.opacity < 1) issues.push({ kind: 'finish-transparency', level: 'notice', elementId: element.id, subject: elementDisplayName(element, document), title: 'Partly transparent finish', detail: `${name(element.id)}: ${FINISH_TRANSPARENCY_TEXT}` });
  }
  if (side.printed.length > 0 || side.flood) {
    issues.push({ kind: 'finish-provisional-advice', level: 'notice', elementId: null, subject: surface.label, title: 'Finish advice (provisional)', detail: FINISH_PROVISIONAL_ADVICE });
  }
  return issues;
}
