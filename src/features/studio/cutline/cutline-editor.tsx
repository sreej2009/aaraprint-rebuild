import { ChevronLeft, ChevronRight, Minus, Plus, Redo2, RotateCcw, Spline, Trash2, Undo2, Waves, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useStore } from 'zustand';
import { insertPoint, movePoint, removePoint, replacePoints, resetToDetected, smoothCutline, type CutPoint, type PixelRect } from '@/features/cutline';
import { ringBounds, simplifyRing } from '@/features/cutline/polygon';
import { Button, Checkbox, Dialog, DialogContent, IconButton, Spinner, Switch } from '@/design-system';
import { useStudioStoreApi } from '../store';
import { applyCutlineEdit } from './edit-actions';
import { CUT_COLOUR, CutlineStatus, IssueList, LimitsPendingNote, ReportSummary, SAFE_COLOUR } from './cutline-parts';
import { customerIssues, nearestOnSegment, supplierLimitsKnown } from './model';
import type { SideCutline } from './use-side-cutline';

/**
 * The cutline editor (M3): the artwork and its cutline as separate layers, drawn in the artwork's
 * analysis pixels, with every M2 edit — move, insert and remove points, replace the points with a
 * simplified outline, smooth, and reset to the detected outline. Each edit is one undo step on the
 * design and clears any confirmation; the checks run again after every edit.
 *
 * Pointer: drag a point to move it, click the line to add a point there. Keyboard: [ and ] choose
 * a point, arrow keys move it (Shift for larger steps), Insert adds a point after it, Delete
 * removes it. The buttons do the same for touch and switch users.
 */

const ZOOMS = [1, 1.5, 2, 3, 4, 6, 8] as const;
/** Simplify to within this distance of the current line. */
const SIMPLIFY_MM = 0.25;
/** Arrow-key steps. */
const NUDGE_MM = 0.25;
const NUDGE_LARGE_MM = 2;

interface Layers {
  artwork: boolean;
  cutline: boolean;
  safe: boolean;
  problems: boolean;
}

export interface CutlineEditorProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  cut: SideCutline;
  canConfirm: boolean;
  warnings: number;
  acknowledged: boolean;
  onAcknowledge(checked: boolean): void;
  onConfirm(): void;
}

export function CutlineEditor({ open, onOpenChange, cut, canConfirm, warnings, acknowledged, onAcknowledge, onConfirm }: CutlineEditorProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent
          size="lg"
          title="Edit cutline"
          description="Drag a point to move it, or click the line to add one. The artwork and the cutline are separate layers: the cutline is never printed."
          footer={
            <>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Done
              </Button>
              {cut.state.kind !== 'confirmed' && (
                <Button onClick={onConfirm} disabled={!canConfirm}>
                  Confirm cutline
                </Button>
              )}
            </>
          }
        >
          <EditorBody cut={cut} warnings={warnings} acknowledged={acknowledged} onAcknowledge={onAcknowledge} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function EditorBody({ cut, warnings, acknowledged, onAcknowledge }: { cut: SideCutline; warnings: number; acknowledged: boolean; onAcknowledge(checked: boolean): void }) {
  const { side, saved, check, settings, pxPerMm, pixels } = cut;
  const store = useStudioStoreApi();
  const canUndo = useStore(store, (s) => s.history.past.length > 0);
  const canRedo = useStore(store, (s) => s.history.future.length > 0);
  const id = useId();
  const [layers, setLayers] = useState<Layers>({ artwork: true, cutline: true, safe: true, problems: true });
  const [zoom, setZoom] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ index: number; point: CutPoint; moved: boolean } | null>(null);
  const [notice, setNotice] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const [svgWidth, setSvgWidth] = useState(600);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setSvgWidth(svg.clientWidth || 600));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  if (!saved || !settings || !pxPerMm) return null;
  const cutline = saved.cutline;
  const points = drag ? cutline.points.map((p, i) => (i === drag.index ? drag.point : p)) : cutline.points;
  const index = selected !== null && selected < points.length ? selected : null;

  const edit = (label: string, result: Parameters<typeof applyCutlineEdit>[3], options: { coalesceKey?: string } = {}) => {
    const problem = applyCutlineEdit(store, side.id, saved, result, label, options);
    setNotice(problem ?? `${label}. Check the cutline again before confirming.`);
    return problem === null;
  };

  const nudge = (dx: number, dy: number) => {
    if (index === null) return;
    const p = cutline.points[index]!;
    edit('Move cutline point', movePoint(cutline, index, [p[0] + dx, p[1] + dy]), { coalesceKey: `cutline-nudge-${index}` });
  };
  const insertAfter = (at: number, point?: CutPoint) => {
    const a = cutline.points[at]!;
    const b = cutline.points[(at + 1) % cutline.points.length]!;
    if (edit('Add cutline point', insertPoint(cutline, at, point ?? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]))) setSelected(at + 1);
  };
  const remove = () => {
    if (index === null) return;
    if (edit('Remove cutline point', removePoint(cutline, index))) setSelected(index >= cutline.points.length - 1 ? 0 : index);
  };
  const choose = (step: number) => setSelected((current) => ((current ?? (step > 0 ? -1 : 0)) + step + cutline.points.length) % cutline.points.length);

  const onKeyDown = (event: KeyboardEvent) => {
    const large = event.shiftKey ? NUDGE_LARGE_MM : NUDGE_MM;
    const step = large * pxPerMm;
    const keys: Record<string, () => void> = {
      ']': () => choose(1),
      '[': () => choose(-1),
      ArrowLeft: () => nudge(-step, 0),
      ArrowRight: () => nudge(step, 0),
      ArrowUp: () => nudge(0, -step),
      ArrowDown: () => nudge(0, step),
      Delete: remove,
      Backspace: remove,
      Insert: () => index !== null && insertAfter(index),
    };
    const run = keys[event.key];
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  };

  // Pointer → artwork px.
  const toArtwork = (event: PointerEvent): CutPoint | null => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM?.();
    if (!svg || !matrix) return null;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [p.x, p.y];
  };

  const onHandleDown = (event: PointerEvent, i: number) => {
    event.stopPropagation();
    setSelected(i);
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    setDrag({ index: i, point: cutline.points[i]!, moved: false });
  };
  const onMove = (event: PointerEvent) => {
    if (!drag) return;
    const p = toArtwork(event);
    if (p) setDrag({ ...drag, point: p, moved: true });
  };
  const onUp = () => {
    if (!drag) return;
    const { index: i, point, moved } = drag;
    setDrag(null);
    if (moved) edit('Move cutline point', movePoint(cutline, i, point));
  };
  const onEdgeClick = (event: PointerEvent, i: number) => {
    const p = toArtwork(event);
    if (p) insertAfter(i, nearestOnSegment(p, cutline.points[i]!, cutline.points[(i + 1) % cutline.points.length]!));
  };

  const box = viewBox(points, saved.artworkWidthPx, saved.artworkHeightPx);
  const zoomFactor = ZOOMS[zoom]!;
  // One screen pixel in artwork px, for handle sizes.
  const unit = box.width / Math.max(1, svgWidth);
  const safePx = settings.safeMarginMm * pxPerMm;
  const ring = points.map((p) => `${p[0]},${p[1]}`).join(' ');
  const problems = layers.problems ? (check.report?.issues ?? []).filter((i): i is typeof i & { at: PixelRect } => i.at !== undefined && i.severity !== 'info') : [];
  const url = pixels.status === 'ready' ? pixels.url : null;

  return (
    <div className="flex flex-col gap-4" data-testid="cutline-editor">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CutlineStatus state={cut.state} />
        <p className="text-caption text-fg-muted tabular-nums" data-testid="cutline-point-count">
          {points.length} points{index !== null ? ` · point ${index + 1} selected` : ''}
        </p>
      </div>

      <div role="toolbar" aria-label="Cutline tools" className="flex flex-wrap items-center gap-1">
        <IconButton label="Undo" icon={<Undo2 />} size="sm" disabled={!canUndo} onClick={() => store.getState().actions.undo()} />
        <IconButton label="Redo" icon={<Redo2 />} size="sm" disabled={!canRedo} onClick={() => store.getState().actions.redo()} />
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />
        <IconButton label="Previous point" icon={<ChevronLeft />} size="sm" onClick={() => choose(-1)} />
        <IconButton label="Next point" icon={<ChevronRight />} size="sm" onClick={() => choose(1)} />
        <IconButton label="Add a point after the selected one" icon={<Plus />} size="sm" disabled={index === null} onClick={() => index !== null && insertAfter(index)} />
        <IconButton label="Remove the selected point" icon={<Trash2 />} size="sm" disabled={index === null || points.length <= 3} onClick={remove} />
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />
        <Button variant="ghost" size="sm" onClick={() => edit('Smooth cutline', smoothCutline(cutline, 1))}>
          <Waves aria-hidden="true" />
          Smooth
        </Button>
        <Button variant="ghost" size="sm" onClick={() => edit('Simplify cutline', replacePoints(cutline, simplifyRing(cutline.points, SIMPLIFY_MM * pxPerMm)))}>
          <Spline aria-hidden="true" />
          Simplify
        </Button>
        <Button variant="ghost" size="sm" disabled={cutline.origin === 'detected' && cutline.points === cutline.detected.points} onClick={() => edit('Reset cutline', resetToDetected(cutline))}>
          <RotateCcw aria-hidden="true" />
          Reset to detected
        </Button>
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />
        <IconButton label="Zoom out" icon={<ZoomOut />} size="sm" disabled={zoom === 0} onClick={() => setZoom((z) => Math.max(0, z - 1))} />
        <span className="w-12 text-center text-caption text-fg-muted tabular-nums">{Math.round(zoomFactor * 100)}%</span>
        <IconButton label="Zoom in" icon={<ZoomIn />} size="sm" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} />
      </div>

      <div className="max-h-[52dvh] overflow-auto rounded-md border border-border bg-surface-sunken">
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the editing surface: keys move, add and remove points; every action also has a button */}
        <svg
          ref={svgRef}
          role="application"
          aria-roledescription="cutline editor"
          aria-label={`Cutline with ${points.length} points. Use [ and ] to choose a point, arrow keys to move it, Insert to add a point after it and Delete to remove it.`}
          aria-describedby={`${id}-notice`}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable so the keyboard can edit points
          tabIndex={0}
          viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
          style={{ width: `${zoomFactor * 100}%` }}
          className="block h-auto touch-none outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onKeyDown={onKeyDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => setDrag(null)}
          data-testid="cutline-canvas"
        >
          <defs>
            <pattern id={`${id}-checker`} width={16 * unit} height={16 * unit} patternUnits="userSpaceOnUse">
              <rect width={16 * unit} height={16 * unit} fill="#ffffff" />
              <rect width={8 * unit} height={8 * unit} fill="#e7e9ee" />
              <rect x={8 * unit} y={8 * unit} width={8 * unit} height={8 * unit} fill="#e7e9ee" />
            </pattern>
            <clipPath id={`${id}-inside`}>
              <polygon points={ring} />
            </clipPath>
          </defs>
          <g data-layer="artwork" visibility={layers.artwork ? 'visible' : 'hidden'}>
            <rect x={0} y={0} width={saved.artworkWidthPx} height={saved.artworkHeightPx} fill={`url(#${id}-checker)`} />
            {url && <image href={url} x={0} y={0} width={saved.artworkWidthPx} height={saved.artworkHeightPx} preserveAspectRatio="none" />}
          </g>
          {layers.safe && safePx > 0 && (
            <polygon data-layer="safe-margin" points={ring} fill="none" stroke={SAFE_COLOUR} strokeOpacity={0.35} strokeWidth={safePx * 2} strokeLinejoin="round" clipPath={`url(#${id}-inside)`} />
          )}
          {problems.map((issue, i) => (
            <rect
              key={`${issue.code}-${i}`}
              data-layer="problem"
              x={issue.at.x}
              y={issue.at.y}
              width={Math.max(issue.at.width, 4 * unit)}
              height={Math.max(issue.at.height, 4 * unit)}
              fill={issue.severity === 'error' ? 'rgba(229,72,77,0.18)' : 'rgba(217,138,0,0.18)'}
              stroke={issue.severity === 'error' ? '#e5484d' : SAFE_COLOUR}
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {layers.cutline && (
            <g data-layer="cutline">
              <polygon points={ring} fill="none" stroke="#ffffff" strokeWidth={4} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              <polygon points={ring} fill="none" stroke={CUT_COLOUR} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" data-testid="cutline-path" />
              {points.map((a, i) => {
                const b = points[(i + 1) % points.length]!;
                return <line key={`e${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="transparent" strokeWidth={12} vectorEffect="non-scaling-stroke" className="cursor-copy" onClick={(event) => onEdgeClick(event as unknown as PointerEvent, i)} />;
              })}
              {points.map((p, i) => (
                <circle
                  key={`p${i}`}
                  cx={p[0]}
                  cy={p[1]}
                  r={(i === index ? 7 : 4.5) * unit}
                  fill={i === index ? CUT_COLOUR : '#ffffff'}
                  stroke={CUT_COLOUR}
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                  className="cursor-move"
                  data-testid={i === index ? 'cutline-selected-point' : undefined}
                  onPointerDown={(event) => onHandleDown(event, i)}
                />
              ))}
            </g>
          )}
        </svg>
      </div>

      <fieldset className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
        <legend className="sr-only">Layers</legend>
        <Switch label="Print artwork" checked={layers.artwork} onCheckedChange={(on) => setLayers((l) => ({ ...l, artwork: on }))} />
        <Switch label="Cutline" checked={layers.cutline} onCheckedChange={(on) => setLayers((l) => ({ ...l, cutline: on }))} />
        <Switch label="Safe margin" checked={layers.safe} onCheckedChange={(on) => setLayers((l) => ({ ...l, safe: on }))} />
        <Switch label="Problems" checked={layers.problems} onCheckedChange={(on) => setLayers((l) => ({ ...l, problems: on }))} />
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[1fr_1.2fr]">
        <div className="flex flex-col gap-2">
          <ReportSummary report={check.report} offsetMm={settings.offsetMm} safeMarginMm={settings.safeMarginMm} />
          {check.checking && <Spinner size="sm" label="Checking the cutline" />}
          {!supplierLimitsKnown(cut.spec) && <LimitsPendingNote />}
        </div>
        <IssueList issues={customerIssues([...cut.artworkNotes, ...(check.report?.issues ?? [])])} testId="cutline-editor-issues" />
      </div>
      {cut.state.kind === 'unconfirmed' && check.report?.ok && warnings > 0 && (
        <Checkbox label="I’ve checked the warnings and want this cutline" checked={acknowledged} onCheckedChange={(checked) => onAcknowledge(checked === true)} />
      )}

      <output id={`${id}-notice`} className="sr-only" data-testid="cutline-editor-notice">
        {notice}
      </output>
      <Legend />
    </div>
  );
}

function Legend() {
  return (
    <ul aria-label="Legend" className="flex flex-wrap gap-4 text-caption text-fg-muted">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-0.5 w-4" style={{ background: CUT_COLOUR }} />
        Cutline (not printed)
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block size-3 rounded-[2px]" style={{ background: SAFE_COLOUR, opacity: 0.35 }} />
        Safe margin
      </li>
      <li className="flex items-center gap-1.5">
        <Minus aria-hidden="true" className="size-3 text-danger" />
        Problem area
      </li>
    </ul>
  );
}

/** The editing area: the artwork and the whole cutline, with room around them. */
function viewBox(points: readonly CutPoint[], width: number, height: number): PixelRect {
  const ring = ringBounds(points);
  const x0 = Math.min(0, ring.x);
  const y0 = Math.min(0, ring.y);
  const x1 = Math.max(width, ring.x + ring.width);
  const y1 = Math.max(height, ring.y + ring.height);
  const pad = Math.max(x1 - x0, y1 - y0) * 0.04;
  return { x: x0 - pad, y: y0 - pad, width: x1 - x0 + 2 * pad, height: y1 - y0 + 2 * pad };
}
