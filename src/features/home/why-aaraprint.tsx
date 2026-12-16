import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { categories } from '@/lib/catalogue/navigation';
import { cn } from '@/lib/cn';
import { titleClasses } from './styles';
import { Eyebrow } from './ui';

const totalProducts = categories.reduce((sum, c) => sum + c.productCount, 0);

/**
 * Only what the site already promises elsewhere (Design Studio, footer, shipping and refund pages);
 * the counts come from the catalogue. No ratings, customer numbers or certifications are claimed.
 */
const REASONS = [
  { title: 'Design it yourself', text: 'Add your text, photos and logo in the Design Studio, right in your browser, or start from one of its templates.' },
  { title: 'See it before it prints', text: 'Preview every side as it will be printed and trimmed. On selected products, turn it around in 3D.' },
  { title: 'A person checks every file', text: 'We review every design before it goes to print.' },
  { title: 'Free reprint if it’s wrong', text: 'Tell us within 7 days of delivery and we’ll reprint it free, or refund you in full.', href: '/refund-policy' },
  { title: 'Free shipping over ₹1,999', text: 'A flat ₹99 on smaller orders, delivered across India.', href: '/shipping' },
] as const;

/** Figures from the catalogue and the shipping and refund policies. */
const FIGURES = [
  { value: String(totalProducts), label: 'products to personalise' },
  { value: String(categories.length), label: 'categories, from cards to umbrellas' },
  { value: '7 days', label: 'to tell us, for a free reprint' },
  { value: '₹1,999', label: 'and up ships free' },
];

/** Navy first, plain between, the orange tint last. */
const FIGURE_TONES = [
  'bg-home-accent text-home-canvas [&_dt]:text-home-on-accent-muted',
  'bg-home-canvas text-home-accent [&_dt]:text-home-ink-muted',
  'bg-home-canvas text-home-accent [&_dt]:text-home-ink-muted',
  'bg-home-orange-soft text-home-orange-strong [&_dt]:text-home-ink-muted',
];

/** Section E: an editorial list rather than icon cards. */
export function WhyAaraprint() {
  return (
    <section aria-labelledby="why-heading" className="border-t border-home-line bg-home-canvas">
      <div className="container-page grid gap-10 py-16 md:gap-12 md:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <div className="flex flex-col gap-6 lg:sticky lg:top-28 lg:self-start">
          <Eyebrow>Why Aaraprint</Eyebrow>
          <h2 id="why-heading" className={cn(titleClasses, 'text-home-accent')}>
            Careful from the first proof to the <span className="text-home-orange">last box.</span>
          </h2>
          <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-home-line bg-home-line">
            {FIGURES.map((figure, index) => (
              <div key={figure.label} className={cn('flex flex-col gap-1.5 p-5 md:p-6', FIGURE_TONES[index] ?? FIGURE_TONES[1])}>
                {/* The label reads first; the figure is shown above it. */}
                <dt className="order-2 text-body-sm">{figure.label}</dt>
                <dd className="order-1 headline text-[2rem] leading-none font-[800] tracking-[-0.02em] tabular-nums md:text-[2.5rem]">{figure.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <ol className="home-rail min-w-0 pb-2 md:mx-0 md:flex md:flex-col md:gap-0 md:overflow-visible md:px-0 md:pb-0">
          {REASONS.map((reason, index) => (
            <li key={reason.title} className="home-reveal relative flex w-[80%] flex-col gap-3 rounded-lg border border-home-line bg-home-canvas p-5 md:grid md:w-auto md:grid-cols-[5rem_1fr] md:gap-x-4 md:gap-y-2 md:rounded-none md:border-x-0 md:border-b-0 md:bg-transparent md:p-0 md:py-9">
              <span aria-hidden="true" className="headline text-[1.75rem] leading-none font-[800] text-home-orange tabular-nums md:text-[2.25rem]">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="flex flex-col gap-2">
                <h3 className="headline text-[1.3125rem] leading-tight font-[750] tracking-[-0.015em] text-home-accent md:text-[1.625rem]">{reason.title}</h3>
                <p className="max-w-xl text-body text-home-ink-muted md:text-lead">{reason.text}</p>
                {'href' in reason && (
                  <Link to={reason.href} className="mt-1 inline-flex w-fit items-center gap-1.5 text-body-sm font-semibold text-home-accent underline decoration-home-orange underline-offset-4 hover:decoration-home-accent">
                    {reason.href === '/shipping' ? 'Shipping details' : 'Refund and reprint policy'} <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
