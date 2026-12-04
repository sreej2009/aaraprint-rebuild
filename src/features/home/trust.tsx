import { ArrowRight, PenLine, RefreshCcw, ShieldCheck, Truck } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { titleClasses } from './styles';

/** Only the promises the site already makes (footer, shipping and refund pages); nothing new is claimed here. */
const PROMISES = [
  { Icon: PenLine, title: 'Design it online', text: 'Use the Design Studio in your browser, or upload a print-ready file.' },
  { Icon: Truck, title: 'Free shipping over ₹1,999', text: 'A flat ₹99 below that, delivered across India.' },
  { Icon: RefreshCcw, title: 'Free reprint if it’s wrong', text: 'Tell us within 7 days and we’ll put it right.' },
  { Icon: ShieldCheck, title: 'Every file checked', text: 'We review every design before it goes to print.' },
];

/** The ordering promises on a navy band in the logo's colours. */
export function Trust() {
  return (
    <section aria-labelledby="trust-heading" className="relative overflow-hidden bg-home-accent text-home-canvas">
      {/* A thin orange rule along the top edge, as in the logo. */}
      <div aria-hidden="true" className="h-1 w-full bg-home-orange" />
      <div className="container-page py-16 md:py-24">
        <div className="mb-12 flex flex-col gap-6 md:mb-16 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
          <div className="flex max-w-2xl flex-col gap-4">
            <p className="inline-flex items-center gap-2.5 text-body-sm font-medium text-home-on-accent-muted">
              <span aria-hidden="true" className="h-0.5 w-6 rounded-full bg-home-orange" />
              Ordering with Aaraprint
            </p>
            <h2 id="trust-heading" className={cn(titleClasses, 'text-home-canvas')}>
              Simple to order. <span className="text-home-orange">Careful</span> to print.
            </h2>
          </div>
          <div className="flex max-w-sm flex-col items-start gap-4">
            <p className="text-lead text-home-on-accent-muted">No surprises: here’s what every order comes with.</p>
            <Link to="/shipping" className="inline-flex items-center gap-1.5 text-body font-semibold text-home-canvas underline decoration-home-orange decoration-2 underline-offset-[6px] hover:decoration-home-canvas">
              Shipping & delivery details <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
          </div>
        </div>

        <ol className="grid gap-px overflow-hidden rounded-lg bg-home-canvas/12 sm:grid-cols-2 lg:grid-cols-4">
          {PROMISES.map(({ Icon, title, text }, index) => (
            <li key={title} className="group flex flex-col gap-5 bg-home-accent p-6 transition-colors duration-300 hover:bg-home-accent-hover md:p-8">
              <div className="flex items-center justify-between">
                <span className="grid size-12 place-items-center rounded-full bg-home-orange text-home-canvas transition-transform duration-300 ease-standard group-hover:-rotate-6">
                  <Icon aria-hidden="true" className="size-5.5" />
                </span>
                {/* A large ghost numeral, drawn by CSS so it stays decorative. */}
                <span
                  aria-hidden="true"
                  data-step={String(index + 1).padStart(2, '0')}
                  className="font-sans text-[2rem] leading-none font-semibold tracking-[-0.04em] text-home-canvas/15 tabular-nums before:content-[attr(data-step)]"
                />
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="font-sans text-[1.1875rem] leading-snug font-semibold text-home-canvas">{title}</h3>
                <p className="text-body text-home-on-accent-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
