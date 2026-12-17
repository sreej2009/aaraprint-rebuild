import type { CartLine } from '@/features/cart/cart';
import type { DesignApproval } from '@/features/studio/persistence/records';

/**
 * Order snapshot and email outbox foundation (M5, CALENDARS_AWARDS_ORDER_ARTWORK_PLAN.md §5).
 *
 * Nothing here places, takes payment for or sends anything. Checkout and the backend are M6. These
 * types fix what an order records at the moment it is placed, so that a later edit to the design
 * can't change what is produced, and how the confirmation email is queued and sent safely.
 *
 * Times are ms since the epoch. Money is integer paise ("cents"), as in the catalogue.
 */

export interface OrderCustomer {
  readonly name: string;
  readonly email: string;
  /** Null when the customer gave none. */
  readonly phone: string | null;
}

export interface OrderAddress {
  readonly line1: string;
  readonly line2: string | null;
  readonly city: string;
  readonly state: string;
  readonly postalCode: string;
  readonly country: string;
}

/** A selected option in words, as the catalogue names it ("Size": "15 × 10 in"). */
export interface OrderOption {
  readonly name: string;
  readonly value: string;
}

/**
 * A production file in **private** storage: a storage key, never a URL. `print-artwork` is what
 * is printed; `cutline` is the cutting path of a die-cut product, always a separate file.
 * `format` names the file format agreed with the printer, or null while it is pending (D8).
 */
export interface ArtworkFileRef {
  readonly role: 'print-artwork' | 'cutline';
  /** The design side it belongs to ("front", "back"). */
  readonly surfaceId: string;
  readonly storageKey: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly mediaType: string;
  readonly format: string | null;
}

/** The approved design version as stored (persistence `VersionRecord`), for freezing its content. */
export interface ApprovedVersion {
  readonly versionId: string;
  readonly fingerprint: string;
  readonly document: unknown;
}

/** One line to order: the cart line, the approval it came from and its production files. */
export interface OrderLineInput {
  readonly cartLine: CartLine;
  readonly approval: DesignApproval;
  readonly approvedVersion: ApprovedVersion;
  /** The selected options in words, resolved from the catalogue when the order is placed. */
  readonly options: readonly OrderOption[];
  /** Die-cut products need a cutline file for every printed side. */
  readonly requiresCutline: boolean;
  readonly artwork: readonly ArtworkFileRef[];
}

export interface OrderSnapshotInput {
  /** Issued by the order backend (M6). Never generated here. */
  readonly orderId: string;
  readonly placedAt: number;
  readonly customer: OrderCustomer;
  /** Null until checkout (M6) collects one. */
  readonly deliveryAddress: OrderAddress | null;
  readonly lines: readonly OrderLineInput[];
}

export interface OrderSnapshotLine {
  readonly lineId: string;
  readonly productSlug: string;
  readonly productId: string;
  readonly productName: string;
  readonly variantId: string;
  readonly sku: string;
  readonly quantity: number;
  readonly unitPriceCents: number;
  readonly totalPriceCents: number;
  readonly optionsLabel: string;
  readonly options: readonly OrderOption[];
  /** The product configuration exactly as approved. */
  readonly configuration: CartLine['configuration'];
  readonly design: {
    readonly designId: string;
    readonly versionId: string;
    readonly name: string;
    readonly approvedAt: number;
    readonly fingerprint: string;
    /** SHA-256 of the approved version's document (canonical JSON): the exact artwork ordered. */
    readonly documentSha256: string;
  };
  readonly requiresCutline: boolean;
  readonly artwork: readonly ArtworkFileRef[];
}

/**
 * An order as placed. Deep-frozen plain JSON. `contentSha256` covers everything else, so any later
 * change, however small, is detected by `verifyOrderSnapshot`.
 */
export interface OrderSnapshot {
  readonly format: 'aaraprint.order-snapshot';
  readonly version: 1;
  readonly orderId: string;
  readonly placedAt: number;
  readonly currency: 'INR';
  readonly customer: OrderCustomer;
  readonly deliveryAddress: OrderAddress | null;
  readonly lines: readonly OrderSnapshotLine[];
  /** The sum of the line totals. Shipping and taxes are added by checkout (M6), not here. */
  readonly itemsSubtotalCents: number;
  readonly contentSha256: string;
}

export interface EmailAddress {
  readonly address: string;
  readonly name: string | null;
}

/**
 * A file to deliver with an email. The bytes are not embedded: the mail adapter (M6) reads them
 * from private storage by `storageKey` when it sends. `delivery` says whether the file is attached
 * or sent as a secure, expiring link because it is too large to attach.
 */
export interface EmailAttachment {
  readonly filename: string;
  readonly mediaType: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly storageKey: string;
  readonly delivery: 'attachment' | 'secure-link';
}

export interface EmailMessage {
  readonly to: readonly EmailAddress[];
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  /** Only files delivered as attachments; linked files appear in the text and HTML. */
  readonly attachments: readonly EmailAttachment[];
  readonly headers: Readonly<Record<string, string>>;
}

export type EmailKind = 'order-confirmation' | 'production-notice';
