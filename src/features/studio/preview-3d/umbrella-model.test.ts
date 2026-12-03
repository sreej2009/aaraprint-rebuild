import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import { createBlankDesign } from '../schema/create';
import { readProduct, readProfile } from '../testing/catalogue-fixtures';
import { preview3DFor, PREVIEW_3D_UNSUPPORTED } from './product-3d';
import { bottle3DRenderer, mug3DRenderer, umbrella3DRenderer } from './renderer-3d';
import {
  bindUmbrellaSides,
  panelNameOf,
  parseUmbrellaManifest,
  parseUmbrellaPrintMapping,
  UMBRELLA_3D_PRODUCTS,
  UMBRELLA_MANIFEST,
  UMBRELLA_PRINT_LABEL,
  UMBRELLA_PRINT_MAPPING,
  UMBRELLA_REFERENCE_LABEL,
  umbrella3DSupport,
  umbrellaAzimuth,
  umbrellaMaterialColour,
  umbrellaMaterials,
  umbrellaPanelLayout,
  umbrellaSideFor,
  umbrellaSurface,
} from './umbrella-model';

/**
 * The fresh reference single-fold umbrella (Umbrella Reference V1): its manifest, GLB and print
 * mapping, which product gets the 3D preview, where the design's Front and Back land on it and
 * which colour its canopy takes. Pure data: no WebGL.
 */

const SLUG = 'umbrella-single-fold';
const DIR = path.resolve('assets/3d/umbrellas/umbrella-single-fold');
const GLB = path.join(DIR, 'umbrella-single-fold-reference-v1.glb');
const product = readProduct(SLUG);
const profile = readProfile(SLUG);
const colourId = (label: string) => product.optionGroups.find((g) => g.name === 'Canopy Colour')!.values.find((v) => v.label === label)!.id;
const configured = (options: Record<string, string>): Pick<ProductConfiguration, 'options' | 'studio'> => ({ options, studio: {} as ProductConfiguration['studio'] });
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

interface Gltf {
  nodes: { name: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[];
  meshes: { name: string; primitives: { material: number; attributes: Record<string, number> }[] }[];
  materials: { name: string; pbrMetallicRoughness?: { baseColorTexture?: unknown } }[];
  accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number; type: string; min?: number[]; max?: number[] }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  images?: unknown[];
  textures?: unknown[];
}

/** The GLB's JSON and binary chunks (glTF 2.0: 12-byte header, JSON chunk, BIN chunk). */
function readGlb(file: string) {
  const bytes = fs.readFileSync(file);
  expect(bytes.readUInt32LE(0)).toBe(0x46546c67); // "glTF"
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  const jsonLength = bytes.readUInt32LE(12);
  expect(bytes.readUInt32LE(16)).toBe(0x4e4f534a); // "JSON"
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as Gltf;
  const binStart = 20 + jsonLength;
  expect(bytes.readUInt32LE(binStart + 4)).toBe(0x004e4942); // "BIN\0"
  return { bytes, json, bin: bytes.subarray(binStart + 8, binStart + 8 + bytes.readUInt32LE(binStart)) };
}

/** A float VEC2/VEC3 accessor's values. */
function floats(glb: ReturnType<typeof readGlb>, index: number): number[][] {
  const accessor = glb.json.accessors[index]!;
  expect(accessor.componentType).toBe(5126);
  const size = accessor.type === 'VEC3' ? 3 : 2;
  const view = glb.json.bufferViews[accessor.bufferView]!;
  const stride = view.byteStride ?? size * 4;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  return Array.from({ length: accessor.count }, (_, i) => Array.from({ length: size }, (_, c) => glb.bin.readFloatLE(start + i * stride + c * 4)));
}

describe('manifest and print mapping', () => {
  it('stays a reference model, never presented as certified', () => {
    expect(UMBRELLA_MANIFEST.productionStatus).toBe('reference-v1');
    expect(UMBRELLA_MANIFEST.supplierCertified).toBe(false);
    expect(UMBRELLA_MANIFEST.label).toBe(UMBRELLA_REFERENCE_LABEL);
    expect(UMBRELLA_REFERENCE_LABEL).toBe('Reference V1 — supplier dimensions/template pending.');
    expect(UMBRELLA_PRINT_MAPPING.status).toBe('reference-v1');
    expect(UMBRELLA_PRINT_MAPPING.supplierTemplate).toBe(false);
    expect(UMBRELLA_PRINT_MAPPING.label).toBe(UMBRELLA_PRINT_LABEL);
  });

  it('maps Front to the outside of Panel_01 and Back to the outside of the opposite Panel_05, through panel_uv', () => {
    expect(UMBRELLA_PRINT_MAPPING.model).toBe(UMBRELLA_MANIFEST.modelId);
    expect(UMBRELLA_PRINT_MAPPING.layout).toBe('front-back-reference-panels');
    expect(UMBRELLA_PRINT_MAPPING.uvSet).toBe('panel_uv');
    expect(UMBRELLA_PRINT_MAPPING.surface).toBe('exterior');
    expect(UMBRELLA_PRINT_MAPPING.sides.map((s) => [s.sideId, s.panel, s.centreAzimuthDeg])).toEqual([
      ['front', 'Panel_01', 0],
      ['back', 'Panel_05', 180],
    ]);
    // The same panels the model's own manifest names.
    expect(UMBRELLA_MANIFEST.artworkMapping.front).toMatchObject({ panel: 'Panel_01', surface: 'exterior' });
    expect(UMBRELLA_MANIFEST.artworkMapping.back).toMatchObject({ panel: 'Panel_05', surface: 'exterior' });
    // Each side is the Studio print area's own size: never stretched.
    for (const side of UMBRELLA_PRINT_MAPPING.sides) expect(side.widthMm / side.heightMm).toBeCloseTo(profile.print.widthPx / profile.print.heightPx, 6);
    expect(UMBRELLA_PRINT_MAPPING.canvas).toMatchObject({ widthPx: profile.print.widthPx, heightPx: profile.print.heightPx, dpi: profile.print.dpi });
  });

  it('rejects a manifest that loses its reference status or its canopy', () => {
    const bad = (change: (m: Record<string, unknown>) => void) => {
      const m = clone(UMBRELLA_MANIFEST) as unknown as Record<string, unknown>;
      change(m);
      return () => parseUmbrellaManifest(m);
    };
    expect(bad((m) => (m.supplierCertified = true))).toThrow(/reference/);
    expect(bad((m) => (m.productionStatus = 'production'))).toThrow(/reference/);
    expect(bad((m) => (m.materialRegions = (m.materialRegions as { role: string }[]).filter((r) => r.role !== 'canopy-outside')))).toThrow(/canopy-outside/);
    expect(bad((m) => ((m.panels as unknown[]).push((m.panels as unknown[])[0])))).toThrow(/twice/);
    expect(bad((m) => ((m.uv as { panelUvMmPerUnit: number }).panelUvMmPerUnit = 0))).toThrow(/UV scale/);
  });

  it('rejects a mapping that would put artwork anywhere but one exterior panel per side', () => {
    const bad = (change: (m: typeof UMBRELLA_PRINT_MAPPING) => void) => {
      const m = clone(UMBRELLA_PRINT_MAPPING);
      change(m);
      return () => parseUmbrellaPrintMapping(m, UMBRELLA_MANIFEST);
    };
    expect(bad((m) => (m.sides[0]!.panel = 'Panel_02'))).toThrow(/Panel_01/);
    expect(bad((m) => (m.sides[1]!.panel = 'Panel_01'))).toThrow(/two sides/);
    expect(bad((m) => (m.sides[0]!.panel = 'Panel_99'))).toThrow(/unknown panel/);
    expect(bad((m) => ((m as { surface: string }).surface = 'interior'))).toThrow(/outside/);
    expect(bad((m) => ((m as { uvSet: string }).uvSet = 'canopy_atlas'))).toThrow(/panel_uv/);
    expect(bad((m) => ((m as { layout: string }).layout = 'full-canopy-wrap'))).toThrow(/not supported/);
    expect(bad((m) => ((m as { supplierTemplate: boolean }).supplierTemplate = true))).toThrow(/reference/);
    expect(bad((m) => (m.model = 'another-umbrella'))).toThrow(/model/);
    expect(bad((m) => (m.sides[0]!.centreAzimuthDeg = 45))).toThrow(/faces/);
    expect(bad((m) => (m.sides[0]!.widthMm = 200))).toThrow(/stretch/);
    expect(bad((m) => (m.sides[0]!.centreFromCrownMm = 600))).toThrow(/runs off/);
    // Near the crown the gore is narrower than the artwork.
    expect(bad((m) => (m.sides[0]!.centreFromCrownMm = 200))).toThrow(/wider than its panel/);
    expect(parseUmbrellaPrintMapping(clone(UMBRELLA_PRINT_MAPPING), UMBRELLA_MANIFEST)).toEqual(UMBRELLA_PRINT_MAPPING);
  });
});

describe('the GLB (read only: never changed by the integration)', () => {
  const glb = readGlb(GLB);
  const node = (name: string) => glb.json.nodes.find((n) => n.name === name)!;

  it('is the file the manifest describes: size, materials, no textures or artwork', () => {
    expect(glb.bytes.length).toBe(UMBRELLA_MANIFEST.metrics.glbBytes);
    expect(glb.json.materials.map((m) => m.name).sort()).toEqual(UMBRELLA_MANIFEST.materialRegions.map((r) => r.material).sort());
    expect(glb.json.materials).toHaveLength(UMBRELLA_MANIFEST.metrics.materials);
    expect(glb.json.images ?? []).toEqual([]);
    expect(glb.json.textures ?? []).toEqual([]);
    for (const m of glb.json.materials) expect(m.pbrMetallicRoughness?.baseColorTexture).toBeUndefined();
  });

  it('has every canopy panel, each an outside and an inside shell with the panel UVs', () => {
    for (const panel of UMBRELLA_MANIFEST.panels) {
      const mesh = glb.json.meshes[node(panel.panel).mesh!]!;
      expect(mesh.primitives.map((p) => glb.json.materials[p.material]!.name), panel.panel).toEqual([panel.material, panel.insideMaterial]);
      for (const p of mesh.primitives) expect(Object.keys(p.attributes)).toEqual(expect.arrayContaining(['POSITION', 'TEXCOORD_0', 'TEXCOORD_1']));
      expect(panelNameOf(panel.panel)).toBe(panel.panel);
    }
  });

  it('puts Panel_01 at the front (+Z) and Panel_05 opposite it (−Z), with no node transforms to move them', () => {
    const outside = (name: string) => glb.json.accessors[glb.json.meshes[node(name).mesh!]!.primitives[0]!.attributes.POSITION!]!;
    for (const name of ['Panel_01', 'Panel_05']) {
      const n = node(name);
      expect(n.translation ?? null, name).toBeNull();
      expect(n.rotation ?? null, name).toBeNull();
      expect(n.scale ?? null, name).toBeNull();
    }
    expect(outside('Panel_01').min![2]).toBeGreaterThan(0);
    expect(outside('Panel_05').max![2]).toBeLessThan(0);
    expect(UMBRELLA_MANIFEST.glb.frontDirection).toEqual([0, 0, 1]);
  });

  it('runs panel_uv from the crown (v = 0, the top of the image) to the hem, u to the viewer’s right seen from outside', () => {
    for (const [name, rightIsPlusX] of [
      ['Panel_01', true],
      ['Panel_05', false],
    ] as const) {
      const primitive = glb.json.meshes[node(name).mesh!]!.primitives[0]!;
      const positions = floats(glb, primitive.attributes.POSITION!);
      const uvs = floats(glb, primitive.attributes.TEXCOORD_0!);
      const at = (pick: (p: number[]) => number, largest: boolean) => {
        let best = 0;
        positions.forEach((p, i) => {
          if (largest ? pick(p) > pick(positions[best]!) : pick(p) < pick(positions[best]!)) best = i;
        });
        return uvs[best]!;
      };
      expect(at((p) => p[1]!, true)[1], `${name}: crown`).toBeCloseTo(0, 2);
      expect(at((p) => p[1]!, false)[1], `${name}: hem`).toBeCloseTo(1, 2);
      const right = at((p) => p[0]!, rightIsPlusX);
      expect(right[0], `${name}: the viewer's right`).toBeGreaterThan(0.8);
      // The island is the hem's width at most, so the panel texture (hem width + margin) covers it.
      const halfU = UMBRELLA_MANIFEST.panels.find((p) => p.panel === name)!.hemWidthMm / UMBRELLA_MANIFEST.uv.panelUvMmPerUnit / 2;
      for (const [u] of uvs) expect(Math.abs(u! - 0.5)).toBeLessThanOrEqual(halfU + 1e-3);
    }
  });
});

describe('which products get the 3D umbrella', () => {
  it('is the single-fold umbrella only', () => {
    expect(UMBRELLA_3D_PRODUCTS).toEqual([SLUG]);
    expect(umbrella3DSupport(profile)).toEqual({ supported: true });
    expect(preview3DFor(profile)?.kind).toBe('umbrella');
  });

  it('is not every other umbrella (golf, two- and three-fold, photo, promotional, bulk)', () => {
    const others = fs
      .readdirSync(path.resolve('public/api/v1/studio'))
      .filter((f) => f.startsWith('umbrella'))
      .map((f) => f.replace(/\.json$/, ''))
      .filter((slug) => slug !== SLUG);
    for (const slug of others) expect(readProfile(slug).family, slug).toBe('umbrella');
    expect(others.length).toBeGreaterThanOrEqual(14);
    expect(others).toContain('umbrella-single-fold-bulk');
    for (const slug of others) {
      expect(umbrella3DSupport(readProfile(slug)).supported, slug).toBe(false);
      expect(preview3DFor(readProfile(slug)), slug).toBeNull();
    }
  });

  it('is not rainwear, the canopy tent or any other family; mugs and bottles keep their own models', () => {
    for (const slug of ['rainwear-waterproof-jacket-standard', 'cap-rain-waterproof', 'flyer-canopy-tent', 'business-card-classic']) {
      expect(umbrella3DSupport(readProfile(slug))).toEqual({ supported: false, reason: 'not-umbrella' });
      expect(preview3DFor(readProfile(slug)), slug).toBeNull();
    }
    expect(preview3DFor(readProfile('mug-classic-photo'))?.kind).toBe('mug');
    expect(preview3DFor(readProfile('drinkware-bottle-aluminium'))?.kind).toBe('bottle');
  });

  it('needs the canvas the mapping was made for', () => {
    const other = { ...profile, print: { ...profile.print, widthPx: 1500, heightPx: 2000 } };
    expect(umbrella3DSupport(other)).toEqual({ supported: false, reason: 'canvas-mismatch' });
  });

  it('describes itself as a reference, and draws through its own lazy renderer', () => {
    const model = preview3DFor(profile)!;
    expect(model.noun).toBe('umbrella');
    expect(model.description).toBe('3D preview on a reference single-fold umbrella');
    expect(model.referenceLabel).toBe(UMBRELLA_REFERENCE_LABEL);
    const state = model.state(product, configured({}));
    expect(state.status).toBe('ready');
    expect(state.status === 'ready' && state.appearance.kind).toBe('umbrella');
    expect(model.state({ ...product, slug: 'umbrella-golf' }, configured({}))).toEqual({ status: 'unavailable', message: PREVIEW_3D_UNSUPPORTED });
    const umbrella = umbrella3DRenderer().Preview;
    expect(umbrella).not.toBe(mug3DRenderer().Preview);
    expect(umbrella).not.toBe(bottle3DRenderer().Preview);
  });
});

describe('sides', () => {
  it('keeps Front and Back apart: each design surface goes to its own panel', () => {
    const design = createBlankDesign(profile);
    const bindings = bindUmbrellaSides(design.surfaces);
    expect(bindings.map((b) => [b.side.sideId, b.side.panel, b.surface?.id])).toEqual([
      ['front', 'Panel_01', 'front'],
      ['back', 'Panel_05', 'back'],
    ]);
    expect(bindUmbrellaSides(design.surfaces.filter((s) => s.id === 'front')).map((b) => b.surface?.id ?? null)).toEqual(['front', null]);
  });

  it('faces the side chosen: Front at 0, Back half way round', () => {
    expect(umbrellaAzimuth(umbrellaSideFor('front'))).toBe(0);
    expect(umbrellaAzimuth(umbrellaSideFor('back'))).toBeCloseTo(Math.PI, 10);
    expect(umbrellaSideFor('unknown').sideId).toBe('front');
  });

  it('finds the panel of a three.js mesh name (a primitive of a multi-material node)', () => {
    expect(panelNameOf('Panel_01')).toBe('Panel_01');
    expect(panelNameOf('Panel_01_1')).toBe('Panel_01');
    expect(panelNameOf('Panel_05.001')).toBe('Panel_05');
    expect(panelNameOf('Panel_010')).toBeNull();
    expect(panelNameOf('Rib_01')).toBeNull();
    expect(panelNameOf('Handle.001')).toBeNull();
  });
});

describe('panel textures', () => {
  const PX = 1536;
  const mm = UMBRELLA_MANIFEST.uv.panelUvMmPerUnit;

  it('spans the panel island only, and its UV transform stretches it back over the island', () => {
    for (const side of UMBRELLA_PRINT_MAPPING.sides) {
      const layout = umbrellaPanelLayout(side, PX);
      expect(layout.panel).toBe(side.panel);
      expect(layout.height).toBe(PX);
      expect(layout.width).toBeLessThan(PX);
      // s = u × repeat + offset: the island's edges land on the canvas's edges.
      const halfU = layout.width / PX / 2;
      expect((0.5 - halfU) * layout.repeatU + layout.offsetU).toBeCloseTo(0, 2);
      expect((0.5 + halfU) * layout.repeatU + layout.offsetU).toBeCloseTo(1, 2);
      expect(0.5 * layout.repeatU + layout.offsetU).toBeCloseTo(0.5, 6);
    }
  });

  it('draws the artwork at the print area’s own size and proportions, centred on the panel, 430 mm from the crown', () => {
    for (const side of UMBRELLA_PRINT_MAPPING.sides) {
      const { art, width, height } = umbrellaPanelLayout(side, PX);
      expect((art.width / PX) * mm).toBeCloseTo(side.widthMm, 6);
      expect((art.height / PX) * mm).toBeCloseTo(side.heightMm, 6);
      expect(art.width / art.height).toBeCloseTo(1800 / 2400, 6);
      expect(art.x + art.width / 2).toBeCloseTo(width / 2, 6);
      expect(((art.y + art.height / 2) / PX) * mm).toBeCloseTo(side.centreFromCrownMm, 6);
      // Wholly on the canvas, off the crown and above the hem.
      expect(art.x).toBeGreaterThan(0);
      expect(art.x + art.width).toBeLessThan(width);
      expect(art.y).toBeGreaterThan(0);
      expect(art.y + art.height).toBeLessThan(height);
    }
  });

  it('keeps the canvas within the GPU’s texture limit', () => {
    const small = umbrellaPanelLayout(UMBRELLA_PRINT_MAPPING.sides[0]!, 512);
    expect(small.height).toBe(512);
    expect(small.art.width / small.art.height).toBeCloseTo(0.75, 6);
  });
});

describe('colours', () => {
  it('takes the catalogue’s default Canopy Colour when the design chose none (Black)', () => {
    expect(umbrellaMaterials(profile, product, configured({}))).toEqual({ modelId: UMBRELLA_MANIFEST.modelId, canopy: '#2b2b2d', colourLabel: 'Black', source: 'product-colour' });
  });

  it('takes the design’s Canopy Colour, ahead of the default variant’s', () => {
    for (const [label, hex] of [
      ['Green', '#1f6a3d'],
      ['Navy', '#243052'],
      ['Red', '#b0262d'],
      ['Black', '#2b2b2d'],
    ] as const) {
      const group = product.optionGroups.find((g) => g.name === 'Canopy Colour')!;
      expect(umbrellaMaterials(profile, product, configured({ [group.id]: colourId(label) })), label).toMatchObject({ canopy: hex, colourLabel: label });
    }
  });

  it('keeps the model’s own fabric when the product has no colours to choose from', () => {
    const plain = { ...profile, productColours: undefined };
    expect(umbrellaMaterials(plain, product, configured({}))).toEqual({ modelId: UMBRELLA_MANIFEST.modelId, canopy: null, colourLabel: null, source: 'model' });
  });

  it('is nothing for any other product', () => {
    expect(umbrellaMaterials(readProfile('umbrella-golf'), readProduct('umbrella-golf'), configured({}))).toBeNull();
    expect(umbrellaMaterials(profile, { ...product, slug: 'umbrella-golf' }, configured({}))).toBeNull();
  });

  it('colours the canopy only: frame, shaft, tips and handle keep the model’s materials', () => {
    const materials = { canopy: '#1f6a3d' };
    expect(umbrellaMaterialColour('canopy-outside', materials)).toBe('#1f6a3d');
    expect(umbrellaMaterialColour('canopy-inside', materials)).toBe('#1f6a3d');
    for (const role of ['frame-metal', 'handle', 'tips'] as const) expect(umbrellaMaterialColour(role, materials)).toBeNull();
    expect(umbrellaSurface('frame-metal').metalness).toBe(1);
    expect(umbrellaSurface('canopy-outside')).toMatchObject({ roughness: 0.82, metalness: 0, sheen: 0.45 });
  });
});
