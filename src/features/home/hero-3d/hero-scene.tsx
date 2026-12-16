import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  CatmullRomCurve3,
  DoubleSide,
  type Group,
  type Material,
  type Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  type Object3D,
  PCFSoftShadowMap,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { StudioLighting } from '@/features/studio/preview-3d/scene-light';
import mugGlbUrl from '../../../../assets/3d/mugs/standard-11oz/standard-11oz-mug.glb?url';
import * as art from './art';

/**
 * The homepage hero's 3D composition: a paper bag, a flyer, a tri-fold brochure, a tuck box, the
 * Studio's own 11 oz mug model, business cards and a label roll, floating gently in the Studio's
 * neutral light. Sizes are the products' real ones (millimetres); the artwork is drawn by art.ts.
 * Lazy: loaded only on wide screens, with WebGL, without "reduce motion" and after the page is idle
 * (hero.tsx), over a still picture of this same scene, so nothing waits for it.
 */

const MM = 0.001;
const mm = (...values: number[]) => values.map((v) => v * MM) as [number, number, number];

export interface HeroSceneProps {
  /** Whether the hero is on screen: off screen nothing is drawn. */
  active: boolean;
  /** Called once the first complete frame is on screen. */
  onReady(): void;
  /** Rest pose, no motion (used to capture the still picture). */
  still: boolean;
}

/** Pointer position over the window, -1…1 on each axis. */
function usePointer(enabled: boolean) {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!enabled) return;
    const move = (event: PointerEvent) => {
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [enabled]);
  return pointer;
}

type Disposable = { dispose(): void };

/** Makes GPU resources once per mount and frees them on unmount. */
function useOwned<T extends Disposable | Disposable[]>(make: () => T): T {
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- made once per mount; inputs never change
  const owned = useMemo(make, []);
  useEffect(() => () => [owned].flat().forEach((item) => item.dispose()), [owned]);
  return owned;
}

function useAnisotropy() {
  const gl = useThree((s) => s.gl);
  return Math.min(8, gl.capabilities.getMaxAnisotropy());
}

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number, { repeatX = 1, offsetX = 0, flipY = true } = {}) {
  const t = new CanvasTexture(canvas);
  t.flipY = flipY;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.repeat.set(repeatX, 1);
  t.offset.set(offsetX, 0);
  return t;
}

/** One texture per artwork, drawn once. */
function useArt(...draws: (() => HTMLCanvasElement)[]) {
  const anisotropy = useAnisotropy();
  return useOwned(() => draws.map((draw) => canvasTexture(draw(), anisotropy)));
}

const paper = (map: CanvasTexture | null, { rough = 0.55, coat = 0 } = {}) => new MeshPhysicalMaterial({ map, color: map ? '#ffffff' : '#f5f3ee', roughness: rough, clearcoat: coat, clearcoatRoughness: 0.25 });

/** A gentle bob and sway; each product has its own phase. */
function Float({ children, phase, amount = 1, still, position, rotation = [0, 0, 0] }: { children: ReactNode; phase: number; amount?: number; still: boolean; position: [number, number, number]; rotation?: [number, number, number] }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const group = ref.current;
    if (!group || still) return;
    const t = clock.elapsedTime * 0.55 + phase;
    group.position.y = position[1] + Math.sin(t) * 0.004 * amount;
    group.rotation.x = rotation[0] + Math.sin(t * 0.8) * 0.025 * amount;
    group.rotation.z = rotation[2] + Math.cos(t * 0.7) * 0.02 * amount;
  });
  return (
    <group ref={ref} position={position} rotation={rotation}>
      {children}
    </group>
  );
}

/** Box faces in three.js order: +x, -x, +y, -y, +z (front), -z (back). */
const faces = (edge: Material, front: Material, back: Material) => [edge, edge, edge, edge, front, back];

function Card({ position, rotation }: { position: [number, number, number]; rotation: [number, number, number] }) {
  const [front, back] = useArt(art.cardFront, art.cardBack);
  const owned = useOwned(() => [paper(null, { rough: 0.8 }), paper(front!, { rough: 0.45, coat: 0.2 }), paper(back!)]);
  const materials = faces(owned[0]!, owned[1]!, owned[2]!);
  return (
    <mesh position={position} rotation={rotation} material={materials} castShadow>
      <boxGeometry args={mm(89, 51, 0.5)} />
    </mesh>
  );
}

function Flyer() {
  const [front] = useArt(art.flyer);
  const [edge, face] = useOwned(() => [paper(null), paper(front!, { rough: 0.3, coat: 0.5 })]);
  const materials = faces(edge!, face!, edge!);
  return (
    <mesh material={materials} castShadow>
      <boxGeometry args={mm(148, 210, 0.3)} />
    </mesh>
  );
}

/** Three 99 mm panels joined at their folds, opened into a zig-zag. */
function Brochure() {
  const anisotropy = useAnisotropy();
  // The outside artwork is one sheet; each panel shows its third of it.
  const textures = useOwned(() => {
    const outside = art.brochure();
    return [0, 1, 2].map((i) => canvasTexture(outside, anisotropy, { repeatX: 1 / 3, offsetX: i / 3 })).concat(canvasTexture(art.brochureInside(), anisotropy));
  });
  const [edge, inside, ...fronts] = useOwned(() => [paper(null), paper(textures[3]!), ...textures.slice(0, 3).map((map) => paper(map, { rough: 0.35, coat: 0.4 }))]);
  const angles = [0.55, 0, -0.55];
  const width = 99 * MM;
  // Lay the panels edge to edge, each turned about its left fold.
  let x = -width * 1.35;
  let z = 0;
  return (
    <group>
      {angles.map((angle, i) => {
        const cx = x + (Math.cos(angle) * width) / 2;
        const cz = z - (Math.sin(angle) * width) / 2;
        x += Math.cos(angle) * width;
        z -= Math.sin(angle) * width;
        return (
          <mesh key={i} position={[cx, 0, cz]} rotation={[0, angle, 0]} material={faces(edge!, fronts[i]!, inside!)} castShadow>
            <boxGeometry args={mm(99, 210, 0.3)} />
          </mesh>
        );
      })}
    </group>
  );
}

function TuckBox() {
  const maps = useArt(art.boxSide, art.boxTop, art.boxFront);
  const [side, top, front] = useOwned(() => maps.map((map) => new MeshPhysicalMaterial({ map, roughness: 0.6, clearcoat: 0.1 })));
  const materials = [side!, side!, top!, top!, front!, front!];
  return (
    <mesh material={materials} castShadow>
      <boxGeometry args={mm(70, 110, 50)} />
    </mesh>
  );
}

/** An open kraft bag: front, back, gussets and base, with rope handles. */
function PaperBag() {
  const maps = useArt(art.bagFront, art.bagSide);
  const [w, h, d] = [160, 200, 80];
  const [kraftFront, kraftSide, rope] = useOwned(() => [
    ...maps.map((map) => new MeshStandardMaterial({ map, roughness: 0.92, side: DoubleSide })),
    new MeshStandardMaterial({ color: art.INK, roughness: 0.7 }),
  ]);
  const handle = useMemo(() => new CatmullRomCurve3([new Vector3(-0.035, 0, 0), new Vector3(-0.03, 0.05, 0), new Vector3(0, 0.072, 0), new Vector3(0.03, 0.05, 0), new Vector3(0.035, 0, 0)]), []);
  return (
    <group>
      <mesh position={mm(0, h / 2, d / 2)} material={kraftFront} castShadow>
        <planeGeometry args={[w * MM, h * MM]} />
      </mesh>
      <mesh position={mm(0, h / 2, -d / 2)} rotation={[0, Math.PI, 0]} material={kraftSide} castShadow>
        <planeGeometry args={[w * MM, h * MM]} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={mm((s * w) / 2, h / 2, 0)} rotation={[0, (s * Math.PI) / 2, 0]} material={kraftSide} castShadow>
          <planeGeometry args={[d * MM, h * MM]} />
        </mesh>
      ))}
      <mesh position={mm(0, 0.5, 0)} rotation={[-Math.PI / 2, 0, 0]} material={kraftSide}>
        <planeGeometry args={[w * MM, d * MM]} />
      </mesh>
      {[d / 2 - 1, -d / 2 + 1].map((z) => (
        <mesh key={z} position={mm(0, h - 2, z)} material={rope} castShadow>
          <tubeGeometry args={[handle, 32, 0.0022, 8, false]} />
        </mesh>
      ))}
    </group>
  );
}

const MUG_PRINT = 'mug_print_front';

function Mug() {
  const gltf = useLoader(GLTFLoader, mugGlbUrl);
  const anisotropy = useAnisotropy();
  // glTF UVs have v = 0 at the top, so the wrap is not flipped.
  const wrap = useOwned(() => canvasTexture(art.mugWrap(), anisotropy, { flipY: false }));
  const [glaze, print] = useOwned(() => {
    return [
      new MeshPhysicalMaterial({ color: '#f6f5f1', roughness: 0.14, clearcoat: 0.4, clearcoatRoughness: 0.06 }),
      new MeshPhysicalMaterial({ map: wrap, roughness: 0.14, clearcoat: 0.4, clearcoatRoughness: 0.06 }),
    ];
  });
  const root = useMemo(() => {
    const scene = gltf.scene.clone(true);
    scene.traverse((object: Object3D) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const swap = (m: Material) => (m.name === MUG_PRINT ? print! : glaze!);
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    return scene;
  }, [gltf, glaze, print]);
  return <primitive object={root} />;
}

function LabelRoll() {
  const [strip] = useArt(art.labelStrip);
  const [labels, liner, core] = useOwned(() => [
    new MeshPhysicalMaterial({ map: strip!, roughness: 0.3, clearcoat: 0.5 }),
    new MeshStandardMaterial({ color: '#fbfaf7', roughness: 0.5, side: DoubleSide }),
    new MeshStandardMaterial({ color: art.KRAFT, roughness: 0.9, side: DoubleSide }),
  ]);
  return (
    <group>
      <mesh material={labels} castShadow>
        <cylinderGeometry args={[30 * MM, 30 * MM, 52 * MM, 64, 1, true]} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={mm(0, (s * 52) / 2, 0)} rotation={[(-s * Math.PI) / 2, 0, 0]} material={liner}>
          <ringGeometry args={[12 * MM, 30 * MM, 64]} />
        </mesh>
      ))}
      <mesh material={core}>
        <cylinderGeometry args={[12 * MM, 12 * MM, 52 * MM, 32, 1, true]} />
      </mesh>
    </group>
  );
}

/** The whole composition, turned slightly towards the pointer and lifted a little as the page scrolls. */
function Composition({ still, active }: { still: boolean; active: boolean }) {
  const root = useRef<Group>(null);
  const pointer = usePointer(!still && active);
  const scroll = useRef(0);
  useEffect(() => {
    if (still) return;
    const update = () => (scroll.current = Math.min(1, window.scrollY / Math.max(1, window.innerHeight)));
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [still]);
  useFrame((_, delta) => {
    const group = root.current;
    if (!group || still) return;
    const k = 1 - Math.exp(-delta * 3);
    group.rotation.y += (pointer.current.x * 0.14 - group.rotation.y) * k;
    group.rotation.x += (pointer.current.y * 0.05 + scroll.current * 0.12 - group.rotation.x) * k;
    group.position.y += (scroll.current * 0.03 - group.position.y) * k;
  });
  return (
    <group ref={root}>
      <Float phase={0} still={still} position={mm(-158, -78, -70)} rotation={[0, 0.4, 0]} amount={0.6}>
        <PaperBag />
      </Float>
      <Float phase={1.3} still={still} position={mm(8, 62, -215)} rotation={[-0.05, -0.12, 0.07]}>
        <Flyer />
      </Float>
      <Float phase={2.1} still={still} position={mm(205, -42, -95)} rotation={[0, -0.62, 0]} amount={0.8}>
        <Brochure />
      </Float>
      <Float phase={0.7} still={still} position={mm(-38, -112, 55)} rotation={[0.02, -0.5, -0.03]} amount={0.9}>
        <TuckBox />
      </Float>
      <Float phase={2.8} still={still} position={mm(108, -150, 75)} rotation={[0, -0.12, 0]} amount={0.7}>
        <Mug />
      </Float>
      <Float phase={1.9} still={still} position={mm(-175, -168, 125)} rotation={[0, 0, 0]} amount={1.2}>
        <Card position={mm(0, 0, 0)} rotation={[-0.45, 0.35, 0.12]} />
        <Card position={mm(18, 22, -8)} rotation={[-0.3, 0.2, -0.16]} />
      </Float>
      <Float phase={3.4} still={still} position={mm(28, -196, 175)} rotation={[0.14, 0, 0.16]} amount={1}>
        <LabelRoll />
      </Float>
    </group>
  );
}

function Lights() {
  return (
    <>
      <StudioLighting />
      <directionalLight
        position={[0.18, 1, 0.38]}
        intensity={1.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-0.7}
        shadow-camera-right={0.7}
        shadow-camera-top={0.7}
        shadow-camera-bottom={-0.7}
        shadow-camera-near={0.1}
        shadow-camera-far={2.5}
        shadow-radius={6}
        shadow-bias={-0.0004}
      />
      {/* A floor that only shows the shadows. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.245, 0]} receiveShadow>
        <planeGeometry args={[2, 2]} />
        <shadowMaterial opacity={0.13} />
      </mesh>
    </>
  );
}

/** Calls onReady after two drawn frames (the first compiles the materials). */
function ReadySignal({ onReady }: { onReady(): void }) {
  const frames = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    frames.current += 1;
    if (frames.current >= 2) {
      done.current = true;
      onReady();
    }
  });
  return null;
}

const HERO_CAMERA = { position: [0, 0.17, 1.26] as [number, number, number], fov: 26, target: [0, -0.07, 0] as [number, number, number] };

function Aim() {
  const camera = useThree((s) => s.camera);
  useEffect(() => camera.lookAt(...HERO_CAMERA.target), [camera]);
  return null;
}

export default function HeroScene({ active, onReady, still }: HeroSceneProps) {
  return (
    <Canvas
      className="!absolute inset-0"
      aria-hidden="true"
      frameloop={active ? 'always' : 'never'}
      dpr={still ? 2 : [1, 1.75]}
      shadows={{ type: PCFSoftShadowMap }}
      camera={{ position: HERO_CAMERA.position, fov: HERO_CAMERA.fov, near: 0.05, far: 5 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', toneMapping: NeutralToneMapping, toneMappingExposure: 1.05, preserveDrawingBuffer: still }}
      onCreated={({ gl }) => gl.setClearColor('#f7f4ee', 1)}
    >
      <Aim />
      <Lights />
      <Composition still={still} active={active} />
      <ReadySignal onReady={onReady} />
    </Canvas>
  );
}
