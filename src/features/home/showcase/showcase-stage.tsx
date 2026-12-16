import { useEffect, useMemo, useRef, useState } from 'react';
// The sample designs use the Studio's own fonts (Fraunces, Plus Jakarta Sans), declared here so they load with the stage.
import '@/features/studio/assets/studio-fonts.css';
import { createId } from '@/features/studio/ids';
import { preview3DFor } from '@/features/studio/preview-3d/product-3d';
import { Preview3DSlot } from '@/features/studio/preview-3d/preview-3d';
import { usePreviewReady } from '@/features/studio/preview/readiness';
import { studioApi } from '@/features/studio/profile/api';
import { createBlankDesign, createShapeElement, createTextElement } from '@/features/studio/schema/create';
import type { DesignDocument, SurfaceDesign } from '@/features/studio/schema/types';
import { applyTemplate, templateTargets } from '@/features/studio/templates/apply';
import { buildCatalogue } from '@/features/studio/templates/validate';
import { catalogueApi } from '@/lib/api/catalogue';
import type { Product } from '@/lib/catalogue/types';
import type { ShowcaseItem } from './showcase-items';

/**
 * The homepage 3D showcase's drawing, loaded only when a visitor reaches it (or asks for it). It is
 * the Design Studio's own Preview3DSlot, fed the same product and Studio profile the Studio loads and
 * a sample design: one of the Studio's own templates, or a plain placeholder mark. No design is
 * saved, and nothing here touches saved designs, approvals or the cart.
 */

const INK = '#1c1b19';
const ORANGE = '#db4605';

/** A placeholder mark and "Your logo" centred on a side, for products without a template yet. */
function placeholderSide(surface: SurfaceDesign): SurfaceDesign {
  const { widthPx: w, heightPx: h } = surface.print;
  const ring = Math.round(Math.min(w * 0.4, h * 0.42));
  const cx = w / 2;
  const top = h * 0.16;
  return {
    ...surface,
    background: { color: null },
    elements: [
      createShapeElement('circle', { x: cx - ring / 2, y: top, width: ring, height: ring }, { fill: null, stroke: ORANGE, strokeWidth: Math.max(4, ring * 0.06) }),
      createShapeElement('triangle', { x: cx - ring * 0.24, y: top + ring * 0.26, width: ring * 0.48, height: ring * 0.42 }, { fill: ORANGE }),
      createTextElement(
        { x: w * 0.1, y: top + ring * 1.12, width: w * 0.8, height: h * 0.16 },
        { text: 'Your logo', fontFamily: 'Fraunces', fontSize: Math.round(h * 0.11), fontWeight: 500, color: INK, align: 'center' },
      ),
    ],
  };
}

async function sampleDesign(item: ShowcaseItem, product: Product, profile: Parameters<typeof createBlankDesign>[0], signal: AbortSignal): Promise<DesignDocument> {
  const blank = createBlankDesign(profile, { catalogue: product, name: 'Homepage showcase' });
  if (item.template) {
    const { TEMPLATE_DEFINITIONS } = await import('@/features/studio/templates/data');
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const template = buildCatalogue(TEMPLATE_DEFINITIONS).templates.find((t) => t.id === item.template);
    if (template) return applyTemplate(blank, template, templateTargets(template, blank, blank.surfaces[0]!.id, 'both'), 'replace', createId);
  }
  // The placeholder goes on the first side only, as a customer's first design would.
  return { ...blank, surfaces: blank.surfaces.map((surface, index) => (index === 0 ? placeholderSide(surface) : surface)) };
}

type Load = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; document: DesignDocument; product: Product; profile: Parameters<typeof createBlankDesign>[0] };

/** The stage is keyed by product, so each product starts from "loading". */
function useShowcaseDesign(item: ShowcaseItem): Load {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      const [product, profile] = await Promise.all([catalogueApi.getProduct(item.slug, controller.signal), studioApi.getProfile(item.slug, controller.signal)]);
      if (!product || !profile) throw new Error(`No product or Studio profile for ${item.slug}`);
      const document = await sampleDesign(item, product, profile, controller.signal);
      if (!controller.signal.aborted) setLoad({ status: 'ready', document, product, profile });
    })().catch(() => !controller.signal.aborted && setLoad({ status: 'failed' }));
    return () => controller.abort();
  }, [item]);
  return load;
}

/**
 * Flat pieces (cards, labels) face the camera at first, which hides that they are 3D. Once drawn,
 * press the preview's own "3/4 view" control, as a visitor would; products without one are left as they are.
 */
function useThreeQuarterView(frame: React.RefObject<HTMLDivElement | null>, drawn: boolean) {
  useEffect(() => {
    if (!drawn) return;
    let tries = 0;
    let timer = 0;
    const find = () => [...(frame.current?.querySelectorAll('button') ?? [])].find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim() === '3/4 view');
    // A moment after the first frame, so the preview's camera rig exists.
    const start = window.setTimeout(() => {
      timer = window.setInterval(() => {
        const button = find();
        if (button || ++tries > 20) window.clearInterval(timer);
        button?.click();
      }, 250);
    }, 700);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, [frame, drawn]);
}

export interface ShowcaseStageProps {
  item: ShowcaseItem;
  reducedMotion: boolean;
  /** The 3D view could not be drawn: show the picture instead. */
  onFallback(): void;
}

function Drawing({ document, product, profile, reducedMotion, onFallback }: { document: DesignDocument; product: Product; profile: Parameters<typeof createBlankDesign>[0]; reducedMotion: boolean; onFallback(): void }) {
  const ready = usePreviewReady(document.surfaces);
  const frame = useRef<HTMLDivElement>(null);
  const appearance = useMemo(() => {
    const state = preview3DFor(profile)?.state(product, document.product.configuration);
    return state?.status === 'ready' ? state.appearance : null;
  }, [profile, product, document]);
  useEffect(() => {
    if (!appearance) onFallback();
  }, [appearance, onFallback]);
  useThreeQuarterView(frame, ready && appearance !== null);
  if (!appearance) return null;
  return (
    <div ref={frame} className="absolute inset-0">
      <Preview3DSlot appearance={appearance} surfaces={document.surfaces} sideId={document.surfaces[0]!.id} ready={ready} reducedMotion={reducedMotion} onFallback={onFallback} />
    </div>
  );
}

export default function ShowcaseStage({ item, reducedMotion, onFallback }: ShowcaseStageProps) {
  const load = useShowcaseDesign(item);
  useEffect(() => {
    if (load.status === 'failed') onFallback();
  }, [load.status, onFallback]);
  if (load.status !== 'ready') return null;
  return <Drawing document={load.document} product={load.product} profile={load.profile} reducedMotion={reducedMotion} onFallback={onFallback} />;
}
