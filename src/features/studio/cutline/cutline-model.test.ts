/// <reference types="node" />
import { describe, expect, it, vi } from 'vitest';
import { confirmCutline, detectCutline, movePoint, smoothCutline, type RgbaImage } from '@/features/cutline';
import { productWorkflow } from '@/features/product-workflow/registry';
import { approvalBlockers } from '../approval/approval';
import * as cmd from '../commands';
import { designFingerprint, fingerprintVersion } from '../persistence/fingerprint';
import { evaluatePrintChecks } from '../preflight/print-checks';
import type { StudioCutlineSpec, StudioProfile } from '../profile/types';
import { loadStudio } from '../shell/load-studio';
import { phoneMoreTools, RAIL_TOOLS, railTools } from '../shell/tools';
import { createBlankDesign, createImageElement } from '../schema/create';
import type { DesignDocument, SurfaceCutline } from '../schema/types';
import { parseDesign } from '../schema/validate';
import { createStudioStore } from '../store';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { cardProfile, sequentialIds, uploadAsset } from '../testing/fixtures';
import { cutlineFixtureRequested, withCutlineFixture } from './dev-fixture';
import { applyCutlineEdit } from './edit-actions';
import {
  analysisPxPerMm,
  analysisSize,
  artworkToDesign,
  cutlineBlocker,
  cutlineSettings,
  cutlineState,
  nearestOnSegment,
  rounded,
  supplierLimitsKnown,
  surfaceCutlineFrom,
  type UploadImage,
} from './model';
import { maskFor } from './runtime';

/**
 * The Studio cutline layer (M3) without the UI: the saved cutline (schema v6), whether it still
 * fits its artwork, the approval rule, the edit/confirm cycle through the store and undo, and that
 * nothing changes for products and designs without a cutline.
 */

// Each detection analyses a 1200 × 800 artwork (about half a second alone; slower under a full run).
vi.setConfig({ testTimeout: 30_000 });

const SPEC: StudioCutlineSpec = { sideId: 'front', offsetMm: 2, safeMarginMm: 1 };
const ART = { width: 1200, height: 800 };

/** A card with one uploaded artwork: 600 × 400 print px (about 51 × 34 mm at 300 DPI). */
function artworkDesign(): DesignDocument {
  const blank = createBlankDesign(cardProfile, { variantId: 'variant_1', newId: sequentialIds() });
  const asset = uploadAsset('asset_art', { name: 'art.png', naturalWidth: ART.width, naturalHeight: ART.height });
  const element = createImageElement({ kind: 'asset', assetId: asset.id }, { x: 200, y: 100, width: 600, height: 400 }, { id: 'el_art' });
  return { ...blank, assets: { [asset.id]: asset }, surfaces: [{ ...blank.surfaces[0]!, elements: [element] }, blank.surfaces[1]!] };
}

/** A filled disc on a transparent background. */
function discPixels({ width, height }: { width: number; height: number }): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  const r = Math.min(width, height) * 0.3;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((x - width / 2) ** 2 + (y - height / 2) ** 2 <= r * r) data.set([40, 60, 200, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

function art(doc: DesignDocument): UploadImage {
  return doc.surfaces[0]!.elements[0] as UploadImage;
}

/** Detect a cutline for the design's artwork, as the Cutline panel does. */
function detected(doc: DesignDocument, spec = SPEC) {
  const element = art(doc);
  const size = analysisSize(element, doc.assets[element.source.assetId]!);
  const pixels = discPixels(size);
  const ink = { kind: 'alpha', threshold: 32 } as const;
  const masked = maskFor(pixels, ink, analysisPxPerMm(element, size.width, 300));
  if (!masked.ok) throw new Error('no mask');
  const result = detectCutline(masked.mask, cutlineSettings(spec, spec.offsetMm));
  if (!result.ok) throw new Error(result.issues.map((i) => i.message).join(' '));
  return { saved: surfaceCutlineFrom(result.detection, element, size, ink), mask: masked.mask, pixels };
}

const withCutline = (doc: DesignDocument, saved: SurfaceCutline) => cmd.setSurfaceCutline(doc, 'front', saved);

describe('the analysis image', () => {
  it('keeps the element’s proportions at the file’s resolution, at most 2048 px', () => {
    expect(analysisSize({ width: 600, height: 400 }, { naturalWidth: 1200, naturalHeight: 800 })).toEqual({ width: 1200, height: 800 });
    // Stretched in its box: the analysis follows the box, as the canvas draws it.
    expect(analysisSize({ width: 600, height: 600 }, { naturalWidth: 1200, naturalHeight: 800 })).toEqual({ width: 1200, height: 1200 });
    expect(analysisSize({ width: 3000, height: 1500 }, { naturalWidth: 6000, naturalHeight: 3000 })).toEqual({ width: 2048, height: 1024 });
    // 1200 px across 600 print px at 300 DPI (50.8 mm).
    expect(analysisPxPerMm({ width: 600 }, 1200, 300)).toBeCloseTo(1200 / 50.8, 6);
  });
});

describe('cutline state and approval', () => {
  it('detect → not confirmed → confirmed; any edit clears the confirmation; undo brings the confirmed revision back', () => {
    const doc = artworkDesign();
    const { saved, mask } = detected(doc);
    const store = createStudioStore({ document: withCutline(doc, saved) });
    const side = () => store.getState().document.surfaces[0]!;
    expect(cutlineState(side(), SPEC).kind).toBe('unconfirmed');
    expect(side().cutline!.cutline.revision).toBe(1);

    const settings = cutlineSettings(SPEC, saved.cutline.detected.settings.offsetMm);
    expect(applyCutlineEdit(store, 'front', side().cutline!, confirmCutline(side().cutline!.cutline, mask, settings), 'Confirm cutline')).toBeNull();
    expect(cutlineState(side(), SPEC).kind).toBe('confirmed');
    expect(side().cutline!.cutline.confirmedRevision).toBe(1);

    const current = side().cutline!;
    const p = current.cutline.points[0]!;
    expect(applyCutlineEdit(store, 'front', current, movePoint(current.cutline, 0, [p[0] + 3.333, p[1]]), 'Move cutline point')).toBeNull();
    expect(cutlineState(side(), SPEC).kind).toBe('unconfirmed');
    expect(side().cutline!.cutline).toMatchObject({ revision: 2, confirmedRevision: null, origin: 'edited' });
    // Stored to 0.01 px.
    expect(side().cutline!.cutline.points[0]![0]).toBe(Math.round((p[0] + 3.333) * 100) / 100);

    store.getState().actions.undo();
    expect(cutlineState(side(), SPEC).kind).toBe('confirmed');
    store.getState().actions.redo();
    expect(cutlineState(side(), SPEC).kind).toBe('unconfirmed');
  });

  it('confirming is refused while the check has errors', () => {
    const doc = artworkDesign();
    const { saved, mask } = detected(doc);
    // A bow tie: self-intersecting.
    const bowTie = { ...saved.cutline, points: [[0, 0], [1200, 800], [1200, 0], [0, 800]] as const };
    const result = confirmCutline(bowTie, mask, cutlineSettings(SPEC, 2));
    expect(result.ok).toBe(false);
    expect(result.report.issues.map((i) => i.code)).toContain('self-intersecting');
  });

  it('a cutline is stale when its artwork is removed, hidden, replaced or resized, or the cutting rules change', () => {
    const base = withCutline(artworkDesign(), detected(artworkDesign()).saved);
    const doc = cmd.addAsset(base, uploadAsset('asset_other'));
    const edit = (patch: Record<string, unknown>) => cmd.updateElement(doc, 'front', 'el_art', patch);
    const state = (d: DesignDocument, spec = SPEC) => cutlineState(d.surfaces[0]!, spec);
    expect(state(doc).kind).toBe('unconfirmed');
    expect(state(edit({ x: 50, y: 20, rotation: 30 })).kind).toBe('unconfirmed'); // moving and turning are fine
    expect(state(edit({ width: 620 }))).toMatchObject({ kind: 'stale', reason: 'artwork-resized' });
    expect(state(edit({ hidden: true }))).toMatchObject({ kind: 'stale', reason: 'element-hidden' });
    expect(state(edit({ source: { kind: 'asset', assetId: 'asset_other' } }))).toMatchObject({ kind: 'stale', reason: 'artwork-replaced' });
    expect(state(cmd.removeElements(doc, 'front', ['el_art']))).toMatchObject({ kind: 'stale', reason: 'element-missing' });
    expect(state(doc, { ...SPEC, safeMarginMm: 1.5 })).toMatchObject({ kind: 'stale', reason: 'rules-changed' });
    expect(state(doc, { ...SPEC, minBridgeMm: 2, minInnerRadiusMm: 1 })).toMatchObject({ kind: 'stale', reason: 'rules-changed' });
    // A different starting offset is not a rule: the customer chose the offset.
    expect(state(doc, { ...SPEC, offsetMm: 5 }).kind).toBe('unconfirmed');
  });

  it('blocks approval until the cutline is confirmed, only on products cut to their artwork', () => {
    const card = readProduct('business-card-classic');
    const workflow = productWorkflow('business-card-classic');
    const variant = card.variants.find((v) => v.isDefault) ?? card.variants[0]!;
    const base = createBlankDesign(readProfile('business-card-classic'), { newId: () => 'design_card', variantId: variant.id, catalogue: card });
    base.product.configuration.orientation = 'horizontal';
    const plain = artworkDesign();
    const doc: DesignDocument = { ...base, assets: plain.assets, surfaces: [{ ...base.surfaces[0]!, elements: plain.surfaces[0]!.elements }, base.surfaces[1]!] };
    const kinds = (d: DesignDocument, cutline?: StudioCutlineSpec) =>
      approvalBlockers({ product: card, workflow, document: d, report: evaluatePrintChecks({ document: d, imageState: () => 'available', graphicState: () => 'available' }), cutline }).map((b) => b.kind);

    expect(kinds(doc)).toEqual([]); // every existing product: nothing new
    expect(kinds(doc, SPEC)).toEqual(['cutline']);
    expect(cutlineBlocker(doc, SPEC)).toMatch(/Make and confirm the cutline on the Front/);

    const { saved, mask } = detected(doc);
    const unconfirmed = withCutline(doc, saved);
    expect(cutlineBlocker(unconfirmed, SPEC)).toMatch(/^Confirm the cutline on the Front/);
    const confirmed = confirmCutline(saved.cutline, mask, cutlineSettings(SPEC, 2));
    if (!confirmed.ok) throw new Error(confirmed.reason);
    const done = withCutline(doc, { ...saved, cutline: rounded(confirmed.cutline) });
    expect(kinds(done, SPEC)).toEqual([]);
    const resized = cmd.updateElement(done, 'front', 'el_art', { width: 500 });
    expect(cutlineBlocker(resized, SPEC)).toMatch(/resized/);
  });

  it('says the cutter limits are pending until the supplier gives both (D4)', () => {
    expect(supplierLimitsKnown(SPEC)).toBe(false);
    expect(supplierLimitsKnown({ ...SPEC, minBridgeMm: 2 })).toBe(false);
    expect(cutlineSettings(SPEC, 3)).toEqual({ offsetMm: 3, safeMarginMm: 1 });
    const { saved, mask } = detected(artworkDesign());
    const report = confirmCutline(saved.cutline, mask, cutlineSettings(SPEC, 2)).report;
    expect(report.issues.find((i) => i.code === 'supplier-limits-pending')).toMatchObject({ severity: 'info' });
  });
});

describe('the artwork is never changed', () => {
  it('detecting, editing and confirming leave the artwork pixels, asset and image element as they were', () => {
    const doc = artworkDesign();
    const { saved, mask, pixels } = detected(doc);
    const before = Buffer.from(pixels.data).toString('base64');
    const store = createStudioStore({ document: withCutline(doc, saved) });
    const side = () => store.getState().document.surfaces[0]!;
    applyCutlineEdit(store, 'front', side().cutline!, smoothCutline(side().cutline!.cutline, 1), 'Smooth cutline');
    applyCutlineEdit(store, 'front', side().cutline!, confirmCutline(side().cutline!.cutline, mask, cutlineSettings(SPEC, 2)), 'Confirm cutline');
    // Compared as text: a 3.8-million-entry array compared entry by entry takes over a minute.
    expect(Buffer.from(pixels.data).toString('base64') === before).toBe(true);
    expect(store.getState().document.assets).toEqual(doc.assets);
    expect(side().elements).toEqual(doc.surfaces[0]!.elements);
    expect(side().background).toEqual(doc.surfaces[0]!.background);
  });

  it('setting and removing a cutline touches nothing else', () => {
    const doc = artworkDesign();
    const { saved } = detected(doc);
    const set = withCutline(doc, saved);
    expect(set.surfaces[1]).toBe(doc.surfaces[1]);
    expect(set.surfaces[0]!.elements).toBe(doc.surfaces[0]!.elements);
    expect(cmd.setSurfaceCutline(set, 'front', saved)).toBe(set); // no change, no undo step
    const removed = cmd.setSurfaceCutline(set, 'front', null);
    expect('cutline' in removed.surfaces[0]!).toBe(false);
    expect(removed.surfaces[0]).toEqual(doc.surfaces[0]);
    expect(cmd.setSurfaceCutline(doc, 'front', null)).toBe(doc);
  });
});

describe('schema v6', () => {
  it('a design with a cutline round-trips through storage unchanged and is fingerprinted as v6', () => {
    const doc = withCutline(artworkDesign(), detected(artworkDesign()).saved);
    const result = parseDesign(JSON.stringify(doc));
    expect(result.ok && result.document).toEqual(doc);
    expect(fingerprintVersion(doc)).toBe(6);
    expect(result.ok && designFingerprint(result.document)).toBe(designFingerprint(doc));
  });

  it('a design without a cutline keeps the fingerprint it had as v5, so no approval moves', () => {
    const doc = artworkDesign();
    const asV5 = { ...doc, schemaVersion: 5 } as unknown as DesignDocument;
    const restored = parseDesign(JSON.stringify(asV5));
    expect(restored.ok && restored.migratedFrom).toBe(5);
    expect(restored.ok && restored.document).toEqual(doc);
    expect(designFingerprint(doc)).toBe(designFingerprint(asV5));
    expect(fingerprintVersion(doc)).toBe(3);
  });

  it('refuses a damaged cutline instead of opening it half-read', () => {
    const doc = withCutline(artworkDesign(), detected(artworkDesign()).saved);
    const damage = (change: (cutline: Record<string, unknown>) => void) => {
      const copy = JSON.parse(JSON.stringify(doc)) as { surfaces: { cutline: Record<string, unknown> }[] };
      change(copy.surfaces[0]!.cutline);
      const result = parseDesign(copy);
      return result.ok ? [] : result.errors.map((e) => e.path);
    };
    expect(damage((c) => ((c.cutline as Record<string, unknown>).points = [[0, 0], [1, 1]]))).toEqual(['surfaces[0].cutline.cutline.points']);
    expect(damage((c) => ((c.cutline as Record<string, unknown>).confirmedRevision = 7))).toEqual(['surfaces[0].cutline.cutline.confirmedRevision']);
    expect(damage((c) => ((c.cutline as Record<string, unknown>).format = 'dxf'))).toEqual(['surfaces[0].cutline.cutline.format']);
    expect(damage((c) => (c.ink = { kind: 'background', colour: [255, 255, 255], tolerance: 300 }))).toEqual(['surfaces[0].cutline.ink.tolerance']);
    expect(damage((c) => (c.ink = { kind: 'guess' }))).toEqual(['surfaces[0].cutline.ink.kind']);
    expect(damage((c) => (c.artworkWidthPx = 0))).toEqual(['surfaces[0].cutline.artworkWidthPx']);
    expect(damage((c) => (((c.cutline as { detected: { settings: Record<string, unknown> } }).detected.settings.offsetMm = -1)))).toEqual(['surfaces[0].cutline.cutline.detected.settings.offsetMm']);
  });

  it('a cutline whose artwork was removed still opens (the Studio asks for a new one)', () => {
    const doc = withCutline(artworkDesign(), detected(artworkDesign()).saved);
    const removed = cmd.removeElements(doc, 'front', ['el_art']);
    const result = parseDesign(JSON.stringify(removed));
    expect(result.ok).toBe(true);
    expect(result.ok && cutlineState(result.document.surfaces[0]!, SPEC)).toMatchObject({ kind: 'stale', reason: 'element-missing' });
  });
});

describe('mapping onto the design', () => {
  it('follows the artwork’s box, and its rotation around the box centre', () => {
    const saved = { artworkWidthPx: 1200, artworkHeightPx: 800 };
    const straight = artworkToDesign(saved, { x: 200, y: 100, width: 600, height: 400, rotation: 0 });
    expect(straight([0, 0])).toEqual([200, 100]);
    expect(straight([1200, 800])).toEqual([800, 500]);
    const turned = artworkToDesign(saved, { x: 200, y: 100, width: 600, height: 400, rotation: 90 });
    const [cx, cy] = turned([600, 400]);
    expect(cx).toBeCloseTo(500);
    expect(cy).toBeCloseTo(300);
    const [x, y] = turned([0, 0]); // top-left turns to the top-right of the centre
    expect(x).toBeCloseTo(700);
    expect(y).toBeCloseTo(0);
  });

  it('adds a clicked point on the line itself', () => {
    expect(nearestOnSegment([5, 9], [0, 0], [10, 0])).toEqual([5, 0]);
    expect(nearestOnSegment([-5, 3], [0, 0], [10, 0])).toEqual([0, 0]);
  });
});

describe('only products cut to their artwork get the Cutline tool', () => {
  const cutProfile: StudioProfile = { ...cardProfile, cutline: SPEC };

  it('every other product keeps exactly its tools', () => {
    expect(railTools(cardProfile).map((t) => t.id)).toEqual(RAIL_TOOLS.filter((t) => t.id !== 'cutline').map((t) => t.id));
    expect(railTools(cardProfile).map((t) => t.id)).toEqual(['product', 'templates', 'text', 'uploads', 'graphics', 'shapes', 'background']);
    expect(phoneMoreTools(cardProfile)).toEqual(['shapes', 'background', 'product', 'help']);
    expect(railTools(cutProfile).map((t) => t.id)).toContain('cutline');
    expect(phoneMoreTools(cutProfile)[0]).toBe('cutline');
  });

  it('`?tool=cutline` is ignored on a product without a cutline', async () => {
    const product = readProduct('business-card-classic');
    const profile = readProfile('business-card-classic');
    const apis = { catalogue: { getProduct: async () => product }, studio: { getProfile: async () => profile } } as unknown as Parameters<typeof loadStudio>[2];
    const result = await loadStudio('business-card-classic', new URL('http://x/products/business-card-classic/design?tool=cutline'), apis);
    expect(result.status === 'ready' && result.initialTool).toBeNull();
    const cut = { ...apis, studio: { getProfile: async () => ({ ...profile, cutline: SPEC }) } } as unknown as Parameters<typeof loadStudio>[2];
    const offered = await loadStudio('business-card-classic', new URL('http://x/products/business-card-classic/design?tool=cutline'), cut);
    expect(offered.status === 'ready' && offered.initialTool).toBe('cutline');
  });

  it('the development stand-in is opt-in and never changes the real profile', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    expect(cutlineFixtureRequested(new URL('http://x/'), storage)).toBe(false);
    expect(cutlineFixtureRequested(new URL('http://x/?cutline-fixture=1'), storage)).toBe(true);
    expect(cutlineFixtureRequested(new URL('http://x/'), storage)).toBe(true);
    expect(cutlineFixtureRequested(new URL('http://x/?cutline-fixture=0'), storage)).toBe(false);
    const real = readProfile('business-card-classic');
    const copy = JSON.parse(JSON.stringify(real)) as StudioProfile;
    const stand = withCutlineFixture(real);
    expect(stand).toMatchObject({ devCutline: true, cutline: { sideId: 'front' } });
    expect(real).toEqual(copy);
    expect(real.cutline).toBeUndefined();
  });
});
