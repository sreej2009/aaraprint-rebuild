import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type Konva from 'konva';
import { Minus, Plus, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Layer, Stage } from 'react-konva';
import { CanvasTexture, MeshBasicMaterial, NeutralToneMapping, PMREMGenerator, type PerspectiveCamera, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { IconButton } from '@/design-system';
import { Artwork } from '../canvas/artwork';
import type { ArtworkFinish } from '../finishes/finish-render';
import { printBoxes } from '../geometry/boxes';
import type { SurfaceDesign } from '../schema/types';

/**
 * What the 3D product previews share (Phase 4 M7, generalised for Drinkware V1): the frame around
 * the WebGL view (keys, buttons, accessible name), the Studio's own artwork drawn into canvases,
 * the neutral studio light, the soft contact shadow and the orbit camera with its eased moves.
 * Each product's preview (mug-3d-preview.tsx, bottle-3d-preview.tsx) adds only its model, its
 * materials, its print mapping and its framing. Part of the lazy 3D chunks, never the page bundle.
 */

const ROTATE_STEP = Math.PI / 6;
const ZOOM_STEP = 1.2;
/** Zoom range, as multiples of the distance that fits the whole product. */
const ZOOM_IN_LIMIT = 0.55;
const ZOOM_OUT_LIMIT = 1.7;
const STAGE_EDGE = 400;

// ------------------------------------------------------------------ Frame

export interface RigApi {
  rotate(radians: number): void;
  zoom(factor: number): void;
  reset(): void;
  /** Turn to an orbit angle (radians around +Y, 0 = looking from +Z), keeping the zoom. */
  turnTo(theta: number): void;
}

/** A named camera view besides the side the customer is looking at (e.g. "3/4 view"). */
export interface ExtraView {
  label: string;
  icon: ReactNode;
  select(api: RigApi): void;
}

export interface Preview3DShellProps {
  /** Test id prefix: `${testId}-preview`, `-canvas`, `-controls`. */
  testId: string;
  /** `data-*` attributes saying what is drawn (status, side, colours…). */
  data: Record<`data-${string}`, string>;
  ariaLabel: string;
  /** The off-screen artwork stages (drawn once fonts and images are ready), or null. */
  artwork: ReactNode;
  rig: { current: RigApi | null };
  fov: number;
  /** The camera's far plane (m); the default suits a mug or a bottle. */
  far?: number;
  initialPosition: [number, number, number];
  views?: readonly ExtraView[];
  onError(error: unknown): void;
  /** The scene: model, light, shadow and camera rig. */
  children: ReactNode;
}

export function Preview3DShell({ testId, data, ariaLabel, artwork, rig, fov, far = 5, initialPosition, views = [], onError, children }: Preview3DShellProps) {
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
    <div className="absolute inset-0 flex flex-col" data-testid={`${testId}-preview`} {...data}>
      {artwork && (
        <div aria-hidden="true" className="pointer-events-none fixed top-0 -left-[10000px] opacity-0">
          {artwork}
        </div>
      )}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the 3D view (role application): arrow keys turn the product, + and − zoom, Home resets; every action also has a button */}
      <div
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable so the keys above work; never traps focus (Tab moves on)
        tabIndex={0}
        role="application"
        aria-roledescription="3D preview"
        aria-label={ariaLabel}
        onKeyDown={onKey}
        className="relative min-h-0 flex-1 touch-none outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent"
        data-testid={`${testId}-canvas`}
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 2]}
          camera={{ fov, near: 0.01, far, position: initialPosition }}
          gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
          onCreated={({ gl }) => {
            gl.toneMapping = NeutralToneMapping;
            gl.domElement.addEventListener('webglcontextlost', (event) => {
              event.preventDefault();
              onError(new Error('WebGL context lost'));
            });
          }}
        >
          {children}
        </Canvas>
      </div>
      <fieldset className="m-0 flex shrink-0 flex-wrap items-center justify-center gap-1 border-0 px-2 py-1" data-testid={`${testId}-controls`}>
        <legend className="sr-only">3D view</legend>
        <IconButton label="Turn left" icon={<RotateCcw />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.rotate(-ROTATE_STEP)} />
        <IconButton label="Turn right" icon={<RotateCw />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.rotate(ROTATE_STEP)} />
        <IconButton label="Zoom out" icon={<Minus />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.zoom(ZOOM_STEP)} />
        <IconButton label="Zoom in" icon={<Plus />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.zoom(1 / ZOOM_STEP)} />
        {views.map((view) => (
          <IconButton key={view.label} label={view.label} icon={view.icon} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current && view.select(rig.current)} />
        ))}
        <IconButton label="Reset 3D view" icon={<Undo2 />} size="sm" className="pointer-coarse:size-11" onClick={() => rig.current?.reset()} />
      </fieldset>
    </div>
  );
}

// ------------------------------------------------------------------ Artwork → canvas

/**
 * One side's artwork, drawn by the Studio's `Artwork` on a small off-screen stage and read back at
 * `textureWidth` whenever Konva redraws it (images and fonts arriving included).
 *
 * `finish` (BC-4, business cards only): draw one of BC-3's finish views instead — the ink view
 * (ink left out under foil) or the plate view (the finish mask). Without it, exactly as before.
 */
export const ArtworkTexture = memo(function ArtworkTexture({
  id,
  surface,
  textureWidth,
  onCanvas,
  finish,
}: {
  id: string;
  surface: SurfaceDesign;
  textureWidth: number;
  onCanvas(id: string, canvas: HTMLCanvasElement | null): void;
  finish?: ArtworkFinish | undefined;
}) {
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
          onCanvas(id, stage.toCanvas({ pixelRatio: textureWidth / stage.width() }));
        } catch {
          onCanvas(id, null); // an image that can't be read back: the panel shows the product colour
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
  }, [id, surface, textureWidth, onCanvas, finish]);

  return (
    <Stage ref={stageRef} width={trim.width * v} height={trim.height * v} scaleX={v} scaleY={v} x={-trim.x * v} y={-trim.y * v} listening={false}>
      <Layer listening={false}>
        <Artwork surface={surface} clip="trim" blank="none" {...(finish ? { finish } : {})} />
      </Layer>
    </Stage>
  );
});

// ------------------------------------------------------------------ Light and shadow

/** A neutral studio: soft image-based light from a generated room (no files, no network). */
export function StudioLighting() {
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

/** A soft round shadow under the product: one small generated texture, no extra render pass. */
export function ContactShadow({ diameter }: { diameter: number }) {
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
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0003, 0]} material={material} renderOrder={-1}>
      <planeGeometry args={[diameter, diameter]} />
    </mesh>
  );
}

// ------------------------------------------------------------------ Camera

/** How a product sits in the view (metres): what the camera orbits and what must fit. */
export interface SceneFrame {
  target: Vector3;
  height: number;
  width: number;
  /** Distance from the axis to the near face (the fit is measured from there). */
  radius: number;
  fov: number;
  /** Seen a little from above, like a product photo (radians from +Y). */
  polar: number;
  /** Share of the height and width that must fit in half the view (margins included). */
  heightShare: number;
  widthShare: number;
}

/**
 * A different framing asked for (the card's Edge view): when `key` changes, the view eases to
 * `theta` (default: the side) at the new frame's fit. Decided here, where the new frame is known:
 * the 3D scene commits after the page around it, so the page can't ask for it afterwards.
 */
export interface RigRefit {
  key: string;
  theta?: number | undefined;
}

/**
 * Orbit controls plus the moves the buttons and keys ask for: turn to a side, turn by a step, zoom
 * within limits, reset. Moves ease over a few frames, or jump when the visitor prefers less motion.
 */
export function CameraRig({
  rigRef,
  frame: scene,
  sideTheta,
  reducedMotion,
  refit,
}: {
  rigRef: { current: RigApi | null };
  frame: SceneFrame;
  sideTheta: number;
  reducedMotion: boolean;
  refit?: RigRefit | undefined;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const controls = useRef<OrbitControls | null>(null);
  const goal = useRef<{ theta: number; radius: number } | null>(null);
  const frame = useRef(0);
  const { target, height, width, radius, fov, polar, heightShare, widthShare } = scene;

  // The distance that fits the product in the view, whatever the screen's shape.
  const fit = useMemo(() => {
    const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 1;
    const half = Math.tan(((fov / 2) * Math.PI) / 180);
    // Measured to the product's near face (one radius in front of the axis), with a margin.
    return Math.max((height * heightShare) / half, (width * widthShare) / (half * aspect)) + radius;
  }, [size.width, size.height, fov, height, width, radius, heightShare, widthShare]);

  const current = useCallback(() => new Spherical().setFromVector3(camera.position.clone().sub(target)), [camera, target]);

  const place = useCallback(
    (theta: number, distance: number) => {
      const s = current();
      camera.position.copy(new Vector3().setFromSpherical(new Spherical(distance, s.phi || polar, theta)).add(target));
      camera.lookAt(target);
      controls.current?.update();
      invalidate();
    },
    [camera, current, invalidate, polar, target],
  );

  const moveTo = useCallback(
    (theta: number, distance: number) => {
      cancelAnimationFrame(frame.current);
      const clamped = Math.min(fit * ZOOM_OUT_LIMIT, Math.max(fit * ZOOM_IN_LIMIT, distance));
      if (reducedMotion) {
        goal.current = null;
        place(theta, clamped);
        return;
      }
      goal.current = { theta, radius: clamped };
      const step = () => {
        const next = goal.current;
        if (!next) return;
        const s = current();
        let delta = next.theta - s.theta;
        delta = Math.atan2(Math.sin(delta), Math.cos(delta)); // shortest way round
        const dr = next.radius - s.radius;
        if (Math.abs(delta) < 0.002 && Math.abs(dr) < 0.0005) {
          place(next.theta, next.radius);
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

  // First view and every side switch: face the side, the whole product in view.
  const firstFit = useRef(true);
  const refitKey = refit?.key;
  const lastRefit = useRef(refitKey);
  useEffect(() => {
    if (firstFit.current) {
      firstFit.current = false;
      const s = new Spherical(fit, polar, sideTheta);
      camera.position.copy(new Vector3().setFromSpherical(s).add(target));
      camera.lookAt(target);
      controls.current?.update();
      invalidate();
      return;
    }
    if (refitKey !== lastRefit.current) {
      lastRefit.current = refitKey;
      moveTo(refit?.theta ?? sideTheta, fit);
      return;
    }
    moveTo(sideTheta, current().radius);
    // Only a side switch (or a refit) moves the view; zoom and screen changes keep it.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [sideTheta, refitKey]);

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
      turnTo: (theta) => {
        const s = goal.current ?? current();
        moveTo(theta, s.radius);
      },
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
    orbit.target.copy(target);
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
  }, [camera, gl, fit, reducedMotion, invalidate, target]);

  // Damping eases on after a drag: keep drawing while the controls still move.
  useFrame(() => {
    if (controls.current?.enableDamping) controls.current.update();
  });

  return null;
}
