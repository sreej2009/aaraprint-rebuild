import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { cta, titleClasses } from './styles';

export function ClosingCta() {
  return (
    <section aria-labelledby="cta-heading" className="bg-home-canvas">
      <div className="container-page py-16 md:py-24">
        <div className="grid gap-10 rounded-lg bg-home-orange-soft px-6 py-14 md:px-12 md:py-16 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-16 lg:px-16 lg:py-20">
          <h2 id="cta-heading" className={cn(titleClasses, 'text-home-accent')}>
            Ready to create something <span className="text-home-orange">yours?</span>
          </h2>
          <div className="flex flex-col gap-6">
            <p className="text-lead text-home-ink">Pick a product, add your design and see it before it prints.</p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link to="/categories/view-all" className={cta.primary}>
                Explore Products <ArrowRight aria-hidden="true" className="size-4.5" />
              </Link>
              <Link to="/contact" className={cta.secondary}>
                Bulk & business orders
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
