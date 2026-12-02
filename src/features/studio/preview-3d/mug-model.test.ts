import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import { createBlankDesign } from '../schema/create';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import {
  azimuthFor,
  bindArtworkSides,
  finishSettings,
  hasMug3D,
  materialColour,
  mug3DSupport,
  MUG_3D_PRODUCTS,
  MUG_BLACK,
  MUG_MANIFEST,
  MUG_REFERENCE_LABEL,
  MUG_WHITE,
  mugMaterials,
  panelFor,
  parseMugManifest,
} from './mug-model';

/**
 * The fresh 11oz mug (Phase 4 M7): its manifest and GLB, which products get the 3D preview, how the
 * design's sides land on the model, and which colour each part takes. Pure data: no WebGL.
 */

const MODEL_DIR = path.resolve('assets/3d/mugs/standard-11oz');
const STANDARD_MUGS = ['gift-mug-custom-black', 'gift-mug-magic-colour-change', 'gift-mug-personalised', 'mug-classic-photo', 'mug-magic-colour-change', 'mug-two-tone-colour'];
const ALL_MUGS = [...STANDARD_MUGS, 'gift-mug-custom-decorative', 'mug-insulated-travel', 'mug-large-latte-15oz'];

/** The JSON chunk of a GLB (glTF 2.0 binary: 12-byte header, then the JSON chunk). */
function glbJson(file: string) {
  const bytes = fs.readFileSync(file);
  expect(bytes.readUInt32LE(0)).toBe(0x46546c67); // "glTF"
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  const length = bytes.readUInt32LE(12);
  expect(bytes.readUInt32LE(16)).toBe(0x4e4f534a); // "JSON"
  return JSON.parse(bytes.subarray(20, 20 + length).toString('utf8')) as {
    nodes: { name: string; mesh?: number; children?: number[] }[];
    meshes: { name: string; primitives: { material: number; attributes: Record<string, number> }[] }[];
    materials: { name: string; pbrMetallicRoughness?: { baseColorTexture?: unknown } }[];
    images?: unknown[];
    textures?: unknown[];
    cameras?: unknown[];
    extensionsUsed?: string[];
    asset: { version: string };
  };
}

const config = (fields: Partial<ProductConfiguration> = {}): ProductConfiguration => ({ options: {}, quantity: 1, orientation: null, studio: {}, sameDesignBothSides: null, ...fields });

describe('model manifest', () => {
  it('is a reference model, never presented as certified', () => {
    expect(MUG_MANIFEST.productionStatus).toBe('reference-v1');
    expect(MUG_MANIFEST.supplierCertified).toBe(false);
    expect(MUG_MANIFEST.label).toBe(MUG_REFERENCE_LABEL);
    expect(MUG_REFERENCE_LABEL).toBe('Reference V1 — supplier dimensions/template pending.');
    expect(MUG_MANIFEST.referenceCapacity).toEqual({ nominalOz: 11, status: 'reference' });
  });

  it('carries the V1 reference dimensions: about 95 mm tall and 82 mm across', () => {
    const d = MUG_MANIFEST.nominalDimensionsMm;
    expect(d.bodyHeight).toBe(95);
    expect(d.bodyOuterDiameter).toBe(82);
    expect(d.overallHeight).toBeCloseTo(95, 1);
    expect(d.overallDepth).toBeCloseTo(82, 1);
    // The handle sticks out to the side only: wider than the body, not taller.
    expect(d.overallWidthWithHandle).toBeGreaterThan(105);
    expect(d.overallWidthWithHandle).toBeLessThan(125);
    expect(d.wallThickness).toBeGreaterThan(3);
    expect(d.wallThickness).toBeLessThan(7);
  });

  it('names its source files, which exist', () => {
    expect(MUG_MANIFEST.modelId).toBe('standard-11oz-mug');
    for (const file of [MUG_MANIFEST.source.blend, MUG_MANIFEST.source.glb, MUG_MANIFEST.source.buildScript]) expect(fs.existsSync(path.join(MODEL_DIR, file)), file).toBe(true);
    expect(fs.statSync(path.join(MODEL_DIR, MUG_MANIFEST.source.glb)).size).toBe(MUG_MANIFEST.metrics.glbBytes);
  });

  it('keeps the Studio canvas proportions on both artwork panels: nothing is stretched', () => {
    expect(MUG_MANIFEST.artworkCanvas).toMatchObject({ widthPx: 2700, heightPx: 1050 });
    expect(MUG_MANIFEST.artworkSides.map((s) => s.sideId)).toEqual(['front', 'back']);
    for (const side of MUG_MANIFEST.artworkSides) {
      expect(side.aspect).toBeCloseTo(2700 / 1050, 4);
      expect(side.arcLengthMm / side.heightMm).toBeCloseTo(2700 / 1050, 3);
      expect(side.topZMm - side.bottomZMm).toBeCloseTo(side.heightMm, 3);
      // The panel sits on the straight wall, clear of the rim and the foot.
      expect(side.bottomZMm).toBeGreaterThan(10);
      expect(side.topZMm).toBeLessThan(MUG_MANIFEST.nominalDimensionsMm.bodyHeight! - 10);
      expect(side.uv).toEqual({ uvSet: 'TEXCOORD_0', u0: 0, u1: 1, v0: 0, v1: 1 });
      expect(side.facesInPanel).toBeGreaterThan(0);
    }
  });

  it('keeps artwork off the handle: neither panel reaches the handle strip, and they never overlap', () => {
    const handle = 180; // degrees; the handle points to -X in Blender
    const clearance = MUG_MANIFEST.printUv.handleClearanceDeg / 2;
    expect(clearance).toBeGreaterThan(10);
    const [front, back] = MUG_MANIFEST.artworkSides;
    for (const side of [front!, back!]) expect(side.thetaStartDeg >= handle + clearance - 1e-6 || side.thetaEndDeg <= handle - clearance + 1e-6).toBe(true);
    expect(back!.thetaEndDeg).toBeLessThanOrEqual(front!.thetaStartDeg);
    expect(front!.thetaEndDeg).toBeLessThanOrEqual(360);
    expect(back!.thetaStartDeg).toBeGreaterThanOrEqual(0);
  });

  it('faces the front panel to +Z (handle on the left) and the back panel to -Z, as the paired photos do', () => {
    const front = panelFor('front');
    const back = panelFor('back');
    expect(front.viewDirection[2]).toBeGreaterThan(0.95);
    expect(back.viewDirection[2]).toBeLessThan(-0.95);
    expect(Math.abs(azimuthFor(front))).toBeLessThan(0.3);
    expect(Math.abs(Math.abs(azimuthFor(back)) - Math.PI)).toBeLessThan(0.3);
    expect(panelFor('inside').sideId).toBe('front'); // unknown ids fall back to the front
  });

  it('lists every material region the preview colours', () => {
    expect(MUG_MANIFEST.materialRegions.map((r) => [r.material, r.role])).toEqual([
      ['mug_body', 'body'],
      ['mug_print_front', 'print-front'],
      ['mug_print_back', 'print-back'],
      ['mug_rim', 'rim'],
      ['mug_interior', 'interior'],
      ['mug_handle', 'handle'],
      ['mug_base', 'base'],
    ]);
  });

  it('refuses a manifest that claims certification or would stretch the artwork', () => {
    expect(() => parseMugManifest({ ...MUG_MANIFEST, productionStatus: 'production' })).toThrow(/reference-v1/);
    expect(() => parseMugManifest({ ...MUG_MANIFEST, supplierCertified: true })).toThrow(/supplierCertified/);
    const stretched = { ...MUG_MANIFEST, artworkSides: MUG_MANIFEST.artworkSides.map((s) => ({ ...s, aspect: 2 })) };
    expect(() => parseMugManifest(stretched)).toThrow(/stretch/);
    const unknownMaterial = { ...MUG_MANIFEST, artworkSides: MUG_MANIFEST.artworkSides.map((s) => ({ ...s, material: 'nope' })) };
    expect(() => parseMugManifest(unknownMaterial)).toThrow(/unknown material/);
    expect(parseMugManifest(MUG_MANIFEST)).toBe(MUG_MANIFEST);
  });
});

describe('the GLB', () => {
  const glb = glbJson(path.join(MODEL_DIR, MUG_MANIFEST.source.glb));

  it('has the body and handle under one root, with the manifest materials and no baked artwork', () => {
    expect(glb.asset.version).toBe('2.0');
    const names = glb.nodes.map((n) => n.name);
    expect(names).toEqual(expect.arrayContaining(['standard-11oz-mug', 'mug_body', 'mug_handle']));
    expect(glb.materials.map((m) => m.name).sort()).toEqual(MUG_MANIFEST.materialRegions.map((r) => r.material).sort());
    // No textures, images, cameras or lights: artwork and colours come from the web app.
    expect(glb.images ?? []).toEqual([]);
    expect(glb.textures ?? []).toEqual([]);
    expect(glb.cameras ?? []).toEqual([]);
    expect(glb.materials.every((m) => !m.pbrMetallicRoughness?.baseColorTexture)).toBe(true);
  });

  it('gives the artwork panels their own primitives with print UVs, and the handle none', () => {
    const material = (name: string) => glb.materials.findIndex((m) => m.name === name);
    const body = glb.meshes.find((m) => m.name === 'mug_body')!;
    const handle = glb.meshes.find((m) => m.name === 'mug_handle')!;
    for (const name of ['mug_print_front', 'mug_print_back']) {
      const primitive = body.primitives.find((p) => p.material === material(name));
      expect(primitive, name).toBeDefined();
      expect(primitive!.attributes).toHaveProperty('TEXCOORD_0');
      expect(primitive!.attributes).toHaveProperty('NORMAL');
    }
    expect(handle.primitives.map((p) => glb.materials[p.material]!.name)).toEqual(['mug_handle']);
  });

  it('is light: under 20 000 triangles and under 1 MB', () => {
    expect(MUG_MANIFEST.metrics.triangles).toBeLessThan(20_000);
    expect(MUG_MANIFEST.metrics.glbBytes).toBeLessThan(1_000_000);
    expect(MUG_MANIFEST.metrics.textures).toBe(0);
  });
});

describe('supported mug model', () => {
  it('serves the 11oz-class ceramic mugs whose look is known', () => {
    expect(Object.keys(MUG_3D_PRODUCTS).sort()).toEqual(['gift-mug-custom-black', 'gift-mug-personalised', 'mug-classic-photo']);
    for (const slug of Object.keys(MUG_3D_PRODUCTS)) expect(mug3DSupport(readProfile(slug)), slug).toEqual({ supported: true });
  });

  it('leaves every other mug on 2D, for a stated reason', () => {
    const reasons = Object.fromEntries(ALL_MUGS.filter((s) => !MUG_3D_PRODUCTS[s]).map((slug) => [slug, mug3DSupport(readProfile(slug))]));
    expect(reasons).toEqual({
      'gift-mug-magic-colour-change': { supported: false, reason: 'not-supported' },
      'mug-magic-colour-change': { supported: false, reason: 'not-supported' },
      'mug-two-tone-colour': { supported: false, reason: 'not-supported' },
      'gift-mug-custom-decorative': { supported: false, reason: 'not-supported' },
      'mug-insulated-travel': { supported: false, reason: 'not-supported' },
      'mug-large-latte-15oz': { supported: false, reason: 'not-supported' },
    });
  });

  it('is only for mugs, and never for a canvas the panels were not proportioned for', () => {
    expect(mug3DSupport(readProfile('business-card-classic'))).toEqual({ supported: false, reason: 'not-a-mug' });
    expect(mug3DSupport(readProfile('drinkware-mug-beer-frosted'))).toEqual({ supported: false, reason: 'not-a-mug' });
    const wider = { ...readProfile('gift-mug-personalised'), print: { ...readProfile('gift-mug-personalised').print, widthPx: 3000 } };
    expect(mug3DSupport(wider)).toEqual({ supported: false, reason: 'canvas-mismatch' });
    expect(hasMug3D(readProfile('mug-classic-photo'))).toBe(true);
  });
});

describe('artwork-side mapping', () => {
  const design = createBlankDesign(readProfile('gift-mug-personalised'));

  it('puts the front surface on the front panel and the back surface on the back panel', () => {
    const bound = bindArtworkSides(design.surfaces);
    expect(bound.map((b) => [b.side.sideId, b.side.material, b.surface?.id])).toEqual([
      ['front', 'mug_print_front', 'front'],
      ['back', 'mug_print_back', 'back'],
    ]);
    // The same objects: nothing is copied, merged or resized.
    expect(bound[0]!.surface).toBe(design.surfaces[0]);
    expect(bound[1]!.surface).toBe(design.surfaces[1]);
  });

  it('leaves a panel plain when the design has no such side, and ignores sides the model lacks', () => {
    const [front] = design.surfaces;
    expect(bindArtworkSides([front!]).map((b) => b.surface?.id ?? null)).toEqual(['front', null]);
    const inside = { ...front!, id: 'inside', label: 'Inside' };
    expect(bindArtworkSides([inside, front!]).map((b) => b.surface?.id ?? null)).toEqual(['front', null]);
  });
});

describe('option-to-material mapping', () => {
  const personalised = readProduct('gift-mug-personalised');
  const black = readProduct('gift-mug-custom-black');
  const handleGroup = personalised.optionGroups.find((g) => g.name === 'Handle Colour')!;
  const handle = (key: string) => handleGroup.values.find((v) => v.key === key)!.id;
  const finishGroup = black.optionGroups.find((g) => g.name === 'Finish')!;
  const finish = (key: string) => finishGroup.values.find((v) => v.key === key)!.id;

  it('starts from the product: white mugs are white, Custom Mugs Black is black and matte by default', () => {
    expect(mugMaterials(personalised, config())).toEqual({
      body: MUG_WHITE,
      handle: MUG_WHITE,
      interior: MUG_WHITE,
      finish: 'gloss',
      sources: { body: 'product', handle: 'catalogue-option', interior: 'product', finish: 'product' },
    });
    expect(mugMaterials(black, config())).toMatchObject({ body: MUG_BLACK, handle: MUG_BLACK, interior: MUG_BLACK, finish: 'matte' });
  });

  it('follows the catalogue Handle Colour and Finish options as selected', () => {
    expect(mugMaterials(personalised, config({ options: { [handleGroup.id]: handle('handle-black') } }))).toMatchObject({ handle: MUG_BLACK, body: MUG_WHITE, sources: { handle: 'catalogue-option' } });
    expect(mugMaterials(black, config({ options: { [finishGroup.id]: finish('finish-glossy') } }))).toMatchObject({ finish: 'gloss', sources: { finish: 'catalogue-option' } });
    expect(mugMaterials(black, config({ options: { [finishGroup.id]: finish('finish-matte') } }))).toMatchObject({ finish: 'matte' });
  });

  it('shows the Studio part colours (body, inside & rim); the handle stays the catalogue Handle Colour, the one control for it', () => {
    // A Studio handle colour saved before Handle Colour became the only handle control.
    const studio = {
      'part-colour:body': { type: 'colour', valueId: 'navy', hex: '#172554' },
      'part-colour:handle': { type: 'colour', valueId: null, hex: '#DC2626' },
      'part-colour:interior': { type: 'colour', valueId: 'teal', hex: '#0d9488' },
    } as const;
    const m = mugMaterials(personalised, config({ options: { [handleGroup.id]: handle('handle-black') }, studio }))!;
    expect(m).toMatchObject({ body: '#172554', handle: MUG_BLACK, interior: '#0d9488' });
    expect(m.sources).toEqual({ body: 'studio-part-colour', handle: 'catalogue-option', interior: 'studio-part-colour', finish: 'product' });
    // Without a catalogue handle option (Custom Mugs Black), the Studio handle colour is shown.
    expect(mugMaterials(black, config({ studio }))).toMatchObject({ body: '#172554', handle: '#dc2626', interior: '#0d9488', sources: { handle: 'studio-part-colour' } });
  });

  it('ignores anything that is not a colour it can show', () => {
    const studio = { 'part-colour:body': { type: 'colour', valueId: null, hex: 'red' }, size: { type: 'dimensions', widthMm: 254, heightMm: 89, presetId: '25.4x8.9' } } as const;
    expect(mugMaterials(personalised, config({ studio }))!.body).toBe(MUG_WHITE);
    expect(mugMaterials(readProduct('mug-two-tone-colour'), config())).toBeNull();
  });

  it('maps each model material to its part colour; rim with the inside, foot with the body', () => {
    const m = { body: '#111111', handle: '#222222', interior: '#333333', finish: 'gloss' as const };
    expect(['body', 'print-front', 'print-back', 'base', 'handle', 'interior', 'rim'].map((r) => materialColour(r as never, m))).toEqual(['#111111', '#111111', '#111111', '#111111', '#222222', '#333333', '#333333']);
    expect(finishSettings('gloss').roughness).toBeLessThan(0.2);
    expect(finishSettings('gloss').clearcoat).toBeGreaterThan(0);
    expect(finishSettings('matte')).toEqual({ roughness: expect.any(Number), clearcoat: 0 });
    expect(finishSettings('matte').roughness).toBeGreaterThan(0.4);
  });
});
