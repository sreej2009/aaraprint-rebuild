import { contentSha256, frozenCopy, isSha256 } from './hash';
import type { ArtworkFileRef, OrderLineInput, OrderSnapshot, OrderSnapshotInput, OrderSnapshotLine } from './types';

/**
 * Freezing an order (plan §5): the approved design version, the configuration, variant, SKU,
 * quantity, prices, customer details and production files as they are when the order is placed.
 *
 * Nothing is filled in or guessed. Every value comes from the input, and the input is refused,
 * with every reason, when something is missing or doesn't match the approval: an order must
 * reproduce exactly what the customer approved.
 */

export type SnapshotResult = { readonly ok: true; readonly snapshot: OrderSnapshot } | { readonly ok: false; readonly problems: readonly string[] };

const text = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const count = (v: unknown, min = 0): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min;
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
const PHONE = /^\+?[0-9][0-9 -]{5,19}$/;
/** Order ids come from the backend; whatever its format, they must be safe in keys, file names and subjects. */
export const ORDER_ID = /^[A-Za-z0-9][A-Za-z0-9-]{3,63}$/;
const SURFACE = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** A private storage key: a relative path of safe segments, never a URL or an absolute path. */
export function isPrivateStorageKey(key: unknown): key is string {
  if (typeof key !== 'string' || key.length === 0 || key.length > 512) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(key) || key.startsWith('/') || key.startsWith('\\') || key.includes('\\')) return false;
  return key.split('/').every((segment) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(segment) && segment !== '..' && !segment.includes('..'));
}

function artworkProblems(files: readonly ArtworkFileRef[], requiresCutline: boolean, where: string): string[] {
  const problems: string[] = [];
  if (!Array.isArray(files) || files.length === 0) return [`${where}: no production artwork.`];
  const seen = new Set<string>();
  for (const [i, f] of files.entries()) {
    const at = `${where}, file ${i + 1}`;
    if (f.role !== 'print-artwork' && f.role !== 'cutline') problems.push(`${at}: unknown role.`);
    if (!SURFACE.test(f.surfaceId ?? '')) problems.push(`${at}: no design side.`);
    if (!isPrivateStorageKey(f.storageKey)) problems.push(`${at}: the storage key must be a private storage path, not a URL.`);
    if (!isSha256(f.sha256)) problems.push(`${at}: no SHA-256 of its content.`);
    if (!count(f.bytes, 1)) problems.push(`${at}: no size.`);
    if (!text(f.mediaType, 100)) problems.push(`${at}: no media type.`);
    if (!(f.format === null || text(f.format, 100))) problems.push(`${at}: the format must be named or null (pending).`);
    const key = `${f.role}:${f.surfaceId}`;
    if (seen.has(key)) problems.push(`${at}: a second ${f.role} file for side "${f.surfaceId}".`);
    seen.add(key);
  }
  const printed = new Set(files.filter((f) => f.role === 'print-artwork').map((f) => f.surfaceId));
  const cut = new Set(files.filter((f) => f.role === 'cutline').map((f) => f.surfaceId));
  if (printed.size === 0) problems.push(`${where}: no print artwork.`);
  if (requiresCutline) {
    for (const side of printed) if (!cut.has(side)) problems.push(`${where}: side "${side}" is die-cut but has no cutline file.`);
  } else if (cut.size > 0) {
    problems.push(`${where}: has a cutline file but the product isn't die-cut.`);
  }
  for (const side of cut) if (!printed.has(side)) problems.push(`${where}: a cutline for side "${side}", which has no print artwork.`);
  return problems;
}

function lineProblems(line: OrderLineInput, index: number): string[] {
  const where = `Line ${index + 1}`;
  const { cartLine: c, approval: a, approvedVersion: v } = line;
  if (!c || !a || !v) return [`${where}: the cart line, its approval and the approved version are all required.`];
  const problems: string[] = [];
  for (const [name, value] of [['lineId', c.lineId], ['productSlug', c.productSlug], ['productId', c.productId], ['productName', c.productName], ['variantId', c.variantId], ['sku', c.sku]] as const) {
    if (!text(value)) problems.push(`${where}: no ${name}.`);
  }
  if (!count(c.quantity, 1)) problems.push(`${where}: no quantity.`);
  if (!count(c.unitPriceCents) || !count(c.totalPriceCents)) problems.push(`${where}: no price.`);
  if (!c.configuration || typeof c.configuration !== 'object') problems.push(`${where}: no product configuration.`);
  if (!c.design || !text(c.design.designId) || !text(c.design.versionId) || !text(c.design.fingerprint)) problems.push(`${where}: no approved design.`);
  // The line must be exactly what was approved, and the version must be the approved one.
  if (c.design && a.versionId !== c.design.versionId) problems.push(`${where}: the cart line isn't for the approved version of the design.`);
  if (c.design && a.fingerprint !== c.design.fingerprint) problems.push(`${where}: the design changed after it was approved.`);
  if (a.variantId !== c.variantId || a.sku !== c.sku || a.quantity !== c.quantity) problems.push(`${where}: the product choices changed after the design was approved.`);
  if (v.versionId !== a.versionId || v.fingerprint !== a.fingerprint) problems.push(`${where}: the stored version isn't the approved one.`);
  if (v.document === undefined || v.document === null) problems.push(`${where}: the approved version has no design document.`);
  if (!Array.isArray(line.options) || !line.options.every((o) => text(o?.name) && text(o?.value))) problems.push(`${where}: every selected option needs a name and a value.`);
  if (typeof line.requiresCutline !== 'boolean') problems.push(`${where}: whether the product is die-cut is unknown.`);
  else problems.push(...artworkProblems(line.artwork, line.requiresCutline, where));
  return problems;
}

/** Every reason the input can't become an order snapshot; empty when it can. */
export function orderInputProblems(input: OrderSnapshotInput): string[] {
  const problems: string[] = [];
  if (!ORDER_ID.test(input?.orderId ?? '')) problems.push('The order id is missing or contains characters other than letters, digits and hyphens.');
  if (!count(input?.placedAt, 1)) problems.push('The order has no time.');
  const customer = input?.customer;
  if (!customer || !text(customer.name)) problems.push('The customer has no name.');
  if (!customer || typeof customer.email !== 'string' || customer.email.length > 254 || !EMAIL.test(customer.email)) problems.push('The customer has no valid email address.');
  if (customer && !(customer.phone === null || (typeof customer.phone === 'string' && PHONE.test(customer.phone)))) problems.push('The customer’s phone number isn’t valid.');
  const address = input?.deliveryAddress;
  if (address !== null && address !== undefined) {
    for (const field of ['line1', 'city', 'state', 'postalCode', 'country'] as const) if (!text(address[field])) problems.push(`The delivery address has no ${field}.`);
    if (!(address.line2 === null || text(address.line2))) problems.push('The delivery address’s second line must be text or null.');
  } else if (address === undefined) {
    problems.push('The delivery address must be given, or null until checkout collects it.');
  }
  if (!Array.isArray(input?.lines) || input.lines.length === 0) {
    problems.push('The order has no lines.');
  } else {
    const ids = new Set<string>();
    for (const [i, line] of input.lines.entries()) {
      problems.push(...lineProblems(line, i));
      const id = line?.cartLine?.lineId;
      if (id && ids.has(id)) problems.push(`Line ${i + 1}: the same design version is ordered twice.`);
      if (id) ids.add(id);
    }
  }
  return problems;
}

async function snapshotLine(line: OrderLineInput): Promise<OrderSnapshotLine> {
  const c = line.cartLine;
  return {
    lineId: c.lineId,
    productSlug: c.productSlug,
    productId: c.productId,
    productName: c.productName,
    variantId: c.variantId,
    sku: c.sku,
    quantity: c.quantity,
    unitPriceCents: c.unitPriceCents,
    totalPriceCents: c.totalPriceCents,
    optionsLabel: c.optionsLabel,
    options: line.options.map(({ name, value }) => ({ name, value })),
    configuration: c.configuration,
    design: {
      designId: c.design.designId,
      versionId: c.design.versionId,
      name: c.design.name,
      approvedAt: line.approval.approvedAt,
      fingerprint: c.design.fingerprint,
      documentSha256: await contentSha256(line.approvedVersion.document),
    },
    requiresCutline: line.requiresCutline,
    artwork: line.artwork.map((f) => ({ role: f.role, surfaceId: f.surfaceId, storageKey: f.storageKey, sha256: f.sha256, bytes: f.bytes, mediaType: f.mediaType, format: f.format })),
  };
}

/** The frozen snapshot of an order, or every reason it can't be made. */
export async function createOrderSnapshot(input: OrderSnapshotInput): Promise<SnapshotResult> {
  const problems = orderInputProblems(input);
  if (problems.length > 0) return { ok: false, problems };
  const lines = await Promise.all(input.lines.map(snapshotLine));
  const body = {
    format: 'aaraprint.order-snapshot' as const,
    version: 1 as const,
    orderId: input.orderId,
    placedAt: input.placedAt,
    currency: 'INR' as const,
    customer: { name: input.customer.name.trim(), email: input.customer.email.trim(), phone: input.customer.phone },
    deliveryAddress: input.deliveryAddress,
    lines,
    itemsSubtotalCents: lines.reduce((sum, l) => sum + l.totalPriceCents, 0),
  };
  return { ok: true, snapshot: frozenCopy({ ...body, contentSha256: await contentSha256(body) }) };
}

/** Whether a snapshot is exactly as it was made: its hash matches its content. */
export async function verifyOrderSnapshot(snapshot: OrderSnapshot): Promise<boolean> {
  if (!snapshot || snapshot.format !== 'aaraprint.order-snapshot' || !isSha256(snapshot.contentSha256)) return false;
  const { contentSha256: stored, ...body } = snapshot;
  return (await contentSha256(body)) === stored;
}

/**
 * Whether an approved design version is still the one an order line froze. A later edit makes a
 * new version and leaves the ordered one alone; this confirms the ordered one is untouched.
 */
export async function matchesOrderedDesign(line: OrderSnapshotLine, version: { versionId: string; document: unknown }): Promise<boolean> {
  return version.versionId === line.design.versionId && (await contentSha256(version.document)) === line.design.documentSha256;
}
