import type { SurfaceDesign } from '../schema/types';
import type { ProofTexts } from '../preflight/proof-export';
import type { ArtworkFinish } from './finish-render';
import { FINISH_DATA, type FinishOffer } from './finish-rules';
import { countText, FOIL_APPROXIMATE, inkUnderFoilText, sideFinish } from './finish-summary';
import { formatCoverage } from './plate-maths';

/**
 * Finishes on the proof (BC-3): after each side with a finish, a panel with its finish plate
 * (black = finish, knock-outs included), and footer lines with what is finished and how much of
 * the card it covers. Proof panels only — no plate file to download (U6): the production plate's
 * format, resolution and DPI are pending the supplier. A design without finishes gets exactly
 * the panels and words it had before BC-3.
 */

export interface ProofSheet {
  surface: SurfaceDesign;
  /** How the panel's artwork is drawn; undefined = as before BC-3. */
  finish: ArtworkFinish | undefined;
  /** The finish this panel is the plate of, or null for the side's artwork. */
  plate: FinishOffer | null;
}

export function proofSheets(surfaces: readonly SurfaceDesign[], offers: readonly FinishOffer[]): ProofSheet[] {
  if (offers.length === 0) return surfaces.map((surface) => ({ surface, finish: undefined, plate: null }));
  const sheets: ProofSheet[] = [];
  for (const surface of surfaces) {
    sheets.push({ surface, finish: { view: 'look', offers }, plate: null });
    const side = sideFinish(surface, offers);
    const plate = side.flood ?? (side.printed.length > 0 ? side.offer : null);
    if (plate) sheets.push({ surface, finish: { view: 'plate', offers }, plate });
  }
  return sheets;
}

/**
 * The proof's words with its finish panels: the base texts are per side (proof-texts.ts), so each
 * plate panel gets its own label, and the footer gains the finish lines. `coverage` is the share
 * of the trim each plate panel covers (from its rendered pixels), null where it couldn't be read.
 */
export function withFinishTexts(base: ProofTexts, sheets: readonly ProofSheet[], coverage: readonly (number | null)[]): ProofTexts {
  // Nothing finished (no plate panel): the proof's words are exactly those of a design without finishes.
  if (!sheets.some((s) => s.plate)) return base;
  let sideIndex = -1;
  const sides = sheets.map((sheet) => {
    if (!sheet.plate) {
      sideIndex += 1;
      return base.sides[sideIndex] ?? { label: sheet.surface.label, note: '' };
    }
    return { label: `${sheet.surface.label} · ${sheet.plate.label} plate`, note: `Black = ${sheet.plate.noun} · for checking, not a production plate` };
  });
  const lines: string[] = [];
  sheets.forEach((sheet, i) => {
    if (!sheet.plate) return;
    const side = sheet.surface.label.toLowerCase();
    const share = coverage[i];
    const covered = share === null || share === undefined ? '' : `, ${formatCoverage(share)} of the card`;
    if (sheet.plate.mode === 'flood') lines.push(`${sheet.plate.label} on the ${side}: the whole side${covered}.`);
    else lines.push(`${sheet.plate.label} on the ${side}: ${countText(sideFinish(sheet.surface, sheet.finish?.offers ?? []).printed.length)}${covered}.`);
  });
  const offers = sheets.find((s) => s.finish)?.finish?.offers ?? [];
  if (offers.some((o) => o.kind === 'foil')) {
    lines.push(FOIL_APPROXIMATE);
    const ink = inkUnderFoilText();
    if (ink) lines.push(ink);
  }
  if (sheets.some((s) => s.plate?.mode === 'flood') && FINISH_DATA.flood.extent === null) lines.push('Hatched edge on a coated side: whether the coat runs into the bleed is pending supplier confirmation.');
  lines.push('Finish limits are provisional until your printer confirms them.');
  // Finish lines go after the first (the "proof only" line) and the identity line.
  const head = base.lines.slice(0, 2);
  return { ...base, sides, lines: [...head, ...lines, ...base.lines.slice(2)] };
}

/**
 * The share of a plate panel's trim that is finish (black), from its pixels; null when the canvas
 * can't be read. Pixels are thresholded at 50 %, as the plate is.
 */
export function plateCanvasCoverage(canvas: HTMLCanvasElement, trim: { x: number; y: number; width: number; height: number }): number | null {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const x = Math.max(0, Math.floor(trim.x));
    const y = Math.max(0, Math.floor(trim.y));
    const w = Math.min(canvas.width - x, Math.ceil(trim.width));
    const h = Math.min(canvas.height - y, Math.ceil(trim.height));
    if (w <= 0 || h <= 0) return null;
    const data = ctx.getImageData(x, y, w, h).data;
    let on = 0;
    for (let i = 0; i < data.length; i += 4) {
      const onWhite = 255 - (data[i + 3]! / 255) * (255 - (data[i]! + data[i + 1]! + data[i + 2]!) / 3);
      if (onWhite < 128) on += 1;
    }
    return on / (w * h);
  } catch {
    return null;
  }
}
