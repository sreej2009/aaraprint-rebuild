import { addAfterEffect, useLoader, useThree } from '@react-three/fiber';
import { Layers2, Rotate3d } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Euler,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshPhysicalMaterial,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  type Scene,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three';
import linenNormalUrl from '../../../../assets/3d/business-cards/linen-normal-512.png?url';
import { bakeCardEdge, type CardEdgeRecipe } from './card-edge';
import { applyWetLook, holographicBands, maskFromPlate, reliefNormals } from './card-finish-bake';
import { cardSideFinish, describeCardFinishes, foilLayerValues, needsMask, spotCoatValues, type CardSideFinish, type SpotCoatValues } from './card-finish-3d';
import { buildCardGeometry, type CardGeometryData } from './card-geometry';
import { CARD_MODEL, cardShape, type CardAppearance, type CardShape } from './card-model';
import { applyColourResponse, CARD_TEXTURE_LONG_EDGE, cardTextureWidth } from './card-surface';
import { Card3DFinishError, type Card3DPreviewProps } from './renderer-3d';
import { ArtworkTexture, CameraRig, Preview3DShell, StudioLighting, type ExtraView, type RigApi, type SceneFrame } from './scene-kit';
import { useArtworkCanvases } from './use-artwork-canvases';
import type { ArtworkFinish } from '../finishes/finish-render';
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
 *   card lab's values; linen adds a fine woven normal map at its real size. No emboss.
 * - Print finishes (BC-4): BC-3's foil and Spot UV, from BC-3's own data. A side with marked
 *   elements gets a mask drawn by the Studio's `Artwork` in BC-3's plate view, on the same pixel
 *   grid as its artwork (so they line up exactly); its artwork is BC-3's ink view (ink left out
 *   under foil). Foil is a thin metal layer over the front with its own share of the light, so the
 *   paper keeps BC-1's calibrated light. Approximate: the lab's look-dev values. A card without a
 *   finish is drawn exactly as before.
 * - The cut edge (BC-2) is a small strip on the edge's own uv2, built in the browser
 *   (card-edge.ts): the layers, a black core between them, the bond line and the lamination film.
 *   The edge keeps its real thickness, so it is a hairline face-on; "Edge view" frames it close up.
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
/**
 * Edge view: looking at the card's side edge from this far round (the face recedes beside it, so
 * the front or back the edge belongs to stays recognisable), framed on a window this many mm
 * across around the edge. The card keeps its real thickness; the closer frame is what makes a
 * 0.4–0.8 mm edge readable, on a phone too (~36 px/mm at 360 px, ~77 px/mm at 1440 px: Extra
 * Thick's 0.81 mm edge ~28 px and ~58 px). Zoomed fully in, the camera stays ~15 mm from the edge.
 */
const EDGE_TURN = (72 * Math.PI) / 180;
const EDGE_WINDOW_MM = 6;
const LINEN = CARD_MODEL.textures.linen;

const sideOf = (surfaces: readonly SurfaceDesign[], id: string) => surfaces.find((s) => s.id === id) ?? null;

export default function Card3DPreview({ surfaces, sideId, materials, ready, reducedMotion, onLoaded, onError }: Card3DPreviewProps) {
  const front = sideOf(surfaces, 'front') ?? surfaces[0] ?? null;
  const back = sideOf(surfaces, 'back');
  const { art, onArt, drawn } = useArtworkCanvases();
  const rig = useRef<RigApi | null>(null);
  const viewingBack = sideId === 'back';
  const sideTheta = viewingBack ? Math.PI : 0;
  // Edge view belongs to the side it was asked on: choosing the other side leaves it. Leaving it
  // refits the whole card, facing the side or turned to `leaveTo` (the 3/4 view asked from it).
  const [edgeSide, setEdgeSide] = useState<string | null>(null);
  const [leaveTo, setLeaveTo] = useState<number | undefined>(undefined);
  const edgeView = edgeSide === sideId;
  const rigTheta = sideTheta + (edgeView ? EDGE_TURN : 0);
  const refit = useMemo(() => ({ key: edgeView ? 'edge' : 'card', theta: edgeView ? undefined : leaveTo }), [edgeView, leaveTo]);
  const enterEdge = useCallback(() => {
    setLeaveTo(undefined);
    setEdgeSide(sideId);
  }, [sideId]);
  const leaveEdge = useCallback((theta?: number) => {
    setLeaveTo(theta);
    setEdgeSide(null);
  }, []);
  const shape = useMemo(
    () => (front ? cardShape(front.print, materials) : null),
    // The shape depends on the print size and the corner radius only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [front?.print.widthPx, front?.print.heightPx, front?.print.dpi, front?.print.trim.shape, front?.print.trim.cornerRadiusPx, front?.print.trim.outline, materials.cornerRadiusMm],
  );
  const frame = useMemo<SceneFrame | null>(() => {
    if (!shape) return null;
    // A little from above, like a product photo of a card held up.
    const look = { fov: FOV, polar: (86 * Math.PI) / 180, heightShare: 0.82, widthShare: 0.82 };
    if (edgeView) {
      // The side edge the view turns to (the right edge seen from the front, the left from the
      // back), centred whatever the screen's shape.
      const x = ((viewingBack ? -1 : 1) * shape.widthMm * MM) / 2;
      return { ...look, target: new Vector3(x, 0, 0), height: EDGE_WINDOW_MM * MM, width: EDGE_WINDOW_MM * MM, radius: 0 };
    }
    return { ...look, target: new Vector3(0, 0, 0), height: shape.heightMm * MM, width: shape.widthMm * MM, radius: (materials.thicknessMm * MM) / 2 };
  }, [shape, materials.thicknessMm, edgeView, viewingBack]);
  // BC-3's finishes on this card (BC-4): what each side shows, and the views its artwork is drawn in.
  const offers = materials.finishes;
  const finishes = useMemo<Record<string, CardSideFinish>>(() => {
    const out: Record<string, CardSideFinish> = {};
    for (const surface of [front, back]) if (surface) out[surface.id] = cardSideFinish(surface, offers);
    return out;
  }, [front, back, offers]);
  const inkView = useMemo<ArtworkFinish>(() => ({ view: 'ink', offers }), [offers]);
  const plateView = useMemo<ArtworkFinish>(() => ({ view: 'plate', offers }), [offers]);
  const [loaded, setLoaded] = useState(false);
  const modelLoaded = useCallback(() => {
    setLoaded(true);
    onLoaded?.();
  }, [onLoaded]);

  // The buttons and keys: Reset (and Home) in Edge view goes back to the whole card.
  const edgeNow = useRef(false);
  useEffect(() => {
    edgeNow.current = edgeView;
  }, [edgeView]);
  const controls = useMemo<{ readonly current: RigApi | null }>(
    () => ({
      get current() {
        const api = rig.current;
        if (!api) return null;
        return { ...api, reset: () => (edgeNow.current ? leaveEdge() : api.reset()) };
      },
    }),
    [leaveEdge],
  );
  const views = useMemo<ExtraView[]>(
    () => [
      {
        label: '3/4 view',
        icon: <Rotate3d />,
        select: (api: RigApi) => (edgeView ? leaveEdge(sideTheta + THREE_QUARTER) : api.turnTo(sideTheta + THREE_QUARTER)),
      },
      {
        label: 'Edge view',
        icon: <Layers2 />,
        // Again in Edge view: back to the edge, as first framed.
        select: () => (edgeView ? rig.current?.reset() : enterEdge()),
      },
    ],
    [edgeView, sideTheta, leaveEdge, enterEdge],
  );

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
        'data-view': edgeView ? 'edge' : 'side',
        'data-artwork': drawn,
        'data-size': `${shape.widthMm}x${shape.heightMm}`,
        'data-corner-radius': String(shape.cornerRadiusMm),
        'data-thickness': String(materials.thicknessMm),
        'data-stock': materials.stock,
        'data-finish': materials.finish,
        'data-substrate': materials.substrateHex,
        'data-texture': materials.texture ?? 'none',
        'data-plies': String(materials.plies),
        'data-core': materials.core ?? 'none',
        'data-thickness-provisional': String(materials.thicknessProvisional),
        'data-motion': reducedMotion ? 'reduced' : 'full',
        'data-model': `${CARD_MODEL.modelId}@${CARD_MODEL.modelVersion}`,
        'data-print-finish': offers.length > 0 ? describeCardFinishes(finishes) : 'none',
      }}
      ariaLabel={`${label} artwork on a 3D reference business card${edgeView ? ', close up on its edge' : ''}. Arrow keys turn the card, plus and minus zoom, Home resets the view.`}
      artwork={
        ready
          ? [front, back].map((surface) => {
              if (!surface) return null;
              const finish = finishes[surface.id] ?? { kind: 'none' };
              const width = cardTextureWidth(surface.print);
              return [
                // Foil: the ink view (ink left out under foil, D6). Every other side: as before.
                <ArtworkTexture key={surface.id} id={surface.id} surface={surface} textureWidth={width} onCanvas={onArt} finish={finish.kind === 'foil' ? inkView : undefined} />,
                // Marked elements: the side's plate view, on the same grid, is the finish mask.
                needsMask(finish) ? <ArtworkTexture key={`${surface.id}:plate`} id={`${surface.id}:plate`} surface={surface} textureWidth={width} onCanvas={onArt} finish={plateView} /> : null,
              ];
            })
          : null
      }
      rig={controls}
      fov={FOV}
      initialPosition={[0, 0, 0.4]}
      views={views}
      onError={onError}
    >
      <StudioLighting />
      {materials.texture === 'linen' ? (
        <LinenCard shape={shape} materials={materials} art={art} finishes={finishes} onLoaded={modelLoaded} onError={onError} />
      ) : (
        <CardModel shape={shape} materials={materials} art={art} finishes={finishes} grain={null} onLoaded={modelLoaded} onError={onError} />
      )}
      <CameraRig rigRef={rig} frame={frame} sideTheta={rigTheta} reducedMotion={reducedMotion} refit={refit} />
    </Preview3DShell>
  );
}

// ------------------------------------------------------------------ Model

interface CardModelProps {
  shape: CardShape;
  materials: CardAppearance;
  art: Record<string, HTMLCanvasElement | null>;
  /** BC-3's finishes per side (BC-4). */
  finishes: Readonly<Record<string, CardSideFinish>>;
  onLoaded?: (() => void) | undefined;
  onError(error: unknown): void;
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

/** One edge strip image as a texture on the edge's uv2: repeated along the edge, clamped across it. */
function edgeTexture(pixels: Uint8Array, width: number, height: number, colour: boolean): DataTexture {
  const texture = new DataTexture(pixels, width, height, RGBAFormat);
  texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  texture.channel = 2;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.flipY = false; // row 0 is uv2 v = 0, the front-face side
  texture.needsUpdate = true;
  return texture;
}

/** The edge strip's colour and roughness textures (8 × 256, built in the browser). */
function edgeTextures(recipe: CardEdgeRecipe): { colour: DataTexture; roughness: DataTexture } {
  const strip = bakeCardEdge(recipe, CARD_MODEL.edge.rows, CARD_MODEL.edge.cols);
  return { colour: edgeTexture(strip.colour, strip.width, strip.height, true), roughness: edgeTexture(strip.roughness, strip.width, strip.height, false) };
}

/** The cut edge: its strip across the thickness (layers, core, bond line, film), never metallic. */
function styleEdge(edge: MeshPhysicalMaterial, strip: { colour: DataTexture; roughness: DataTexture }): void {
  edge.color.set('#ffffff');
  edge.map = strip.colour;
  edge.roughness = 1;
  edge.roughnessMap = strip.roughness;
  edge.metalness = 0;
  edge.needsUpdate = true;
}

/** Size a side's print canvas; a new size needs a new GPU texture. */
function fitPrint(print: { canvas: HTMLCanvasElement; texture: CanvasTexture }, width: number, height: number): void {
  if (print.canvas.width === width && print.canvas.height === height) return;
  print.canvas.width = width;
  print.canvas.height = height;
  print.texture.dispose();
}

/**
 * One side's printed face: the unprinted card colour with the artwork over it, after the finish's
 * colour response. `wet` (BC-4, Spot UV and spot gloss only): the coat's wet look where its mask
 * says (`mask` null: the whole side).
 */
function drawFace(
  print: { canvas: HTMLCanvasElement; texture: CanvasTexture },
  image: HTMLCanvasElement | null,
  substrate: string,
  saturation: number,
  value: number,
  wet: { mask: Uint8Array | null; saturation: number; value: number } | null = null,
): void {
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
    if (wet && (!wet.mask || wet.mask.length === pixels.data.length)) applyWetLook(pixels.data, wet.mask, wet.saturation, wet.value);
    ctx.putImageData(pixels, 0, 0);
  } catch {
    // An image that can't be read back (another origin): the print without the finish's tint.
  }
}

function CardModel({ shape, materials, art, finishes, grain, onLoaded, onError }: CardModelProps & { grain: Texture | null }) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    dimEnvironment(scene);
    invalidate();
  }, [scene, invalidate]);

  // BC-4: what each side's finish is, by value (a card without one keeps the same objects, so it
  // is drawn exactly as before), its masks from the plate views, and the coat's values.
  const coatKey = Object.entries(finishes)
    .map(([id, f]) => `${id}:${f.kind}`)
    .join(' ');
  const coats = useMemo(() => Object.fromEntries(coatKey.split(' ').map((pair) => pair.split(':') as [string, CardSideFinish['kind']])), [coatKey]);
  const masks = useFinishMasks(
    { front: finishes.front && needsMask(finishes.front) ? art['front:plate'] : false, back: finishes.back && needsMask(finishes.back) ? art['back:plate'] : false },
    gl.capabilities.getMaxAnisotropy(),
    onError,
  );
  const spot = useMemo(() => spotCoatValues(materials.slug), [materials.slug]);
  const reliefs = useReliefMaps(coats, masks, spot, grain, shape.widthMm);

  const data = useMemo(
    () =>
      buildCardGeometry({
        ...shape,
        // Phase 1: round, oval and die-cut cards are extruded from the design's own outline.
        outline: shape.outline,
        thicknessMm: materials.thicknessMm,
        minCornerSegments: CARD_MODEL.geometry.minCornerSegments,
        maxCornerChordMm: CARD_MODEL.geometry.maxCornerChordMm,
      }),
    [shape, materials.thicknessMm],
  );
  const geometry = useMemo(() => {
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
  }, [data]);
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

  // The cut edge's strip, rebuilt only when what it shows changes.
  const edgeKey = JSON.stringify(materials.edge);
  const strip = useMemo(
    () => edgeTextures(JSON.parse(edgeKey) as CardEdgeRecipe),
    [edgeKey],
  );
  useEffect(
    () => () => {
      strip.colour.dispose();
      strip.roughness.dispose();
    },
    [strip],
  );

  useEffect(() => {
    const finish = CARD_MODEL.finishes[materials.finish];
    const [frontFace, backFace, edge] = faces;
    for (const [id, material, print] of [
      ['front', frontFace, prints.front],
      ['back', backFace, prints.back],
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
      material.clearcoatMap = null;
      material.clearcoatNormalMap = null;
      // Spot UV and spot gloss (BC-4): a clear gloss coat over the lamination, everywhere (flood) or
      // where the mask says; raised on the products the data names (F4). Approximate.
      const coat = coats[id];
      if (coat === 'flood' || coat === 'spot') {
        material.clearcoat = 1;
        material.clearcoatRoughness = spot.roughness;
        material.clearcoatMap = coat === 'spot' ? (masks[id] ?? null) : null;
        const relief = reliefs[id] ?? null;
        if (relief) {
          // Our own map: x = −∂h/∂u, y = −∂h/∂v on the artwork's uv, read as is.
          material.normalMap = relief;
          material.normalScale = new Vector2(1, 1);
          material.clearcoatNormalMap = relief;
          material.clearcoatNormalScale = new Vector2(1, 1);
        }
      }
      material.needsUpdate = true;
    }
    styleEdge(edge, strip);
    invalidate();
  }, [materials.finish, faces, prints, grain, strip, coats, masks, reliefs, spot, invalidate]);

  useEffect(() => {
    const { saturation, value } = CARD_MODEL.finishes[materials.finish];
    const long = Math.max(shape.widthMm, shape.heightMm);
    for (const id of ['front', 'back'] as const) {
      const print = prints[id];
      const image = art[id] ?? null;
      fitPrint(print, image?.width ?? Math.round((CARD_TEXTURE_LONG_EDGE * shape.widthMm) / long), image?.height ?? Math.round((CARD_TEXTURE_LONG_EDGE * shape.heightMm) / long));
      const coat = coats[id];
      const wet = coat === 'flood' || coat === 'spot' ? { mask: coat === 'spot' ? (masks[id]?.image.data as Uint8Array | undefined) ?? null : null, ...spot.wetLook } : null;
      // A coat whose mask isn't drawn yet waits for it (the card isn't shown until then).
      if (coat === 'spot' && !wet?.mask) continue;
      drawFace(print, image, materials.substrateHex, saturation, value, wet);
    }
    invalidate();
  }, [art, materials.finish, materials.substrateHex, shape, prints, coats, masks, spot, invalidate]);

  useEffect(() => {
    onLoaded?.();
  }, [onLoaded]);

  // For tests: the sides drawn with a mask, and the textures on the GPU (no leak when finishes change).
  const maskSides = Object.keys(masks).sort().join(' ');
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.setAttribute('data-finish-mask', maskSides);
    return addAfterEffect(() => canvas.setAttribute('data-textures', String(gl.info.memory.textures)));
  }, [gl, maskSides]);

  const front = finishes.front;
  const frontMask = masks.front ?? null;
  // A finished side is shown only with its finish: never an incomplete card (F7).
  const complete = Object.entries(finishes).every(([id, f]) => !needsMask(f) || masks[id]);

  return (
    <group visible={complete}>
      <mesh geometry={geometry} material={faces as unknown as MeshPhysicalMaterial[]} />
      {front?.kind === 'foil' && frontMask && <FoilLayer data={data} mask={frontMask} look={front.look} />}
    </group>
  );
}

// ------------------------------------------------------------------ Finishes (BC-4)

type PlateCanvas = HTMLCanvasElement | null | undefined | false;
const NO_TEXTURES: Readonly<Record<string, DataTexture>> = Object.freeze({});

/**
 * Mask textures per side, rebuilt only when a side's plate view is drawn again. A plate: the
 * side's plate canvas, `undefined` while it isn't drawn yet, `null` when it couldn't be read back,
 * `false` when the side needs no mask. A mask that can't be made sends the Preview back to 2D
 * with its own message (F7): a finished side is never shown without its finish.
 */
function useFinishMasks(plates: { front: PlateCanvas; back: PlateCanvas }, maxAnisotropy: number, onError: (error: unknown) => void): Readonly<Record<string, DataTexture>> {
  const invalidate = useThree((s) => s.invalidate);
  const { front, back } = plates;
  const built = useMemo(() => {
    if (front === false && back === false) return { textures: NO_TEXTURES, failed: [] as string[] };
    const textures: Record<string, DataTexture> = {};
    const failed: string[] = [];
    for (const [id, plate] of [
      ['front', front],
      ['back', back],
    ] as const) {
      if (plate === false || plate === undefined) continue; // no mask, or not drawn yet
      const texture = plate ? maskTexture(plate, maxAnisotropy) : null;
      if (texture) textures[id] = texture;
      else failed.push(id);
    }
    return { textures, failed };
  }, [front, back, maxAnisotropy]);
  useEffect(() => {
    if (built.failed.length > 0) onError(new Card3DFinishError(`The ${built.failed.join(' and ')} finish mask could not be drawn`));
    invalidate();
    return () => Object.values(built.textures).forEach((t) => t.dispose());
  }, [built, onError, invalidate]);
  return built.textures;
}

/**
 * Raised relief normal maps (owner decision F4): Spot UV marked elements on the products the data
 * names, never on a linen card (its weave has the normal map). Built on the CPU from the mask.
 */
function useReliefMaps(
  coats: Readonly<Record<string, CardSideFinish['kind']>>,
  masks: Readonly<Record<string, DataTexture>>,
  spot: SpotCoatValues,
  grain: Texture | null,
  widthMm: number,
): Readonly<Record<string, DataTexture>> {
  const maps = useMemo(() => {
    const raised = spot.raisedMm;
    if (raised === null || grain) return NO_TEXTURES;
    const out: Record<string, DataTexture> = {};
    for (const [id, mask] of Object.entries(masks)) {
      if (coats[id] !== 'spot') continue;
      const { data, width, height } = mask.image as { data: Uint8Array; width: number; height: number };
      const texture = new DataTexture(reliefNormals(data, width, height, raised, width / widthMm), width, height, RGBAFormat);
      texture.colorSpace = NoColorSpace;
      texture.flipY = false;
      texture.magFilter = LinearFilter;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = mask.anisotropy;
      texture.needsUpdate = true;
      out[id] = texture;
    }
    return Object.keys(out).length > 0 ? out : NO_TEXTURES;
  }, [coats, masks, spot, grain, widthMm]);
  useEffect(() => () => Object.values(maps).forEach((t) => t.dispose()), [maps]);
  return maps;
}

/** A side's plate canvas as a linear mask texture on the artwork's uv; null when it can't be read. */
function maskTexture(plate: HTMLCanvasElement, maxAnisotropy: number): DataTexture | null {
  try {
    const ctx = plate.getContext('2d', { willReadFrequently: true });
    if (!ctx || plate.width === 0 || plate.height === 0) return null;
    const { mask } = maskFromPlate(ctx.getImageData(0, 0, plate.width, plate.height).data);
    const texture = new DataTexture(mask, plate.width, plate.height, RGBAFormat);
    texture.colorSpace = NoColorSpace;
    texture.flipY = false; // row 0 = the top of the artwork, as the artwork texture
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(8, maxAnisotropy);
    texture.needsUpdate = true;
    return texture;
  } catch {
    return null; // a plate that can't be read back (another origin)
  }
}

/** The front cap alone: the foil layer's surface (same vertices and uv as the card's front). */
function frontCap(data: CardGeometryData): BufferGeometry {
  const front = data.groups[0];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(data.positions, 3));
  g.setAttribute('normal', new BufferAttribute(data.normals, 3));
  g.setAttribute('uv', new BufferAttribute(data.uv, 2));
  g.setIndex(new BufferAttribute(data.index.slice(front.start, front.start + front.count), 1));
  g.computeBoundingSphere();
  return g;
}

const HOLO_BANDS_SIZE = 256;

/**
 * Foil (BC-4): metal in BC-3's foil colour over the front, where the mask says, with the lab's
 * roughness. Its own share of the studio environment (owner decision F6): the paper keeps BC-1's.
 * Holographic: thin-film iridescence with a generated thickness variation (F5). Approximate.
 */
function FoilLayer({ data, mask, look }: { data: CardGeometryData; mask: DataTexture; look: Parameters<typeof foilLayerValues>[0] }) {
  const invalidate = useThree((s) => s.invalidate);
  const scene = useThree((s) => s.scene);
  const geometry = useMemo(() => frontCap(data), [data]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const values = useMemo(() => foilLayerValues(look), [look]);
  const bands = useMemo(() => {
    if (!values.iridescence) return null;
    const texture = new DataTexture(holographicBands(HOLO_BANDS_SIZE, values.iridescence.bands), HOLO_BANDS_SIZE, HOLO_BANDS_SIZE, RGBAFormat);
    texture.colorSpace = NoColorSpace;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }, [values]);
  useEffect(() => () => bands?.dispose(), [bands]);

  // The studio environment is attached on the scene's first commit; this layer mounts only once a
  // mask exists, which needs the artwork drawn after that, so it is always there to share.
  const environment = scene.environment;
  const material = useMemo(
    () =>
      new MeshPhysicalMaterial({
        name: 'AP_Foil',
        color: new Color().setRGB(...values.colour), // linear, the working colour space
        metalness: 1,
        roughness: values.roughness,
        alphaMap: mask,
        transparent: true,
        depthWrite: false,
        // Exactly on the front cap: drawn in front of it, never fighting it.
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
        // Its own environment strength and turn; the paper's material keeps the scene's (BC-1).
        envMap: environment,
        envMapIntensity: values.environmentIntensity,
        envMapRotation: new Euler(...values.environmentRotation),
        ...(values.iridescence
          ? { iridescence: 1, iridescenceIOR: values.iridescence.ior, iridescenceThicknessMinimum: values.iridescence.thicknessNm[0], iridescenceThicknessMaximum: values.iridescence.thicknessNm[1], iridescenceThicknessMap: bands }
          : {}),
        dithering: true,
      }),
    [values, mask, bands, environment],
  );
  useEffect(() => {
    invalidate();
    return () => material.dispose();
  }, [material, invalidate]);

  return <mesh geometry={geometry} material={material} renderOrder={1} />;
}
