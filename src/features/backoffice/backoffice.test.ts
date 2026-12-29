// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { CartLine } from '@/features/cart/cart';
import type { Product, ProductSummary } from '@/lib/catalogue/types';
import calendar from '../../../public/api/v1/catalogue/products/calendar-acrylic-wall.json';
import { productWorkflow, registeredSlugs } from '@/features/product-workflow/registry';
import { detailsProblems, EMPTY_DETAILS, orderOptions } from './checkout';
import { createMemoryDb } from './local-db';
import { createBackOffice, type PlaceOrderInput } from './office';
import { hashPassword, passwordMatches, suggestPassword } from './passwords';
import { withPngDpi } from './png-dpi';
import { availabilityOfProduct, editedProduct, editedSummary, readEdit } from './product-edits';
import { orderStage, vendorMakes, type VendorInput } from './types';

/* Fictional people, vendors and orders only. */

const T0 = Date.UTC(2026, 11, 29, 6, 30);
const CUSTOMER = { name: 'Test Customer', email: 'customer@example.com', phone: '+91 98765 43210' };

function cartLine(n: number): CartLine {
  return {
    lineId: `design-${n}:version-1`,
    productSlug: 'calendar-acrylic-wall',
    productId: 'p',
    productName: 'Acrylic Wall Calendar',
    variantId: 'v',
    sku: `SKU-${n}`,
    optionsLabel: '12 in',
    quantity: 1,
    unitPriceCents: 39_900,
    totalPriceCents: 39_900,
    configuration: { options: {}, quantity: 1, orientation: null, studio: {}, sameDesignBothSides: null },
    design: { designId: `design-${n}`, versionId: 'version-1', name: 'Test', approvedAt: T0 - 5000, fingerprint: `fp-${n}` },
    addedAt: T0 - 3000,
  };
}

function order(count = 1): PlaceOrderInput {
  return {
    customer: CUSTOMER,
    deliveryAddress: { line1: '1 Test Street', line2: null, city: 'Testville', state: 'Test State', postalCode: '600001', country: 'India' },
    customerNote: 'Please ring the bell',
    lines: Array.from({ length: count }, (_, i) => {
      const line = cartLine(i + 1);
      return {
        cartLine: line,
        approval: { versionId: 'version-1', fingerprint: line.design.fingerprint, approvedAt: line.design.approvedAt, variantId: 'v', sku: line.sku, quantity: 1 },
        approvedVersion: { versionId: 'version-1', fingerprint: line.design.fingerprint, document: { surfaces: [i] } },
        options: [{ name: 'Size', value: '12 in' }],
        files: [{ role: 'print-artwork' as const, surfaceId: 'front', surfaceLabel: 'Front', blob: new Blob([`print ${i}`], { type: 'image/png' }), widthPx: 3600, heightPx: 3600, dpi: 300 }],
        thumbnail: null,
      };
    }),
  };
}

const vendor = (over: Partial<VendorInput> = {}): VendorInput => ({ name: 'Test Prints', contactName: '', phone: '', email: '', city: 'Testville', loginId: 'test.prints', categorySlugs: ['pens'], productSlugs: [], active: true, ...over });

function office() {
  let now = T0;
  return createBackOffice(createMemoryDb(), { clock: () => now++ });
}

describe('orders and vendors', () => {
  it('takes an order to one vendor, who sees the work but not the customer', async () => {
    const o = office();
    const placed = await o.placeOrder(order(2));
    expect(placed.orderId).toMatch(/^AP-26\d{4}-[A-Z2-9]{4}$/);
    expect(orderStage(placed)).toBe('new');
    const a = await o.saveVendor(null, vendor(), 'secret-one');
    const b = await o.saveVendor(null, vendor({ name: 'Other Prints', loginId: 'Other' }), 'secret-two');
    expect(b.loginId).toBe('other');
    await o.assign(placed.orderId, 'design-1:version-1', { vendorId: a.id, instructions: 'Pack flat', neededBy: '2027-01-05' });

    const jobs = await o.jobsFor(a.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ orderId: placed.orderId, sku: 'SKU-1', assignment: { instructions: 'Pack flat', neededBy: '2027-01-05', status: 'assigned' } });
    const seen = JSON.stringify(jobs);
    for (const secret of ['Test Customer', 'customer@example.com', '98765', '1 Test Street', 'ring the bell', '39900']) expect(seen).not.toContain(secret);
    expect(await o.jobsFor(b.id)).toEqual([]);
    expect(await (await o.readFile(jobs[0]!.files[0]!.key))!.text()).toBe('print 0');
  });

  it('follows the job step by step, and gives it to someone else when it is declined', async () => {
    const o = office();
    const { orderId } = await o.placeOrder(order());
    const line = 'design-1:version-1';
    const a = await o.saveVendor(null, vendor(), 'secret-one');
    const b = await o.saveVendor(null, vendor({ loginId: 'other' }), 'secret-two');
    const stage = async () => orderStage((await o.listOrders())[0]!);
    await o.assign(orderId, line, { vendorId: a.id, instructions: '', neededBy: null });
    expect(await stage()).toBe('with-vendors');
    await expect(o.updateJob(a.id, orderId, line, 'dispatched', '')).rejects.toThrow('already moved on');
    await expect(o.updateJob(b.id, orderId, line, 'accepted', '')).rejects.toThrow('no longer yours');
    await o.updateJob(a.id, orderId, line, 'declined', 'No acrylic');
    expect(await stage()).toBe('new');
    await o.assign(orderId, line, { vendorId: b.id, instructions: '', neededBy: null });
    expect(await o.jobsFor(a.id)).toEqual([]);
    for (const status of ['accepted', 'printing', 'ready'] as const) await o.updateJob(b.id, orderId, line, status, '');
    expect(await stage()).toBe('ready');
    await o.updateJob(b.id, orderId, line, 'dispatched', '');
    expect(await stage()).toBe('dispatched');
    await o.closeOrder(orderId, 'delivered');
    expect(await stage()).toBe('delivered');
    await expect(o.closeOrder(orderId, 'cancelled')).rejects.toThrow('already closed');
  });

  it('hides a cancelled order from its vendor', async () => {
    const o = office();
    const { orderId } = await o.placeOrder(order());
    const a = await o.saveVendor(null, vendor(), 'secret-one');
    await o.assign(orderId, 'design-1:version-1', { vendorId: a.id, instructions: '', neededBy: null });
    await o.closeOrder(orderId, 'cancelled');
    expect(await o.jobsFor(a.id)).toEqual([]);
    await expect(o.assign(orderId, 'design-1:version-1', { vendorId: a.id, instructions: '', neededBy: null })).rejects.toThrow('already closed');
  });

  it('signs a vendor in with the right password only, and not once switched off', async () => {
    const o = office();
    const a = await o.saveVendor(null, vendor(), 'secret-one');
    expect((await o.signInVendor(' Test.Prints ', 'secret-one'))?.id).toBe(a.id);
    expect(await o.signInVendor('test.prints', 'secret-two')).toBeNull();
    expect(await o.signInVendor('nobody', 'secret-one')).toBeNull();
    // An empty password keeps the old one; a new one replaces it.
    await o.saveVendor(a.id, vendor({ name: 'Renamed' }), '');
    expect((await o.signInVendor('test.prints', 'secret-one'))?.name).toBe('Renamed');
    await o.saveVendor(a.id, vendor(), 'secret-new');
    expect(await o.signInVendor('test.prints', 'secret-one')).toBeNull();
    await o.saveVendor(a.id, vendor({ active: false }), '');
    expect(await o.signInVendor('test.prints', 'secret-new')).toBeNull();
    // The hash never leaves the store.
    expect(JSON.stringify(await o.listVendors())).not.toContain('hash');
  });

  it('refuses a vendor without a login, a password, work, or with a login in use', async () => {
    const o = office();
    await o.saveVendor(null, vendor(), 'secret-one');
    await expect(o.saveVendor(null, vendor(), 'secret-one')).rejects.toThrow('already uses');
    await expect(o.saveVendor(null, vendor({ loginId: 'a b' }), 'secret-one')).rejects.toThrow('login ID');
    await expect(o.saveVendor(null, vendor({ loginId: 'new' }), 'short')).rejects.toThrow('at least 8');
    await expect(o.saveVendor(null, vendor({ loginId: 'new', categorySlugs: [] }), 'secret-one')).rejects.toThrow('at least one');
  });

  it('knows who makes a product, by category or by product', () => {
    const pen = { slug: 'pen-x', categorySlug: 'pens' };
    expect(vendorMakes(vendor(), pen)).toBe(true);
    expect(vendorMakes(vendor({ categorySlugs: [], productSlugs: ['pen-x'] }), pen)).toBe(true);
    expect(vendorMakes(vendor({ categorySlugs: ['drinkware'] }), pen)).toBe(false);
  });

  it('tells open pages when something changes', async () => {
    const o = office();
    let calls = 0;
    const stop = o.subscribe(() => calls++);
    await o.placeOrder(order());
    expect(calls).toBe(1);
    stop();
    await o.placeOrder(order());
    expect(calls).toBe(1);
  });
});

describe('passwords', () => {
  it('are kept as a salted hash', async () => {
    const [one, two] = await Promise.all([hashPassword('same words'), hashPassword('same words')]);
    expect(one.hash).not.toBe(two.hash);
    expect(await passwordMatches('same words', one)).toBe(true);
    expect(await passwordMatches('same word', one)).toBe(false);
    expect(suggestPassword()).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/);
  });
});

describe('checkout form', () => {
  it('asks for what is missing or wrong', () => {
    expect(Object.keys(detailsProblems(EMPTY_DETAILS)).sort()).toEqual(['city', 'email', 'line1', 'name', 'phone', 'postalCode', 'state']);
    const good = { ...EMPTY_DETAILS, name: 'Test', phone: '98765 43210', email: 'a@example.com', line1: '1 Test Street', city: 'Testville', state: 'Test State', postalCode: '600001' };
    expect(detailsProblems(good)).toEqual({});
    for (const phone of ['9876543210', '+91 98765 43210', '+919876543210']) expect(detailsProblems({ ...good, phone })).toEqual({});
    expect(Object.keys(detailsProblems({ ...good, phone: '12345', postalCode: '01234' }))).toEqual(['phone', 'postalCode']);
  });

  it('names every chosen option', () => {
    const product = calendar as unknown as Product;
    const first = product.variants[0]!;
    const options = Object.fromEntries(product.optionGroups.map((g) => [g.id, g.values.find((v) => first.optionValueIds.includes(v.id))!.id]));
    const listed = orderOptions(product, { options, quantity: 1, orientation: 'horizontal', studio: {}, sameDesignBothSides: null }, { widthPx: 1600, heightPx: 2400, dpi: 200 });
    expect(listed.map((o) => o.name)).toEqual(expect.arrayContaining([...product.optionGroups.map((g) => g.name), 'Artwork']));
    // What was approved, not the orientation asked for before designing.
    expect(listed).toContainEqual({ name: 'Artwork', value: 'Portrait, 8 in wide × 12 in high' });
  });
});

describe('Studio choices on an order', () => {
  it('are all named for the vendor: values, colours and sizes', () => {
    const PRINT = { widthPx: 1000, heightPx: 1000, dpi: 200 };
    for (const slug of registeredSlugs()) {
      const workflow = productWorkflow(slug)!;
      const chosen = workflow.options.flatMap((o) => (o.source === 'studio' && !o.parts ? [o] : []));
      if (chosen.length === 0) continue;
      const studio = Object.fromEntries(
        chosen.map((o) => [o.id, o.type === 'dimensions' ? { type: 'dimensions' as const, widthMm: 210, heightMm: 99, presetId: null } : o.type === 'colour' ? { type: 'colour' as const, valueId: null, hex: '#123456' } : { type: 'choice' as const, valueId: o.values.status === 'known' ? o.values.values[0]!.id : 'x' }]),
      );
      const listed = orderOptions({ slug, optionGroups: [] }, { options: {}, quantity: 1, orientation: null, studio, sameDesignBothSides: false }, PRINT);
      expect(listed.filter((o) => o.name !== 'Artwork').map((o) => o.name), slug).toEqual(chosen.map((o) => o.label));
      expect(listed.every((o) => o.value.length > 0), slug).toBe(true);
    }
  });
});

describe('print file size', () => {
  it('is written into the PNG without touching the picture', () => {
    const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
    const out = withPngDpi(png, 300);
    expect(out.length).toBe(png.length + 21);
    expect([...out.subarray(33, 54)]).toEqual([0, 0, 0, 9, 0x70, 0x48, 0x59, 0x73, 0, 0, 0x2e, 0x23, 0, 0, 0x2e, 0x23, 1, 0x78, 0xa5, 0x3f, 0x76]);
    expect([...out.subarray(54)]).toEqual([...png.subarray(33)]);
    expect(() => withPngDpi(new Uint8Array(50), 300)).toThrow('Not a PNG');
  });
});

describe('product edits', () => {
  const product = calendar as unknown as Product;

  it('lay words, prices and availability over the product, leaving the original alone', () => {
    const before = JSON.stringify(product);
    const prices = Object.fromEntries(product.variants.map((v, i) => [v.id, 10_000 + i * 100]));
    const edited = editedProduct(product, { name: 'New name', availability: 'coming-soon', prices });
    expect(edited).toMatchObject({ name: 'New name', fromPriceCents: 10_000, toPriceCents: 10_000 + (product.variants.length - 1) * 100 });
    expect(edited.variants[1]!.priceCents).toBe(10_100);
    expect(availabilityOfProduct(edited)).toBe('coming-soon');
    expect(availabilityOfProduct(product)).toBe('available');
    expect(JSON.stringify(product)).toBe(before);
    expect(editedProduct(product, undefined)).toBe(product);
  });

  it('give a product without a price one, and ignore prices for options that have gone', () => {
    const unpriced = { ...product, priceConfirmed: false as const };
    const prices = Object.fromEntries(product.variants.map((v) => [v.id, 5000]));
    expect(editedProduct(unpriced, { prices }).priceConfirmed).toBeUndefined();
    expect(editedSummary({ ...(unpriced as unknown as ProductSummary), priceConfirmed: false }, { prices }).priceConfirmed).toBeUndefined();
    expect(editedProduct(unpriced, { name: 'x' }).priceConfirmed).toBe(false);
    expect(editedProduct(product, { prices: { gone: 5000 } }).fromPriceCents).toBe(product.fromPriceCents);
  });

  it('are checked when read back', () => {
    expect(readEdit({ name: 'A', availability: 'maybe', prices: { a: -1 }, extra: 1 })).toEqual({ name: 'A' });
    expect(readEdit({ prices: {} })).toBeNull();
    expect(readEdit('text')).toBeNull();
  });
});
