import type Konva from 'konva';
import { useEffect, useRef } from 'react';
import { Layer, Stage } from 'react-konva';
import { Artwork } from '@/features/studio/canvas/artwork';
import { ARTWORK_LAYER, exportArtwork } from '@/features/studio/canvas/export';
import type { ArtworkFinish } from '@/features/studio/finishes/finish-render';
import { printBoxes } from '@/features/studio/geometry/boxes';
import { usePreviewReady } from '@/features/studio/preview/readiness';
import type { SurfaceDesign } from '@/features/studio/schema/types';

/** Waiting longer than this for fonts and pictures is a failure, never a half-drawn print file. */
const READY_TIMEOUT_MS = 30_000;
const SCREEN_PX = 300;

/** One side drawn off screen, handed over at print resolution once its fonts and pictures are there. */
export function PrintStage({ surface, finish, resolution, onDrawn, onTimeout }: { surface: SurfaceDesign; resolution: number; finish: ArtworkFinish | undefined; onDrawn: (canvas: HTMLCanvasElement) => void; onTimeout: () => void }) {
  const stage = useRef<Konva.Stage>(null);
  const started = useRef<number | null>(null);
  const ready = usePreviewReady([surface], READY_TIMEOUT_MS);
  const { bleed } = printBoxes(surface.print);
  const scale = Math.min(1, SCREEN_PX / Math.max(bleed.width, bleed.height));
  const viewport = { scale, x: -bleed.x * scale, y: -bleed.y * scale };
  useEffect(() => {
    started.current ??= performance.now();
    if (!ready) return;
    if (performance.now() - started.current >= READY_TIMEOUT_MS) {
      onTimeout();
      return;
    }
    // One frame later the loaded fonts and pictures are on the stage.
    const timer = setTimeout(() => stage.current && onDrawn(exportArtwork(stage.current, viewport, surface.print, resolution)), 60);
    return () => clearTimeout(timer);
  });
  return (
    <Stage ref={stage} width={Math.ceil(bleed.width * scale)} height={Math.ceil(bleed.height * scale)} scaleX={scale} scaleY={scale} x={viewport.x} y={viewport.y} listening={false}>
      <Layer name={ARTWORK_LAYER} listening={false}>
        <Artwork surface={surface} clip="bleed" blank="none" {...(finish ? { finish } : {})} />
      </Layer>
    </Stage>
  );
}
