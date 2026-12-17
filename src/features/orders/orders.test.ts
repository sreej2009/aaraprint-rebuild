// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CartLine } from '@/features/cart/cart';
import type { DesignApproval } from '@/features/studio/persistence/records';
import {
  artworkIntact,
  artworkStorageKey,
  ArtworkConflictError,
  attachmentsFor,
  buildOrderConfirmationEmail,
  buildProductionManifest,
  buildProductionNoticeEmail,
  createEmailOutbox,
  createMemoryArtworkStore,
  createMemoryOrderRepository,
  createMemoryOutboxStore,
  createMemoryTransport,
  createOrderSnapshot,
  matchesOrderedDesign,
  outboxKey,
  recordOrderAndQueueEmails,
  retryDelay,
  sha256Hex,
  verifyOrderSnapshot,
  type ArtworkFileRef,
  type EmailMessage,
  type MailTransport,
  type OrderLineInput,
  type OrderSnapshot,
  type OrderSnapshotInput,
  type RetryPolicy,
  type SecureLink,
} from './index';

/*
 * Test fixtures only: a fictional order with obviously fictional details (TEST order ids,
 * example.com addresses). Nothing here is real customer, order or payment data, and no email is
 * sent: the only transport is the in-memory one.
 */

const T0 = Date.UTC(2026, 11, 17, 6, 30);
const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);

const DOCUMENT = { format: 'aaraprint.design', schemaVersion: 5, surfaces: [{ id: 'front', elements: [{ id: 'e1', type: 'image' }] }], product: { configuration: { options: { size: '15x10' }, quantity: 1 } } };

function cartLine(over: Partial<CartLine> = {}): CartLine {
  return {
    lineId: 'design-1:version-3',
    productSlug: 'test-die-cut-calendar',
    productId: 'product-1',
    productName: 'Test Die-Cut Calendar',
    variantId: 'variant-1',
    sku: 'TEST-SKU-1',
    optionsLabel: '15 × 10 in',
    quantity: 2,
    unitPriceCents: 10_000,
    totalPriceCents: 20_000,
    configuration: { options: { size: '15x10' }, quantity: 2, orientation: null, studio: {}, sameDesignBothSides: null },
    design: { designId: 'design-1', versionId: 'version-3', name: 'Test design', approvedAt: T0 - 60_000, fingerprint: 'fp-1' },
    addedAt: T0 - 30_000,
    ...over,
  };
}

const approval = (over: Partial<DesignApproval> = {}): DesignApproval => ({ versionId: 'version-3', fingerprint: 'fp-1', approvedAt: T0 - 60_000, variantId: 'variant-1', sku: 'TEST-SKU-1', quantity: 2, ...over });

const file = (over: Partial<ArtworkFileRef> = {}): ArtworkFileRef => ({ role: 'print-artwork', surfaceId: 'front', storageKey: 'orders/TEST-0001/line-1/print-artwork-front.pdf', sha256: SHA_A, bytes: 2_000, mediaType: 'application/pdf', format: null, ...over });
const cutFile = (over: Partial<ArtworkFileRef> = {}) => file({ role: 'cutline', storageKey: 'orders/TEST-0001/line-1/cutline-front.svg', sha256: SHA_B, bytes: 800, mediaType: 'image/svg+xml', ...over });

function line(over: Partial<OrderLineInput> = {}): OrderLineInput {
  return {
    cartLine: cartLine(),
    approval: approval(),
    approvedVersion: { versionId: 'version-3', fingerprint: 'fp-1', document: DOCUMENT },
    options: [{ name: 'Size', value: '15 × 10 in' }],
    requiresCutline: true,
    artwork: [file(), cutFile()],
    ...over,
  };
}

function input(over: Partial<OrderSnapshotInput> = {}): OrderSnapshotInput {
  return {
    orderId: 'TEST-0001',
    placedAt: T0,
    customer: { name: 'Test Customer', email: 'customer@example.com', phone: '+91 00000 00000' },
    deliveryAddress: { line1: '1 Test Street', line2: null, city: 'Testville', state: 'Test State', postalCode: '000000', country: 'India' },
    lines: [line()],
    ...over,
  };
}

async function snapshot(over: Partial<OrderSnapshotInput> = {}): Promise<OrderSnapshot> {
  const result = await createOrderSnapshot(input(over));
  if (!result.ok) throw new Error(result.problems.join(' '));
  return result.snapshot;
}

afterEach(() => vi.restoreAllMocks());

describe('order snapshot', () => {
  it('freezes exactly what was approved, with a hash of the content', async () => {
    const s = await snapshot();
    expect(s).toMatchObject({ format: 'aaraprint.order-snapshot', version: 1, orderId: 'TEST-0001', currency: 'INR', itemsSubtotalCents: 20_000 });
    expect(s.lines[0]).toMatchObject({ sku: 'TEST-SKU-1', quantity: 2, requiresCutline: true, design: { designId: 'design-1', versionId: 'version-3', fingerprint: 'fp-1', approvedAt: T0 - 60_000 } });
    expect(s.lines[0]!.design.documentSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(s.lines[0]!.artwork.map((f) => f.role)).toEqual(['print-artwork', 'cutline']);
    expect(await verifyOrderSnapshot(s)).toBe(true);
  });

  it('is deep-frozen and shares nothing with its input', async () => {
    const source = input();
    const s = await snapshot(source);
    expect(Object.isFrozen(s)).toBe(true);
    expect(Object.isFrozen(s.lines[0]!.configuration.options)).toBe(true);
    expect(() => {
      (s.lines[0] as { quantity: number }).quantity = 99;
    }).toThrow(TypeError);
    (source.lines[0]!.cartLine.configuration.options as Record<string, string>).size = 'changed';
    expect(s.lines[0]!.configuration.options.size).toBe('15x10');
  });

  it('detects any change to a stored snapshot', async () => {
    const s = await snapshot();
    const tampered = structuredClone(s) as unknown as { lines: { quantity: number }[] };
    tampered.lines[0]!.quantity = 3;
    expect(await verifyOrderSnapshot(tampered as unknown as OrderSnapshot)).toBe(false);
    const swapped = structuredClone(s) as unknown as { lines: { artwork: { sha256: string }[] }[] };
    swapped.lines[0]!.artwork[0]!.sha256 = SHA_B;
    expect(await verifyOrderSnapshot(swapped as unknown as OrderSnapshot)).toBe(false);
  });

  it('hashes content, not key order', async () => {
    const reordered = { product: DOCUMENT.product, surfaces: DOCUMENT.surfaces, schemaVersion: 5, format: 'aaraprint.design' };
    const a = await snapshot();
    const b = await snapshot({ lines: [line({ approvedVersion: { versionId: 'version-3', fingerprint: 'fp-1', document: reordered } })] });
    expect(b.lines[0]!.design.documentSha256).toBe(a.lines[0]!.design.documentSha256);
    expect(b.contentSha256).toBe(a.contentSha256);
  });

  it('tells a later edit of the design apart from the ordered version', async () => {
    const ordered = (await snapshot()).lines[0]!;
    expect(await matchesOrderedDesign(ordered, { versionId: 'version-3', document: structuredClone(DOCUMENT) })).toBe(true);
    const edited = structuredClone(DOCUMENT);
    edited.surfaces[0]!.elements.push({ id: 'e2', type: 'text' });
    expect(await matchesOrderedDesign(ordered, { versionId: 'version-3', document: edited })).toBe(false);
    expect(await matchesOrderedDesign(ordered, { versionId: 'version-4', document: DOCUMENT })).toBe(false);
  });

  it('refuses an order that doesn’t match its approval, and says why', async () => {
    const cases: [Partial<OrderSnapshotInput>, RegExp][] = [
      [{ orderId: 'has space' }, /order id/],
      [{ orderId: 'https://x' }, /order id/],
      [{ placedAt: 0 }, /no time/],
      [{ customer: { name: ' ', email: 'customer@example.com', phone: null } }, /no name/],
      [{ customer: { name: 'Test Customer', email: 'not-an-email', phone: null } }, /email/],
      [{ customer: { name: 'Test Customer', email: 'customer@example.com', phone: 'call me' } }, /phone/],
      [{ deliveryAddress: undefined as unknown as null }, /delivery address/],
      [{ lines: [] }, /no lines/],
      [{ lines: [line({ approval: approval({ fingerprint: 'fp-other' }) })] }, /changed after it was approved/],
      [{ lines: [line({ approval: approval({ versionId: 'version-2' }) })] }, /approved version/],
      [{ lines: [line({ approval: approval({ sku: 'TEST-SKU-2' }) })] }, /product choices changed/],
      [{ lines: [line({ approval: approval({ quantity: 5 }) })] }, /product choices changed/],
      [{ lines: [line({ approvedVersion: { versionId: 'version-3', fingerprint: 'fp-2', document: DOCUMENT } })] }, /isn't the approved one/],
      [{ lines: [line({ approvedVersion: { versionId: 'version-3', fingerprint: 'fp-1', document: null } })] }, /no design document/],
      [{ lines: [line({ options: [{ name: 'Size', value: '' }] })] }, /option/],
      [{ lines: [line({ artwork: [file()] })] }, /die-cut but has no cutline/],
      [{ lines: [line({ requiresCutline: false })] }, /isn't die-cut/],
      [{ lines: [line({ artwork: [cutFile()] })] }, /no print artwork/],
      [{ lines: [line({ artwork: [file(), cutFile(), file()] })] }, /second print-artwork/],
      [{ lines: [line({ artwork: [file({ sha256: 'abc' }), cutFile()] })] }, /SHA-256/],
      [{ lines: [line({ artwork: [file({ bytes: 0 }), cutFile()] })] }, /no size/],
      [{ lines: [line(), line()] }, /ordered twice/],
    ];
    for (const [over, reason] of cases) {
      const result = await createOrderSnapshot(input(over));
      expect(result.ok, String(reason)).toBe(false);
      expect(result.ok ? [] : result.problems, String(reason)).toEqual(expect.arrayContaining([expect.stringMatching(reason)]));
    }
  });

  it('never accepts a public URL or a path outside private storage for artwork', async () => {
    for (const storageKey of ['https://cdn.example.com/a.pdf', '//cdn.example.com/a.pdf', '/public/a.pdf', 'orders/../secrets/a.pdf', 'orders\\a.pdf', 'data:application/pdf;base64,AAAA', '']) {
      const result = await createOrderSnapshot(input({ lines: [line({ artwork: [file({ storageKey }), cutFile()] })] }));
      expect(result.ok, storageKey).toBe(false);
      expect(result.ok ? [] : result.problems, storageKey).toEqual(expect.arrayContaining([expect.stringMatching(/private storage path/)]));
    }
  });
});

describe('private artwork storage', () => {
  const bytes = (...values: number[]) => new Uint8Array(values);

  it('writes once: the same file again is fine, a different one is refused', async () => {
    const store = createMemoryArtworkStore({ token: () => 'token-1' });
    const key = artworkStorageKey('TEST-0001', 0, 'print-artwork', 'front', 'pdf');
    expect(key).toBe('orders/TEST-0001/line-1/print-artwork-front.pdf');
    const first = await store.put(key, bytes(1, 2, 3), 'application/pdf');
    expect(first).toEqual({ key, sha256: await sha256Hex(bytes(1, 2, 3)), bytes: 3, mediaType: 'application/pdf' });
    expect(await store.put(key, bytes(1, 2, 3), 'application/pdf')).toEqual(first);
    await expect(store.put(key, bytes(9, 9, 9), 'application/pdf')).rejects.toBeInstanceOf(ArtworkConflictError);
    expect(await artworkIntact(store, { storageKey: key, sha256: first.sha256, bytes: 3 })).toBe(true);
  });

  it('keeps its own copy of every file', async () => {
    const store = createMemoryArtworkStore();
    const content = bytes(1, 2, 3);
    await store.put('orders/TEST-0001/a.png', content, 'image/png');
    content[0] = 42;
    const read = await store.read('orders/TEST-0001/a.png');
    expect([...read!.content]).toEqual([1, 2, 3]);
    read!.content[1] = 42;
    expect([...(await store.read('orders/TEST-0001/a.png'))!.content]).toEqual([1, 2, 3]);
  });

  it('refuses URLs and paths as keys', async () => {
    const store = createMemoryArtworkStore();
    for (const key of ['https://example.com/a.png', '/a.png', '../a.png', 'a/../../b.png']) await expect(store.put(key, bytes(1), 'image/png'), key).rejects.toBeInstanceOf(RangeError);
    expect(() => artworkStorageKey('TEST 1', 0, 'cutline', 'front', 'svg')).toThrow(RangeError);
  });

  it('gives access only through tokens that expire', async () => {
    let n = 0;
    const store = createMemoryArtworkStore({ token: () => `token-${(n += 1)}` });
    await store.put('orders/TEST-0001/a.pdf', bytes(1), 'application/pdf');
    const t = await store.issueAccessToken('orders/TEST-0001/a.pdf', { now: T0, ttlMs: 60_000 });
    expect(t).toEqual({ token: 'token-1', key: 'orders/TEST-0001/a.pdf', expiresAt: T0 + 60_000 });
    expect(await store.redeemAccessToken('token-1', T0 + 59_999)).toBe('orders/TEST-0001/a.pdf');
    expect(await store.redeemAccessToken('token-1', T0 + 60_000)).toBeNull();
    expect(await store.redeemAccessToken('unknown', T0)).toBeNull();
    await expect(store.issueAccessToken('orders/TEST-0001/a.pdf', { now: T0, ttlMs: 25 * 3_600_000 })).rejects.toBeInstanceOf(RangeError);
    await expect(store.issueAccessToken('orders/TEST-0001/missing.pdf', { now: T0, ttlMs: 1_000 })).rejects.toBeInstanceOf(RangeError);
  });
});

describe('production manifest', () => {
  it('lists print artwork and cutlines as separate layers, tied to the snapshot', async () => {
    const s = await snapshot();
    const m = buildProductionManifest(s);
    expect(m).toMatchObject({ orderId: 'TEST-0001', snapshotSha256: s.contentSha256, placedAt: T0 });
    expect(m.files.map((f) => [f.layer, f.filename])).toEqual([
      ['print', 'TEST-0001-line1-front-print.pdf'],
      ['cut', 'TEST-0001-line1-front-cutline.svg'],
    ]);
    expect(m.lines[0]).toMatchObject({ designId: 'design-1', versionId: 'version-3', designDocumentSha256: s.lines[0]!.design.documentSha256, requiresCutline: true });
    expect(m.pendingDecisions).toEqual([expect.stringMatching(/^D8/)]);
    const named = buildProductionManifest(await snapshot({ lines: [line({ artwork: [file({ format: 'PDF/X-4' }), cutFile({ format: 'SVG cut path' })] })] }));
    expect(named.pendingDecisions).toEqual([]);
  });

  it('attaches files within the size budget and links the rest', async () => {
    const m = buildProductionManifest(await snapshot());
    expect(attachmentsFor(m, { maxAttachmentBytes: 10_000 }).map((a) => a.delivery)).toEqual(['attachment', 'attachment']);
    expect(attachmentsFor(m, { maxAttachmentBytes: 1_000 }).map((a) => a.delivery)).toEqual(['secure-link', 'attachment']);
    expect(attachmentsFor(m, { maxAttachmentBytes: 0 }).map((a) => a.delivery)).toEqual(['secure-link', 'secure-link']);
  });
});

describe('order emails', () => {
  const link = (url: string, expiresAt = T0 + 3_600_000): SecureLink => ({ url, expiresAt });

  it('confirms the order to the customer with everything that was ordered', async () => {
    const s = await snapshot();
    const result = buildOrderConfirmationEmail(s, buildProductionManifest(s), { links: new Map(), maxAttachmentBytes: 10_000, now: T0 });
    expect(result.ok).toBe(true);
    const m = (result as { message: EmailMessage }).message;
    expect(m.to).toEqual([{ address: 'customer@example.com', name: 'Test Customer' }]);
    expect(m.subject).toBe('Your Aaraprint order TEST-0001');
    expect(m.headers).toEqual({ 'X-Aaraprint-Order': 'TEST-0001', 'X-Aaraprint-Email': 'order-confirmation' });
    for (const expected of ['TEST-0001', 'Test Die-Cut Calendar', 'Size: 15 × 10 in', 'Quantity: 2', '₹200', 'Test Customer', 'customer@example.com', '+91 00000 00000', '1 Test Street', 'Testville, Test State 000000', '17 December 2026', 'IST']) {
      expect(m.text, expected).toContain(expected);
    }
    // The customer gets the printed artwork they approved; the cutline is for production.
    expect(m.attachments.map((a) => a.filename)).toEqual(['TEST-0001-line1-front-print.pdf']);
    expect(m.text).not.toMatch(/orders\/TEST-0001/);
    expect(m.html).not.toMatch(/orders\/TEST-0001/);
    // Only what the snapshot holds: no payment status or delivery promise.
    expect(m.text).not.toMatch(/\bpaid\b|payment|cash|deliver(ed|y) (by|on|within)|dispatch/i);
  });

  it('links large files through secure links only, and refuses unsafe ones', async () => {
    const s = await snapshot();
    const manifest = buildProductionManifest(s);
    const key = s.lines[0]!.artwork[0]!.storageKey;
    const make = (links: Map<string, SecureLink>) => buildOrderConfirmationEmail(s, manifest, { links, maxAttachmentBytes: 0, now: T0 });

    const good = make(new Map([[key, link('https://files.example.com/a/token-1')]]));
    expect(good.ok).toBe(true);
    const m = (good as { message: EmailMessage }).message;
    expect(m.attachments).toEqual([]);
    expect(m.text).toContain('https://files.example.com/a/token-1');
    expect(m.html).toContain('href="https://files.example.com/a/token-1"');

    expect(make(new Map())).toMatchObject({ ok: false, problems: [expect.stringMatching(/no secure link/)] });
    expect(make(new Map([[key, link('http://files.example.com/a/token-1')]]))).toMatchObject({ ok: false, problems: [expect.stringMatching(/https/)] });
    expect(make(new Map([[key, link(`https://files.example.com/${key}`)]]))).toMatchObject({ ok: false, problems: [expect.stringMatching(/access token/)] });
    expect(make(new Map([[key, link('https://files.example.com/a/token-1', T0)]]))).toMatchObject({ ok: false, problems: [expect.stringMatching(/expired/)] });
  });

  it('escapes customer text in the HTML', async () => {
    const s = await snapshot({ customer: { name: '<script>alert(1)</script> Test', email: 'customer@example.com', phone: null } });
    const result = buildOrderConfirmationEmail(s, buildProductionManifest(s), { links: new Map(), maxAttachmentBytes: 10_000, now: T0 });
    const html = (result as { message: EmailMessage }).message.html;
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('refuses a manifest from another order or another version of it', async () => {
    const s = await snapshot();
    const other = buildProductionManifest(await snapshot({ orderId: 'TEST-0002' }));
    expect(buildOrderConfirmationEmail(s, other, { links: new Map(), maxAttachmentBytes: 10_000, now: T0 })).toMatchObject({ ok: false });
  });

  it('sends production the print and cut files separately, marked as such', async () => {
    const s = await snapshot();
    const manifest = buildProductionManifest(s);
    const team = [{ address: 'production@example.com', name: null }];
    const result = buildProductionNoticeEmail(s, manifest, { links: new Map(), maxAttachmentBytes: 10_000, now: T0, to: team });
    expect(result.ok).toBe(true);
    const m = (result as { message: EmailMessage }).message;
    expect(m.subject).toBe('Production files: order TEST-0001');
    expect(m.attachments.map((a) => a.filename)).toEqual(['TEST-0001-line1-front-print.pdf', 'TEST-0001-line1-front-cutline.svg']);
    expect(m.text).toContain('TEST-0001-line1-front-cutline.svg: cutline (cut only, do not print)');
    expect(m.text).toContain(`Snapshot SHA-256: ${s.contentSha256}`);
    expect(m.text).toContain('Pending: D8');
    expect(m.text).toContain('approved version version-3');
    expect(buildProductionNoticeEmail(s, manifest, { links: new Map(), maxAttachmentBytes: 10_000, now: T0, to: [] })).toMatchObject({ ok: false, problems: [expect.stringMatching(/no recipient/)] });
  });
});

describe('email outbox', () => {
  const POLICY: RetryPolicy = { maxAttempts: 3, baseDelayMs: 1_000, maxDelayMs: 10_000, leaseMs: 30_000 };

  async function setup(script: Parameters<typeof createMemoryTransport>[0] = [], transportOverride?: MailTransport) {
    const s = await snapshot();
    const built = buildOrderConfirmationEmail(s, buildProductionManifest(s), { links: new Map(), maxAttachmentBytes: 10_000, now: T0 });
    const message = (built as { message: EmailMessage }).message;
    const store = createMemoryOutboxStore();
    const mail = createMemoryTransport(script);
    let claims = 0;
    const outbox = createEmailOutbox({ store, transport: transportOverride ?? mail.transport, policy: POLICY, newClaimId: () => `claim-${(claims += 1)}` });
    const key = outboxKey('TEST-0001', 'order-confirmation');
    return { s, message, store, mail, outbox, key };
  }

  it('sends once, and only counts it sent when the provider confirms it', async () => {
    const { message, mail, outbox, key } = await setup();
    expect((await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 })).status).toBe('queued');
    expect(await outbox.processDue({ now: T0 })).toEqual({ claimed: 1, sent: 1, retrying: 0, failed: 0 });
    const job = await outbox.get(key);
    expect(job).toMatchObject({ status: 'sent', attempts: 1, providerMessageId: 'memory-1', claimId: null, lastError: null });
    expect(job!.history.map((h) => h.event)).toEqual(['queued', 'claimed', 'sent']);
    expect(await outbox.processDue({ now: T0 + 60_000 })).toEqual({ claimed: 0, sent: 0, retrying: 0, failed: 0 });
    expect(mail.acceptedCount(key)).toBe(1);
    expect(mail.attempts[0]!.idempotencyKey).toBe(key);
  });

  it('queues each email once: the same email again is the existing job, different content is refused', async () => {
    const { message, outbox, key } = await setup();
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    expect((await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message: structuredClone(message), now: T0 + 5 })).status).toBe('exists');
    const changed = { ...message, subject: 'Something else' };
    const conflict = await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message: changed, now: T0 + 10 });
    expect(conflict.status).toBe('conflict');
    expect(conflict.job.message.subject).toBe(message.subject);
    expect((await outbox.list()).length).toBe(1);
    expect((await outbox.get(key))!.createdAt).toBe(T0);
  });

  it('retries temporary failures with backoff, then succeeds', async () => {
    const { message, mail, outbox, key } = await setup(['throw', 'reject-temporary']);
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    expect(await outbox.processDue({ now: T0 })).toMatchObject({ retrying: 1 });
    expect(await outbox.get(key)).toMatchObject({ status: 'pending', attempts: 1, nextAttemptAt: T0 + 1_000, lastError: 'Simulated network failure' });
    // Not due yet.
    expect((await outbox.processDue({ now: T0 + 999 })).claimed).toBe(0);
    expect(await outbox.processDue({ now: T0 + 1_000 })).toMatchObject({ retrying: 1 });
    expect(await outbox.get(key)).toMatchObject({ status: 'pending', attempts: 2, nextAttemptAt: T0 + 1_000 + 2_000 });
    expect(await outbox.processDue({ now: T0 + 3_000 })).toMatchObject({ sent: 1 });
    expect(await outbox.get(key)).toMatchObject({ status: 'sent', attempts: 3 });
    expect(mail.attempts.map((a) => a.idempotencyKey)).toEqual([key, key, key]);
    expect(retryDelay(POLICY, 10)).toBe(10_000);
  });

  it('fails at once on a permanent rejection, and after the last attempt otherwise', async () => {
    const permanent = await setup(['reject-permanent']);
    await permanent.outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message: permanent.message, now: T0 });
    expect(await permanent.outbox.processDue({ now: T0 })).toMatchObject({ failed: 1 });
    expect(await permanent.outbox.get(permanent.key)).toMatchObject({ status: 'failed', attempts: 1, lastError: expect.stringMatching(/permanent/) });

    const flaky = await setup(['throw', 'throw', 'throw']);
    await flaky.outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message: flaky.message, now: T0 });
    await flaky.outbox.processDue({ now: T0 });
    await flaky.outbox.processDue({ now: T0 + 1_000 });
    expect(await flaky.outbox.processDue({ now: T0 + 3_000 })).toMatchObject({ failed: 1 });
    expect(await flaky.outbox.get(flaky.key)).toMatchObject({ status: 'failed', attempts: 3 });
    expect(flaky.mail.acceptedCount(flaky.key)).toBe(0);
  });

  it('does not count an acceptance without a message id as sent', async () => {
    const { message, outbox, key } = await setup(['accept-without-id']);
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    expect(await outbox.processDue({ now: T0 })).toMatchObject({ sent: 0, retrying: 1 });
    expect(await outbox.get(key)).toMatchObject({ status: 'pending', providerMessageId: null, lastError: expect.stringMatching(/isn’t confirmed/) });
  });

  it('puts a failed email back in the queue for a manual retry, keeping its history', async () => {
    const { message, outbox, key } = await setup(['reject-permanent']);
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    await outbox.processDue({ now: T0 });
    expect(await outbox.retryFailed(key, T0 + 10)).toBe(true);
    expect(await outbox.processDue({ now: T0 + 10 })).toMatchObject({ sent: 1 });
    expect((await outbox.get(key))!.history.map((h) => h.event)).toEqual(['queued', 'claimed', 'failed', 'manual-retry', 'claimed', 'sent']);
    expect(await outbox.retryFailed(key, T0 + 20)).toBe(false);
  });

  it('lets only one of several workers send a job', async () => {
    const { message, mail, outbox, key } = await setup();
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    const reports = await Promise.all([outbox.processDue({ now: T0 }), outbox.processDue({ now: T0 }), outbox.processDue({ now: T0 })]);
    expect(reports.map((r) => r.claimed).sort()).toEqual([0, 0, 1]);
    expect(mail.acceptedCount(key)).toBe(1);
  });

  it('takes over a job whose worker stopped answering, and ignores that worker’s late result', async () => {
    // The first attempt hangs until released; the second is accepted.
    const pending: ((outcome: { status: 'accepted'; providerMessageId: string }) => void)[] = [];
    let calls = 0;
    const keys: string[] = [];
    const transport: MailTransport = {
      send(_message, { idempotencyKey }) {
        keys.push(idempotencyKey);
        calls += 1;
        if (calls === 1) return new Promise((resolve) => pending.push(resolve));
        return Promise.resolve({ status: 'accepted', providerMessageId: 'second' });
      },
    };
    const { message, outbox, key } = await setup([], transport);
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    const stuck = outbox.processDue({ now: T0 });
    await vi.waitFor(() => expect(pending.length).toBe(1));
    expect((await outbox.processDue({ now: T0 + 29_999 })).claimed).toBe(0);
    expect(await outbox.processDue({ now: T0 + 30_000 })).toMatchObject({ claimed: 1, sent: 1 });
    pending[0]!({ status: 'accepted', providerMessageId: 'first-late' });
    expect(await stuck).toMatchObject({ sent: 0 });
    const job = await outbox.get(key);
    expect(job).toMatchObject({ status: 'sent', providerMessageId: 'second', attempts: 2 });
    expect(job!.history.at(-1)!.event).toBe('stale-result-ignored');
    // Both attempts carried the same idempotency key, so the provider can drop the repeat.
    expect(keys).toEqual([key, key]);
  });

  it('loses nothing when its storage fails', async () => {
    const { message, store, outbox, key } = await setup();
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    store.failNext('claim');
    await expect(outbox.processDue({ now: T0 })).rejects.toThrow(/Simulated claim failure/);
    expect(await outbox.get(key)).toMatchObject({ status: 'pending', attempts: 0 });
    expect(await outbox.processDue({ now: T0 + 1 })).toMatchObject({ sent: 1 });
  });

  it('keeps stored jobs out of callers’ reach', async () => {
    const { message, outbox, key } = await setup();
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    const copy = (await outbox.get(key)) as { status: string };
    copy.status = 'sent';
    expect((await outbox.get(key))!.status).toBe('pending');
  });

  it('sends nothing over the network', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const { message, outbox } = await setup();
    await outbox.enqueue({ orderId: 'TEST-0001', kind: 'order-confirmation', message, now: T0 });
    await outbox.processDue({ now: T0 });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('recording an order and queuing its emails', () => {
  async function setup() {
    const s = await snapshot();
    const manifest = buildProductionManifest(s);
    const options = { links: new Map<string, SecureLink>(), maxAttachmentBytes: 10_000, now: T0 };
    const confirmation = (buildOrderConfirmationEmail(s, manifest, options) as { message: EmailMessage }).message;
    const notice = (buildProductionNoticeEmail(s, manifest, { ...options, to: [{ address: 'production@example.com', name: null }] }) as { message: EmailMessage }).message;
    const orders = createMemoryOrderRepository();
    const store = createMemoryOutboxStore();
    const mail = createMemoryTransport();
    const outbox = createEmailOutbox({ store, transport: mail.transport, policy: { maxAttempts: 3, baseDelayMs: 1_000, maxDelayMs: 10_000, leaseMs: 30_000 }, newClaimId: () => 'claim' });
    const emails = [
      { kind: 'order-confirmation' as const, message: confirmation },
      { kind: 'production-notice' as const, message: notice },
    ];
    return { s, orders, store, outbox, mail, emails };
  }

  it('records the order, then queues its emails; running it again duplicates nothing', async () => {
    const { s, orders, outbox, emails } = await setup();
    expect(await recordOrderAndQueueEmails({ snapshot: s, orders, outbox, emails, now: T0 })).toEqual({
      order: 'recorded',
      emails: [
        { kind: 'order-confirmation', status: 'queued' },
        { kind: 'production-notice', status: 'queued' },
      ],
    });
    expect(await recordOrderAndQueueEmails({ snapshot: s, orders, outbox, emails, now: T0 + 5 })).toEqual({
      order: 'already-recorded',
      emails: [
        { kind: 'order-confirmation', status: 'exists' },
        { kind: 'production-notice', status: 'exists' },
      ],
    });
    expect((await orders.list()).length).toBe(1);
    expect((await outbox.list()).map((j) => j.id).sort()).toEqual(['TEST-0001:order-confirmation', 'TEST-0001:production-notice']);
  });

  it('keeps the order when queuing an email fails, and queues it on the next run', async () => {
    const { s, orders, store, outbox, emails } = await setup();
    store.failNext('insert');
    const first = await recordOrderAndQueueEmails({ snapshot: s, orders, outbox, emails, now: T0 });
    expect(first).toMatchObject({ order: 'recorded', emails: [{ kind: 'order-confirmation', status: 'queue-failed' }, { kind: 'production-notice', status: 'queued' }] });
    expect(await orders.get('TEST-0001')).not.toBeNull();
    const again = await recordOrderAndQueueEmails({ snapshot: s, orders, outbox, emails, now: T0 + 5 });
    expect(again).toMatchObject({ order: 'already-recorded', emails: [{ status: 'queued' }, { status: 'exists' }] });
  });

  it('keeps the order when sending fails for good', async () => {
    const { s, orders, outbox, emails } = await setup();
    const failing = createEmailOutbox({ store: createMemoryOutboxStore(), transport: createMemoryTransport(['reject-permanent', 'reject-permanent']).transport, newClaimId: () => 'c' });
    await recordOrderAndQueueEmails({ snapshot: s, orders, outbox: failing, emails, now: T0 });
    expect(await failing.processDue({ now: T0 })).toMatchObject({ failed: 2 });
    expect(await orders.get('TEST-0001')).toEqual(s);
    expect(outbox).toBeDefined();
  });

  it('queues nothing when the order isn’t saved', async () => {
    const { s, orders, outbox, emails } = await setup();
    orders.failNextInsert();
    await expect(recordOrderAndQueueEmails({ snapshot: s, orders, outbox, emails, now: T0 })).rejects.toThrow(/Simulated order storage failure/);
    expect(await outbox.list()).toEqual([]);
  });

  it('refuses a changed snapshot and a different order under the same id', async () => {
    const { s, orders, outbox, emails } = await setup();
    const tampered = { ...structuredClone(s), itemsSubtotalCents: 1 } as OrderSnapshot;
    expect(await recordOrderAndQueueEmails({ snapshot: tampered, orders, outbox, emails, now: T0 })).toEqual({ order: 'invalid', emails: [] });
    expect(await orders.list()).toEqual([]);

    await recordOrderAndQueueEmails({ snapshot: s, orders, outbox, emails, now: T0 });
    const other = await snapshot({ customer: { name: 'Another Test Customer', email: 'another@example.com', phone: null } });
    expect(await recordOrderAndQueueEmails({ snapshot: other, orders, outbox, emails, now: T0 })).toEqual({ order: 'conflict', emails: [] });
    expect((await orders.get('TEST-0001'))!.customer.name).toBe('Test Customer');
  });
});
