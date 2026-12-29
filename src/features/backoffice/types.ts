import type { OrderSnapshot } from '@/features/orders/types';

/**
 * Orders, vendors and vendor jobs (admin and vendor pages). Everything goes through `BackOffice`
 * (office.ts). Today its only storage is this browser (local-db.ts): a free demo without a server,
 * so what is entered on one device isn't seen on another, and its logins only separate the pages.
 * A server with real accounts replaces the storage, not the pages.
 */

export interface Vendor {
  readonly id: string;
  readonly name: string;
  readonly contactName: string;
  readonly phone: string;
  readonly email: string;
  readonly city: string;
  /** What the vendor signs in with; unique, lower case. */
  readonly loginId: string;
  /** Categories the vendor makes every product of. */
  readonly categorySlugs: readonly string[];
  /** Single products the vendor makes besides those categories. */
  readonly productSlugs: readonly string[];
  /** A switched-off vendor can't sign in or be given new work. */
  readonly active: boolean;
  readonly createdAt: number;
}

export type VendorInput = Omit<Vendor, 'id' | 'createdAt'>;

export const JOB_STATUSES = ['assigned', 'accepted', 'printing', 'ready', 'dispatched', 'declined'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_LABELS: Record<JobStatus, string> = {
  assigned: 'Waiting for vendor',
  accepted: 'Accepted',
  printing: 'Printing',
  ready: 'Ready',
  dispatched: 'Dispatched',
  declined: 'Declined',
};

/** What a vendor may do next with a job. */
export const NEXT_STATUSES: Record<JobStatus, readonly JobStatus[]> = {
  assigned: ['accepted', 'declined'],
  accepted: ['printing', 'declined'],
  printing: ['ready'],
  ready: ['dispatched'],
  dispatched: [],
  declined: [],
};

export interface JobEvent {
  readonly status: JobStatus;
  readonly at: number;
  readonly note: string | null;
}

export interface Assignment {
  readonly vendorId: string;
  readonly assignedAt: number;
  /** From the team to the vendor. */
  readonly instructions: string;
  /** `YYYY-MM-DD`, or null. */
  readonly neededBy: string | null;
  readonly status: JobStatus;
  readonly history: readonly JobEvent[];
}

/** A file made from the approved design when the order was placed. */
export interface OrderFile {
  readonly key: string;
  readonly lineId: string;
  readonly role: 'print-artwork' | 'finish-plate';
  readonly surfaceLabel: string;
  readonly fileName: string;
  readonly bytes: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly dpi: number;
}

export interface OfficeOrder {
  readonly orderId: string;
  /** Exactly what was ordered; never changed afterwards. */
  readonly snapshot: OrderSnapshot;
  readonly customerNote: string;
  readonly files: readonly OrderFile[];
  /** A small picture of each line's approved design, by line id. */
  readonly thumbnails: Readonly<Record<string, string>>;
  /** By line id. */
  readonly assignments: Readonly<Record<string, Assignment>>;
  readonly closed: 'delivered' | 'cancelled' | null;
}

export type OrderStage = 'new' | 'with-vendors' | 'ready' | 'dispatched' | 'delivered' | 'cancelled';

export const STAGE_LABELS: Record<OrderStage, string> = {
  new: 'Needs a vendor',
  'with-vendors': 'With vendors',
  ready: 'Ready',
  dispatched: 'Dispatched',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** Where an order stands, from its lines: the line that is furthest behind decides. */
export function orderStage(order: Pick<OfficeOrder, 'snapshot' | 'assignments' | 'closed'>): OrderStage {
  if (order.closed) return order.closed;
  const statuses = order.snapshot.lines.map((l) => order.assignments[l.lineId]?.status ?? 'declined');
  if (statuses.includes('declined')) return 'new';
  if (statuses.every((s) => s === 'dispatched')) return 'dispatched';
  if (statuses.every((s) => s === 'ready' || s === 'dispatched')) return 'ready';
  return 'with-vendors';
}

/**
 * One order line as its vendor sees it: what to make, by when, and the files. The customer's name,
 * contact details, address and prices are left out on purpose.
 */
export interface VendorJob {
  readonly orderId: string;
  readonly lineId: string;
  readonly productName: string;
  readonly sku: string;
  readonly options: readonly { readonly name: string; readonly value: string }[];
  readonly quantity: number;
  readonly thumbnail: string | null;
  readonly files: readonly OrderFile[];
  readonly assignment: Assignment;
}

/** Whether a vendor makes a product: its whole category, or the product itself. */
export function vendorMakes(vendor: Pick<Vendor, 'categorySlugs' | 'productSlugs'>, product: { slug: string; categorySlug: string | null }): boolean {
  return vendor.productSlugs.includes(product.slug) || (product.categorySlug !== null && vendor.categorySlugs.includes(product.categorySlug));
}
