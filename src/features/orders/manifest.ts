import type { ArtworkFileRef, EmailAttachment, OrderSnapshot } from './types';

/**
 * The production manifest: every file the printer needs for an order, tied to the order id and
 * the snapshot hash, with print artwork and cutlines listed as separate layers. A cutline is
 * never part of the print artwork, and a cutline file is never printed.
 */

export interface ManifestFile {
  readonly lineId: string;
  readonly role: ArtworkFileRef['role'];
  /** `print` is printed; `cut` is the cutting path only. */
  readonly layer: 'print' | 'cut';
  readonly surfaceId: string;
  readonly storageKey: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly mediaType: string;
  /** Null while the file format is pending the printer's confirmation (D8). */
  readonly format: string | null;
  /** The name the file is delivered under. */
  readonly filename: string;
}

export interface ProductionManifest {
  readonly format: 'aaraprint.production-manifest';
  readonly version: 1;
  readonly orderId: string;
  readonly snapshotSha256: string;
  readonly placedAt: number;
  readonly lines: readonly {
    readonly lineId: string;
    readonly productSlug: string;
    readonly productName: string;
    readonly sku: string;
    readonly quantity: number;
    readonly optionsLabel: string;
    readonly designId: string;
    readonly versionId: string;
    readonly designDocumentSha256: string;
    readonly requiresCutline: boolean;
  }[];
  readonly files: readonly ManifestFile[];
  /** Decisions that still affect the files (for example D8 while any format is unconfirmed). */
  readonly pendingDecisions: readonly string[];
}

const EXTENSIONS: Readonly<Record<string, string>> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/tiff': 'tif',
  'image/svg+xml': 'svg',
  'application/dxf': 'dxf',
  'application/postscript': 'eps',
};

function filenameFor(orderId: string, lineIndex: number, file: ArtworkFileRef): string {
  const ext = EXTENSIONS[file.mediaType] ?? 'bin';
  return `${orderId}-line${lineIndex + 1}-${file.surfaceId}-${file.role === 'cutline' ? 'cutline' : 'print'}.${ext}`;
}

export function buildProductionManifest(snapshot: OrderSnapshot): ProductionManifest {
  const files = snapshot.lines.flatMap((line, index) =>
    line.artwork.map(
      (file): ManifestFile => ({
        lineId: line.lineId,
        role: file.role,
        layer: file.role === 'cutline' ? 'cut' : 'print',
        surfaceId: file.surfaceId,
        storageKey: file.storageKey,
        sha256: file.sha256,
        bytes: file.bytes,
        mediaType: file.mediaType,
        format: file.format,
        filename: filenameFor(snapshot.orderId, index, file),
      }),
    ),
  );
  return {
    format: 'aaraprint.production-manifest',
    version: 1,
    orderId: snapshot.orderId,
    snapshotSha256: snapshot.contentSha256,
    placedAt: snapshot.placedAt,
    lines: snapshot.lines.map((l) => ({
      lineId: l.lineId,
      productSlug: l.productSlug,
      productName: l.productName,
      sku: l.sku,
      quantity: l.quantity,
      optionsLabel: l.optionsLabel,
      designId: l.design.designId,
      versionId: l.design.versionId,
      designDocumentSha256: l.design.documentSha256,
      requiresCutline: l.requiresCutline,
    })),
    files,
    pendingDecisions: files.some((f) => f.format === null) ? ['D8: production file format to be confirmed with the printer'] : [],
  };
}

/**
 * How each manifest file goes with an email: attached up to `maxAttachmentBytes` in total (mail
 * providers limit message size), and as a secure, expiring link beyond that. Files are taken in
 * manifest order, so the result is the same every time.
 */
export function attachmentsFor(manifest: ProductionManifest, { maxAttachmentBytes }: { maxAttachmentBytes: number }): EmailAttachment[] {
  let budget = Math.max(0, maxAttachmentBytes);
  return manifest.files.map((file) => {
    const attach = file.bytes <= budget;
    if (attach) budget -= file.bytes;
    return { filename: file.filename, mediaType: file.mediaType, bytes: file.bytes, sha256: file.sha256, storageKey: file.storageKey, delivery: attach ? 'attachment' : 'secure-link' };
  });
}
