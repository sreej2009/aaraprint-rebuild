import { createRoot } from 'react-dom/client';
import { setAssetSource } from '@/features/studio/assets/asset-library';
import type { ArtworkFinish, FinishView } from '@/features/studio/finishes/finish-render';
import { elementOfferFor, floodOfferFor, type FinishOffer } from '@/features/studio/finishes/finish-rules';
import { printBoxes } from '@/features/studio/geometry/boxes';
import type { DesignRepository } from '@/features/studio/persistence/repository';
import { referencedAssetIds } from '@/features/studio/schema/assets';
import type { DesignDocument, SurfaceDesign } from '@/features/studio/schema/types';
import { isSurfaceEmpty } from '@/features/studio/shell/side-rules';
import { withPngDpi } from './png-dpi';
import { PrintStage } from './print-stage';

/**
 * The files a vendor prints from, made from the approved design with the Studio's own drawing
 * (canvas/artwork.tsx): one PNG per designed side, bleed included, at the design's print
 * resolution, without guides. Where the design has no background the file is transparent.
 *
 * Foil and spot UV sides get two files: the ink without the finish, and the finish plate in black.
 * The format printers want (D8) is still open; PNG at real size works until then.
 */

export interface PrintFile {
  readonly role: 'print-artwork' | 'finish-plate';
  readonly surfaceId: string;
  readonly surfaceLabel: string;
  readonly blob: Blob;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly dpi: number;
}

/** The most browsers draw reliably; larger sides are made at a lower resolution. */
const MAX_SIDE_PX = 12_000;
const MAX_AREA_PX = 100_000_000;

export function printResolution(width: number, height: number): number {
  return Math.min(1, MAX_SIDE_PX / Math.max(width, height), Math.sqrt(MAX_AREA_PX / (width * height)));
}

function draw(surface: SurfaceDesign, finish: ArtworkFinish | undefined): Promise<HTMLCanvasElement> {
  const host = window.document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
  window.document.body.append(host);
  const root = createRoot(host);
  const { bleed } = printBoxes(surface.print);
  return new Promise<HTMLCanvasElement>((resolve, reject) => {
    root.render(
      <PrintStage
        surface={surface}
        finish={finish}
        resolution={printResolution(bleed.width, bleed.height)}
        onDrawn={(canvas) => resolve(canvas)}
        onTimeout={() => reject(new Error('A font or picture in your design didn’t load. Check your connection and try again.'))}
      />,
    );
  }).finally(() => {
    root.unmount();
    host.remove();
  });
}

async function pngOf(canvas: HTMLCanvasElement, dpi: number): Promise<Blob> {
  const drawn = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!drawn) throw new Error('This browser couldn’t make the print file.');
  return new Blob([withPngDpi(new Uint8Array(await drawn.arrayBuffer()), dpi) as BlobPart], { type: 'image/png' });
}

/** A small picture of a print file, for a design approved before its own thumbnail could be made. */
export async function pictureOf(png: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(png);
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    const canvas = window.document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function renderPrintFiles(document: DesignDocument, offers: readonly FinishOffer[], repository: DesignRepository): Promise<PrintFile[]> {
  for (const assetId of referencedAssetIds(document)) {
    if (!(await repository.getAsset(assetId))) throw new Error('A picture in your design is no longer on this device. Open the design and add it again.');
  }
  setAssetSource(repository);
  const files: PrintFile[] = [];
  for (const surface of document.surfaces.filter((s) => !isSurfaceEmpty(s))) {
    const finished = Boolean(elementOfferFor(offers, surface.id) ?? floodOfferFor(offers, surface.id));
    const views: { role: PrintFile['role']; view: FinishView | null }[] = finished
      ? [
          { role: 'print-artwork', view: 'ink' },
          { role: 'finish-plate', view: 'plate' },
        ]
      : [{ role: 'print-artwork', view: null }];
    for (const { role, view } of views) {
      const canvas = await draw(surface, view ? { view, offers } : undefined);
      const dpi = Math.round((surface.print.dpi * canvas.width) / printBoxes(surface.print).bleed.width);
      files.push({ role, surfaceId: surface.id, surfaceLabel: surface.label, blob: await pngOf(canvas, dpi), widthPx: canvas.width, heightPx: canvas.height, dpi });
    }
  }
  if (files.length === 0) throw new Error('This design is empty.');
  return files;
}
