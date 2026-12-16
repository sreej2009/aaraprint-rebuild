import { ArrowRight, Box } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { productHref } from '@/features/catalogue/links';
import { usePrefersReducedMotion, webglAvailable } from '@/features/studio/preview-3d/support';
import { cn } from '@/lib/cn';
import { formatINR } from '@/lib/format';
import { HomePicture } from '../home-image';
import { cta } from '../styles';
import { SectionHeading } from '../ui';
import type { ShowcaseProduct } from './showcase-items';

const ShowcaseStage = lazy(() => import('./showcase-stage'));

const noSubscribe = () => () => {};

/** Starts the 3D view once the section is near the screen on wide screens; on phones (or with data saver) it waits to be asked. */
function useStageWanted() {
  const ref = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(false);
  // Unknown (null) while pre-rendering; the probe is cached after its first use.
  const capable = useSyncExternalStore(noSubscribe, webglAvailable, () => null);
  useEffect(() => {
    const ok = webglAvailable();
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const element = ref.current;
    if (!ok || saveData || !element || !window.matchMedia('(min-width: 768px)').matches || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setWanted(true);
        observer.disconnect();
      },
      { rootMargin: '300px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, wanted, capable, ask: () => setWanted(true) };
}

/** Section G: the Design Studio's own 3D preview, on a few products, with a sample design. */
export function Showcase3D({ products }: { products: ShowcaseProduct[] }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const reducedMotion = usePrefersReducedMotion();
  const { ref: stageRef, wanted, capable, ask } = useStageWanted();
  const current = products[index];
  const slug = current?.item.slug;
  const fallBack = useCallback(() => slug && setFailed((set) => new Set(set).add(slug)), [slug]);
  if (!current) return null;
  const live = wanted && capable && !failed.has(current.item.slug);

  return (
    <section id="studio-3d" aria-labelledby="showcase-heading" className="border-t border-home-line bg-home-canvas">
      <div className="container-page py-16 md:py-24">
        <SectionHeading
          id="showcase-heading"
          eyebrow="3D preview"
          title="Turn it around before it’s printed."
          intro="The same 3D preview you get in the Design Studio. Drag to turn it, zoom in on the details. Shown here with a sample design."
        />
        {/* On phones the stage sits between the tabs and the product details (the left column dissolves into the grid). */}
        <div className="grid gap-6 md:gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-12">
          <div className="contents lg:flex lg:flex-col lg:gap-8">
            <div role="tablist" aria-label="Products with a 3D preview" className="order-1 flex flex-wrap gap-2 lg:order-none lg:flex-col lg:gap-0">
              {products.map((product, i) => (
                <button
                  key={product.item.slug}
                  type="button"
                  role="tab"
                  id={`showcase-tab-${product.item.slug}`}
                  aria-selected={i === index}
                  aria-controls="showcase-panel"
                  onClick={() => setIndex(i)}
                  onKeyDown={(event) => {
                    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
                    if (!step) return;
                    event.preventDefault();
                    const next = (i + step + products.length) % products.length;
                    setIndex(next);
                    document.getElementById(`showcase-tab-${products[next]!.item.slug}`)?.focus();
                  }}
                  tabIndex={i === index ? 0 : -1}
                  className={cn(
                    'flex min-h-11 items-center justify-between gap-4 rounded-full border px-4 text-left text-body font-medium transition-colors lg:min-h-16 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:border-b lg:px-0',
                    i === index ? 'border-home-accent bg-home-accent text-home-canvas lg:border-home-line lg:bg-transparent lg:text-home-accent' : 'border-home-line text-home-ink-muted hover:text-home-accent',
                  )}
                >
                  <span className={cn('lg:headline lg:text-[1.375rem] lg:leading-none lg:font-[750] lg:tracking-[-0.02em]', i === index && 'lg:text-home-accent')}>{product.item.label}</span>
                  <span aria-hidden="true" className={cn('hidden size-2 rounded-full bg-home-orange lg:block', i === index ? 'opacity-100' : 'opacity-0')} />
                </button>
              ))}
            </div>
            <div className="order-3 flex flex-col items-start gap-3 lg:order-none">
              <p className="text-body-sm text-home-ink-muted">Shown on</p>
              <p className="headline text-[1.375rem] leading-tight font-[750] text-home-accent">{current.name}</p>
              <p className="flex items-center gap-3 text-body text-home-accent">
                <span className="inline-flex items-baseline gap-1 rounded-full bg-home-mist px-3 py-1 text-body-sm">
                  from <span className="text-body font-semibold tabular-nums">{formatINR(current.fromPriceCents)}</span>
                </span>
                {current.comingSoon && <span className="rounded-full bg-home-orange-soft px-2.5 py-0.5 text-caption font-semibold text-home-orange-strong">Coming soon</span>}
              </p>
              <Link to={productHref(current.item.slug)} className={cn(cta.secondary, 'mt-2')}>
                {current.comingSoon ? 'See the product' : 'Design your own'} <ArrowRight aria-hidden="true" className="size-4.5" />
              </Link>
            </div>
          </div>

          <div
            ref={stageRef}
            id="showcase-panel"
            role="tabpanel"
            aria-labelledby={`showcase-tab-${current.item.slug}`}
            data-testid="showcase-stage"
            data-live={live ? 'true' : 'false'}
            className="relative order-2 aspect-[4/3] overflow-hidden rounded-lg border border-home-line bg-home-mist lg:order-none"
          >
            {live && (
              <span aria-hidden="true" className="pointer-events-none absolute top-4 left-4 z-10 inline-flex items-center gap-2 rounded-full bg-home-canvas/90 px-3 py-1.5 text-caption font-semibold tracking-[0.12em] text-home-accent uppercase backdrop-blur-sm">
                <span className="size-1.5 rounded-full bg-home-orange motion-safe:animate-pulse" />
                Live 3D · drag to turn
              </span>
            )}
            {live ? (
              <Suspense fallback={null}>
                <ShowcaseStage key={current.item.slug} item={current.item} reducedMotion={reducedMotion} onFallback={fallBack} />
              </Suspense>
            ) : (
              <>
                {current.picture && <HomePicture image={current.picture} tone="mist" className="absolute inset-0" imgClassName={current.picture.cutout ? 'p-[10%]' : undefined} />}
                {capable && !failed.has(current.item.slug) && (
                  <button type="button" onClick={ask} className={cn(cta.primary, 'absolute bottom-5 left-1/2 -translate-x-1/2')}>
                    <Box aria-hidden="true" className="size-4.5" /> View in 3D
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
