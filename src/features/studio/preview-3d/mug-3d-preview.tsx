import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import type Konva from 'konva';
import { Minus, Plus, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Layer, Stage } from 'react-konva';
import {
  CanvasTexture,
  type Material,
  MeshPhysicalMaterial,
  type Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  type Object3D,
  PMREMGenerator,
  type PerspectiveCamera,
  SRGBColorSpace,
  Spherical,
  Vector3,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import mugGlbUrl from '../../../../assets/3d/mugs/standard-11oz/standard-11oz-mug.glb?url';
import { IconButton } from '@/design-system';
import { Artwork } from '../canvas/artwork';
import { printBoxes } from '../geometry/boxes';
import type { SurfaceDesign } from '../schema/types';
import { azimuthFor, bindArtworkSides, finishSettings, materialColour, MUG_MANIFEST, panelFor, type MugMaterials } from './mug-model';
import type { Mug3DPreviewProps } from './renderer-3d';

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
 * - Drawn on demand (no render loop while nothing moves); orbit, zoom limits, no panning.
 */

const MM = 0.001;
const HEIGHT = MUG_MANIFEST.nominalDimensionsMm.bodyHeight! * MM;
const WIDTH = MUG_MANIFEST.nominalDimensionsMm.overallWidthWithHandle! * MM;
const RADIUS = (MUG_MANIFEST.nominalDimensionsMm.bodyOuterDiameter! * MM) / 2;
const TARGET = new Vector3(0, HEIGHT * 0.48, 0);
const FOV = 30;
/** Seen a little from above, like a product photo. */
const POLAR = (78 * Math.PI) / 180;
const ROTATE_STEP = Math.PI / 6;
const ZOOM_STEP = 1.2;
/** Zoom range, as multiples of the distance that fits the whole mug. */
const ZOOM_IN_LIMIT = 0.55;
const ZOOM_OUT_LIMIT = 1.7;
/** Artwork texture width: sharp on a 2× phone screen, light on memory (≈ 2048 × 796). */
const TEXTURE_WIDTH = 2048;
const STAGE_EDGE = 400;

export default function Mug3DPreview({ surfaces, sideId, materials, ready, reducedMotion, onLoaded, onError }: Mug3DPreviewProps) {
  const bindings = useMemo(() => bindArtworkSides(surfaces), [surfaces]);
  const [art, setArt] = useState<Record<string, HTMLCanvasElement | null>>({});
  const onArt = useCallback((id: string, canvas: HTMLCanvasElement | null) => setArt((current) => (current[id] === canvas ? current : { ...current, [id]: canvas })), []);
  const rig = useRef<RigApi | null>(null);
  const side = panelFor(sideId);
  const [loaded, setLoaded] = useState(false);
  const modelLoaded = useCallback(() => {
    setLoaded(true);
    onLoaded?.();
  }, [onLoaded]);
  const drawn = Object.keys(art)
    .filter((id) => art[id])
    .sort()
    .join(' ');

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const api = rig.current;
    if (!api) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => api.rotate(-ROTATE_STEP),
      ArrowRight: () => api.rotate(ROTATE_STEP),
      '+': () => api.zoom(1 / ZOOM_STEP),
      '=': () => api.zoom(1 / ZOOM_STEP),
      '-': () => api.zoom(ZOOM_STEP),
      Home: () => api.reset(),
    };
    const action = !event.ctrlKey && !event.metaKey && !event.altKey ? actions[event.key] : undefined;
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  };

  return (
    <div
      className="absolute inset-0 flex flex-col"
      data-testid="mug-3d-preview"
      data-status={loaded ? 'ready' : 'loading'}
      data-side={side.sideId}
      data-artwork={drawn}
      data-body={materials.body}
      data-handle={materials.handle}
      data-interior={materials.interior}
      data-finish={materials.finish}
      data-motion={reducedMotion ? 'reduced' : 'full'}
      data-model={`${MUG_MANIFEST.modelId}@${MUG_MANIFEST.modelVersion}`}
    >
      {ready && (
        <div aria-hidden="true" className="pointer-events-none fixed top-0 -left-[10000px] opacity-0">
          {bindings.map(({ side: s, surface }) => (surface ? <ArtworkTexture key={s.sideId} id={s.sideId} surface={surface} onCanvas={onArt} /> : null))}
        </div>
      )}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the 3D view (role application): arrow keys turn the mug, + and − zoom, Home resets; every action also has a button */}
      <div
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable so the keys above work; never traps focus (Tab moves on)
        tabIndex={0}
        role="application"
        aria-roledescription="3D preview"
        aria-label={`${side.label} artwork on a 3D reference mug. Arrow keys turn the mug, plus and minus zoom, Home resets the view.`}
        onKeyDown={onKey}
        className="relative min-h-0 flex-1 touch-none outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent"
        data-testid="mug-3d-canvas"
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 2]}
          camera={{ fov: FOV, near: 0.01, far: 5, position: [0, TARGET.y, 0.4] }}
          gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
          onCreated={({ gl }) => {
            gl.toneMapping = NeutralToneMapping;
            gl.domElement.addEventListener('webglcontextlost', (event) => {
              event.preventDefault();
              onError(new Error('WebGL context lost'));
            });
          }}
        >
          <StudioLighting />
          <MugModel materials={materials} art={art} onLoaded={modelLoaded} />
          <ContactShadow />
          <CameraRig rigRef={rig} sideId={sideId} reducedMotion={reducedMotion} />
        </Canvas>
      </div>
      <fieldset className="m-0 flex shrink-0 flex-wrap items-center justify-center gap-1 border-0 px-2 py-1" data-testid="mug-3d-controls">
        <legend className="sr-only">3D view</legend>
        <IconButton label="Turn left" icon={<RotateCcw />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.rotate(-ROTATE_STEP)} />
        <IconButton label="Turn right" icon={<RotateCw />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.rotate(ROTATE_STEP)} />
        <IconButton label="Zoom out" icon={<Minus />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.zoom(ZOOM_STEP)} />
        <IconButton label="Zoom in" icon={<Plus />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.zoom(1 / ZOOM_STEP)} />
        <IconButton label="Reset 3D view" icon={<Undo2 />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.reset()} />
      </fieldset>
    </div>
  );
}

// ------------------------------------------------------------------ Artwork → canvas

/**
 * One side's artwork, drawn by the Studio's `Artwork` on a small off-screen stage and read back at
 * texture size whenever Konva redraws it (images and fonts arriving included).
 */
const ArtworkTexture = memo(function ArtworkTexture({ id, surface, onCanvas }: { id: string; surface: SurfaceDesign; onCanvas(id: string, canvas: HTMLCanvasElement | null): void }) {
  const stageRef = useRef<Konva.Stage | null>(null);
  const { trim } = printBoxes(surface.print);
  const v = Math.min(1, STAGE_EDGE / Math.max(trim.width, trim.height));

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let frame = 0;
    // Reading the stage back draws it again: those draws are ours, not new artwork.
    let reading = false;
    const read = () => {
      if (reading) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        reading = true;
        try {
          onCanvas(id, stage.toCanvas({ pixelRatio: TEXTURE_WIDTH / stage.width() }));
        } catch {
          onCanvas(id, null); // an image that can't be read back: the panel shows the mug colour
        } finally {
          reading = false;
        }
      });
    };
    const layers = stage.getLayers();
    for (const layer of layers) layer.on('draw.texture', read);
    read();
    return () => {
      cancelAnimationFrame(frame);
      for (const layer of layers) layer.off('draw.texture');
    };
  }, [id, surface, onCanvas]);

  return (
    <Stage ref={stageRef} width={trim.width * v} height={trim.height * v} scaleX={v} scaleY={v} x={-trim.x * v} y={-trim.y * v} listening={false}>
      <Layer listening={false}>
        <Artwork surface={surface} clip="trim" blank="none" />
      </Layer>
    </Stage>
  );
});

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

/** A neutral studio: soft image-based light from a generated room (no files, no network). */
function StudioLighting() {
  const gl = useThree((s) => s.gl);
  const environment = useMemo(() => {
    const pmrem = new PMREMGenerator(gl);
    const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return texture;
  }, [gl]);
  useEffect(() => () => environment.dispose(), [environment]);
  return (
    <>
      <primitive object={environment} attach="environment" />
      <directionalLight position={[0.3, 0.5, 0.4]} intensity={0.6} />
    </>
  );
}

// ------------------------------------------------------------------ Camera

interface RigApi {
  rotate(radians: number): void;
  zoom(factor: number): void;
  reset(): void;
}

/**
 * Orbit controls plus the moves the buttons and keys ask for: turn to a side, turn by a step, zoom
 * within limits, reset. Moves ease over a few frames, or jump when the visitor prefers less motion.
 */
function CameraRig({ rigRef, sideId, reducedMotion }: { rigRef: { current: RigApi | null }; sideId: string; reducedMotion: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const controls = useRef<OrbitControls | null>(null);
  const goal = useRef<{ theta: number; radius: number } | null>(null);
  const frame = useRef(0);

  // The distance that fits the mug (with its handle) in the view, whatever the screen's shape.
  const fit = useMemo(() => {
    const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 1;
    const half = Math.tan(((FOV / 2) * Math.PI) / 180);
    // Measured to the mug's near face (one body radius in front of the axis), with a margin.
    return Math.max((HEIGHT * 0.82) / half, (WIDTH * 0.82) / (half * aspect)) + RADIUS;
  }, [size.width, size.height]);

  const current = useCallback(() => new Spherical().setFromVector3(camera.position.clone().sub(TARGET)), [camera]);

  const place = useCallback(
    (theta: number, radius: number) => {
      const s = current();
      camera.position.copy(new Vector3().setFromSpherical(new Spherical(radius, s.phi || POLAR, theta)).add(TARGET));
      camera.lookAt(TARGET);
      controls.current?.update();
      invalidate();
    },
    [camera, current, invalidate],
  );

  const moveTo = useCallback(
    (theta: number, radius: number) => {
      cancelAnimationFrame(frame.current);
      const clamped = Math.min(fit * ZOOM_OUT_LIMIT, Math.max(fit * ZOOM_IN_LIMIT, radius));
      if (reducedMotion) {
        goal.current = null;
        place(theta, clamped);
        return;
      }
      goal.current = { theta, radius: clamped };
      const step = () => {
        const target = goal.current;
        if (!target) return;
        const s = current();
        let delta = target.theta - s.theta;
        delta = Math.atan2(Math.sin(delta), Math.cos(delta)); // shortest way round
        const dr = target.radius - s.radius;
        if (Math.abs(delta) < 0.002 && Math.abs(dr) < 0.0005) {
          place(target.theta, target.radius);
          goal.current = null;
          return;
        }
        place(s.theta + delta * 0.2, s.radius + dr * 0.2);
        frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [fit, reducedMotion, place, current],
  );

  // First view and every side switch: face the side's panel, the whole mug in view.
  const sideTheta = azimuthFor(panelFor(sideId));
  const firstFit = useRef(true);
  useEffect(() => {
    if (firstFit.current) {
      firstFit.current = false;
      const s = new Spherical(fit, POLAR, sideTheta);
      camera.position.copy(new Vector3().setFromSpherical(s).add(TARGET));
      camera.lookAt(TARGET);
      controls.current?.update();
      invalidate();
      return;
    }
    moveTo(sideTheta, current().radius);
    // Only a side switch moves the view; zoom and screen changes keep it.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [sideTheta]);

  useEffect(() => {
    rigRef.current = {
      rotate: (radians) => {
        const s = goal.current ?? current();
        moveTo(s.theta + radians, s.radius);
      },
      zoom: (factor) => {
        const s = goal.current ?? current();
        moveTo(s.theta, s.radius * factor);
      },
      reset: () => moveTo(sideTheta, fit),
    };
    return () => {
      rigRef.current = null;
    };
  }, [rigRef, moveTo, current, fit, sideTheta]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // three.js orbit controls: drag (one finger on touch) turns, wheel or pinch zooms within limits,
  // no panning. Rebuilt when the fit or the motion setting changes; the camera keeps its place.
  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.target.copy(TARGET);
    orbit.enablePan = false;
    orbit.enableDamping = !reducedMotion;
    orbit.dampingFactor = 0.12;
    orbit.rotateSpeed = 0.7;
    orbit.zoomSpeed = 0.8;
    orbit.minDistance = fit * ZOOM_IN_LIMIT;
    orbit.maxDistance = fit * ZOOM_OUT_LIMIT;
    orbit.minPolarAngle = (25 * Math.PI) / 180;
    orbit.maxPolarAngle = (100 * Math.PI) / 180;
    const onChange = () => invalidate();
    // The visitor took over: stop any eased move.
    const onStart = () => {
      goal.current = null;
      cancelAnimationFrame(frame.current);
    };
    orbit.addEventListener('change', onChange);
    orbit.addEventListener('start', onStart);
    orbit.update();
    controls.current = orbit;
    invalidate();
    return () => {
      orbit.removeEventListener('change', onChange);
      orbit.removeEventListener('start', onStart);
      orbit.dispose();
      controls.current = null;
    };
  }, [camera, gl, fit, reducedMotion, invalidate]);

  // Damping eases on after a drag: keep drawing while the controls still move.
  useFrame(() => {
    if (controls.current?.enableDamping) controls.current.update();
  });

  return null;
}

/** A soft round shadow under the mug: one small generated texture, no extra render pass. */
function ContactShadow() {
  const { texture, material } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(0.42, 'rgba(0,0,0,0.38)');
      g.addColorStop(0.62, 'rgba(0,0,0,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    const shadow = new CanvasTexture(canvas);
    return { texture: shadow, material: new MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, toneMapped: false }) };
  }, []);
  useEffect(
    () => () => {
      texture.dispose();
      material.dispose();
    },
    [texture, material],
  );
  const diameter = (MUG_MANIFEST.nominalDimensionsMm.bodyOuterDiameter ?? 82) * MM * 1.45;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0003, 0]} material={material} renderOrder={-1}>
      <planeGeometry args={[diameter, diameter]} />
    </mesh>
  );
}
