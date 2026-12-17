import { ImageUp, PencilLine, ScanLine, Trash2, Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { confirmCutline, detectCutline, type CutlineIssue, type InkRule } from '@/features/cutline';
import { Button, Callout, Checkbox, ColorField, ConfirmDialog, NumberField, RadioGroup, Spinner, Switch } from '@/design-system';
import { useUploadLibrary } from '../assets/asset-library';
import { imagePlacement } from '../assets/image-placement';
import { designAssetFor, UPLOAD_ACCEPT } from '../assets/uploads';
import * as cmd from '../commands';
import type { StudioCutlineSpec } from '../profile/types';
import { createImageElement } from '../schema/create';
import { useStudio, useStudioStoreApi } from '../store';
import { useStudioSession } from '../shell/session-context';
import { CutlineEditor } from './cutline-editor';
import { CutlineStatus, IssueList, LimitsPendingNote, ReportSummary } from './cutline-parts';
import { applyCutlineEdit } from './edit-actions';
import {
  ALPHA_THRESHOLD,
  analysisPxPerMm,
  cornerColour,
  customerIssues,
  cutlineSettings,
  DEFAULT_BACKGROUND_TOLERANCE,
  hexToRgb,
  OFFSET_RANGE_MM,
  rgbToHex,
  STALE_MESSAGES,
  supplierLimitsKnown,
  surfaceCutlineFrom,
} from './model';
import { cutlineView, maskFor, useArtworkPixels } from './runtime';
import { detectionSize, useSideCutline, type SideCutline } from './use-side-cutline';

/**
 * The Cutline tool (M3): for products cut around their artwork's own silhouette. The customer
 * uploads complete artwork, says how it is told apart from its background, detects the cutline,
 * corrects it if needed (the editor), and confirms it. Confirming needs a check with no problems;
 * any change afterwards needs a new confirmation. The cutline is kept apart from the print
 * artwork: it is drawn over the design, never into it, and never printed.
 *
 * Shown only on products whose profile says they are cut to their artwork (none yet outside the
 * development stand-in, see dev-fixture.ts); every other Studio is unchanged.
 */
export function CutlineTool() {
  const { profile } = useStudioSession();
  const spec = profile.cutline;
  if (!spec) return <p className="text-body-sm text-fg-muted">This product isn’t cut around its artwork.</p>;
  return <CutlinePanel spec={spec} stand={Boolean(import.meta.env.DEV && profile.devCutline)} />;
}

type InkMode = 'alpha' | 'background';

function CutlinePanel({ spec, stand }: { spec: StudioCutlineSpec; stand: boolean }) {
  const cut = useSideCutline(spec);
  if (!cut) return <p className="text-body-sm text-fg-muted">This design has no side to cut around.</p>;
  // A new cutline (or none) resets the choices made for the previous one.
  return <PanelBody key={cut.side.id} cut={cut} stand={stand} />;
}

function PanelBody({ cut, stand }: { cut: SideCutline; stand: boolean }) {
  const { spec, side, saved, state, images, check } = cut;
  const store = useStudioStoreApi();
  const library = useUploadLibrary();
  const assets = useStudio((s) => s.document.assets);
  const showOnCanvas = useStore(cutlineView, (s) => s.showOnCanvas);
  const fileInput = useRef<HTMLInputElement>(null);
  const statusId = useId();

  // The artwork to detect from: the saved cutline's, a picked one, or the only image on the side.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const sourceId = pickedId ?? saved?.elementId ?? (images.length === 1 ? images[0]!.id : null);
  const source = images.find((e) => e.id === sourceId) ?? null;
  const sourceAsset = source ? assets[source.source.assetId] : undefined;
  const size = source ? detectionSize(source, sourceAsset) : null;
  const sourcePixels = useArtworkPixels(source?.source.assetId ?? null, size);
  const pxPerMm = source && size ? analysisPxPerMm(source, size.width, side.print.dpi) : null;

  // How the artwork is told apart from its background: the customer's choice, never guessed.
  const [inkMode, setInkMode] = useState<InkMode>(saved?.ink.kind ?? 'alpha');
  const [background, setBackground] = useState<string | null>(saved?.ink.kind === 'background' ? rgbToHex(saved.ink.colour) : null);
  const [tolerance, setTolerance] = useState(saved?.ink.kind === 'background' ? saved.ink.tolerance : DEFAULT_BACKGROUND_TOLERANCE);
  const [offsetMm, setOffsetMm] = useState(saved?.cutline.detected.settings.offsetMm ?? spec.offsetMm);
  // A background colour starts from the image's corner colour, and the panel says so; nothing is
  // applied until the customer detects.
  const corner = sourcePixels.status === 'ready' ? rgbToHex(cornerColour(sourcePixels.pixels.data)) : null;
  const backgroundShown = background ?? corner;
  const rgb = backgroundShown ? hexToRgb(backgroundShown) : null;
  const ink: InkRule | null = inkMode === 'alpha' ? { kind: 'alpha', threshold: ALPHA_THRESHOLD } : rgb ? { kind: 'background', colour: rgb, tolerance } : null;

  const [detecting, setDetecting] = useState(false);
  const [detectIssues, setDetectIssues] = useState<readonly CutlineIssue[] | null>(null);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [acknowledged, setAcknowledged] = useState<number | null>(null);

  const canDetect = Boolean(source && size && sourcePixels.status === 'ready' && ink && pxPerMm && !detecting);
  const sameAsSaved =
    saved !== null &&
    source?.id === saved.elementId &&
    offsetMm === saved.cutline.detected.settings.offsetMm &&
    ink !== null &&
    JSON.stringify(ink) === JSON.stringify(saved.ink);

  const detect = () => {
    if (!source || !size || sourcePixels.status !== 'ready' || !ink || !pxPerMm) return;
    const masked = maskFor(sourcePixels.pixels, ink, pxPerMm);
    if (!masked.ok) {
      setDetectIssues(masked.issues);
      return;
    }
    setDetecting(true);
    setMessage('Detecting the cutline…');
    // Let the screen say so before the analysis takes the main thread.
    setTimeout(() => {
      const result = detectCutline(masked.mask, cutlineSettings(spec, offsetMm));
      setDetecting(false);
      if (!result.ok) {
        setDetectIssues(result.issues);
        setMessage('No cutline could be made from this artwork.');
        return;
      }
      // Detection notes that only detection knows (specks left out); the rest are re-checked live.
      setDetectIssues(result.detection.issues.filter((i) => i.code === 'specks-ignored'));
      const next = surfaceCutlineFrom(result.detection, source, size, ink);
      store.getState().actions.execute(saved ? 'Detect cutline again' : 'Detect cutline', (d) => cmd.setSurfaceCutline(d, side.id, next), { surfaceId: side.id });
      setMessage('Cutline detected. Check it, then confirm it.');
    }, 30);
  };

  const onDetect = () => {
    if (saved?.cutline.origin === 'edited') setReplaceOpen(true);
    else detect();
  };

  const upload = async (files: File[]) => {
    if (!library || files.length === 0) return;
    const stored = await library.upload(files.slice(0, 1));
    const record = stored[0];
    if (!record) return;
    const current = store.getState().document.surfaces.find((s) => s.id === side.id);
    if (!current) return;
    const element = createImageElement({ kind: 'asset', assetId: record.assetId }, imagePlacement(record, current.print, current.elements));
    if (store.getState().actions.addImage(designAssetFor(record), element, { surfaceId: side.id })) {
      setPickedId(element.id);
      setMessage(`${record.name} added. Size and place it, then detect the cutline.`);
    }
  };

  const report = check.report;
  const issues = customerIssues([...(cut.maskProblem ?? []), ...cut.artworkNotes, ...(report?.issues ?? []), ...(detectIssues ?? [])]);
  const warnings = (report?.issues ?? []).filter((i) => i.severity === 'warning').length + cut.artworkNotes.length;
  const revision = saved?.cutline.revision ?? null;
  const canConfirm = state.kind === 'unconfirmed' && cut.mask !== null && cut.settings !== null && report !== null && !check.checking && report.ok && (warnings === 0 || acknowledged === revision);

  const confirm = () => {
    if (!saved || !cut.mask || !cut.settings) return;
    const result = confirmCutline(saved.cutline, cut.mask, cut.settings);
    const problem = applyCutlineEdit(store, side.id, saved, result, 'Confirm cutline');
    setMessage(problem ?? 'Cutline confirmed.');
  };

  return (
    <div className="flex flex-col gap-5" data-testid="cutline-tool">
      {stand && (
        <Callout tone="warning" title="Development preview">
          Stand-in cutting values for checking the Cutline tool. They are not supplier values.
        </Callout>
      )}

      <section aria-labelledby={`${statusId}-status`} className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h3 id={`${statusId}-status`} className="text-body-sm font-semibold text-fg">
            Cutline on the {side.label}
          </h3>
          <CutlineStatus state={state} />
        </div>
        <p className="text-caption text-fg-muted">The cutline is kept separate from your print artwork. It shows where the piece is cut and is never printed.</p>
        {state.kind === 'stale' && (
          <Callout tone="danger" title="Detect the cutline again">
            {STALE_MESSAGES[state.reason]}
          </Callout>
        )}
      </section>

      <section aria-labelledby={`${statusId}-artwork`} className="flex flex-col gap-3">
        <h3 id={`${statusId}-artwork`} className="text-body-sm font-semibold text-fg">
          1. Your artwork
        </h3>
        <input
          ref={fileInput}
          type="file"
          accept={UPLOAD_ACCEPT}
          hidden
          data-testid="cutline-upload-input"
          onChange={(event) => {
            void upload([...(event.currentTarget.files ?? [])]);
            event.currentTarget.value = '';
          }}
        />
        {images.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-border-strong/60 bg-surface-subtle px-4 py-5 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent-strong">
              <ImageUp aria-hidden="true" className="size-5" />
            </span>
            <p className="text-body-sm text-fg">Upload your complete artwork as one image. A PNG with a transparent background works best.</p>
            <Button onClick={() => fileInput.current?.click()} disabled={!library}>
              <Upload aria-hidden="true" />
              Upload artwork
            </Button>
          </div>
        ) : (
          <>
            {images.length > 1 ? (
              <RadioGroup
                label="Cut around"
                value={sourceId ?? ''}
                onValueChange={setPickedId}
                options={images.map((image) => ({ value: image.id, label: image.name ?? assets[image.source.assetId]?.name ?? 'Image' }))}
              />
            ) : (
              <p className="text-body-sm text-fg">
                Cut around <span className="font-medium">{source ? (source.name ?? sourceAsset?.name ?? 'your image') : 'your image'}</span>
              </p>
            )}
            <Button variant="secondary" size="sm" className="self-start" onClick={() => fileInput.current?.click()} disabled={!library}>
              <Upload aria-hidden="true" />
              Upload other artwork
            </Button>
            <p className="text-caption text-fg-muted">Size and place your artwork first: resizing it later needs a new cutline.</p>
          </>
        )}
      </section>

      {images.length > 0 && (
        <section aria-labelledby={`${statusId}-detect`} className="flex flex-col gap-3">
          <h3 id={`${statusId}-detect`} className="text-body-sm font-semibold text-fg">
            2. Detect the cutline
          </h3>
          <RadioGroup
            label="Your artwork’s background"
            value={inkMode}
            onValueChange={(value) => setInkMode(value as InkMode)}
            options={[
              { value: 'alpha', label: 'Transparent', description: 'The cut follows everything that isn’t transparent.' },
              { value: 'background', label: 'A solid colour', description: 'The cut leaves out this colour around your artwork.' },
            ]}
          />
          {inkMode === 'background' && (
            <div className="flex flex-col gap-2 rounded-md bg-surface-subtle p-3">
              <ColorField label="Background colour" value={backgroundShown ?? '#ffffff'} onChange={(value: string) => setBackground(value)} />
              <p className="text-caption text-fg-muted">We started from the colour in the image’s top-left corner. Change it if your background is another colour.</p>
              <NumberField label="Colour tolerance" value={tolerance} decimals={0} step={1} min={0} max={128} onCommit={(value) => setTolerance(Math.round(value))} hint="How far a colour may differ and still count as background." />
            </div>
          )}
          <NumberField
            label="Cut offset"
            accessibleLabel="Cut offset, outside the artwork"
            unit="mm"
            value={offsetMm}
            decimals={1}
            step={0.5}
            min={OFFSET_RANGE_MM.min}
            max={OFFSET_RANGE_MM.max}
            steppers="always"
            hint="How far outside your artwork the cut runs."
            onCommit={(value) => setOffsetMm(value)}
          />
          <p className="text-caption text-fg-muted">
            Safe margin: {spec.safeMarginMm} mm. Artwork should stay at least this far inside the cut.
          </p>
          {sourcePixels.status === 'loading' && <Spinner size="sm" label="Loading your artwork" />}
          {sourcePixels.status === 'missing' && <Callout tone="danger">This image isn’t available in this browser. Upload it again.</Callout>}
          {sourcePixels.status === 'unreadable' && <Callout tone="danger">This browser couldn’t read the image’s pixels, so no cutline can be detected.</Callout>}
          <Button onClick={onDetect} disabled={!canDetect || sameAsSaved} aria-describedby={`${statusId}-message`}>
            {detecting ? <Spinner size="sm" /> : <ScanLine aria-hidden="true" />}
            {detecting ? 'Detecting…' : saved ? 'Detect again' : 'Detect cutline'}
          </Button>
          {saved && sameAsSaved && state.kind !== 'stale' && <p className="text-caption text-fg-muted">Change the artwork, background or offset to detect again.</p>}
        </section>
      )}

      {saved && state.kind !== 'stale' && cut.settings && (
        <section aria-labelledby={`${statusId}-check`} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 id={`${statusId}-check`} className="text-body-sm font-semibold text-fg">
              3. Check and confirm
            </h3>
            {check.checking && <Spinner size="sm" label="Checking the cutline" />}
          </div>
          <ReportSummary report={report} offsetMm={cut.settings.offsetMm} safeMarginMm={cut.settings.safeMarginMm} />
          <IssueList issues={issues} />
          {!supplierLimitsKnown(spec) && <LimitsPendingNote />}
          <Button variant="secondary" onClick={() => setEditorOpen(true)}>
            <PencilLine aria-hidden="true" />
            Edit cutline
          </Button>
          {state.kind === 'unconfirmed' && report && report.ok && warnings > 0 && (
            <Checkbox
              label="I’ve checked the warnings and want this cutline"
              checked={acknowledged === revision}
              onCheckedChange={(checked) => setAcknowledged(checked === true ? revision : null)}
            />
          )}
          {state.kind === 'unconfirmed' && report && !report.ok && <p className="text-body-sm text-danger">Fix the problems above before confirming the cutline.</p>}
          {state.kind === 'confirmed' ? (
            <Callout tone="success">You confirmed this cutline. Any change to it needs a new confirmation.</Callout>
          ) : (
            <Button onClick={confirm} disabled={!canConfirm}>
              Confirm cutline
            </Button>
          )}
        </section>
      )}

      {saved && (
        <section className="flex flex-col gap-3 border-t border-border pt-4">
          <Switch label="Show the cutline on the design" checked={showOnCanvas} onCheckedChange={(checked) => cutlineView.setState({ showOnCanvas: checked })} />
          <Button variant="ghost" size="sm" className="self-start text-danger" onClick={() => setRemoveOpen(true)}>
            <Trash2 aria-hidden="true" />
            Remove cutline
          </Button>
        </section>
      )}

      <output id={`${statusId}-message`} className="sr-only" data-testid="cutline-message">
        {message}
      </output>

      <ConfirmDialog
        open={replaceOpen}
        onOpenChange={setReplaceOpen}
        title="Replace your edited cutline?"
        description="Detecting again replaces the changes you made to the cutline. You can undo this."
        confirmLabel="Detect again"
        onConfirm={detect}
      />
      <ConfirmDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        title="Remove the cutline?"
        description="Your artwork stays as it is. You can detect a new cutline or undo this."
        confirmLabel="Remove cutline"
        tone="danger"
        onConfirm={() => {
          store.getState().actions.execute('Remove cutline', (d) => cmd.setSurfaceCutline(d, side.id, null), { surfaceId: side.id });
          setDetectIssues(null);
          setMessage('Cutline removed.');
        }}
      />
      {saved && cut.element && cut.settings && (
        <CutlineEditor
          open={editorOpen}
          onOpenChange={setEditorOpen}
          cut={cut}
          canConfirm={canConfirm}
          warnings={warnings}
          acknowledged={acknowledged === revision}
          onAcknowledge={(checked) => setAcknowledged(checked ? revision : null)}
          onConfirm={confirm}
        />
      )}
    </div>
  );
}
