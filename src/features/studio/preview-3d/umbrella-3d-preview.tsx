import { useLoader, useThree } from '@react-three/fiber';
import { Rotate3d } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, Color, type Material, MeshPhysicalMaterial, type Mesh, type Object3D, SRGBColorSpace, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import umbrellaGlbUrl from '../../../../assets/3d/umbrellas/umbrella-single-fold/umbrella-single-fold-reference-v1.glb?url';
import type { Umbrella3DPreviewProps } from './renderer-3d';
import { ArtworkTexture, CameraRig, Preview3DShell, StudioLighting, type ExtraView, type RigApi, type SceneFrame } from './scene-kit';
import {
  bindUmbrellaSides,
  panelNameOf,
  UMBRELLA_MANIFEST,
  UMBRELLA_PRINT_MAPPING,
  umbrellaAzimuth,
  umbrellaMaterialColour,
  umbrellaPanelLayout,
  umbrellaSideFor,
  umbrellaSurface,
  type UmbrellaPanelLayout,
} from './umbrella-model';
import { useArtworkCanvases } from './use-artwork-canvases';

/**
 * Umbrella3DPreview (Umbrella Reference V1): the fresh reference single-fold umbrella in 3D with
 * the design on it. Reference V1 — supplier dimensions/template pending.
 *
 * - The model is the GLB built by assets/3d/umbrellas/umbrella-single-fold/build-umbrella-single-fold.py:
 *   eight canopy panels (each an outside and an inside shell), frame, tips and handle. It carries
 *   no artwork and no textures, and is never changed here.
 * - Studio Front is drawn on the outside of Panel_01, Studio Back on the outside of the opposite
 *   Panel_05, where print-mapping.json puts them, through each panel's own UVs (panel_uv). Those
 *   two outside shells get a material of their own at runtime; the other panels, the inside of the
 *   canopy, the frame, tips and handle never carry artwork. No full-canopy wrap, no inside print.
 * - The canopy takes the design's product colour (as in the 2D preview), else the model's own
 *   neutral fabric; frame, shaft, tips and handle always keep the model's materials.
 * - Shares the frame, light, camera rig and artwork drawing with the mug and the bottle (scene-kit).
 */

const MANIFEST = UMBRELLA_MANIFEST;
const MAPPING = UMBRELLA_PRINT_MAPPING;
const MM = 0.001;
const FOV = 30;
const HEIGHT = MANIFEST.dimensionsMm.overallHeight * MM;
const WIDTH = MANIFEST.dimensionsMm.boundingWidthX * MM;
/** The model's origin is the middle of its height; the view centres a little above, on the canopy. */
const TARGET = new Vector3(0, HEIGHT * 0.06, 0);
const FRAME: SceneFrame = {
  target: TARGET,
  height: HEIGHT,
  width: WIDTH,
  radius: WIDTH / 2,
  fov: FOV,
  // Seen from a little above the canopy's edge, so a printed panel faces the camera.
  polar: (66 * Math.PI) / 180,
  heightShare: 0.5,
  widthShare: 0.52,
};
/** Far enough for the farthest zoom of a model a metre across (the shared default suits a mug). */
const FAR = 20;
/** Texture px per panel UV unit (655 mm): ≈ 2.3 px per mm, so a 152 × 203 mm side is ≈ 357 × 476 px. */
const PANEL_PX_PER_UV = 1536;
/** Each side's artwork is read back a little larger than it's drawn on the panel. */
const ARTWORK_TEXTURE_WIDTH = 512;
/** The 3/4 view: turned this far from the side being looked at. */
const THREE_QUARTER = (40 * Math.PI) / 180;

export default function Umbrella3DPreview({ surfaces, sideId, materials, ready, reducedMotion, onLoaded, onError }: Umbrella3DPreviewProps) {
  const bindings = useMemo(() => bindUmbrellaSides(surfaces, MAPPING), [surfaces]);
  const { art, onArt, drawn } = useArtworkCanvases();
  const rig = useRef<RigApi | null>(null);
  const side = umbrellaSideFor(sideId, MAPPING);
  const sideTheta = umbrellaAzimuth(side);
  const [loaded, setLoaded] = useState(false);
  const modelLoaded = useCallback(() => {
    setLoaded(true);
    onLoaded?.();
  }, [onLoaded]);
  const views: ExtraView[] = useMemo(() => [{ label: '3/4 view', icon: <Rotate3d />, select: (api) => api.turnTo(sideTheta + THREE_QUARTER) }], [sideTheta]);
  const panelOf = (id: string) => MAPPING.sides.find((s) => s.sideId === id)?.panel ?? '';

  return (
    <Preview3DShell
      testId="umbrella-3d"
      data={{
        'data-status': loaded ? 'ready' : 'loading',
        'data-side': side.sideId,
        'data-panel': side.panel,
        'data-artwork': drawn,
        'data-canopy': materials.canopy ?? 'model',
        'data-colour': materials.colourLabel ?? '',
        'data-front-panel': panelOf('front'),
        'data-back-panel': panelOf('back'),
        'data-motion': reducedMotion ? 'reduced' : 'full',
        'data-model': `${MANIFEST.modelId}@${MANIFEST.modelVersion}`,
        'data-layout': MAPPING.layout,
      }}
      ariaLabel={`${side.label} artwork on a 3D reference umbrella. Arrow keys turn the umbrella, plus and minus zoom, Home resets the view.`}
      artwork={
        ready
          ? bindings.map(({ side: s, surface }) => (surface ? <ArtworkTexture key={s.sideId} id={s.sideId} surface={surface} textureWidth={ARTWORK_TEXTURE_WIDTH} onCanvas={onArt} /> : null))
          : null
      }
      rig={rig}
      fov={FOV}
      far={FAR}
      initialPosition={[0, TARGET.y, 3]}
      views={views}
      onError={onError}
    >
      <StudioLighting />
      <UmbrellaModel canopy={materials.canopy} art={art} onLoaded={modelLoaded} />
      <CameraRig rigRef={rig} frame={FRAME} sideTheta={sideTheta} reducedMotion={reducedMotion} />
    </Preview3DShell>
  );
}

// ------------------------------------------------------------------ Model

interface PrintedPanel {
  layout: UmbrellaPanelLayout;
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  material: MeshPhysicalMaterial;
}

const OUTSIDE = MANIFEST.materialRegions.find((r) => r.role === 'canopy-outside')!;

/** The canopy colour as sRGB hex: the product colour, or the model's own outside fabric. */
function fabricHex(canopy: string | null): string {
  if (canopy) return canopy;
  const [r = 0.3, g = 0.3, b = 0.3] = OUTSIDE.baseColorLinear;
  return `#${new Color().setRGB(r, g, b).getHexString()}`;
}

/** A printed panel's texture: the canopy colour, with its side's artwork where the mapping puts it. */
function paintPanel(panel: PrintedPanel, image: HTMLCanvasElement | null, fabric: string) {
  const ctx = panel.canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = fabric;
  ctx.fillRect(0, 0, panel.canvas.width, panel.canvas.height);
  if (image) {
    const { x, y, width, height } = panel.layout.art;
    ctx.drawImage(image, x, y, width, height);
  }
  panel.texture.needsUpdate = true;
}

/** The canopy panel a mesh belongs to: its own name or its node's ("Panel_01" holds "Panel_01_1"…). */
function panelOfMesh(object: Object3D): string | null {
  for (let node: Object3D | null = object; node; node = node.parent) {
    const panel = panelNameOf(node.name, MANIFEST);
    if (panel) return panel;
  }
  return null;
}

function UmbrellaModel({ canopy, art, onLoaded }: { canopy: string | null; art: Record<string, HTMLCanvasElement | null>; onLoaded?: (() => void) | undefined }) {
  const gltf = useLoader(GLTFLoader, umbrellaGlbUrl);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);

  // Our own copy of the scene with plain physical materials, named as in the manifest. The outside
  // shell of each printed panel (Front, Back) gets a material of its own carrying its texture.
  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    const byName = new Map<string, MeshPhysicalMaterial>();
    const printed = new Map<string, PrintedPanel>();
    const pxPerUv = Math.min(PANEL_PX_PER_UV, gl.capabilities.maxTextureSize);
    const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    for (const side of MAPPING.sides) {
      const layout = umbrellaPanelLayout(side, pxPerUv, MANIFEST);
      const canvas = document.createElement('canvas');
      canvas.width = layout.width;
      canvas.height = layout.height;
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.flipY = false; // glTF UVs: v = 0 (the crown) at the top of the image
      texture.anisotropy = anisotropy;
      // The canvas spans the panel's island only; stretch it back over the island's u 0..1.
      texture.repeat.set(layout.repeatU, 1);
      texture.offset.set(layout.offsetU, 0);
      const material = new MeshPhysicalMaterial({ name: `${OUTSIDE.material}:${side.panel}`, map: texture });
      printed.set(side.panel, { layout, canvas, texture, material });
    }
    const found = new Set<string>();
    root.traverse((object: Object3D) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const panel = panelOfMesh(mesh);
      const swap = (source: Material) => {
        const name = source.name;
        const print = panel && name === OUTSIDE.material ? printed.get(panel) : undefined;
        if (print) {
          found.add(panel!);
          return print.material;
        }
        let material = byName.get(name);
        if (!material) {
          material = new MeshPhysicalMaterial({ name });
          byName.set(name, material);
        }
        return material;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    // A model without the mapped panels can't show the design: the Preview goes back to 2D.
    for (const panel of printed.keys()) if (!found.has(panel)) throw new Error(`The umbrella model has no outside shell for ${panel}`);
    // What each printed panel was last painted with, so it is repainted only when that changes.
    const painted = new Map<string, { image: HTMLCanvasElement | null; fabric: string }>();
    return { root, byName, printed, painted };
  }, [gltf, gl]);

  // Surfaces and colours: the canopy (both faces, printed panels included) the product colour, or
  // the model's fabric; frame, tips and handle their own (linear RGB in the manifest).
  useEffect(() => {
    const tint = (material: MeshPhysicalMaterial, region: (typeof MANIFEST.materialRegions)[number], colour: string | null) => {
      const { roughness, metalness, sheen, clearcoat } = umbrellaSurface(region.role, MANIFEST);
      material.roughness = roughness;
      material.metalness = metalness;
      material.clearcoat = clearcoat;
      material.sheen = sheen;
      material.sheenRoughness = 0.8;
      if (colour) material.color.set(colour);
      else material.color.setRGB(region.baseColorLinear[0] ?? 0.5, region.baseColorLinear[1] ?? 0.5, region.baseColorLinear[2] ?? 0.5);
      material.sheenColor.copy(material.color);
      material.needsUpdate = true;
    };
    for (const region of MANIFEST.materialRegions) {
      const material = model.byName.get(region.material);
      if (material) tint(material, region, umbrellaMaterialColour(region.role, { canopy }));
    }
    for (const print of model.printed.values()) {
      tint(print.material, OUTSIDE, null);
      // The texture already carries the fabric colour: the material itself stays white.
      print.material.color.set('#ffffff');
      print.material.sheenColor.set(fabricHex(canopy));
    }
    invalidate();
  }, [canopy, model, invalidate]);

  // Each printed panel is repainted only when its own artwork or the canopy colour changes.
  useEffect(() => {
    const fabric = fabricHex(canopy);
    let changed = false;
    for (const side of MAPPING.sides) {
      const print = model.printed.get(side.panel);
      if (!print) continue;
      const image = art[side.sideId] ?? null;
      const last = model.painted.get(side.panel);
      if (last && last.image === image && last.fabric === fabric) continue;
      paintPanel(print, image, fabric);
      model.painted.set(side.panel, { image, fabric });
      changed = true;
    }
    if (changed) invalidate();
  }, [art, canopy, model, invalidate]);

  useEffect(() => {
    onLoaded?.();
  }, [onLoaded]);

  useEffect(
    () => () => {
      model.painted.clear();
      for (const print of model.printed.values()) {
        print.texture.dispose();
        print.material.dispose();
      }
      for (const material of model.byName.values()) material.dispose();
    },
    [model],
  );

  return <primitive object={model.root} />;
}
