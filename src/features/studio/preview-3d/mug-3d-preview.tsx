import { useLoader, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, type Material, MeshPhysicalMaterial, type Mesh, type Object3D, SRGBColorSpace, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import mugGlbUrl from '../../../../assets/3d/mugs/standard-11oz/standard-11oz-mug.glb?url';
import { azimuthFor, bindArtworkSides, finishSettings, materialColour, MUG_MANIFEST, panelFor, type MugMaterials } from './mug-model';
import type { Mug3DPreviewProps } from './renderer-3d';
import { ArtworkTexture, CameraRig, ContactShadow, Preview3DShell, StudioLighting, type RigApi, type SceneFrame } from './scene-kit';
import { useArtworkCanvases } from './use-artwork-canvases';

/**
 * Mug3DPreview (Phase 4 M7): the fresh reference 11oz mug in 3D with the design on it.
 *
 * - The model is the GLB built by assets/3d/mugs/standard-11oz/build-standard-11oz-mug.py; its
 *   manifest says which material shows which side. Reference V1 — supplier dimensions/template
 *   pending.
 * - Each side's artwork is drawn by the Studio's own `Artwork` (the same nodes as the editor and
 *   the 2D preview) into an off-screen canvas, then laid over the mug colour as that panel's
 *   texture. Nothing is baked into the model and the design is only read.
 * - Part colours come from `mugMaterials` (product, catalogue options, Studio part colours).
 * - Drawn on demand (no render loop while nothing moves); orbit, zoom limits, no panning. The
 *   frame, light, camera and artwork drawing are shared with the other 3D products (scene-kit).
 */

const MM = 0.001;
const HEIGHT = MUG_MANIFEST.nominalDimensionsMm.bodyHeight! * MM;
const WIDTH = MUG_MANIFEST.nominalDimensionsMm.overallWidthWithHandle! * MM;
const RADIUS = (MUG_MANIFEST.nominalDimensionsMm.bodyOuterDiameter! * MM) / 2;
const TARGET = new Vector3(0, HEIGHT * 0.48, 0);
const FOV = 30;
const FRAME: SceneFrame = {
  target: TARGET,
  height: HEIGHT,
  width: WIDTH,
  radius: RADIUS,
  fov: FOV,
  /** Seen a little from above, like a product photo. */
  polar: (78 * Math.PI) / 180,
  heightShare: 0.82,
  widthShare: 0.82,
};
/** Artwork texture width: sharp on a 2× phone screen, light on memory (≈ 2048 × 796). */
const TEXTURE_WIDTH = 2048;

export default function Mug3DPreview({ surfaces, sideId, materials, ready, reducedMotion, onLoaded, onError }: Mug3DPreviewProps) {
  const bindings = useMemo(() => bindArtworkSides(surfaces), [surfaces]);
  const { art, onArt, drawn } = useArtworkCanvases();
  const rig = useRef<RigApi | null>(null);
  const side = panelFor(sideId);
  const [loaded, setLoaded] = useState(false);
  const modelLoaded = useCallback(() => {
    setLoaded(true);
    onLoaded?.();
  }, [onLoaded]);

  return (
    <Preview3DShell
      testId="mug-3d"
      data={{
        'data-status': loaded ? 'ready' : 'loading',
        'data-side': side.sideId,
        'data-artwork': drawn,
        'data-body': materials.body,
        'data-handle': materials.handle,
        'data-interior': materials.interior,
        'data-finish': materials.finish,
        'data-motion': reducedMotion ? 'reduced' : 'full',
        'data-model': `${MUG_MANIFEST.modelId}@${MUG_MANIFEST.modelVersion}`,
      }}
      ariaLabel={`${side.label} artwork on a 3D reference mug. Arrow keys turn the mug, plus and minus zoom, Home resets the view.`}
      artwork={ready ? bindings.map(({ side: s, surface }) => (surface ? <ArtworkTexture key={s.sideId} id={s.sideId} surface={surface} textureWidth={TEXTURE_WIDTH} onCanvas={onArt} /> : null)) : null}
      rig={rig}
      fov={FOV}
      initialPosition={[0, TARGET.y, 0.4]}
      onError={onError}
    >
      <StudioLighting />
      <MugModel materials={materials} art={art} onLoaded={modelLoaded} />
      <ContactShadow diameter={(MUG_MANIFEST.nominalDimensionsMm.bodyOuterDiameter ?? 82) * MM * 1.45} />
      <CameraRig rigRef={rig} frame={FRAME} sideTheta={azimuthFor(side)} reducedMotion={reducedMotion} />
    </Preview3DShell>
  );
}

// ------------------------------------------------------------------ Model

const panelMaterials = new Set(MUG_MANIFEST.artworkSides.map((s) => s.material));

function MugModel({ materials, art, onLoaded }: { materials: MugMaterials; art: Record<string, HTMLCanvasElement | null>; onLoaded?: (() => void) | undefined }) {
  const gltf = useLoader(GLTFLoader, mugGlbUrl);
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
          material = new MeshPhysicalMaterial({ name, metalness: 0, ior: 1.5, clearcoatRoughness: 0.05 });
          byName.set(name, material);
        }
        return material;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    return { root, byName };
  }, [gltf]);

  // Per-side panel canvases and textures: the mug colour with the artwork over it.
  const panels = useMemo(() => {
    const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return new Map(
      MUG_MANIFEST.artworkSides.map((side) => {
        const canvas = document.createElement('canvas');
        canvas.width = TEXTURE_WIDTH;
        canvas.height = Math.round(TEXTURE_WIDTH / side.aspect);
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        texture.flipY = false; // glTF UVs: v = 0 at the top of the image
        texture.anisotropy = anisotropy;
        return [side.sideId, { side, canvas, texture }] as const;
      }),
    );
  }, [gl]);

  useEffect(() => {
    const { roughness, clearcoat } = finishSettings(materials.finish);
    for (const region of MUG_MANIFEST.materialRegions) {
      const material = model.byName.get(region.material);
      if (!material) continue;
      const base = region.role === 'base';
      material.roughness = base ? Math.max(region.roughness, roughness) : roughness;
      material.clearcoat = base ? 0 : clearcoat;
      if (panelMaterials.has(region.material)) {
        material.color.set('#ffffff');
        const panel = [...panels.values()].find((p) => p.side.material === region.material);
        material.map = panel?.texture ?? null;
      } else {
        material.color.set(materialColour(region.role, materials));
      }
      material.needsUpdate = true;
    }
    invalidate();
  }, [materials, model, panels, invalidate]);

  useEffect(() => {
    for (const { side, canvas, texture } of panels.values()) {
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = materials.body;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const image = art[side.sideId];
      // The artwork keeps its proportions: the panel has the canvas's aspect (manifest).
      if (image) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      texture.needsUpdate = true;
    }
    invalidate();
  }, [art, materials.body, panels, invalidate]);

  useEffect(() => {
    onLoaded?.();
  }, [onLoaded]);

  useEffect(
    () => () => {
      for (const { texture } of panels.values()) texture.dispose();
      for (const material of model.byName.values()) material.dispose();
    },
    [panels, model],
  );

  return <primitive object={model.root} />;
}
