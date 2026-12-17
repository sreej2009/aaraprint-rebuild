import { useMemo } from 'react';
import { inkTouchesEdge, type ArtworkMask, type CutlineIssue, type CutlineSettings, type MaskResult } from '@/features/cutline';
import type { StudioCutlineSpec } from '../profile/types';
import type { DesignAsset, SurfaceCutline, SurfaceDesign } from '../schema/types';
import { useStudio } from '../store';
import { analysisPxPerMm, analysisSize, cutlineSettings, cutlineSide, cutlineState, isUploadImage, type CutlineState, type UploadImage } from './model';
import { maskFor, useArtworkPixels, useCutlineReport, type ArtworkPixels, type CutlineCheck } from './runtime';

export interface SideCutline {
  spec: StudioCutlineSpec;
  side: SurfaceDesign;
  /** The saved cutline, when the side has one. */
  saved: SurfaceCutline | null;
  state: CutlineState;
  /** Uploaded images on the side: the artwork a cutline can follow. */
  images: UploadImage[];
  /** The saved cutline's artwork, while it still fits (not stale). */
  element: UploadImage | null;
  asset: DesignAsset | null;
  pixels: ArtworkPixels;
  /** The mask the saved cutline is checked against (its own ink rule), when its artwork is here. */
  mask: ArtworkMask | null;
  maskProblem: readonly CutlineIssue[] | null;
  /** The settings the saved cutline is checked with: its offset, the product's rules. */
  settings: CutlineSettings | null;
  /** Analysis px per mm at the artwork's printed size. */
  pxPerMm: number | null;
  check: CutlineCheck;
  /** Notes about the artwork itself (no transparency, cropped at the edge), from the mask. */
  artworkNotes: CutlineIssue[];
}

/** Notes the detection gave that depend only on the artwork, so they show again after a reload. */
export function artworkNotes(mask: ArtworkMask | null, saved: SurfaceCutline | null): CutlineIssue[] {
  if (!mask || !saved) return [];
  const notes: CutlineIssue[] = [];
  if (saved.ink.kind === 'alpha' && !mask.hasTransparency) {
    notes.push({ code: 'no-transparency', severity: 'warning', message: 'The artwork has no transparent background, so the cutline follows the edges of the image. Upload artwork with a transparent background, or choose its background colour.' });
  }
  if (inkTouchesEdge(mask)) {
    notes.push({ code: 'touches-edge', severity: 'warning', message: 'The artwork reaches the edge of the image, so it may have been cropped there and the cut will follow that edge. Check that nothing is missing.' });
  }
  return notes;
}

/** Everything about the cut side's cutline, for the Cutline panel, its editor and the canvas. */
export function useSideCutline(spec: StudioCutlineSpec): SideCutline | null {
  const side = useStudio((s) => cutlineSide(s.document, spec));
  const assets = useStudio((s) => s.document.assets);
  const saved = side?.cutline ?? null;
  const state = useMemo<CutlineState>(() => (side ? cutlineState(side, spec) : { kind: 'none' }), [side, spec]);
  const images = useMemo(() => side?.elements.filter(isUploadImage) ?? [], [side]);
  const fits = state.kind === 'confirmed' || state.kind === 'unconfirmed';
  const element = fits ? state.element : null;
  const asset = element ? (assets[element.source.assetId] ?? null) : null;
  const size = saved && element ? { width: saved.artworkWidthPx, height: saved.artworkHeightPx } : null;
  const pixels = useArtworkPixels(element?.source.assetId ?? null, size);
  const dpi = side?.print.dpi ?? 300;
  const pxPerMm = element && saved ? analysisPxPerMm(element, saved.artworkWidthPx, dpi) : null;
  const maskResult: MaskResult | null = pixels.status === 'ready' && saved && pxPerMm ? maskFor(pixels.pixels, saved.ink, pxPerMm) : null;
  const mask = maskResult?.ok ? maskResult.mask : null;
  const offsetMm = saved?.cutline.detected.settings.offsetMm ?? null;
  const settings = useMemo(() => (offsetMm === null ? null : cutlineSettings(spec, offsetMm)), [spec, offsetMm]);
  const check = useCutlineReport(saved && fits ? saved.cutline.points : null, mask, settings);
  const notes = useMemo(() => artworkNotes(mask, saved), [mask, saved]);
  if (!side) return null;
  return { spec, side, saved, state, images, element, asset, pixels, mask, maskProblem: maskResult && !maskResult.ok ? maskResult.issues : null, settings, pxPerMm, check, artworkNotes: notes };
}

/** The analysis size a new detection for this artwork would use. */
export function detectionSize(element: UploadImage, asset: DesignAsset | undefined): { width: number; height: number } | null {
  return asset ? analysisSize(element, asset) : null;
}
