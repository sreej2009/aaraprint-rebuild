import { useThree } from '@react-three/fiber';
import { Rotate3d } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  RepeatWrapping,
  RingGeometry,
  type Scene,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { trimShapeFromPrint } from '../canvas/drawing';
import { tracePath } from '../geometry/shapes';
import type { SurfaceDesign } from '../schema/types';
import { buildCardGeometry, type CardGeometryData } from './card-geometry';
import { cardShape, type CardShape } from './card-model';
import { CARD_TEXTURE_LONG_EDGE, cardTextureWidth } from './card-surface';
import { FLAT_MODEL, rollLayout, type FlatAppearance } from './flat-model';
import type { Flat3DPreviewProps } from './renderer-3d';
import { ArtworkTexture, CameraRig, Preview3DShell, StudioLighting, type ExtraView, type RigApi, type SceneFrame } from './scene-kit';
import { useArtworkCanvases } from './use-artwork-canvases';

/**
 * Flat products in 3D (Phase 1): a letterhead sheet, a sticker or a label on its backing liner, a
 * roll of labels. Each is generated from the design's own print area and cut shape (the shared
 * sizing function put them there), with the Studio's own artwork drawn on it, so the 3D always
 * matches the 2D: same size, same outline, same artwork. Materials are approximate
 * (flat-model.json). Shares the frame, light, camera rig and artwork drawing with the other 3D
 * products; the outlined slab is the business card's generator (card-geometry.ts).
 */

const MM = 0.001;
const FOV = 20;
const THREE_QUARTER = (35 * Math.PI) / 180;

const sideOf = (surfaces: readonly SurfaceDesign[], id: string) => surfaces.find((s) => s.id === id) ?? null;

export default function Flat3DPreview({ surfaces, sideId, materials, ready, reducedMotion, onLoaded, onError }: Flat3DPreviewProps) {
  const front = sideOf(surfaces, 'front') ?? surfaces[0] ?? null;
  const back = sideOf(surfaces, 'back');
  const { art, onArt, drawn } = useArtworkCanvases();
  const rig = useRef<RigApi | null>(null);
  const viewingBack = sideId === 'back';
  const sideTheta = viewingBack ? Math.PI : 0;
  const shape = useMemo(() => (front ? cardShape(front.print, { cornerRadiusMm: null }) : null), [front]);
  const [loaded, setLoaded] = useState(false);
  const modelLoaded = useCallback(() => {
    setLoaded(true);
    onLoaded?.();
  }, [onLoaded]);

  const frame = useMemo<SceneFrame | null>(() => {
    if (!shape) return null;
    const look = { fov: FOV, polar: (84 * Math.PI) / 180, heightShare: 0.82, widthShare: 0.82 };
    if (materials.presentation === 'roll') {
      const roll = rollLayout(shape.widthMm, shape.heightMm);
      const top = roll.outerRadiusMm;
      const bottom = -roll.stripMm;
      return { ...look, target: new Vector3(0, ((top + bottom) / 2) * MM, 0), height: (top - bottom) * MM, width: Math.max(roll.rollWidthMm, roll.outerRadiusMm * 2) * MM, radius: roll.outerRadiusMm * MM };
    }
    const margin = materials.presentation === 'sticker' ? FLAT_MODEL.liner.marginMm * 2 : 0;
    return { ...look, target: new Vector3(0, 0, 0), height: (shape.heightMm + margin) * MM, width: (shape.widthMm + margin) * MM, radius: 0.001 };
  }, [shape, materials.presentation]);

  const views = useMemo<ExtraView[]>(() => [{ label: '3/4 view', icon: <Rotate3d />, select: (api: RigApi) => api.turnTo(sideTheta + THREE_QUARTER) }], [sideTheta]);

  useEffect(() => {
    if (!front) onError(new Error('The design has no sides to draw'));
  }, [front, onError]);
  if (!front || !shape || !frame) return null;
  const label = viewingBack && back ? back.label : front.label;

  return (
    <Preview3DShell
      testId="flat-3d"
      data={{
        'data-status': loaded ? 'ready' : 'loading',
        'data-side': viewingBack ? 'back' : 'front',
        'data-artwork': drawn,
        'data-presentation': materials.presentation,
        'data-size': `${shape.widthMm}x${shape.heightMm}`,
        'data-shape': shape.outline?.kind === 'path' ? `path:${shape.outlineId ?? ''}` : shape.outline?.kind === 'ellipse' ? 'ellipse' : shape.cornerRadiusMm > 0 ? 'rounded-rectangle' : 'rectangle',
        'data-material': [materials.paper, materials.face, materials.finish].filter(Boolean).join(' '),
        'data-thickness': String(materials.thicknessMm),
        'data-model': `${FLAT_MODEL.modelId}@${FLAT_MODEL.modelVersion}`,
      }}
      ariaLabel={`${label} artwork on a 3D reference ${materials.noun}. Arrow keys turn it, plus and minus zoom, Home resets the view.`}
      artwork={ready ? [front, back].map((surface) => (surface ? <ArtworkTexture key={surface.id} id={surface.id} surface={surface} textureWidth={cardTextureWidth(surface.print)} onCanvas={onArt} /> : null)) : null}
      rig={rig}
      fov={FOV}
      initialPosition={[0, 0, 0.5]}
      views={views}
      onError={onError}
    >
      <StudioLighting />
      <FlatScene shape={shape} front={front} materials={materials} art={art} onLoaded={modelLoaded} />
      <CameraRig rigRef={rig} frame={frame} sideTheta={sideTheta} reducedMotion={reducedMotion} />
    </Preview3DShell>
  );
}

// ------------------------------------------------------------------ Scene

interface SceneProps {
  shape: CardShape;
  front: SurfaceDesign;
  materials: FlatAppearance;
  art: Record<string, HTMLCanvasElement | null>;
  onLoaded(): void;
}

/** The flat print's own calibrated strength (as the business card's): colours print true. */
function dimEnvironment(scene: Scene): void {
  scene.environmentIntensity = FLAT_MODEL.environmentIntensity.value;
}

/** Size a texture's canvas and draw the art over the base colour; a new size needs a new GPU texture. */
function paintPrint(texture: CanvasTexture, image: HTMLCanvasElement | null, hex: string, aspect: number): void {
  const canvas = texture.image as HTMLCanvasElement;
  const width = image?.width ?? (aspect >= 1 ? CARD_TEXTURE_LONG_EDGE : Math.round(CARD_TEXTURE_LONG_EDGE * aspect));
  const height = image?.height ?? Math.round(width / aspect);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    texture.dispose();
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, width, height);
  if (image) ctx.drawImage(image, 0, 0, width, height);
  texture.needsUpdate = true;
}

function FlatScene(props: SceneProps) {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    dimEnvironment(scene);
    invalidate();
  }, [scene, invalidate]);
  const { onLoaded } = props;
  useEffect(() => onLoaded(), [onLoaded]);
  if (props.materials.presentation === 'roll') return <Roll {...props} />;
  return <SheetOrSticker {...props} />;
}

/** A canvas texture of the art over a base colour (the printed piece), redrawn when the art changes. */
function usePrintTexture(image: HTMLCanvasElement | null, hex: string, aspect: number): CanvasTexture {
  const invalidate = useThree((s) => s.invalidate);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.flipY = false; // v = 0 at the top of the image, as the slab's uv
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => {
    paintPrint(texture, image, hex, aspect);
    invalidate();
  }, [texture, image, hex, aspect, invalidate]);
  return texture;
}

function slabGeometry(data: CardGeometryData): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(data.positions, 3));
  g.setAttribute('normal', new BufferAttribute(data.normals, 3));
  g.setAttribute('uv', new BufferAttribute(data.uv, 2));
  g.setAttribute('uv1', new BufferAttribute(data.uv1, 2));
  g.setAttribute('uv2', new BufferAttribute(data.uv2, 2));
  g.setIndex(new BufferAttribute(data.index, 1));
  for (const group of data.groups) g.addGroup(group.start, group.count, group.materialIndex);
  g.computeBoundingSphere();
  return g;
}

/** Surface values of the printed face: paper (sheet) or label stock with its finish (sticker, roll). */
function faceLook(materials: FlatAppearance): { hex: string; roughness: number; clearcoat: number; clearcoatRoughness: number; sheen: number } {
  if (materials.paper) {
    const p = FLAT_MODEL.papers[materials.paper];
    return { hex: p.hex, roughness: p.roughness, clearcoat: 0, clearcoatRoughness: 0.3, sheen: p.sheen };
  }
  const face = FLAT_MODEL.faces[materials.face ?? 'paper'];
  const finish = materials.finish ? FLAT_MODEL.finishes[materials.finish] : null;
  return {
    hex: face.hex,
    roughness: finish?.roughness ?? face.roughness,
    clearcoat: finish?.clearcoat ?? face.clearcoat,
    clearcoatRoughness: finish?.clearcoatRoughness ?? face.clearcoatRoughness,
    sheen: 0,
  };
}

function useMaterial(make: () => MeshPhysicalMaterial, deps: unknown[]): MeshPhysicalMaterial {
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const material = useMemo(make, deps);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

/** A letterhead sheet, or a sticker/label cut to its outline on a backing liner. */
function SheetOrSticker({ shape, materials, art }: SceneProps) {
  const look = faceLook(materials);
  const sticker = materials.presentation === 'sticker';
  const aspect = shape.widthMm / shape.heightMm;
  const frontTexture = usePrintTexture(art.front ?? null, look.hex, aspect);
  const backTexture = usePrintTexture(art.back ?? null, sticker ? FLAT_MODEL.liner.hex : look.hex, aspect);

  const face = useMemo(
    () => slabGeometry(buildCardGeometry({ widthMm: shape.widthMm, heightMm: shape.heightMm, thicknessMm: materials.thicknessMm, cornerRadiusMm: shape.cornerRadiusMm, outline: shape.outline })),
    [shape, materials.thicknessMm],
  );
  useEffect(() => () => face.dispose(), [face]);
  const linerSize = { widthMm: shape.widthMm + 2 * FLAT_MODEL.liner.marginMm, heightMm: shape.heightMm + 2 * FLAT_MODEL.liner.marginMm };
  const liner = useMemo(
    () => (sticker ? slabGeometry(buildCardGeometry({ ...linerSize, thicknessMm: FLAT_MODEL.liner.thicknessMm, cornerRadiusMm: 1 })) : null),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [sticker, linerSize.widthMm, linerSize.heightMm],
  );
  useEffect(() => () => liner?.dispose(), [liner]);

  const printFace = useMaterial(
    () =>
      new MeshPhysicalMaterial({
        name: 'AP_FlatFront',
        map: frontTexture,
        roughness: look.roughness,
        clearcoat: look.clearcoat,
        clearcoatRoughness: look.clearcoatRoughness,
        sheen: look.sheen,
        sheenColor: new Color('#ffffff'),
        dithering: true,
      }),
    [frontTexture, look.roughness, look.clearcoat, look.clearcoatRoughness, look.sheen],
  );
  // A sheet's back is the paper (with any back artwork); a label's back sits on the liner.
  const printBack = useMaterial(() => new MeshPhysicalMaterial({ name: 'AP_FlatBack', map: sticker ? null : backTexture, color: new Color(sticker ? FLAT_MODEL.liner.hex : '#ffffff'), roughness: look.roughness, dithering: true }), [backTexture, sticker, look.roughness]);
  const edge = useMaterial(() => new MeshPhysicalMaterial({ name: 'AP_FlatEdge', color: new Color(look.hex), roughness: 0.9, dithering: true }), [look.hex]);
  const linerTop = useMaterial(() => new MeshPhysicalMaterial({ name: 'AP_Liner', color: new Color(FLAT_MODEL.liner.hex), roughness: FLAT_MODEL.liner.roughness, dithering: true }), []);
  const linerBack = useMaterial(() => new MeshPhysicalMaterial({ name: 'AP_LinerBack', map: backTexture, roughness: 0.7, dithering: true }), [backTexture]);

  const linerT = FLAT_MODEL.liner.thicknessMm;
  return (
    <group>
      <mesh geometry={face} material={[printFace, printBack, edge]} position={[0, 0, sticker ? ((linerT + materials.thicknessMm) / 2) * MM : 0]} />
      {liner && <mesh geometry={liner} material={[linerTop, linerBack, linerTop]} />}
    </group>
  );
}

// ------------------------------------------------------------------ Roll

/**
 * The label strip: one repeat (a label and its gap) on the liner, the label's cut filled with the
 * face stock and the design drawn into it. x runs across the roll, y along the strip.
 */
function useStripTexture(front: SurfaceDesign, image: HTMLCanvasElement | null, faceHex: string, layout: ReturnType<typeof rollLayout>, labelMm: { w: number; h: number }): CanvasTexture {
  const invalidate = useThree((s) => s.invalidate);
  const texture = useMemo(() => {
    const t = new CanvasTexture(document.createElement('canvas'));
    t.colorSpace = SRGBColorSpace;
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => {
    paintStrip(texture, front, image, faceHex, layout, labelMm);
    invalidate();
  }, [texture, front, image, faceHex, layout, labelMm, invalidate]);
  return texture;
}

/** One strip repeat: the liner, the label's cut in the face stock, the design inside it. */
function paintStrip(texture: CanvasTexture, front: SurfaceDesign, image: HTMLCanvasElement | null, faceHex: string, layout: ReturnType<typeof rollLayout>, labelMm: { w: number; h: number }): void {
  {
    const canvas = texture.image as HTMLCanvasElement;
    const scale = 1024 / Math.max(layout.rollWidthMm, layout.pitchMm);
    canvas.width = Math.round(layout.rollWidthMm * scale);
    canvas.height = Math.round(layout.pitchMm * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = FLAT_MODEL.liner.hex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const rect = { x: FLAT_MODEL.roll.edgeMarginMm * scale, y: (FLAT_MODEL.roll.gapMm / 2) * scale, width: labelMm.w * scale, height: labelMm.h * scale };
    ctx.save();
    tracePath(ctx, trimShapeFromPrint(front.print), rect);
    ctx.fillStyle = faceHex;
    ctx.fill();
    ctx.clip();
    if (image) ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
    ctx.restore();
    texture.needsUpdate = true;
  }
}

/** The roll's outside: a cylinder along x, u across the roll, v round it in strip repeats. */
function rollSurface(radiusMm: number, widthMm: number, repeats: number, segments = 192): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= segments; i += 1) {
    // Starts at the front (+z, where the strip leaves) and runs up over the top, as the strip is wound.
    const a = (i / segments) * Math.PI * 2;
    const y = Math.sin(a);
    const z = Math.cos(a);
    for (const side of [0, 1]) {
      positions.push((side - 0.5) * widthMm * MM, y * radiusMm * MM, z * radiusMm * MM);
      normals.push(0, y, z);
      uv.push(side, 1 - (i / segments) * repeats);
    }
  }
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    index.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** The unrolled length: from the front of the roll straight down, facing the viewer. */
function stripSurface(widthMm: number, lengthMm: number, radiusMm: number, repeats: number): BufferGeometry {
  const w = (widthMm / 2) * MM;
  const z = radiusMm * MM;
  const bottom = -lengthMm * MM;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-w, 0, z, w, 0, z, -w, bottom, z, w, bottom, z]), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 1, 1, 1, 0, 1 - repeats, 1, 1 - repeats]), 2));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  g.computeBoundingSphere();
  return g;
}

function Roll({ shape, front, materials, art }: SceneProps) {
  const look = faceLook(materials);
  const layout = useMemo(() => rollLayout(shape.widthMm, shape.heightMm), [shape.widthMm, shape.heightMm]);
  const labelMm = useMemo(() => ({ w: shape.widthMm, h: shape.heightMm }), [shape.widthMm, shape.heightMm]);
  const strip = useStripTexture(front, art.front ?? null, look.hex, layout, labelMm);
  const around = (2 * Math.PI * layout.outerRadiusMm) / layout.pitchMm;

  const outside = useMemo(() => rollSurface(layout.outerRadiusMm, layout.rollWidthMm, around), [layout, around]);
  const hanging = useMemo(() => stripSurface(layout.rollWidthMm, layout.stripMm, layout.outerRadiusMm, layout.stripMm / layout.pitchMm), [layout]);
  const core = useMemo(() => rollSurface(layout.coreInnerRadiusMm, layout.rollWidthMm + 1, 1, 96), [layout]);
  const woundEnd = useMemo(() => new RingGeometry(layout.coreOuterRadiusMm * MM, layout.outerRadiusMm * MM, 128), [layout]);
  const coreEnd = useMemo(() => new RingGeometry(layout.coreInnerRadiusMm * MM, layout.coreOuterRadiusMm * MM, 96), [layout]);
  useEffect(
    () => () => {
      for (const g of [outside, hanging, core, woundEnd, coreEnd]) g.dispose();
    },
    [outside, hanging, core, woundEnd, coreEnd],
  );

  const labels = useMaterial(() => new MeshPhysicalMaterial({ name: 'AP_RollLabels', map: strip, roughness: look.roughness, clearcoat: look.clearcoat, clearcoatRoughness: look.clearcoatRoughness, side: DoubleSide, dithering: true }), [strip, look.roughness, look.clearcoat, look.clearcoatRoughness]);
  const wound = useMaterial(() => new MeshPhysicalMaterial({ name: 'AP_RollEnds', color: new Color(FLAT_MODEL.liner.hex).multiplyScalar(0.92), roughness: 0.75, side: DoubleSide, dithering: true }), []);
  const kraft = useMaterial(() => new MeshPhysicalMaterial({ name: 'AP_Core', color: new Color(FLAT_MODEL.roll.coreHex), roughness: 0.9, side: DoubleSide, dithering: true }), []);
  const half = (layout.rollWidthMm / 2) * MM;

  return (
    <group>
      <mesh geometry={outside} material={labels} />
      <mesh geometry={hanging} material={labels} />
      <mesh geometry={core} material={kraft} />
      {[-1, 1].map((sideSign) => (
        <group key={sideSign} position={[sideSign * half, 0, 0]} rotation={[0, (sideSign * Math.PI) / 2, 0]}>
          <mesh geometry={woundEnd} material={wound} />
          <mesh geometry={coreEnd} material={kraft} />
        </group>
      ))}
    </group>
  );
}
