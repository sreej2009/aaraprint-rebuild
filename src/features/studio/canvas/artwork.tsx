import { memo, useEffect, useMemo } from 'react';
import { Arrow, Ellipse, Group, Image as KonvaImage, Line, Rect, Shape, Text } from 'react-konva';
import { colorTokens } from '@/design-system/tokens';
import { ensureFonts, facesFor, useFontsVersion } from '../assets/fonts';
import { graphicById, useGraphicsLibrary } from '../assets/graphics';
import { useAssetImage } from '../assets/asset-library';
import { useImage } from '../assets/image-cache';
import { paintOf, sideFinishDraw, SHEEN_STOPS, SHEEN_TINT, PLATE_INK, PLATE_PAPER, type ArtworkFinish, type ElementMode, type PaintKey } from '../finishes/finish-render';
import { tracePath } from '../geometry/shapes';
import type { DesignElement, SurfaceDesign, TextElement } from '../schema/types';
import { drawingFor, elementFrame, guideGeometry, hairline, type Drawing } from './drawing';

/**
 * A side's printable artwork as Konva nodes — its background and visible elements, bottom to top —
 * drawn straight from the design document. Shared by the editor canvas (clipped to the bleed, so
 * the bleed can be checked) and the preview (clipped to the trim, as the finished piece looks).
 * Nothing editor-only lives here: no guides, handles, hover or selection.
 *
 * `finish` (BC-3, opt-in) draws print finishes: the approximate look, the finish plate or the ink
 * plate (finishes/finish-render.ts). Without it the output is exactly what it was before BC-3.
 */
export function Artwork({
  surface,
  clip,
  editingId = null,
  blank = 'paper',
  finish,
}: {
  surface: SurfaceDesign;
  clip: 'bleed' | 'trim';
  editingId?: string | null;
  /** Without a background colour: white paper, or (on a product photo) nothing, so the product shows. */
  blank?: 'paper' | 'none';
  finish?: ArtworkFinish;
}) {
  const guides = useMemo(() => guideGeometry(surface.print), [surface.print]);
  const fontsVersion = useFontsVersionFor(surface.elements);
  const draw = useMemo(() => (finish ? sideFinishDraw(surface, finish) : null), [surface, finish]);
  const outline = clip === 'bleed' ? { shape: guides.bleedShape, rect: guides.bleed } : { shape: guides.trimShape, rect: guides.trim };
  return (
    <Group name="artwork-clip" clipFunc={(ctx) => tracePath(ctx, outline.shape, outline.rect)}>
      {draw?.background === 'plate' ? (
        <Rect name="finish-plate-background" {...guides.bleed} fill={PLATE_PAPER} listening={false} perfectDrawEnabled={false} />
      ) : (
        (surface.background.color !== null || blank === 'paper') && (
          <Rect name="background" {...guides.bleed} fill={surface.background.color ?? colorTokens.surface} listening={false} perfectDrawEnabled={false} />
        )
      )}
      {draw?.flood === 'plate' && <FloodPlate bleed={guides.bleed} trim={guides.trim} trimShape={guides.trimShape} />}
      {surface.elements
        .filter((element) => !element.hidden && element.id !== editingId)
        .map((element) => {
          const d = draw?.elements.get(element.id);
          return <ElementNode key={`${element.id}:${fontsVersion}`} element={element} mode={d?.mode ?? 'normal'} paint={d?.paint ?? null} />;
        })}
      {draw?.flood === 'sheen' && (
        <Shape
          name="finish-flood-sheen"
          listening={false}
          perfectDrawEnabled={false}
          sceneFunc={(ctx, shape) => {
            ctx.beginPath();
            tracePath(ctx, guides.trimShape, guides.trim);
            ctx.fillStrokeShape(shape);
          }}
          fillLinearGradientStartPoint={{ x: guides.trim.x, y: guides.trim.y }}
          fillLinearGradientEndPoint={{ x: guides.trim.x + guides.trim.width, y: guides.trim.y + guides.trim.height }}
          fillLinearGradientColorStops={SHEEN_STOPS}
          opacity={0.7}
        />
      )}
    </Group>
  );
}

/**
 * A whole-side coat on the plate (D3, D4): the trim is black. Whether the coat runs into the bleed
 * is pending the supplier (U5), so the bleed band is hatched rather than filled or left white.
 */
function FloodPlate({ bleed, trim, trimShape }: { bleed: { x: number; y: number; width: number; height: number }; trim: { x: number; y: number; width: number; height: number }; trimShape: Parameters<typeof tracePath>[1] }) {
  return (
    <>
      <Shape
        name="finish-flood-pending"
        listening={false}
        perfectDrawEnabled={false}
        stroke="#8a9099"
        strokeWidth={Math.max(1, bleed.width / 360)}
        sceneFunc={(ctx, shape) => {
          const step = Math.max(4, bleed.width / 90);
          ctx.beginPath();
          for (let k = -bleed.height; k < bleed.width; k += step) {
            ctx.moveTo(bleed.x + k, bleed.y + bleed.height);
            ctx.lineTo(bleed.x + k + bleed.height, bleed.y);
          }
          ctx.strokeShape(shape);
        }}
      />
      <Shape
        name="finish-flood-plate"
        listening={false}
        perfectDrawEnabled={false}
        fill={PLATE_INK}
        sceneFunc={(ctx, shape) => {
          ctx.beginPath();
          tracePath(ctx, trimShape, trim);
          ctx.fillStrokeShape(shape);
        }}
      />
    </>
  );
}

type Paint = ReturnType<typeof paintOf>;

/** Re-renders only when its own element (or how it is drawn) changes (commands keep unchanged elements identical). */
const ElementNode = memo(function ElementNode({ element, mode, paint }: { element: DesignElement; mode: ElementMode; paint: PaintKey | null }) {
  const drawing = drawingFor(element);
  const frame = elementFrame(element);
  const box = { width: element.width, height: element.height };
  return (
    // Left out of a plate: still there (invisible) so it can be picked and moved in the editor.
    <Group id={element.id} name={`element element-${element.type}`} {...frame} {...(mode === 'paint' ? { opacity: 1 } : mode === 'skip' ? { opacity: 0 } : {})}>
      {mode === 'paint' && paint ? <DrawingNode drawing={drawing} paint={paintOf(paint)} box={box} /> : <DrawingNode drawing={drawing} />}
      {mode === 'sheen' && (
        <Group name="finish-sheen" listening={false}>
          <DrawingNode drawing={drawing} paint={{ color: SHEEN_TINT }} box={box} />
          <DrawingNode drawing={drawing} paint={{ stops: SHEEN_STOPS }} box={box} />
        </Group>
      )}
    </Group>
  );
});

/** Konva fill or stroke props for a paint across a box (a gradient runs corner to corner). */
function paintProps(paint: Paint, box: { width: number; height: number }, target: 'fill' | 'stroke') {
  if ('color' in paint) return { [target]: paint.color };
  return {
    [`${target}LinearGradientStartPoint`]: { x: 0, y: 0 },
    [`${target}LinearGradientEndPoint`]: { x: box.width, y: box.height },
    [`${target}LinearGradientColorStops`]: paint.stops,
  };
}

function DrawingNode({ drawing, paint, box }: { drawing: Drawing; paint?: Paint; box?: { width: number; height: number } }) {
  const colours = (d: { fill: string | null; stroke: string | null; strokeWidth: number }) => {
    const fill = d.fill ? (paint && box ? paintProps(paint, box, 'fill') : { fill: d.fill }) : {};
    const stroke = d.stroke && d.strokeWidth > 0 ? { ...(paint && box ? paintProps(paint, box, 'stroke') : { stroke: d.stroke }), strokeWidth: d.strokeWidth } : {};
    return { ...fill, ...stroke, perfectDrawEnabled: false };
  };
  switch (drawing.kind) {
    case 'text': {
      const { kind: _kind, fill, ...text } = drawing;
      const colour = paint && box ? paintProps(paint, box, 'fill') : { fill };
      return <Text {...text} {...colour} wrap="word" verticalAlign="top" perfectDrawEnabled={false} />;
    }
    case 'rect':
      return <Rect x={drawing.x} y={drawing.y} width={drawing.width} height={drawing.height} cornerRadius={drawing.cornerRadius} {...colours(drawing)} />;
    case 'ellipse':
      return <Ellipse x={drawing.x} y={drawing.y} radiusX={drawing.radiusX} radiusY={drawing.radiusY} {...colours(drawing)} />;
    case 'polyline':
      return (
        <Line
          points={drawing.points}
          closed={drawing.closed}
          lineJoin="round"
          {...(drawing.lineCap ? { lineCap: drawing.lineCap } : {})}
          {...(drawing.dash ? { dash: drawing.dash } : {})}
          {...colours(drawing)}
        />
      );
    case 'arrow':
      return <Arrow points={drawing.points} pointerLength={drawing.pointerLength} pointerWidth={drawing.pointerWidth} lineCap={drawing.lineCap} {...colours(drawing)} />;
    case 'graphic':
      return <GraphicNode graphicId={drawing.graphicId} width={drawing.width} height={drawing.height} paint={paint} />;
    case 'upload':
      return <UploadNode assetId={drawing.assetId} width={drawing.width} height={drawing.height} paint={paint} />;
  }
}

/**
 * An uploaded image (M12), drawn from its file in this browser (decoded once, shared by every
 * element that uses it). A light frame while it loads; a crossed frame if the file isn't here —
 * the element stays either way, so it can be replaced.
 */
function UploadNode({ assetId, width, height, paint }: { assetId: string; width: number; height: number; paint?: Paint | undefined }) {
  const image = useAssetImage(assetId);
  if (image?.status === 'loaded') return <LoadedImage image={image.image} width={width} height={height} paint={paint} />;
  return <ImagePlaceholder width={width} height={height} state={image?.status === 'loading' ? 'loading' : 'missing'} paint={paint} />;
}

/**
 * A library graphic, drawn from its SVG file (decoded once, shared by every copy). While it loads
 * a light frame stands in; if it can't be shown (not in the library, or the file failed) a crossed
 * frame does — the element stays in the design either way.
 */
function GraphicNode({ graphicId, width, height, paint }: { graphicId: string; width: number; height: number; paint?: Paint | undefined }) {
  const library = useGraphicsLibrary();
  const entry = graphicById(library, graphicId);
  const image = useImage(entry?.url ?? null);
  if (image?.status === 'loaded') return <LoadedImage image={image.image} width={width} height={height} paint={paint} />;
  const loading = library.status === 'loading' || image?.status === 'loading';
  return <ImagePlaceholder width={width} height={height} state={loading ? 'loading' : 'missing'} paint={paint} />;
}

function LoadedImage({ image, width, height, paint }: { image: HTMLImageElement; width: number; height: number; paint?: Paint | undefined }) {
  const tinted = useMemo(() => (paint ? tintImage(image, width, height, paint) : null), [image, width, height, paint]);
  if (paint) return tinted ? <KonvaImage image={tinted} width={width} height={height} perfectDrawEnabled={false} /> : null;
  return <KonvaImage image={image} width={width} height={height} perfectDrawEnabled={false} />;
}

/** Longest side of a tinted copy of an image (print px are at most a few thousand for a card). */
const TINT_MAX_EDGE = 4096;

/**
 * The image's own shape (its alpha) filled with a paint: a foil look, a plate silhouette or a
 * sheen. A photo without transparency becomes a solid block — which is what a finish on it makes.
 */
function tintImage(image: CanvasImageSource, width: number, height: number, paint: Paint): HTMLCanvasElement | null {
  const scale = Math.min(1, TINT_MAX_EDGE / Math.max(width, height, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-in';
  if ('color' in paint) ctx.fillStyle = paint.color;
  else {
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    for (let i = 0; i + 1 < paint.stops.length; i += 2) gradient.addColorStop(paint.stops[i] as number, paint.stops[i + 1] as string);
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function ImagePlaceholder({ width, height, state, paint }: { width: number; height: number; state: 'loading' | 'missing'; paint?: Paint | undefined }) {
  // On a plate or in a finish look, an image that isn't here can't be drawn in its shape: its frame stands in.
  if (paint) return <Rect name="image-placeholder-finish" width={width} height={height} {...paintProps(paint, { width, height }, 'fill')} perfectDrawEnabled={false} />;
  if (state === 'loading') return <Rect name="graphic-loading" width={width} height={height} fill={colorTokens['surface-sunken']} opacity={0.6} perfectDrawEnabled={false} />;
  return (
    <>
      <Rect name="image-missing" width={width} height={height} fill={colorTokens['surface-sunken']} perfectDrawEnabled={false} />
      <Line points={[0, 0, width, height]} stroke={colorTokens['border-strong']} {...hairline} />
      <Line points={[width, 0, 0, height]} stroke={colorTokens['border-strong']} {...hairline} />
      <Rect width={width} height={height} stroke={colorTokens['border-strong']} dash={[6, 4]} {...hairline} />
    </>
  );
}

/**
 * Text is measured when drawn; if a web font arrives later the measurement is stale. Load the
 * faces this side uses, and re-key text nodes whenever a font finishes loading.
 */
function useFontsVersionFor(elements: readonly DesignElement[]): number {
  const version = useFontsVersion();
  // A string key, so typing that doesn't add new characters doesn't re-check the fonts.
  const key = useMemo(() => JSON.stringify(facesFor(elements.filter((e): e is TextElement => e.type === 'text'))), [elements]);
  useEffect(() => {
    void ensureFonts(JSON.parse(key) as ReturnType<typeof facesFor>);
  }, [key]);
  return version;
}
