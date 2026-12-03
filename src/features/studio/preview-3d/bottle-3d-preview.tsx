import { useLoader, useThree } from '@react-three/fiber';
import { Rotate3d } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, type Material, MeshPhysicalMaterial, type Mesh, type Object3D, SRGBColorSpace, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import bottle1lGlbUrl from '../../../../assets/3d/drinkware/aluminium-bottle-1l/aluminium-bottle-1l.glb?url';
import bottle500GlbUrl from '../../../../assets/3d/drinkware/aluminium-bottle-500ml/aluminium-bottle-500ml.glb?url';
import { bindBottleSides, bottleAzimuth, bottleMaterialColour, bottleModel, bottleSideFor, bottleSurface, printSurfaceLayout, type BottleMaterials, type BottleModel as BottleModelData } from './bottle-model';
import type { Bottle3DPreviewProps } from './renderer-3d';
import { ArtworkTexture, CameraRig, ContactShadow, Preview3DShell, StudioLighting, type ExtraView, type RigApi, type SceneFrame } from './scene-kit';
import { useArtworkCanvases } from './use-artwork-canvases';

/**
 * Bottle3DPreview (Drinkware V1): a fresh reference aluminium screw-cap bottle — 500 ml or 1 L, as
 * the design's Capacity picks (`materials.modelId`) — in 3D with the design on it.
 * Reference V1 — supplier dimensions/template pending.
 *
 * - Each model is the GLB built by its script in assets/3d/drinkware/<model>/ with the shared
 *   builder: body (coated aluminium), bare neck, and a separate cap with its own material. It
 *   carries no artwork and no textures. Only the chosen model's GLB is ever requested.
 * - The straight wall is one print surface. Each Studio side's artwork (drawn by the Studio's own
 *   `Artwork`, as in the editor and the 2D preview) is laid over the body colour where
 *   print-mapping.json puts it — Front and Back as separate panels, never on the cap, shoulder or
 *   neck. Changing that mapping needs no new model.
 * - Body and cap colours come from `bottleMaterials` (the blank, or the Studio part colours).
 * - Shares the frame, light, camera rig and artwork drawing with the mug (scene-kit).
 */

const MM = 0.001;
const FOV = 30;

/** Each reference model's GLB, by model id. Both URLs are only strings: the browser fetches the chosen one alone. */
const GLB_URLS: Readonly<Record<string, string>> = {
  'aluminium-bottle-500ml': bottle500GlbUrl,
  'aluminium-bottle-1l': bottle1lGlbUrl,
};

/** The chosen model, its GLB and how the camera frames it (from its own manifest). */
function sceneFor(modelId: string | null) {
  if (!modelId) throw new Error('No bottle model for this configuration');
  const model = bottleModel(modelId);
  const url = GLB_URLS[modelId];
  if (!url) throw new Error(`No GLB for bottle model "${modelId}"`);
  const dimensions = model.manifest.nominalDimensionsMm;
  const height = dimensions.overallHeight! * MM;
  const diameter = dimensions.bodyOuterDiameter! * MM;
  const target = new Vector3(0, height * 0.5, 0);
  const frame: SceneFrame = {
    target,
    height,
    width: diameter,
    radius: diameter / 2,
    fov: FOV,
    polar: (80 * Math.PI) / 180,
    heightShare: 0.6,
    widthShare: 0.9,
  };
  return { model, url, diameter, target, frame };
}
/** The print surface texture runs once around the bottle: 2048 px ≈ 9.6 px per mm (≈ 2048 × 1313). */
const SURFACE_TEXTURE_WIDTH = 2048;
/** Each side's artwork is read back at about its size on that texture (a panel is ≈ 920 px wide). */
const ARTWORK_TEXTURE_WIDTH = 1024;
/** The 3/4 view: turned this far from the side being looked at. */
const THREE_QUARTER = (40 * Math.PI) / 180;

export default function Bottle3DPreview({ surfaces, sideId, materials, ready, reducedMotion, onLoaded, onError }: Bottle3DPreviewProps) {
  const scene = useMemo(() => sceneFor(materials.modelId), [materials.modelId]);
  const { model } = scene;
  const bindings = useMemo(() => bindBottleSides(surfaces, model.mapping), [surfaces, model]);
  const { art, onArt, drawn } = useArtworkCanvases();
  const rig = useRef<RigApi | null>(null);
  const side = bottleSideFor(sideId, model.mapping);
  const sideTheta = bottleAzimuth(side);
  const [loaded, setLoaded] = useState(false);
  const modelLoaded = useCallback(() => {
    setLoaded(true);
    onLoaded?.();
  }, [onLoaded]);
  const views: ExtraView[] = useMemo(() => [{ label: '3/4 view', icon: <Rotate3d />, select: (api) => api.turnTo(sideTheta + THREE_QUARTER) }], [sideTheta]);
  const selection = (key: 'lid' | 'cap') => materials.selections.find((s) => s.key.startsWith(`${key}-`))?.label ?? '';

  return (
    <Preview3DShell
      testId="bottle-3d"
      data={{
        'data-status': loaded ? 'ready' : 'loading',
        'data-side': side.sideId,
        'data-artwork': drawn,
        'data-body': materials.body,
        'data-cap': materials.cap,
        'data-lid': selection('lid'),
        'data-capacity': selection('cap'),
        'data-motion': reducedMotion ? 'reduced' : 'full',
        'data-model': `${model.manifest.modelId}@${model.manifest.modelVersion}`,
        'data-layout': model.mapping.layout,
      }}
      ariaLabel={`${side.label} artwork on a 3D reference bottle. Arrow keys turn the bottle, plus and minus zoom, Home resets the view.`}
      artwork={
        ready
          ? bindings.map(({ side: s, surface }) => (surface ? <ArtworkTexture key={s.sideId} id={s.sideId} surface={surface} textureWidth={ARTWORK_TEXTURE_WIDTH} onCanvas={onArt} /> : null))
          : null
      }
      rig={rig}
      fov={FOV}
      initialPosition={[0, scene.target.y, 0.8]}
      views={views}
      onError={onError}
    >
      <StudioLighting />
      <BottleModel key={model.manifest.modelId} model={model} url={scene.url} materials={materials} art={art} onLoaded={modelLoaded} />
      <ContactShadow diameter={scene.diameter * 1.45} />
      <CameraRig rigRef={rig} frame={scene.frame} sideTheta={sideTheta} reducedMotion={reducedMotion} />
    </Preview3DShell>
  );
}

// ------------------------------------------------------------------ Model

/**
 * The print surface texture: the body colour, with each side's artwork where the print mapping
 * puts it. A panel that crosses the texture's seam is drawn on both edges, so it wraps round.
 */
function paintPrintSurface(target: { canvas: HTMLCanvasElement; texture: CanvasTexture; layout: ReturnType<typeof printSurfaceLayout> }, art: Record<string, HTMLCanvasElement | null>, body: string) {
  const { canvas, texture, layout } = target;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const panel of layout.panels) {
    const image = art[panel.sideId];
    if (!image) continue;
    for (const shift of [-canvas.width, 0, canvas.width]) {
      const x = panel.x + shift;
      if (x + panel.width <= 0 || x >= canvas.width) continue;
      ctx.drawImage(image, x, panel.y, panel.width, panel.height);
    }
  }
  texture.needsUpdate = true;
}

function BottleModel({ model: data, url, materials, art, onLoaded }: { model: BottleModelData; url: string; materials: BottleMaterials; art: Record<string, HTMLCanvasElement | null>; onLoaded?: (() => void) | undefined }) {
  const gltf = useLoader(GLTFLoader, url);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);

  // Our own copy of the scene with plain physical materials, named as in the manifest.
  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    const byName = new Map<string, MeshPhysicalMaterial>();
    root.traverse((object: Object3D) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const swap = (source: Material) => {
        const name = source.name;
        let material = byName.get(name);
        if (!material) {
          material = new MeshPhysicalMaterial({ name, ior: 1.5, clearcoatRoughness: 0.08 });
          byName.set(name, material);
        }
        return material;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    return { root, byName };
  }, [gltf]);

  // The print surface: one canvas around the straight wall, the body colour with each side's artwork.
  const surface = useMemo(() => {
    const width = Math.min(SURFACE_TEXTURE_WIDTH, gl.capabilities.maxTextureSize);
    const layout = printSurfaceLayout(width, data.mapping, data.manifest);
    const canvas = document.createElement('canvas');
    canvas.width = layout.width;
    canvas.height = layout.height;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.flipY = false; // glTF UVs: v = 0 at the top of the image
    texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return { layout, canvas, texture };
  }, [gl, data]);

  useEffect(() => {
    for (const region of data.manifest.materialRegions) {
      const material = model.byName.get(region.material);
      if (!material) continue;
      const { roughness, metalness, clearcoat } = bottleSurface(region.role, data.manifest);
      material.roughness = roughness;
      material.metalness = metalness;
      material.clearcoat = clearcoat;
      if (region.role === 'print-wall') {
        material.color.set('#ffffff');
        material.map = surface.texture;
      } else {
        const colour = bottleMaterialColour(region.role, materials);
        // The bare neck keeps the model's own aluminium (linear RGB in the manifest).
        if (colour) material.color.set(colour);
        else material.color.setRGB(region.baseColorLinear[0] ?? 0.8, region.baseColorLinear[1] ?? 0.8, region.baseColorLinear[2] ?? 0.8);
      }
      material.needsUpdate = true;
    }
    invalidate();
  }, [materials, model, surface, invalidate, data]);

  useEffect(() => {
    paintPrintSurface(surface, art, materials.body);
    invalidate();
  }, [art, materials.body, surface, invalidate]);

  useEffect(() => {
    onLoaded?.();
  }, [onLoaded]);

  useEffect(
    () => () => {
      surface.texture.dispose();
      for (const material of model.byName.values()) material.dispose();
    },
    [surface, model],
  );

  return <primitive object={model.root} />;
}
