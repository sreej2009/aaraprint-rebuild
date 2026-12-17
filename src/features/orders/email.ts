import { business } from '@/config/business';
import { formatINR } from '@/lib/format';
import { attachmentsFor, type ProductionManifest } from './manifest';
import type { EmailAddress, EmailAttachment, EmailMessage, OrderSnapshot } from './types';

/**
 * The order emails' content (plan §5): the customer's order confirmation, and the production
 * notice for the team that prints it. Both list the order exactly as the snapshot froze it.
 *
 * They state only what the snapshot holds: no payment status, delivery date or dispatch promise,
 * which checkout and production decide (M6). Building an email sends nothing; the outbox does,
 * and only once the mail provider confirms it.
 *
 * Artwork goes as attachments within the size budget, and otherwise as secure, expiring links that
 * the caller issues from private storage. A storage key is never shown, and nothing points at a
 * public file.
 */

export interface SecureLink {
  readonly url: string;
  readonly expiresAt: number;
}

export interface EmailOptions {
  /** Issued for every file that goes as a link, keyed by storage key. */
  readonly links: ReadonlyMap<string, SecureLink>;
  /** Total attachment size allowed; larger files go as links. */
  readonly maxAttachmentBytes: number;
}

export type EmailResult = { readonly ok: true; readonly message: EmailMessage } | { readonly ok: false; readonly problems: readonly string[] };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Dates in India time, written out so they read the same in every mail client. */
export function formatOrderTime(ms: number): string {
  return `${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(ms)} IST`;
}

/** Problems with the links for linked files: every one needs an https link that doesn't reveal its key. */
function linkProblems(attachments: readonly EmailAttachment[], links: ReadonlyMap<string, SecureLink>, now: number): string[] {
  const problems: string[] = [];
  for (const a of attachments) {
    if (a.delivery !== 'secure-link') continue;
    const link = links.get(a.storageKey);
    if (!link) {
      problems.push(`${a.filename} is too large to attach and has no secure link.`);
      continue;
    }
    let url: URL | null = null;
    try {
      url = new URL(link.url);
    } catch {
      url = null;
    }
    if (!url || url.protocol !== 'https:') problems.push(`${a.filename}: the link must be an https link.`);
    else if (link.url.includes(a.storageKey) || decodeURIComponent(link.url).includes(a.storageKey)) problems.push(`${a.filename}: the link must use an access token, not the storage path.`);
    if (!(link.expiresAt > now)) problems.push(`${a.filename}: the link has already expired.`);
  }
  return problems;
}

interface Section {
  readonly text: string;
  readonly html: string;
}

function itemsSection(snapshot: OrderSnapshot): Section {
  const text = snapshot.lines.map((l, i) => [`${i + 1}. ${l.productName}`, ...l.options.map((o) => `   ${o.name}: ${o.value}`), `   Quantity: ${l.quantity}`, `   Price: ${formatINR(l.totalPriceCents)}`].join('\n'));
  const html = snapshot.lines
    .map((l) => `<tr><td><strong>${escapeHtml(l.productName)}</strong>${l.options.map((o) => `<br>${escapeHtml(o.name)}: ${escapeHtml(o.value)}`).join('')}</td><td>${l.quantity}</td><td>${escapeHtml(formatINR(l.totalPriceCents))}</td></tr>`)
    .join('');
  return {
    text: `Items\n${text.join('\n\n')}\n\nItems subtotal: ${formatINR(snapshot.itemsSubtotalCents)}`,
    html: `<h2>Items</h2><table><thead><tr><th>Product</th><th>Quantity</th><th>Price</th></tr></thead><tbody>${html}</tbody></table><p>Items subtotal: <strong>${escapeHtml(formatINR(snapshot.itemsSubtotalCents))}</strong></p>`,
  };
}

function customerSection(snapshot: OrderSnapshot, title: string): Section {
  const c = snapshot.customer;
  const a = snapshot.deliveryAddress;
  const rows = [c.name, c.email, ...(c.phone ? [c.phone] : [])];
  const address = a ? [a.line1, ...(a.line2 ? [a.line2] : []), `${a.city}, ${a.state} ${a.postalCode}`, a.country] : [];
  return {
    text: [title, ...rows, ...(address.length > 0 ? ['', 'Delivery address', ...address] : [])].join('\n'),
    html: `<h2>${escapeHtml(title)}</h2><p>${rows.map(escapeHtml).join('<br>')}</p>${address.length > 0 ? `<h3>Delivery address</h3><p>${address.map(escapeHtml).join('<br>')}</p>` : ''}`,
  };
}

function artworkSection(attachments: readonly EmailAttachment[], links: ReadonlyMap<string, SecureLink>, title: string, intro: string): Section {
  const describe = (a: EmailAttachment) => (a.delivery === 'attachment' ? 'attached' : `download link, valid until ${formatOrderTime(links.get(a.storageKey)!.expiresAt)}`);
  const text = attachments.map((a) => `- ${a.filename} (${describe(a)})${a.delivery === 'secure-link' ? `\n  ${links.get(a.storageKey)!.url}` : ''}`);
  const html = attachments.map((a) => (a.delivery === 'attachment' ? `<li>${escapeHtml(a.filename)} (attached)</li>` : `<li><a href="${escapeHtml(links.get(a.storageKey)!.url)}">${escapeHtml(a.filename)}</a> (${escapeHtml(describe(a))})</li>`));
  return { text: [title, intro, ...text].join('\n'), html: `<h2>${escapeHtml(title)}</h2><p>${escapeHtml(intro)}</p><ul>${html.join('')}</ul>` };
}

function compose(parts: { to: readonly EmailAddress[]; subject: string; heading: string; intro: string; sections: readonly Section[]; attachments: readonly EmailAttachment[]; orderId: string; kind: string }): EmailMessage {
  const text = [parts.intro, ...parts.sections.map((s) => s.text), `${business.name}`].join('\n\n');
  const html = `<!DOCTYPE html><html lang="en"><body><h1>${escapeHtml(parts.heading)}</h1><p>${escapeHtml(parts.intro)}</p>${parts.sections.map((s) => s.html).join('')}<p>${escapeHtml(business.name)}</p></body></html>`;
  return {
    to: parts.to,
    subject: parts.subject,
    text,
    html,
    attachments: parts.attachments.filter((a) => a.delivery === 'attachment'),
    headers: { 'X-Aaraprint-Order': parts.orderId, 'X-Aaraprint-Email': parts.kind },
  };
}

/** The customer's order confirmation. */
export function buildOrderConfirmationEmail(snapshot: OrderSnapshot, manifest: ProductionManifest, options: EmailOptions & { now: number }): EmailResult {
  if (manifest.orderId !== snapshot.orderId || manifest.snapshotSha256 !== snapshot.contentSha256) return { ok: false, problems: ['The production manifest is for a different order or a different version of it.'] };
  const files = attachmentsFor(manifest, options).filter((a) => manifest.files.find((f) => f.storageKey === a.storageKey)?.layer === 'print');
  const problems = linkProblems(files, options.links, options.now);
  if (problems.length > 0) return { ok: false, problems };
  const lead = snapshot.customer.name.split(/\s+/)[0]!;
  return {
    ok: true,
    message: compose({
      to: [{ address: snapshot.customer.email, name: snapshot.customer.name }],
      subject: `Your ${business.name} order ${snapshot.orderId}`,
      heading: `Order ${snapshot.orderId}`,
      intro: `Hi ${lead}, thank you for your order. We have received it, and this email confirms what you ordered. Order ${snapshot.orderId}, placed on ${formatOrderTime(snapshot.placedAt)}.`,
      sections: [itemsSection(snapshot), customerSection(snapshot, 'Your details'), artworkSection(files, options.links, 'Your approved artwork', 'This is the artwork you approved. It is the artwork we will print, and later changes to the design don’t change this order.')],
      attachments: files,
      orderId: snapshot.orderId,
      kind: 'order-confirmation',
    }),
  };
}

/** The production notice for the team: every file, print and cut layers listed separately. */
export function buildProductionNoticeEmail(snapshot: OrderSnapshot, manifest: ProductionManifest, options: EmailOptions & { now: number; to: readonly EmailAddress[] }): EmailResult {
  if (manifest.orderId !== snapshot.orderId || manifest.snapshotSha256 !== snapshot.contentSha256) return { ok: false, problems: ['The production manifest is for a different order or a different version of it.'] };
  if (options.to.length === 0) return { ok: false, problems: ['The production notice has no recipient. The team’s address is set when the backend is configured (M6).'] };
  const files = attachmentsFor(manifest, options);
  const problems = linkProblems(files, options.links, options.now);
  if (problems.length > 0) return { ok: false, problems };
  const fileRows = manifest.files.map((f) => `${f.filename}: ${f.layer === 'cut' ? 'cutline (cut only, do not print)' : 'print artwork'}, side ${f.surfaceId}, ${f.format ?? 'format pending (D8)'}, SHA-256 ${f.sha256}`);
  const lines = manifest.lines.map((l, i) => `${i + 1}. ${l.productName} (${l.sku}) × ${l.quantity}${l.optionsLabel ? `, ${l.optionsLabel}` : ''}. Design ${l.designId}, approved version ${l.versionId}${l.requiresCutline ? ', die-cut' : ''}.`);
  const production: Section = {
    text: ['Production', ...lines, '', 'Files', ...fileRows, '', `Snapshot SHA-256: ${manifest.snapshotSha256}`, ...manifest.pendingDecisions.map((d) => `Pending: ${d}`)].join('\n'),
    html: `<h2>Production</h2><ol>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ol><h3>Files</h3><ul>${fileRows.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul><p>Snapshot SHA-256: ${escapeHtml(manifest.snapshotSha256)}</p>${manifest.pendingDecisions.map((d) => `<p>Pending: ${escapeHtml(d)}</p>`).join('')}`,
  };
  return {
    ok: true,
    message: compose({
      to: options.to,
      subject: `Production files: order ${snapshot.orderId}`,
      heading: `Production files for order ${snapshot.orderId}`,
      intro: `Order ${snapshot.orderId} was placed on ${formatOrderTime(snapshot.placedAt)}. Print artwork and cutlines are separate files; a cutline file is for cutting only and is never printed.`,
      sections: [production, customerSection(snapshot, 'Customer'), artworkSection(files, options.links, 'Files', 'Attached files are below the size limit; larger files are linked.')],
      attachments: files,
      orderId: snapshot.orderId,
      kind: 'production-notice',
    }),
  };
}
