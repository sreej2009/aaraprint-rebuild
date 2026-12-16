import { ArrowRight, PenLine, RefreshCcw, Truck } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { productHref } from '@/features/catalogue/links';
import { usePrefersReducedMotion, webglAvailable } from '@/features/studio/preview-3d/support';
import { cn } from '@/lib/cn';
import { cta } from './styles';
import { Eyebrow } from './ui';

const HeroScene = lazy(() => import('./hero-3d/hero-scene'));

/** The product the hero's "Start Customising" opens: its page has the Design Studio's "Start designing". */
export const CUSTOMISE_SLUG = 'business-card-standard';

/** A picture of the 3D scene at rest (scripts/home/capture-hero.mjs), shown first and wherever 3D isn't drawn. */
export const HERO_STILL = `${import.meta.env.BASE_URL}home/hero-composition.webp`;
const HERO_STILL_ALT = 'Printed products made with your design: a kraft paper bag, an A5 flyer, a tri-fold brochure, a printed box, a mug, business cards and a roll of labels';

/** Only promises the site already makes (shipping and refund pages). */
const SUPPORT = [
  { Icon: PenLine, text: 'Design online, see it before it prints' },
  { Icon: Truck, text: 'Free shipping over ₹1,999' },
  { Icon: RefreshCcw, text: 'Free reprint if it’s wrong' },
];

declare global {
  interface Window {
    /** Set by the still-picture capture: draw the 3D scene at rest, without motion. */
    __AARAPRINT_HERO_STILL__?: boolean;
  }
}

/**
 * When to draw the 3D scene over the still picture: wide screens with WebGL, no "reduce motion", no
 * data saver; after the page is idle, so the text, the picture and the rest of the page come first.
 */
function useLiveScene() {
  const reducedMotion = usePrefersReducedMotion();
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (reducedMotion) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!window.matchMedia('(min-width: 768px)').matches || saveData || !webglAvailable()) return;
    let cancelled = false;
    const start = () => {
      // The textures use the page's fonts: wait for them, so the first frame is the final one.
      Promise.all([document.fonts.load('400 100px "Fraunces Variable"'), document.fonts.load('600 40px "Inter Variable"')])
        .catch(() => {})
        .then(() => !cancelled && setLive(true));
    };
    const idle = window.requestIdleCallback?.(start, { timeout: 2500 }) ?? window.setTimeout(start, 900);
    return () => {
      cancelled = true;
      window.cancelIdleCallback?.(idle);
      window.clearTimeout(idle);
    };
  }, [reducedMotion]);
  return live && !reducedMotion;
}

/** Whether the element is on screen (the 3D scene stops drawing when it isn't). */
function useOnScreen<T extends Element>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { rootMargin: '80px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, visible] as const;
}

function HeroVisual() {
  const live = useLiveScene();
  const [ref, onScreen] = useOnScreen<HTMLDivElement>();
  const [drawn, setDrawn] = useState(false);
  const still = typeof window !== 'undefined' && window.__AARAPRINT_HERO_STILL__ === true;
  return (
    <div
      ref={ref}
      data-testid="hero-visual"
      data-scene={drawn ? '3d' : 'still'}
      className="home-hero-frame relative mx-auto aspect-[6/5] w-full max-w-[44rem] motion-safe:animate-[home-rise_900ms_var(--ease-standard)_120ms_both] lg:max-w-none"
    >
      <img src={HERO_STILL} alt={HERO_STILL_ALT} width={1320} height={1100} fetchPriority="high" decoding="async" className="absolute inset-0 size-full object-contain" />
      {live && (
        <div className={cn('absolute inset-0 transition-opacity duration-700 ease-standard', drawn ? 'opacity-100' : 'opacity-0')}>
          <Suspense fallback={null}>
            <HeroScene active={onScreen} still={still} onReady={() => setDrawn(true)} />
          </Suspense>
        </div>
      )}
    </div>
  );
}

export function Hero() {
  return (
    <section aria-labelledby="hero-heading" className="relative overflow-hidden bg-home-canvas">
      <div className="container-page grid items-center gap-8 pt-8 pb-14 md:gap-10 md:pt-12 md:pb-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-6 lg:pt-10 lg:pb-14">
        <div className="relative z-10 flex flex-col items-start gap-6 motion-safe:animate-[home-rise_700ms_var(--ease-standard)_both] md:gap-7">
          <Eyebrow>Custom printing & merchandise</Eyebrow>
          <h1 id="hero-heading" className="font-serif text-[clamp(3rem,1.4rem+6.4vw,6.25rem)] leading-[0.95] font-[450] tracking-[-0.035em] text-home-ink">
            Your ideas.
            <br />
            <span className="text-home-orange italic">Beautifully</span> printed.
          </h1>
          <p className="max-w-md text-[1.0625rem] leading-relaxed text-home-ink-muted md:text-[1.1875rem]">
            Business cards, packaging, mugs and more, designed by you in our online studio and printed with care.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link to="/categories/view-all" className={cta.primary}>
              Explore Products <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
            <Link to={productHref(CUSTOMISE_SLUG)} className={cta.secondary}>
              Start Customising
            </Link>
          </div>
          <ul aria-label="Ordering with Aaraprint" className="mt-1 flex flex-col gap-2.5 text-body-sm text-home-ink-muted sm:flex-row sm:flex-wrap sm:gap-x-6">
            {SUPPORT.map(({ Icon, text }) => (
              <li key={text} className="inline-flex items-center gap-2">
                <Icon aria-hidden="true" className="size-4 text-home-orange" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <HeroVisual />
      </div>
    </section>
  );
}
