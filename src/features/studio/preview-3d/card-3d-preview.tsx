import { useLoader, useThree } from '@react-three/fiber';
import { Rotate3d } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  LinearSRGBColorSpace,
  MeshPhysicalMaterial,
  RepeatWrapping,
  type Scene,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three';
import linenNormalUrl from '../../../../assets/3d/business-cards/linen-normal-512.png?url';
import { buildCardGeometry } from './card-geometry';
import { CARD_MODEL, cardShape, type CardAppearance, type CardShape } from './card-model';
import { applyColourResponse, CARD_TEXTURE_LONG_EDGE, cardTextureWidth } from './card-surface';
import type { Card3DPreviewProps } from './renderer-3d';
import { ArtworkTexture, CameraRig, Preview3DShell, StudioLighting, type ExtraView, type RigApi, type SceneFrame } from './scene-kit';
import { useArtworkCanvases } from './use-artwork-canvases';
import type { SurfaceDesign } from '../schema/types';

/**
 * Card3DPreview (BC-1): a plain business card in 3D with the design on it. Reference V1 —
 * supplier stock and finish specifications pending.
 *
 * - No model file: the card is generated from the design's own print size (so the vertical
 *   orientation and every card size are exact), with the corner radius the Corner Radius option
 *   names and the thickness of its stock and lamination (card-model.ts, card-geometry.ts).
 * - Front artwork on the front face, Back artwork on the back face, each drawn by the Studio's own
 *   `Artwork` into an off-screen canvas over the unprinted card colour. The back is mapped so it
 *   reads upright when the card is turned over left to right. The design is only read.
 * - Finishes (uncoated, matte, gloss, high-gloss UV, soft-touch) are physical materials with the
 *   card lab's values; linen adds a fine woven normal map at its real size. No foil, spot UV or
 *   emboss in BC-1.
 * - Shares the frame, light, camera rig and artwork drawing with the mug, bottle and umbrella.
 */

const MM = 0.001;
/** A long lens, as a product photo of a flat card: little perspective, so the card stays rectangular. */
const FOV = 20;
/**
 * The shared studio environment is bright for curved products; a flat card facing it straight on
 * prints about twice as light as its design. At this strength (with the shared key light), measured
 * in the browser on the standard matte card: white #ffffff → #f2f2f2, Deep indigo #2f2a7a →
 * #38347e, Red #b91c1c → #bd2c2c, Marigold #e8930c → #ea9a27. Set on the card's own scene only.
 */
const ENVIRONMENT_INTENSITY = 0.6;
/** The 3/4 view: turned this far from the side being looked at, so the finish and the edge show. */
const THREE_QUARTER = (35 * Math.PI) / 180;
const LINEN = CARD_MODEL.textures.linen;

const sideOf = (surfaces: readonly SurfaceDesign[], id: string) => surfaces.find((s) => s.id === id) ?? null;

export default function Card3DPreview({ surfaces, sideId, materials, ready, reducedMotion, onLoaded, onError }: Card3DPreviewProps) {
  const front = sideOf(surfaces, 'front') ?? surfaces[0] ?? null;
  const back = sideOf(surfaces, 'back');
  const { art, onArt, drawn } = useArtworkCanvases();
  const rig = useRef<RigApi | null>(null);
  const viewingBack = sideId === 'back';
  const sideTheta = viewingBack ? Math.PI : 0;
  const shape = useMemo(
    () => (front ? cardShape(front.print, materials) : null),
    // The shape depends on the print size and the corner radius only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [front?.print.widthPx, front?.print.heightPx, front?.print.dpi, front?.print.trim.shape, front?.print.trim.cornerRadiusPx, materials.cornerRadiusMm],
  );
  const frame = useMemo<SceneFrame | null>(
    () =>
      shape && {
        target: new Vector3(0, 0, 0),
        height: shape.heightMm * MM,
        width: shape.widthMm * MM,
        radius: (materials.thicknessMm * MM) / 2,
        fov: FOV,
        // A little from above, like a product photo of a card held up.
        polar: (86 * Math.PI) / 180,
        heightShare: 0.82,
        widthShare: 0.82,
      },
    [shape, materials.thicknessMm],
  );
  const [loaded, setLoaded] = useState(false);
  const modelLoaded = useCallback(() => {
    setLoaded(true);
    onLoaded?.();
  }, [onLoaded]);
  const views: ExtraView[] = useMemo(() => [{ label: '3/4 view', icon: <Rotate3d />, select: (api) => api.turnTo(sideTheta + THREE_QUARTER) }], [sideTheta]);

  useEffect(() => {
    if (!front) onError(new Error('The design has no sides to draw'));
  }, [front, onError]);
  if (!front || !shape || !frame) return null;
  const label = viewingBack && back ? back.label : front.label;

  return (
    <Preview3DShell
      testId="card-3d"
      data={{
        'data-status': loaded ? 'ready' : 'loading',
        'data-side': viewingBack ? 'back' : 'front',
        'data-artwork': drawn,
        'data-size': `${shape.widthMm}x${shape.heightMm}`,
        'data-corner-radius': String(shape.cornerRadiusMm),
        'data-thickness': String(materials.thicknessMm),
        'data-stock': materials.stock,
        'data-finish': materials.finish,
        'data-substrate': materials.substrateHex,
        'data-texture': materials.texture ?? 'none',
        'data-motion': reducedMotion ? 'reduced' : 'full',
        'data-model': `${CARD_MODEL.modelId}@${CARD_MODEL.modelVersion}`,
      }}
      ariaLabel={`${label} artwork on a 3D reference business card. Arrow keys turn the card, plus and minus zoom, Home resets the view.`}
      artwork={
        ready
          ? [front, back].map((surface) => (surface ? <ArtworkTexture key={surface.id} id={surface.id} surface={surface} textureWidth={cardTextureWidth(surface.print)} onCanvas={onArt} /> : null))
          : null
      }
      rig={rig}
      fov={FOV}
      initialPosition={[0, 0, 0.4]}
      views={views}
      onError={onError}
    >
      <StudioLighting />
      {materials.texture === 'linen' ? (
        <LinenCard shape={shape} materials={materials} art={art} onLoaded={modelLoaded} />
      ) : (
        <CardModel shape={shape} materials={materials} art={art} grain={null} onLoaded={modelLoaded} />
      )}
      <CameraRig rigRef={rig} frame={frame} sideTheta={sideTheta} reducedMotion={reducedMotion} />
    </Preview3DShell>
  );
}

// ------------------------------------------------------------------ Model

interface CardModelProps {
  shape: CardShape;
  materials: CardAppearance;
  art: Record<string, HTMLCanvasElement | null>;
  onLoaded?: (() => void) | undefined;
}

/** The linen card waits for its grain tile (one small PNG, loaded with the 3D chunk's first linen card). */
function LinenCard(props: CardModelProps) {
  const grain = useLoader(TextureLoader, linenNormalUrl);
  const gl = useThree((s) => s.gl);
  // Our own copy (the loader's texture is shared), tiled for the card.
  const tile = useMemo(() => linenTile(grain, gl.capabilities.getMaxAnisotropy()), [grain, gl]);
  useEffect(() => () => tile.dispose(), [tile]);
  return <CardModel {...props} grain={tile} />;
}

/** The linen grain tile, set up as the lab's material reads it. */
function linenTile(source: Texture, anisotropy: number): Texture {
  const tile = source.clone();
  tile.anisotropy = Math.min(8, anisotropy); // the weave stays even when the card turns
  tile.flipY = false; // glTF image origin, as the lab's uv1 expects
  tile.wrapS = tile.wrapT = RepeatWrapping;
  tile.channel = LINEN.uvSet; // uv1: 1 unit = 100 mm of real paper
  tile.repeat.set(CARD_MODEL.geometry.substrateUvMm / LINEN.tileMm, CARD_MODEL.geometry.substrateUvMm / LINEN.tileMm);
  tile.needsUpdate = true;
  return tile;
}

/** The card's own scene (each 3D preview has its own): the shared environment, at the card's strength. */
function dimEnvironment(scene: Scene): void {
  scene.environmentIntensity = ENVIRONMENT_INTENSITY;
}

/** The cut edge: the stock's own colour, matte paper fibre (edge plies and films are BC-2). */
function styleEdge(edge: MeshPhysicalMaterial, rgbLinear: readonly [number, number, number]): void {
  edge.color.setRGB(rgbLinear[0], rgbLinear[1], rgbLinear[2], LinearSRGBColorSpace);
  edge.metalness = 0;
  edge.roughness = 0.9;
  edge.needsUpdate = true;
}

/** Size a side's print canvas; a new size needs a new GPU texture. */
function fitPrint(print: { canvas: HTMLCanvasElement; texture: CanvasTexture }, width: number, height: number): void {
  if (print.canvas.width === width && print.canvas.height === height) return;
  print.canvas.width = width;
  print.canvas.height = height;
  print.texture.dispose();
}

/** One side's printed face: the unprinted card colour with the artwork over it, after the finish's colour response. */
function drawFace(print: { canvas: HTMLCanvasElement; texture: CanvasTexture }, image: HTMLCanvasElement | null, substrate: string, saturation: number, value: number): void {
  const { canvas } = print;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  print.texture.needsUpdate = true;
  ctx.fillStyle = substrate;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (image) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  try {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    applyColourResponse(pixels.data, saturation, value);
    ctx.putImageData(pixels, 0, 0);
  } catch {
    // An image that can't be read back (another origin): the print without the finish's tint.
  }
}

function CardModel({ shape, materials, art, grain, onLoaded }: CardModelProps & { grain: Texture | null }) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    dimEnvironment(scene);
    invalidate();
  }, [scene, invalidate]);

  const geometry = useMemo(() => {
    const data = buildCardGeometry({
      ...shape,
      thicknessMm: materials.thicknessMm,
      minCornerSegments: CARD_MODEL.geometry.minCornerSegments,
      maxCornerChordMm: CARD_MODEL.geometry.maxCornerChordMm,
    });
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
  }, [shape, materials.thicknessMm]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Front, back and edge: one physical material each, kept for the life of the view.
  // Dithered: the light's soft gradient across a flat card would otherwise band in 8-bit colour.
  const faces = useMemo(
    () => [new MeshPhysicalMaterial({ name: 'AP_Front', dithering: true }), new MeshPhysicalMaterial({ name: 'AP_Back', dithering: true }), new MeshPhysicalMaterial({ name: 'AP_Edge', dithering: true })] as const,
    [],
  );
  useEffect(() => () => faces.forEach((m) => m.dispose()), [faces]);

  // Each side's printed face, at the size of its artwork texture (the card's proportions).
  const prints = useMemo(() => {
    const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const make = () => {
      const canvas = document.createElement('canvas');
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.flipY = false; // v = 0 at the top of the image, as the geometry's uv
      texture.anisotropy = anisotropy;
      return { canvas, texture };
    };
    return { front: make(), back: make() };
  }, [gl]);
  useEffect(
    () => () => {
      prints.front.texture.dispose();
      prints.back.texture.dispose();
    },
    [prints],
  );

  useEffect(() => {
    const finish = CARD_MODEL.finishes[materials.finish];
    const stock = CARD_MODEL.stocks[materials.stock];
    const [frontFace, backFace, edge] = faces;
    for (const [material, print] of [
      [frontFace, prints.front],
      [backFace, prints.back],
    ] as const) {
      material.color.set('#ffffff');
      material.map = print.texture;
      material.metalness = 0;
      material.roughness = finish.roughness;
      material.clearcoat = finish.clearcoat;
      material.clearcoatRoughness = finish.clearcoatRoughness;
      material.sheen = finish.sheen;
      material.sheenRoughness = finish.sheenRoughness;
      material.sheenColor.set('#ffffff');
      material.normalMap = grain;
      // glTF-convention normal map, no tangents: three.js reads it with y flipped (as GLTFLoader does).
      material.normalScale = new Vector2(LINEN.normalScale, -LINEN.normalScale);
      material.needsUpdate = true;
    }
    styleEdge(edge, stock.edgeRgbLinear);
    invalidate();
  }, [materials.finish, materials.stock, faces, prints, grain, invalidate]);

  useEffect(() => {
    const { saturation, value } = CARD_MODEL.finishes[materials.finish];
    const long = Math.max(shape.widthMm, shape.heightMm);
    for (const id of ['front', 'back'] as const) {
      const print = prints[id];
      const image = art[id] ?? null;
      fitPrint(print, image?.width ?? Math.round((CARD_TEXTURE_LONG_EDGE * shape.widthMm) / long), image?.height ?? Math.round((CARD_TEXTURE_LONG_EDGE * shape.heightMm) / long));
      drawFace(print, image, materials.substrateHex, saturation, value);
    }
    invalidate();
  }, [art, materials.finish, materials.substrateHex, shape, prints, invalidate]);

  useEffect(() => {
    onLoaded?.();
  }, [onLoaded]);

  return <mesh geometry={geometry} material={faces as unknown as MeshPhysicalMaterial[]} />;
}
