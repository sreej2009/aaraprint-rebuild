/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Product } from '@/lib/catalogue/types';
import { approvalStatus } from '@/features/studio/approval/approval';
import { sampleDesignFor } from '@/features/studio/demo/sample-design';
import { designFingerprint, fingerprintVersion } from '@/features/studio/persistence/fingerprint';
import type { DesignApproval, DesignRecord } from '@/features/studio/persistence/records';
import type { StudioProfile } from '@/features/studio/profile/types';
import { createBlankDesign, createShapeElement } from '@/features/studio/schema/create';
import { CURRENT_SCHEMA_VERSION, type DesignDocument } from '@/features/studio/schema/types';
import { parseDesign } from '@/features/studio/schema/validate';
import { createStudioStore } from '@/features/studio/store';
import { readProduct, readProfile } from '@/features/studio/testing/catalogue-fixtures';
import { printFromProfile } from './resolve';
import { productGeometry } from './session';
import savedFlyers from './fixtures/saved-a5-flyer-designs-v5.json';
import savedMugs from './fixtures/saved-mug-designs-v4.json';

/**
 * Saved designs and Phase 1's sizing rules (owner requirement): a design saved before a rule — a
 * circle card at the old 59.3 mm canvas, a vertical card saved unrotated, 6 mm corners saved at
 * 3 mm — is never changed on its own. It opens exactly as saved; the Studio offers Apply (one undo
 * step, artwork fitted) or Keep (nothing changes, its approval stays valid). A new design, and an
 * option the customer changes that changes the size or shape, still take the rule's print area.
 */

const profiles = fs
  .readdirSync(path.resolve('public/api/v1/studio'))
  .map((file) => JSON.parse(fs.readFileSync(path.resolve('public/api/v1/studio', file), 'utf8')) as StudioProfile);

const defaultVariant = (product: Product) => product.variants.find((v) => v.isDefault) ?? product.variants[0]!;
const variantWith = (product: Product, key: string) => {
  const value = product.optionGroups.flatMap((g) => g.values).find((v) => v.key === key)!;
  const group = product.optionGroups.find((g) => g.values.includes(value))!;
  const others = defaultVariant(product).optionValueIds.filter((id) => !group.values.some((v) => v.id === id));
  return product.variants.find((v) => v.optionValueIds.includes(value.id) && others.every((id) => v.optionValueIds.includes(id)))!;
};

/**
 * A design as the Studio saved it at 7fe5137 (schema v4): every side at the profile's own print
 * area — what every design had before Phase 1 — with the product's configuration.
 */
function savedBeforePhase1(slug: string, { variantId, orientation, content = true }: { variantId?: string; orientation?: 'horizontal' | 'vertical'; content?: boolean } = {}): DesignDocument {
  const product = readProduct(slug);
  const profile = readProfile(slug);
  const blank = createBlankDesign(profile, { catalogue: product, variantId: variantId ?? defaultVariant(product).id });
  let doc: DesignDocument = asVersion({ ...blank, surfaces: blank.surfaces.map((s) => ({ ...s, print: printFromProfile(profile) })) }, 4);
  if (orientation) doc = { ...doc, product: { ...doc.product, configuration: { ...doc.product.configuration, orientation } } };
  if (content) {
    const disc = createShapeElement('circle', { x: 40, y: 40, width: 400, height: 300 }, { id: 'disc' });
    doc = { ...doc, surfaces: doc.surfaces.map((s, i) => (i === 0 ? { ...s, elements: [disc] } : s)) };
  }
  return doc;
}

/** Through storage: JSON, then the validator (v4 → v5 migration), as a restored design. */
function restore(doc: DesignDocument): DesignDocument {
  const result = parseDesign(JSON.parse(JSON.stringify(doc)));
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.document;
}

/** A document at an older schema version, as stored (the type only knows the current one). */
const asVersion = (doc: Omit<DesignDocument, 'schemaVersion'>, schemaVersion: number) => ({ ...doc, schemaVersion }) as unknown as DesignDocument;

const approvalOf = (doc: DesignDocument): DesignApproval => ({ versionId: 'v-approved', fingerprint: designFingerprint(doc), approvedAt: 1, variantId: doc.product.variantId, sku: null, quantity: 100 });

function storeFor(doc: DesignDocument) {
  const product = readProduct(doc.product.slug);
  return createStudioStore({ document: doc, catalogue: product, measureText: null, geometry: productGeometry(product, readProfile(doc.product.slug)) });
}

describe('v4 → v5: every saved design opens unchanged, with the same approval', () => {
  it('every catalogue profile: a v4 design (blank, and with content) migrates to v5 with identical content and fingerprint', () => {
    let checked = 0;
    for (const profile of profiles) {
      const product = readProduct(profile.slug);
      for (const content of [false, true]) {
        const saved = savedBeforePhase1(profile.slug, { content });
        const restored = restore(saved);
        expect(restored.schemaVersion, profile.slug).toBe(CURRENT_SCHEMA_VERSION);
        expect(asVersion(restored, 4), profile.slug).toEqual(saved);
        expect(designFingerprint(restored), profile.slug).toBe(designFingerprint(saved));
        expect(approvalStatus(approvalOf(saved), restored), profile.slug).toBe('approved');
        checked += 1;
      }
      // A sample design (text, image placeholder, shapes) too.
      const sample = sampleDesignFor(createBlankDesign(profile, { catalogue: product }));
      const v4 = asVersion({ ...sample, surfaces: sample.surfaces.map((s) => ({ ...s, print: printFromProfile(profile) })) }, 4);
      expect(designFingerprint(restore(v4)), profile.slug).toBe(designFingerprint(v4));
    }
    expect(checked).toBe(profiles.length * 2);
  }, 60_000);

  it('a v4 design with print finishes (BC-4 foil) keeps its v4 fingerprint; a v3 design keeps its v3 one', () => {
    const foil = savedBeforePhase1('business-card-foil');
    const marked: DesignDocument = { ...foil, surfaces: foil.surfaces.map((s, i) => (i === 0 ? { ...s, elements: s.elements.map((e) => ({ ...e, finish: { kind: 'foil' } as never })) } : s)) };
    const restored = restore(marked);
    expect(fingerprintVersion(marked)).toBe(4);
    expect(fingerprintVersion(restored)).toBe(4);
    expect(designFingerprint(restored)).toBe(designFingerprint(marked));
    const v3 = asVersion(savedBeforePhase1('business-card-classic'), 3);
    expect(designFingerprint(restore(v3))).toBe(designFingerprint(v3));
  });

  // Saved and approved in the browser by the 7fe5137 build (BC-4), copied from its storage unedited.
  it.each(savedMugs as unknown as DesignRecord[])('a real saved mug ($productSlug) opens unchanged and stays approved', (record) => {
    expect(record.schemaVersion).toBe(4);
    const restored = restore(record.document as DesignDocument);
    const approval = record.approval as DesignApproval;
    expect(restored.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(asVersion(restored, 4)).toEqual(record.document);
    expect(designFingerprint(restored)).toBe(record.fingerprint);
    expect(approvalStatus(approval, restored)).toBe('approved');
    expect(productGeometry(readProduct(record.productSlug), readProfile(record.productSlug)).mismatch(restored)).toEqual([]);
    // Opening it in the Studio changes nothing; an edit does make the approval stale, and Undo restores it.
    const store = storeFor(restored);
    store.getState().actions.syncProductVariant(restored.product.variantId);
    expect(store.getState().document).toEqual(restored);
    store.getState().actions.execute('Clear front', (d) => ({ ...d, surfaces: d.surfaces.map((s, i) => (i === 0 ? { ...s, elements: [] } : s)) }));
    expect(approvalStatus(approval, store.getState().document)).toBe('changed');
    store.getState().actions.undo();
    expect(approvalStatus(approval, store.getState().document)).toBe('approved');
  });

  it('the fingerprint rule: v5 only for die-cut paths, so no older design ever moves', () => {
    for (const doc of [savedBeforePhase1('business-card-circle'), savedBeforePhase1('stationery-letterheads-standard'), savedBeforePhase1('label-roll-product')]) {
      expect(fingerprintVersion(restore(doc))).toBe(3);
    }
  });
});

describe('what a saved design differs in', () => {
  const geometryOf = (slug: string) => productGeometry(readProduct(slug), readProfile(slug));

  it('a circle card saved at the old 700 px canvas (59.3 mm): the Standard (55mm) option resolves to 650 px', () => {
    const saved = restore(savedBeforePhase1('business-card-circle'));
    const [diff] = geometryOf('business-card-circle').mismatch(saved);
    expect(diff).toMatchObject({ surfaceId: 'front', current: { widthPx: 700, heightPx: 700 }, target: { widthPx: 650, heightPx: 650 } });
    expect(geometryOf('business-card-circle').mismatch(saved)).toHaveLength(2);
  });

  it('6 mm corners saved at the profile’s 3 mm; a vertical card saved unrotated; a vertical letterhead is already right', () => {
    const corners = restore(savedBeforePhase1('business-card-rounded-corner', { variantId: variantWith(readProduct('business-card-rounded-corner'), 'radius-6mm').id }));
    expect(geometryOf('business-card-rounded-corner').mismatch(corners)[0]).toMatchObject({ current: { trim: { cornerRadiusPx: 35 } }, target: { trim: { cornerRadiusPx: 71 } } });
    const vertical = restore(savedBeforePhase1('business-card-standard', { orientation: 'vertical' }));
    expect(geometryOf('business-card-standard').mismatch(vertical)[0]).toMatchObject({ current: { widthPx: 1050, heightPx: 600 }, target: { widthPx: 600, heightPx: 1050 } });
    expect(geometryOf('business-card-standard').mismatch(restore(savedBeforePhase1('business-card-standard', { orientation: 'horizontal' })))).toEqual([]);
    expect(geometryOf('stationery-letterheads-standard').mismatch(restore(savedBeforePhase1('stationery-letterheads-standard', { orientation: 'vertical' })))).toEqual([]);
  });

  it('designs made now, and products without a rule, never differ', () => {
    for (const slug of ['business-card-circle', 'business-card-leaf', 'sticker-label-industrial', 'label-roll-product', 'gift-mug-personalised', 'umbrella-single-fold']) {
      const product = readProduct(slug);
      expect(geometryOf(slug).mismatch(createBlankDesign(readProfile(slug), { catalogue: product, variantId: defaultVariant(product).id })), slug).toEqual([]);
    }
  });
});

describe('the Studio store never changes a saved design on its own', () => {
  it('opening, the variant sync, and replaceDocument keep the saved print areas', () => {
    const saved = restore(savedBeforePhase1('business-card-circle'));
    const store = storeFor(saved);
    expect(store.getState().document).toBe(saved);
    store.getState().actions.syncProductVariant(saved.product.variantId);
    store.getState().actions.syncProductVariant(variantWith(readProduct('business-card-circle'), 'diameter-65mm').id);
    expect(store.getState().document.surfaces.map((s) => s.print.widthPx)).toEqual([700, 700]);
    store.getState().actions.replaceDocument(saved);
    expect(store.getState().document.surfaces[0]!.print).toEqual(saved.surfaces[0]!.print);
  });

  it('an option that doesn’t change the size (Quantity) leaves the saved size alone; the approval goes stale only for the quantity', () => {
    const saved = restore(savedBeforePhase1('business-card-circle'));
    const store = storeFor(saved);
    const product = readProduct('business-card-circle');
    const quantity = product.optionGroups.find((g) => g.name === 'Quantity')!;
    expect(store.getState().actions.setProductOption(quantity.id, quantity.values.find((v) => v.key === 'qty-250')!.id)).toBe(true);
    expect(store.getState().document.surfaces.map((s) => s.print.widthPx)).toEqual([700, 700]);
    expect(store.getState().document.surfaces[0]!.elements[0]).toEqual(saved.surfaces[0]!.elements[0]);
    store.getState().actions.undo();
    expect(designFingerprint(store.getState().document)).toBe(designFingerprint(saved));
  });

  it('Apply: one undo step, artwork fitted; Undo puts back the saved design and its approval; Redo applies again', () => {
    const saved = restore(savedBeforePhase1('business-card-circle'));
    const approval = approvalOf(saved);
    const store = storeFor(saved);
    expect(store.getState().actions.applyGeometry()).toBe(true);
    const applied = store.getState().document;
    expect(applied.surfaces.map((s) => s.print.widthPx)).toEqual([650, 650]);
    expect(applied.surfaces[0]!.elements[0]!.width).toBeCloseTo((400 * 650) / 700, 1);
    expect(store.getState().history.past).toHaveLength(1);
    expect(store.getState().history.past[0]!.label).toBe('Apply new size');
    expect(productGeometry(readProduct('business-card-circle'), readProfile('business-card-circle')).mismatch(applied)).toEqual([]);
    expect(approvalStatus(approval, applied)).toBe('changed');
    // Nothing left to apply.
    expect(store.getState().actions.applyGeometry()).toBe(false);
    store.getState().actions.undo();
    expect(store.getState().document).toEqual(saved);
    expect(approvalStatus(approval, store.getState().document)).toBe('approved');
    store.getState().actions.redo();
    expect(store.getState().document.surfaces[0]!.print.widthPx).toBe(650);
  });

  it('choosing a size option on a saved design is the customer’s change: it takes that size, in the same undo step', () => {
    const saved = restore(savedBeforePhase1('business-card-circle'));
    const store = storeFor(saved);
    const product = readProduct('business-card-circle');
    const diameter = product.optionGroups.find((g) => g.name === 'Diameter')!;
    store.getState().actions.setProductOption(diameter.id, diameter.values.find((v) => v.key === 'diameter-65mm')!.id);
    expect(store.getState().document.surfaces[0]!.print.widthPx).toBe(768);
    expect(store.getState().history.past).toHaveLength(1);
    store.getState().actions.undo();
    expect(store.getState().document).toEqual(saved);
  });

  it('a new design seeded from a link takes its variant’s size (product page)', () => {
    const product = readProduct('business-card-circle');
    const blank = createBlankDesign(readProfile('business-card-circle'), { catalogue: product, variantId: defaultVariant(product).id });
    const store = storeFor(blank);
    store.getState().actions.syncProductVariant(variantWith(product, 'diameter-65mm').id, { geometry: true });
    expect(store.getState().document.surfaces[0]!.print.widthPx).toBe(768);
    expect(store.getState().history.past).toHaveLength(0);
  });
});

describe('A5 flyers saved before their size was corrected (decision D2: 105 × 148 mm → 148 × 210 mm)', () => {
  // Saved and approved in the browser by the build before the correction, copied from its storage unedited.
  const records = savedFlyers as unknown as DesignRecord[];
  const prints = (doc: DesignDocument) => doc.surfaces.map((s) => [s.print.widthPx, s.print.heightPx]);
  const OLD = [1240, 1748];
  const A5 = [1748, 2480];

  it('covers all four products', () => {
    expect(records.map((r) => r.productSlug).sort()).toEqual(['flyer-a5-heavyweight', 'flyer-a5-matte', 'flyer-a5-recycled', 'flyer-a5-standard']);
  });

  it.each(records)('$productSlug opens as saved and stays approved; Apply is one undo step; Undo brings both back', (record) => {
    const approval = record.approval as DesignApproval;
    const restored = restore(record.document as DesignDocument);
    // Saved as v5; opens as the current version (M3: v6) with exactly the same content.
    expect(restored.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(asVersion(restored, 5)).toEqual(record.document);
    expect(prints(restored)).toEqual([OLD, OLD]);
    expect(designFingerprint(restored)).toBe(record.fingerprint);
    expect(approvalStatus(approval, restored)).toBe('approved');

    const geometry = productGeometry(readProduct(record.productSlug), readProfile(record.productSlug));
    expect(geometry.mismatch(restored).map((m) => [m.target.widthPx, m.target.heightPx])).toEqual([A5, A5]);

    // Opening it, and the variant sync, change nothing.
    const store = storeFor(restored);
    store.getState().actions.syncProductVariant(restored.product.variantId);
    expect(store.getState().document).toEqual(restored);
    expect(store.getState().history.past).toHaveLength(0);

    expect(store.getState().actions.applyGeometry()).toBe(true);
    const applied = store.getState().document;
    expect(prints(applied)).toEqual([A5, A5]);
    expect(geometry.mismatch(applied)).toEqual([]);
    // The artwork is fitted, not lost: same elements, scaled with the sheet.
    expect(applied.surfaces.map((s) => s.elements.map((e) => e.id))).toEqual(restored.surfaces.map((s) => s.elements.map((e) => e.id)));
    const scale = applied.surfaces[0]!.elements[0]!.width / restored.surfaces[0]!.elements[0]!.width;
    expect(scale).toBeGreaterThan(1.4);
    expect(scale).toBeLessThan(1.42);
    expect(store.getState().history.past).toHaveLength(1);
    expect(approvalStatus(approval, applied)).toBe('changed');

    store.getState().actions.undo();
    expect(store.getState().document).toEqual(restored);
    expect(approvalStatus(approval, store.getState().document)).toBe('approved');
  });

  it.each(records.map((r) => r.productSlug))('a new %s design is A5 and never differs', (slug) => {
    const product = readProduct(slug);
    const blank = createBlankDesign(readProfile(slug), { catalogue: product, variantId: defaultVariant(product).id });
    expect(prints(blank)).toEqual([A5, A5]);
    expect(productGeometry(product, readProfile(slug)).mismatch(blank)).toEqual([]);
  });
});
