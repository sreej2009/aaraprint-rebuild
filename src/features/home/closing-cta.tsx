import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { productHref } from '@/features/catalogue/links';
import { cn } from '@/lib/cn';
import { CUSTOMISE_SLUG } from './hero';
import { cta, titleClasses } from './styles';

/** Section J. */
export function ClosingCta() {
  return (
    <section aria-labelledby="cta-heading" className="bg-home-canvas">
      <div className="container-page py-16 md:py-24">
        <div className="relative isolate grid gap-10 overflow-hidden rounded-lg bg-home-accent px-6 py-14 text-home-canvas md:px-12 md:py-20 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-16 lg:px-16">
          {/* The orange ring of the Design Studio band: a quarter of it, in the corner, clear of the text. */}
          <span aria-hidden="true" className="absolute -right-16 -bottom-16 -z-10 aspect-square w-32 rounded-full border-[16px] border-home-orange md:-right-28 md:-bottom-28 md:w-56 md:border-[28px]" />
          <h2 id="cta-heading" className={cn(titleClasses, 'text-home-canvas')}>
            Ready to create something <span className="text-home-orange">yours?</span>
          </h2>
          <div className="flex flex-col gap-6">
            <p className="text-lead text-home-on-accent-muted">Pick a product, add your design and see it before it prints.</p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link to="/categories/view-all" className={cta.light}>
                Explore Products <ArrowRight aria-hidden="true" className="size-4.5" />
              </Link>
              <Link to={productHref(CUSTOMISE_SLUG)} className={cta.outlineLight}>
                Start Customising
              </Link>
            </div>
            <Link to="/contact" className="w-fit text-body-sm font-semibold text-home-orange-light underline decoration-home-orange-light/40 underline-offset-4 hover:decoration-home-orange-light">
              Printing for a business or in bulk? Talk to us
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
