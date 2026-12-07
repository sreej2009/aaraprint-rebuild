import { describe, expect, it } from 'vitest';
import { productWorkflow } from '@/features/product-workflow/registry';
import type { Product } from '@/lib/catalogue/types';
import { approvalBlockers, approvalStatus } from '../approval/approval';
import { setElementFinish } from '../commands';
import { designFingerprint, fingerprintVersion } from '../persistence/fingerprint';
import { evaluatePrintChecks, type ResourceState } from '../preflight/print-checks';
import { createBlankDesign, createImageElement, createTextElement } from '../schema/create';
import { migrateV3ToV4, parseDesign } from '../schema/validate';
import { CURRENT_SCHEMA_VERSION, type DesignDocument } from '../schema/types';
import { createStudioStore } from '../store';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { deepFreeze, sampleDesign, sequentialIds, uploadAsset } from '../testing/fixtures';
import { finishOffers } from './finish-rules';

/** BC-3 in the design document: schema v4, fingerprints, commands, undo, Print Check and approval. */

const asV3 = (doc: DesignDocument) => JSON.parse(JSON.stringify({ ...doc, schemaVersion: 3 })) as Record<string, unknown>;
const withFoil = (doc: DesignDocument, index = 1): DesignDocument => {
  const copy = structuredClone(doc);
  copy.surfaces[0]!.elements[index] = { ...copy.surfaces[0]!.elements[index]!, finish: { kind: 'foil' } };
  return copy;
};
const errorsOf = (input: unknown) => {
  const result = parseDesign(input);
  return result.ok ? [] : result.errors.map((e) => `${e.path}: ${e.message}`);
};

describe('schema v4', () => {
  it('v3 → v4 is the identity: a v3 design opens with its artwork exactly as saved', () => {
    const doc = sampleDesign();
    expect(migrateV3ToV4(asV3(doc))).toEqual(asV3(doc));
    const result = parseDesign(asV3(doc));
    expect(result.ok && result.migratedFrom).toBe(3);
    expect(result.ok && result.document).toEqual({ ...doc, schemaVersion: CURRENT_SCHEMA_VERSION });
  });

  it('round-trips an element finish on text, shapes and images; no finish stores no key', () => {
    const doc = withFoil(sampleDesign());
    doc.surfaces[0]!.elements[0] = { ...doc.surfaces[0]!.elements[0]!, finish: { kind: 'spot-uv' } };
    doc.surfaces[0]!.elements[2] = { ...doc.surfaces[0]!.elements[2]!, finish: { kind: 'foil' } };
    const result = parseDesign(JSON.stringify(doc));
    expect(result.ok && result.document).toEqual(doc);
    expect(JSON.stringify(sampleDesign())).not.toContain('"finish"');
  });

  it('rejects an unknown finish kind or an extra field (a newer Studio bumps the schema)', () => {
    const bad = structuredClone(sampleDesign()) as unknown as { surfaces: { elements: Record<string, unknown>[] }[] };
    bad.surfaces[0]!.elements[1]!.finish = { kind: 'emboss' };
    expect(errorsOf(bad).join()).toMatch(/finish\.kind/);
    bad.surfaces[0]!.elements[1]!.finish = { kind: 'foil', colour: 'gold' };
    expect(errorsOf(bad).join()).toMatch(/unknown field "colour"/);
    bad.surfaces[0]!.elements[1]!.finish = 'foil';
    expect(errorsOf(bad)).not.toEqual([]);
  });
});

describe('approval fingerprints stay valid (plan §5.4)', () => {
  it('a finish-free design fingerprints as v3: an approval made before BC-3 still matches', () => {
    const doc = sampleDesign();
    const v3Fingerprint = designFingerprint({ ...doc, schemaVersion: 3 } as unknown as DesignDocument);
    expect(fingerprintVersion(doc)).toBe(3);
    expect(designFingerprint(doc)).toBe(v3Fingerprint);
    const reopened = parseDesign(asV3(doc));
    expect(reopened.ok && designFingerprint(reopened.document)).toBe(v3Fingerprint);
  });

  it('a finish changes it; removing the finish returns to the same fingerprint', () => {
    const doc = sampleDesign();
    const foiled = withFoil(doc);
    expect(fingerprintVersion(foiled)).toBe(4);
    expect(designFingerprint(foiled)).not.toBe(designFingerprint(doc));
    const removed = setElementFinish(foiled, 'front', ['el_name'], null);
    expect(designFingerprint(removed)).toBe(designFingerprint(doc));
    expect(removed.surfaces[0]!.elements[1]).not.toHaveProperty('finish');
  });
});

describe('setting a finish', () => {
  const setup = (doc: DesignDocument = sampleDesign()) => createStudioStore({ document: deepFreeze(doc), newId: sequentialIds() });
  const finishOf = (store: ReturnType<typeof setup>, id: string, side = 0) => store.getState().document.surfaces[side]!.elements.find((e) => e.id === id)?.finish?.kind ?? null;

  it('on several elements is one undo step, with a label; undo and redo restore it exactly', () => {
    const store = setup();
    const { actions } = store.getState();
    expect(actions.setFinish(['el_name', 'el_logo'], { kind: 'foil' }, { label: 'Apply gold foil to 2 items' })).toBe(true);
    expect([finishOf(store, 'el_name'), finishOf(store, 'el_logo'), finishOf(store, 'el_band')]).toEqual(['foil', 'foil', null]);
    expect(store.getState().history.past.at(-1)?.label).toBe('Apply gold foil to 2 items');
    expect(store.getState().history.past).toHaveLength(1);
    actions.undo();
    expect([finishOf(store, 'el_name'), finishOf(store, 'el_logo')]).toEqual([null, null]);
    actions.redo();
    expect([finishOf(store, 'el_name'), finishOf(store, 'el_logo')]).toEqual(['foil', 'foil']);
    expect(actions.setFinish(['el_name'], null)).toBe(true);
    expect(store.getState().document.surfaces[0]!.elements[1]).not.toHaveProperty('finish');
  });

  it('changes nothing (and records no step) when nothing changes or the layer is locked', () => {
    const doc = sampleDesign();
    doc.surfaces[0]!.elements[1] = { ...doc.surfaces[0]!.elements[1]!, locked: true };
    const store = setup(doc);
    const { actions } = store.getState();
    expect(actions.setFinish(['el_name'], { kind: 'foil' })).toBe(false);
    expect(actions.setFinish(['el_band'], null)).toBe(false);
    expect(store.getState().history.past).toHaveLength(0);
  });

  it('is kept by duplicate and by copying the front to the back (where it prints as normal ink, U8)', () => {
    const store = setup(withFoil(sampleDesign()));
    const { actions } = store.getState();
    actions.duplicateElements(['el_name'], 10);
    const copies = store.getState().document.surfaces[0]!.elements.filter((e) => e.finish?.kind === 'foil');
    expect(copies).toHaveLength(2);
    actions.copySurface('front', 'back', 'replace');
    expect(store.getState().document.surfaces[1]!.elements.filter((e) => e.finish?.kind === 'foil')).toHaveLength(2);
  });

  it('moving or resizing an element keeps its finish', () => {
    const store = setup(withFoil(sampleDesign()));
    const { actions } = store.getState();
    actions.select(['el_name']);
    actions.moveElements(['el_name'], 20, 20);
    actions.updateElements(['el_name'], { width: 500 });
    expect(finishOf(store, 'el_name')).toBe('foil');
  });
});

describe('Print Check and approval (D7, U2, U4, U8)', () => {
  const available = (_id: string): ResourceState => 'available';
  const variantWith = (product: Product, key: string) => {
    const ids = product.optionGroups.map((g) => (g.values.find((v) => v.key === key) ?? g.values[0]!).id);
    return product.variants.find((v) => ids.every((id) => v.optionValueIds.includes(id)))!;
  };
  function design(slug: string, key: string): { product: Product; doc: DesignDocument } {
    const product = readProduct(slug);
    const profile = readProfile(slug);
    const doc = createBlankDesign(profile, { newId: () => 'design_1', variantId: variantWith(product, key).id, catalogue: product });
    doc.product.configuration.orientation = 'horizontal';
    doc.surfaces[0]!.elements.push(createTextElement({ x: 100, y: 100, width: 400, height: 60 }, { id: 'el_name', text: 'Riya Sharma' }));
    doc.surfaces[1]!.elements.push(createTextElement({ x: 100, y: 100, width: 400, height: 60 }, { id: 'el_web', text: 'riya.example' }));
    return { product, doc };
  }
  const check = (product: Product, doc: DesignDocument) => {
    const report = evaluatePrintChecks({ document: doc, imageState: available, graphicState: available, finishOffers: finishOffers(product, doc.product.configuration) });
    const blockers = approvalBlockers({ product, workflow: productWorkflow(product.slug), document: doc, report });
    return { report, blockers, issues: report.sides.flatMap((s) => s.issues.filter((i) => i.kind.startsWith('finish-')).map((i) => `${s.surfaceId}:${i.kind}:${i.level}`)) };
  };

  it('blocks approval for foil, Spot UV logo-only and spot gloss with nothing marked; marking one clears it', () => {
    for (const [slug, key, noun] of [
      ['business-card-foil', 'foil-silver', 'silver foil'],
      ['business-card-spot-uv', 'uv-logo', 'Spot UV'],
      ['business-card-premium-matte', 'lam-spot-gloss', 'spot gloss'],
    ] as const) {
      const { product, doc } = design(slug, key);
      const before = check(product, doc);
      expect(before.blockers.map((b) => b.kind), key).toEqual(['finish-missing']);
      expect(before.blockers[0]!.message).toBe(`Choose what to print in ${noun} before approving: nothing on the design is marked yet.`);
      expect(before.issues).toContain('front:finish-missing:serious');
      const kind = slug === 'business-card-foil' ? 'foil' : 'spot-uv';
      const marked = setElementFinish(doc, 'front', ['el_name'], { kind });
      const after = check(product, marked);
      expect(after.blockers, key).toEqual([]);
      expect(after.issues).toEqual(['front:finish-provisional-advice:notice']);
    }
  });

  it('never blocks floods, soft-touch or products without finishes, and adds no finish issue to them', () => {
    for (const [slug, key] of [
      ['business-card-spot-uv', 'uv-front-full'],
      ['business-card-spot-uv', 'uv-both-sides'],
      ['business-card-premium-matte', 'lam-soft-touch'],
      ['business-card-classic', 'qty-100'],
      ['business-card-raised-foil', 'qty-100'],
      ['business-card-diamond', 'qty-100'],
    ] as const) {
      const { product, doc } = design(slug, key);
      const { blockers, issues } = check(product, doc);
      expect(blockers, `${slug} ${key}`).toEqual([]);
      const advice: Record<string, string[]> = {
        'uv-front-full': ['front:finish-provisional-advice:notice'],
        'uv-both-sides': ['front:finish-provisional-advice:notice', 'back:finish-provisional-advice:notice'],
      };
      expect(issues, `${slug} ${key}`).toEqual(advice[key] ?? []);
    }
  });

  it('warns (never blocks) for a finish on a photo, notes partial transparency, and reports a finish not printed on the back', () => {
    const { product, doc } = design('business-card-foil', 'foil-gold');
    const photo = uploadAsset('asset_photo', { mime: 'image/jpeg', name: 'photo.jpg' });
    doc.assets[photo.id] = photo;
    doc.surfaces[0]!.elements.push(createImageElement({ kind: 'asset', assetId: photo.id }, { x: 600, y: 100, width: 200, height: 150 }, { id: 'el_photo', finish: { kind: 'foil' } }));
    doc.surfaces[0]!.elements[0] = { ...doc.surfaces[0]!.elements[0]!, finish: { kind: 'foil' }, opacity: 0.8 };
    doc.surfaces[1]!.elements[0] = { ...doc.surfaces[1]!.elements[0]!, finish: { kind: 'foil' } };
    const { blockers, issues, report } = check(product, doc);
    expect(blockers).toEqual([]);
    expect(issues).toEqual(expect.arrayContaining(['front:finish-photo:warning', 'front:finish-transparency:notice', 'back:finish-not-printed:warning']));
    expect(report.sides[1]!.issues.find((i) => i.kind === 'finish-not-printed')!.detail).toMatch(/prints in normal ink/);
  });

  it('an approval made before BC-3 (finish-free, fingerprinted as v3) still reads approved', () => {
    const doc = sampleDesign();
    const approval = { versionId: 'v1', fingerprint: designFingerprint({ ...doc, schemaVersion: 3 } as unknown as DesignDocument), approvedAt: 1, variantId: null, sku: null, quantity: 1 };
    expect(approvalStatus(approval as Parameters<typeof approvalStatus>[0], doc)).toBe('approved');
  });
});
