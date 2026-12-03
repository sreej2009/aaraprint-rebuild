import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import { resolveVariant } from '@/lib/pricing';
import { createBlankDesign } from '../schema/create';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import {
  BOTTLE_3D_PRODUCTS,
  BOTTLE_MANIFEST,
  BOTTLE_MODELS,
  BOTTLE_PRINT_LABEL,
  BOTTLE_PRINT_MAPPING,
  BOTTLE_REFERENCE_LABEL,
  bindBottleSides,
  bottle3DSupport,
  bottleAzimuth,
  bottleMaterialColour,
  bottleMaterials,
  bottleModel,
  bottleModelledLabels,
  bottleSideFor,
  parseBottleManifest,
  parseBottlePrintMapping,
  printSurfaceLayout,
  type BottleManifest,
} from './bottle-model';
import { mugMaterials } from './mug-model';
import { bottleNotModelledMessage, preview3DFor, PREVIEW_3D_UNSUPPORTED } from './product-3d';
import { bottle3DRenderer, mug3DRenderer } from './renderer-3d';

/**
 * The fresh reference aluminium bottle (Drinkware V1): its manifest, GLB and print mapping, which
 * products and configurations get the 3D preview, how the design's sides land on it and which
 * colour each part takes. Pure data: no WebGL.
 */

const SLUG = 'drinkware-bottle-aluminium';
const DRINKWARE_DIR = path.resolve('assets/3d/drinkware');
const MODEL_IDS = ['aluminium-bottle-500ml', 'aluminium-bottle-1l'] as const;
const bottle = readProduct(SLUG);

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
    accessors: { min?: number[]; max?: number[] }[];
    images?: unknown[];
    textures?: unknown[];
    cameras?: unknown[];
    extensionsUsed?: string[];
  };
}

const config = (fields: Partial<ProductConfiguration> = {}): ProductConfiguration => ({ options: {}, quantity: 1, orientation: null, studio: {}, sameDesignBothSides: null, ...fields });
const group = (name: string) => bottle.optionGroups.find((g) => g.name === name)!;
const value = (groupName: string, label: string) => group(groupName).values.find((v) => v.label === label)!;
const choose = (lid: string, capacity: string) => ({ [group('Lid Type').id]: value('Lid Type', lid).id, [group('Capacity').id]: value('Capacity', capacity).id });

describe('model manifest and GLB', () => {
  it('is a reference model, never presented as certified', () => {
    expect(BOTTLE_MANIFEST.productionStatus).toBe('reference-v1');
    expect(BOTTLE_MANIFEST.supplierCertified).toBe(false);
    expect(BOTTLE_MANIFEST.label).toBe(BOTTLE_REFERENCE_LABEL);
    expect(BOTTLE_REFERENCE_LABEL).toBe('Reference V1 — supplier dimensions/template pending.');
    expect(BOTTLE_PRINT_LABEL).toBe('Reference V1 — supplier print template pending.');
    expect(BOTTLE_PRINT_MAPPING.label).toBe(BOTTLE_PRINT_LABEL);
    expect(() => parseBottleManifest({ ...BOTTLE_MANIFEST, supplierCertified: true })).toThrow(/reference-v1/);
    expect(() => parseBottleManifest({ ...BOTTLE_MANIFEST, productionStatus: 'production' })).toThrow(/reference-v1/);
  });

  it('is a 500 ml screw-cap reference about the size of a typical bottle, all of it documented', () => {
    const d = BOTTLE_MANIFEST.nominalDimensionsMm;
    expect(BOTTLE_MANIFEST.represents).toMatchObject({ lid: 'Screw Cap', capacity: '500ml' });
    expect(BOTTLE_MANIFEST.referenceCapacity.nominalMl).toBe(500);
    // Room for 500 ml with headspace, not wildly more.
    expect(BOTTLE_MANIFEST.referenceCapacity.brimfulMl).toBeGreaterThan(520);
    expect(BOTTLE_MANIFEST.referenceCapacity.brimfulMl).toBeLessThan(640);
    expect(d.bodyOuterDiameter).toBe(68);
    expect(d.overallHeight).toBeGreaterThan(200);
    expect(d.overallHeight).toBeLessThan(240);
    expect(d.capDiameter).toBeGreaterThan(d.neckOuterDiameter!);
    expect(d.capDiameter).toBeLessThan(d.bodyOuterDiameter!);
  });

  it.each(MODEL_IDS)('%s: the GLB is the fresh model its manifest describes: body and a separate cap, no textures, artwork or cameras, light', (modelId) => {
    const BOTTLE_MANIFEST: BottleManifest = bottleModel(modelId).manifest;
    const file = path.join(DRINKWARE_DIR, modelId, BOTTLE_MANIFEST.source.glb);
    const gltf = glbJson(file);
    expect(fs.statSync(file).size).toBe(BOTTLE_MANIFEST.metrics.glbBytes);
    expect(BOTTLE_MANIFEST.metrics.glbBytes).toBeLessThan(400_000);
    expect(BOTTLE_MANIFEST.metrics.triangles).toBeLessThan(20_000);
    expect(BOTTLE_MANIFEST.metrics.textures).toBe(0);
    expect(gltf.images ?? []).toEqual([]);
    expect(gltf.textures ?? []).toEqual([]);
    expect(gltf.cameras ?? []).toEqual([]);
    // Plain glTF: material extensions only (clear coat), no Draco, meshopt or texture decoders needed.
    for (const ext of gltf.extensionsUsed ?? []) expect(ext).toMatch(/^KHR_materials_/);
    expect(gltf.nodes.map((n) => n.name).sort()).toEqual([modelId, 'bottle_body', 'bottle_cap'].sort());
    expect(gltf.materials.map((m) => m.name).sort()).toEqual(BOTTLE_MANIFEST.materialRegions.map((r) => r.material).sort());
    for (const m of gltf.materials) expect(m.pbrMetallicRoughness?.baseColorTexture, m.name).toBeUndefined();

    const materialsOf = (node: string) => {
      const mesh = gltf.meshes[gltf.nodes.find((n) => n.name === node)!.mesh!]!;
      return mesh.primitives.map((p) => gltf.materials[p.material]!.name).sort();
    };
    expect(materialsOf('bottle_body')).toEqual(['bottle_base', 'bottle_body', 'bottle_neck', 'bottle_print']);
    // The cap is its own object with its own material only: artwork can never reach it.
    expect(materialsOf('bottle_cap')).toEqual(['bottle_cap']);
    expect(BOTTLE_MANIFEST.printSurface.material).toBe('bottle_print');
    expect(BOTTLE_MANIFEST.printSurface.facesInSurface).toBeGreaterThan(0);

    // The print surface has its UV; the whole model stands on the origin at the manifest's size (metres, +Y up).
    const body = gltf.meshes[gltf.nodes.find((n) => n.name === 'bottle_body')!.mesh!]!;
    expect(body.primitives.every((p) => 'TEXCOORD_0' in p.attributes && 'NORMAL' in p.attributes)).toBe(true);
    const positions = gltf.meshes.flatMap((m) => m.primitives.map((p) => gltf.accessors[p.attributes.POSITION!]!));
    const minY = Math.min(...positions.map((a) => a.min![1]!));
    const maxY = Math.max(...positions.map((a) => a.max![1]!));
    const maxX = Math.max(...positions.map((a) => a.max![0]!));
    expect(minY).toBeCloseTo(0, 4);
    expect(maxY * 1000).toBeCloseTo(BOTTLE_MANIFEST.nominalDimensionsMm.overallHeight!, 0);
    expect(maxX * 2000).toBeCloseTo(BOTTLE_MANIFEST.nominalDimensionsMm.bodyOuterDiameter!, 0);
  });

  it.each(MODEL_IDS)('%s: keeps its Blender master, build script and print mapping next to the GLB, built by the shared builder', (modelId) => {
    const { manifest, mapping } = bottleModel(modelId);
    const dir = path.join(DRINKWARE_DIR, modelId);
    for (const file of [manifest.source.blend, manifest.source.buildScript, 'print-mapping.json']) expect(fs.existsSync(path.join(dir, file)), file).toBe(true);
    expect(manifest.source.buildScript).toBe(`build-${modelId}.py`);
    expect(mapping.model).toBe(modelId);
    // Both sizes use the one shared builder; none is made from an existing or recovered 3D asset.
    const script = fs.readFileSync(path.join(dir, manifest.source.buildScript), 'utf8');
    expect(script).toMatch(/from aluminium_bottle import/);
    const builder = fs.readFileSync(path.join(DRINKWARE_DIR, 'shared', 'aluminium_bottle.py'), 'utf8');
    for (const source of [script, builder]) expect(source).not.toMatch(/bpy\.ops\.(import_scene|import_mesh|wm\.append|wm\.link)|bpy\.data\.libraries|recovered\/|shirt_baked/);
  });

  it('the 1 L reference: its own model, derived (not measured) proportions, the 500 ml reference’s neck and cap', () => {
    const one = bottleModel('aluminium-bottle-1l').manifest;
    const half = bottleModel('aluminium-bottle-500ml').manifest;
    expect(Object.keys(BOTTLE_MODELS).sort()).toEqual([...MODEL_IDS].sort());
    expect(one.modelId).not.toBe(half.modelId);
    expect(one.source.glb).not.toBe(half.source.glb);
    expect(one.productionStatus).toBe('reference-v1');
    expect(one.supplierCertified).toBe(false);
    expect(one.label).toBe(BOTTLE_REFERENCE_LABEL);
    expect(one.statusNote).toMatch(/derived/);
    expect(one.represents).toMatchObject({ lid: 'Screw Cap', capacity: '1L' });
    expect(one.referenceCapacity.nominalMl).toBe(1000);
    // Room for 1 L with the same headspace share as the 500 ml reference (wall height solved from it).
    expect(one.referenceCapacity.brimfulMl / 1000).toBeCloseTo(half.referenceCapacity.brimfulMl / 500, 2);
    const d = one.nominalDimensionsMm;
    const h = half.nominalDimensionsMm;
    expect(d.bodyOuterDiameter).toBe(80);
    expect(d.bodyOuterDiameter!).toBeGreaterThan(h.bodyOuterDiameter!);
    expect(d.overallHeight!).toBeGreaterThan(h.overallHeight!);
    expect(d.straightWallHeight!).toBeGreaterThan(h.straightWallHeight!);
    for (const key of ['neckOuterDiameter', 'beadDiameter', 'capDiameter', 'capHeight', 'loopWidth']) expect(d[key], key).toBe(h[key]);
    // The cap sits on the 1 L neck as on the 500 ml one.
    expect(d.capBottom! - d.shoulderTop!).toBeCloseTo(h.capBottom! - h.shoulderTop!, 6);
  });
});

describe('print mapping (preview only, replaceable)', () => {
  it.each(MODEL_IDS)('%s: starts from the Studio’s own print config and keeps its proportions on every side', (modelId) => {
    const BOTTLE_PRINT_MAPPING = bottleModel(modelId).mapping;
    const profile = readProfile(SLUG);
    expect(BOTTLE_PRINT_MAPPING.canvas).toMatchObject({ widthPx: profile.print.widthPx, heightPx: profile.print.heightPx, dpi: profile.print.dpi });
    expect(BOTTLE_PRINT_MAPPING.studioPrintAreaMm.width).toBeCloseTo((profile.print.widthPx / profile.print.dpi) * 25.4, 1);
    expect(BOTTLE_PRINT_MAPPING.studioPrintAreaMm.height).toBeCloseTo((profile.print.heightPx / profile.print.dpi) * 25.4, 1);
    expect(BOTTLE_PRINT_MAPPING.supplierTemplate).toBe(false);
    expect(BOTTLE_PRINT_MAPPING.layout).toBe('separate-panels');
    expect(BOTTLE_PRINT_MAPPING.sides.map((s) => s.sideId)).toEqual(profile.sides.map((s) => s.id));
    for (const side of BOTTLE_PRINT_MAPPING.sides) expect(side.widthMm / side.heightMm).toBeCloseTo(profile.print.widthPx / profile.print.heightPx, 3);
  });

  it('refuses a mapping that would stretch artwork, leave the print surface, overlap sides or claim a supplier template', () => {
    const front = BOTTLE_PRINT_MAPPING.sides[0]!;
    const back = BOTTLE_PRINT_MAPPING.sides[1]!;
    const with_ = (patch: object) => ({ ...BOTTLE_PRINT_MAPPING, ...patch });
    expect(() => parseBottlePrintMapping(with_({ sides: [{ ...front, heightMm: 120 }, back] }))).toThrow(/stretch/);
    expect(() => parseBottlePrintMapping(with_({ sides: [{ ...front, centreZMm: 120 }, back] }))).toThrow(/runs off the print surface/);
    expect(() => parseBottlePrintMapping(with_({ sides: [front, { ...back, centreAzimuthDeg: 60 }] }))).toThrow(/overlap/);
    expect(() => parseBottlePrintMapping(with_({ sides: [{ ...front, widthMm: 106, heightMm: 106 * (2100 / 2250) }, { ...back, widthMm: 106, heightMm: 106 * (2100 / 2250) }] }))).toThrow(/overlap or leave less than 4 mm/);
    expect(() => parseBottlePrintMapping(with_({ supplierTemplate: true }))).toThrow(/supplierTemplate false/);
    expect(() => parseBottlePrintMapping(with_({ layout: 'continuous-wrap' }))).toThrow(/not supported in V1/);
    expect(() => parseBottlePrintMapping(with_({ model: 'standard-11oz-mug' }))).toThrow(/made for model/);
    expect(() => parseBottlePrintMapping(with_({ sides: [front, front] }))).toThrow(/listed twice/);
  });

  it('the 1 L mapping is its own, not the 500 ml one: sized for its own bottle, the catalogue print area kept as data and marked unverified', () => {
    const one = bottleModel('aluminium-bottle-1l');
    const half = bottleModel('aluminium-bottle-500ml');
    expect(one.mapping.model).toBe('aluminium-bottle-1l');
    expect(one.mapping.label).toBe(BOTTLE_PRINT_LABEL);
    expect(one.mapping.supplierTemplate).toBe(false);
    // The catalogue's one print area for every capacity is kept as data, never as the 1 L bottle's measured area.
    expect(one.mapping.studioPrintAreaMm).toMatchObject({ width: half.mapping.studioPrintAreaMm.width, height: half.mapping.studioPrintAreaMm.height });
    expect(one.mapping.studioPrintAreaMm.status).toMatch(/unverified/);
    expect(one.mapping.canvas.source).toMatch(/ONE print config for all three capacities/);
    // Panels follow the same rule on each bottle (90 % of half the circumference), so they differ.
    for (const { manifest, mapping } of [one, half]) {
      for (const side of mapping.sides) expect(side.widthMm / (manifest.printSurface.circumferenceMm / 2)).toBeCloseTo(0.9, 2);
    }
    expect(one.mapping.sides[0]!.widthMm).toBeGreaterThan(half.mapping.sides[0]!.widthMm);
    expect(one.mapping.sides[0]!.centreZMm).not.toBe(half.mapping.sides[0]!.centreZMm);
    // Neither mapping fits the other model.
    expect(() => parseBottlePrintMapping(one.mapping, half.manifest)).toThrow(/made for model/);
    expect(() => parseBottlePrintMapping(half.mapping, one.manifest)).toThrow(/made for model/);
  });

  it('can be changed without a new model: size, height, angle and seam come from the mapping alone', () => {
    const smaller = parseBottlePrintMapping({
      ...BOTTLE_PRINT_MAPPING,
      sides: BOTTLE_PRINT_MAPPING.sides.map((s) => ({ ...s, widthMm: 75, heightMm: 70, centreZMm: 60 })),
    });
    const a = printSurfaceLayout(2048);
    const b = printSurfaceLayout(2048, smaller);
    expect(b.panels[0]!.width).toBeLessThan(a.panels[0]!.width);
    expect(b.panels[0]!.y).toBeGreaterThan(a.panels[0]!.y); // lower on the bottle = further down the texture
    expect(b.height).toBe(a.height); // the texture is the model's print surface: unchanged
  });

  it.each(MODEL_IDS)('%s: lays Front and Back on opposite sides of its print surface, square pixels, within the wall', (modelId) => {
    const { manifest, mapping } = bottleModel(modelId);
    const { width, height, panels } = printSurfaceLayout(2048, mapping, manifest);
    const surface = manifest.printSurface;
    expect(height).toBe(Math.round((surface.heightMm / surface.circumferenceMm) * 2048));
    const [front, back] = panels;
    // u = 0 at the bottle's left (azimuth -90): the front's centre is a quarter of the way round, the back's three quarters.
    expect(front!.x + front!.width / 2).toBeCloseTo(width * 0.25, 6);
    expect(back!.x + back!.width / 2).toBeCloseTo(width * 0.75, 6);
    for (const p of panels) {
      expect(p.width / p.height).toBeCloseTo(2250 / 2100, 6);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y + p.height).toBeLessThanOrEqual(height);
    }
    // Separate panels: a gap at each seam, no overlap.
    expect(back!.x - (front!.x + front!.width)).toBeGreaterThan(0);
    expect(front!.x + width - (back!.x + back!.width)).toBeGreaterThan(0);
  });
});

describe('which products and configurations get the 3D bottle', () => {
  it('the aluminium bottle on its own canvas; not other drinkware, mugs or other products', () => {
    expect(bottle3DSupport(readProfile(SLUG))).toEqual({ supported: true });
    expect(bottle3DSupport(readProfile('drinkware-bottle-gym'))).toEqual({ supported: false, reason: 'not-supported' });
    expect(bottle3DSupport(readProfile('gift-mug-personalised'))).toEqual({ supported: false, reason: 'not-drinkware' });
    expect(bottle3DSupport(readProfile('business-card-classic'))).toEqual({ supported: false, reason: 'not-drinkware' });
    const wider = { ...readProfile(SLUG), print: { ...readProfile(SLUG).print, widthPx: 3000 } };
    expect(bottle3DSupport(wider)).toEqual({ supported: false, reason: 'canvas-mismatch' });
  });

  it('each model’s configuration is the catalogue’s own values (500ml or 1L, Screw Cap); the default variant is the 500 ml one', () => {
    expect(Object.keys(BOTTLE_3D_PRODUCTS)).toEqual([SLUG]);
    const models = BOTTLE_3D_PRODUCTS[SLUG]!.models;
    expect(models.map((m) => m.modelId)).toEqual(['aluminium-bottle-500ml', 'aluminium-bottle-1l']);
    for (const key of models.flatMap((m) => m.represents)) expect(bottle.optionGroups.some((g) => g.values.some((v) => v.key === key)), key).toBe(true);
    // Every model listed exists, and draws the capacity and lid its manifest says it is.
    for (const m of models) expect(m.represents).toEqual([`cap-${bottleModel(m.modelId).manifest.represents.capacity.toLowerCase()}`, 'lid-screw']);
    expect(bottleModelledLabels(bottle)).toEqual([
      ['500ml', 'Screw Cap'],
      ['1L', 'Screw Cap'],
    ]);
    const defaults = bottle.variants.find((v) => v.isDefault)!.optionValueIds;
    expect(defaults.sort()).toEqual([value('Capacity', '500ml').id, value('Lid Type', 'Screw Cap').id].sort());
  });

  it('draws the default bottle: the blank colours, 500 ml with a screw cap', () => {
    const m = bottleMaterials(bottle, config())!;
    expect(m).toMatchObject({ body: '#f2f2f0', cap: '#1c1c1c', modelled: true, modelId: 'aluminium-bottle-500ml', sources: { body: 'product', cap: 'product' } });
    expect(m.selections.map((s) => `${s.group.name}: ${s.label}`)).toEqual(['Capacity: 500ml', 'Lid Type: Screw Cap']);
  });

  it('follows the catalogue selection through the same option values the variant resolver uses', () => {
    for (const lid of ['Screw Cap', 'Flip Cap', 'Sipper Cap']) {
      for (const capacity of ['500ml', '750ml', '1L']) {
        const options = choose(lid, capacity);
        const m = bottleMaterials(bottle, config({ options }))!;
        const variant = resolveVariant(bottle, options);
        // Every combination is a real variant; the models draw exactly two of them, each its own.
        const expected = lid !== 'Screw Cap' ? null : capacity === '500ml' ? 'aluminium-bottle-500ml' : capacity === '1L' ? 'aluminium-bottle-1l' : null;
        expect(variant, `${lid} ${capacity}`).toBeDefined();
        expect(m.selections.map((s) => s.label).sort(), `${lid} ${capacity}`).toEqual([capacity, lid].sort());
        expect(m.modelId, `${lid} ${capacity}`).toBe(expected);
        expect(m.modelled, `${lid} ${capacity}`).toBe(expected !== null);
        expect(m.notModelled.map((s) => s.label).sort()).toEqual([...(capacity === '750ml' ? [capacity] : []), ...(lid === 'Screw Cap' ? [] : [lid])].sort());
      }
    }
  });

  it('500 ml resolves to the 500 ml model and 1 L to the 1 L model, never the other’s', () => {
    const half = bottleMaterials(bottle, config({ options: choose('Screw Cap', '500ml') }))!;
    const one = bottleMaterials(bottle, config({ options: choose('Screw Cap', '1L') }))!;
    expect(half.modelId).toBe('aluminium-bottle-500ml');
    expect(one.modelId).toBe('aluminium-bottle-1l');
    expect(bottleModel(half.modelId!).manifest.referenceCapacity.nominalMl).toBe(500);
    expect(bottleModel(one.modelId!).manifest.referenceCapacity.nominalMl).toBe(1000);
    expect(bottleMaterials(bottle, config({ options: choose('Screw Cap', '750ml') }))!.modelId).toBeNull();
    expect(() => bottleModel('aluminium-bottle-750ml')).toThrow(/No reference bottle model/);
  });

  it('body and cap colours reach both models: the same Studio part colours whichever size is drawn', () => {
    const studio = { 'part-colour:body': { type: 'colour', valueId: null, hex: '#1E3A8A' }, 'part-colour:cap': { type: 'colour', valueId: null, hex: '#dc2626' } } as const;
    for (const capacity of ['500ml', '1L']) {
      const m = bottleMaterials(bottle, config({ options: choose('Screw Cap', capacity), studio }))!;
      expect(m, capacity).toMatchObject({ body: '#1e3a8a', cap: '#dc2626', modelled: true, sources: { body: 'studio-part-colour', cap: 'studio-part-colour' } });
    }
  });

  it('body and cap colours: the Studio part colours the customer chose, else the blank', () => {
    const chosen = bottleMaterials(bottle, config({ studio: { 'part-colour:body': { type: 'colour', valueId: null, hex: '#1E3A8A' }, 'part-colour:cap': { type: 'colour', valueId: null, hex: '#dc2626' } } }))!;
    expect(chosen).toMatchObject({ body: '#1e3a8a', cap: '#dc2626', sources: { body: 'studio-part-colour', cap: 'studio-part-colour' } });
    const bodyOnly = bottleMaterials(bottle, config({ studio: { 'part-colour:body': { type: 'colour', valueId: null, hex: '#000000' } } }))!;
    expect(bodyOnly).toMatchObject({ body: '#000000', cap: '#1c1c1c', sources: { body: 'studio-part-colour', cap: 'product' } });
    // Anything that isn't a colour is ignored rather than guessed at.
    const odd = bottleMaterials(bottle, config({ studio: { 'part-colour:body': { type: 'colour', valueId: null, hex: 'red' } } }))!;
    expect(odd.body).toBe('#f2f2f0');
    expect(bottleMaterials(readProduct('drinkware-bottle-gym'), config())).toBeNull();
  });

  it('colours the right parts: the cap its own, the bare neck none, the rest (and the print surface) the body', () => {
    const m = { body: '#123456', cap: '#abcdef' };
    expect(bottleMaterialColour('cap', m)).toBe('#abcdef');
    expect(bottleMaterialColour('neck', m)).toBeNull();
    for (const role of ['body', 'print-wall', 'base'] as const) expect(bottleMaterialColour(role, m)).toBe('#123456');
  });
});

describe('Front and Back', () => {
  it('each design surface goes to the side with the same id; nothing is merged or copied', () => {
    const design = createBlankDesign(readProfile(SLUG));
    const bound = bindBottleSides(design.surfaces);
    expect(bound.map((b) => [b.side.sideId, b.surface?.id])).toEqual([
      ['front', 'front'],
      ['back', 'back'],
    ]);
    expect(bindBottleSides(design.surfaces.slice(0, 1)).map((b) => b.surface?.id ?? null)).toEqual(['front', null]);
  });

  it.each(MODEL_IDS)('%s: the camera faces each side: Front from +Z, Back from −Z', (modelId) => {
    const { mapping } = bottleModel(modelId);
    expect(bottleAzimuth(bottleSideFor('front', mapping))).toBeCloseTo(0, 6);
    expect(bottleAzimuth(bottleSideFor('back', mapping))).toBeCloseTo(Math.PI, 6);
    expect(bottleSideFor('nope', mapping).sideId).toBe('front');
  });

  it('artwork reaches both models: Front and Back bind to each model’s own panels', () => {
    const design = createBlankDesign(readProfile(SLUG));
    for (const modelId of MODEL_IDS) {
      const { mapping } = bottleModel(modelId);
      const bound = bindBottleSides(design.surfaces, mapping);
      expect(bound.map((b) => [b.side.sideId, b.surface?.id]), modelId).toEqual([
        ['front', 'front'],
        ['back', 'back'],
      ]);
      expect(bound[0]!.side).toBe(mapping.sides[0]);
    }
  });
});

describe('one 3D preview for mug and bottle', () => {
  it('finds each product’s own model, and none for others', () => {
    expect(preview3DFor(readProfile(SLUG))?.kind).toBe('bottle');
    expect(preview3DFor(readProfile('mug-classic-photo'))?.kind).toBe('mug');
    expect(preview3DFor(readProfile('gift-mug-custom-black'))?.kind).toBe('mug');
    for (const slug of ['drinkware-bottle-gym', 'mug-large-latte-15oz', 'business-card-classic', 'apparel-tshirt-classic-cotton']) expect(preview3DFor(readProfile(slug)), slug).toBeNull();
  });

  it('the bottle model draws the modelled configurations, names the size drawn, and says why it can’t draw the others', () => {
    const model = preview3DFor(readProfile(SLUG))!;
    expect(model).toMatchObject({ noun: 'bottle', referenceLabel: BOTTLE_REFERENCE_LABEL, description: '3D preview on a reference aluminium bottle' });
    const ready = model.state(bottle, config());
    expect(ready).toMatchObject({ status: 'ready', appearance: { kind: 'bottle', materials: { modelId: 'aluminium-bottle-500ml' } }, description: '3D preview on a reference 500 ml aluminium bottle' });
    const litre = model.state(bottle, config({ options: choose('Screw Cap', '1L') }));
    expect(litre).toMatchObject({ status: 'ready', appearance: { kind: 'bottle', materials: { modelId: 'aluminium-bottle-1l' } }, description: '3D preview on a reference 1 L aluminium bottle' });
    const labels = [
      ['500ml', 'Screw Cap'],
      ['1L', 'Screw Cap'],
    ];
    const message = 'The 3D preview shows the 500ml Screw Cap or 1L Screw Cap bottle only, so you’re seeing the 2D preview. Your choices are unchanged.';
    expect(bottleNotModelledMessage(labels)).toBe(message);
    for (const [lid, capacity] of [
      ['Flip Cap', '500ml'],
      ['Sipper Cap', '1L'],
      ['Screw Cap', '750ml'],
    ] as const) {
      expect(model.state(bottle, config({ options: choose(lid, capacity) })), `${lid} ${capacity}`).toEqual({ status: 'unavailable', message });
    }
  });

  it('the mug model is unchanged: same materials as before, same labels', () => {
    const mug = readProduct('mug-classic-photo');
    const model = preview3DFor(readProfile('mug-classic-photo'))!;
    expect(model).toMatchObject({ noun: 'mug', description: '3D preview on a reference 11oz mug', referenceLabel: 'Reference V1 — supplier dimensions/template pending.' });
    const state = model.state(mug, config());
    expect(state).toEqual({ status: 'ready', appearance: { kind: 'mug', materials: mugMaterials(mug, config()) } });
    expect(PREVIEW_3D_UNSUPPORTED).toMatch(/2D preview/);
  });
});

describe('lazy loading', () => {
  const read = (file: string) => fs.readFileSync(path.resolve('src/features/studio/preview-3d', file), 'utf8');

  it('three.js, React Three Fiber and the GLBs are only in the lazily loaded drawings', () => {
    // What the Studio's bundle imports to decide and describe 3D: no three.js, no model file.
    for (const file of ['bottle-model.ts', 'mug-model.ts', 'product-3d.ts', 'renderer-3d.ts', 'preview-3d.tsx', 'support.ts']) {
      const source = read(file);
      expect(source, file).not.toMatch(/from '(three|@react-three)[^']*'|\.glb\?url/);
    }
    // Each model's own GLB, by its own id: the 1 L model can never load the 500 ml file, or the reverse.
    const drawing = read('bottle-3d-preview.tsx');
    expect(drawing).toMatch(/import bottle500GlbUrl from '[^']*\/aluminium-bottle-500ml\/aluminium-bottle-500ml\.glb\?url'/);
    expect(drawing).toMatch(/import bottle1lGlbUrl from '[^']*\/aluminium-bottle-1l\/aluminium-bottle-1l\.glb\?url'/);
    expect(drawing).toMatch(/'aluminium-bottle-500ml': bottle500GlbUrl,/);
    expect(drawing).toMatch(/'aluminium-bottle-1l': bottle1lGlbUrl,/);
    expect(drawing).toMatch(/useLoader\(GLTFLoader, url\)/);
    expect(read('renderer-3d.ts')).toMatch(/lazy\(\(\) => import\('\.\/bottle-3d-preview'\)\)/);
    expect(read('renderer-3d.ts')).toMatch(/lazy\(\(\) => import\('\.\/mug-3d-preview'\)\)/);
    const lazyType = Symbol.for('react.lazy');
    expect((bottle3DRenderer().Preview as unknown as { $$typeof: symbol }).$$typeof).toBe(lazyType);
    expect((mug3DRenderer().Preview as unknown as { $$typeof: symbol }).$$typeof).toBe(lazyType);
  });
});
