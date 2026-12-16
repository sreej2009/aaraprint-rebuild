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
        <div className="relative grid gap-10 overflow-hidden rounded-lg bg-home-orange-soft px-6 py-14 md:px-12 md:py-20 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-16 lg:px-16">
          <h2 id="cta-heading" className={cn(titleClasses, 'text-home-ink')}>
            Ready to create something <span className="text-home-orange-strong italic">yours?</span>
          </h2>
          <div className="flex flex-col gap-6">
            <p className="text-lead text-home-ink">Pick a product, add your design and see it before it prints.</p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link to="/categories/view-all" className={cta.primary}>
                Explore Products <ArrowRight aria-hidden="true" className="size-4.5" />
              </Link>
              <Link to={productHref(CUSTOMISE_SLUG)} className={cta.secondary}>
                Start Customising
              </Link>
            </div>
            <Link to="/contact" className="w-fit text-body-sm font-semibold text-home-ink underline decoration-home-ink/30 underline-offset-4 hover:decoration-home-ink">
              Printing for a business or in bulk? Talk to us
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
