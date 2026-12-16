import { ArrowRight, LayoutGrid, PackageCheck, PenTool, ScanEye, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { productHref } from '@/features/catalogue/links';
import { categories } from '@/lib/catalogue/navigation';
import { cn } from '@/lib/cn';
import { CUSTOMISE_SLUG } from './hero';
import { SectionHeading } from './ui';

const totalProducts = categories.reduce((sum, c) => sum + c.productCount, 0);

interface Step {
  title: string;
  text: string;
  icon: LucideIcon;
  link: { label: string; to: string };
}

/**
 * Section H. The last step says what ordering is today: the cart works, but online checkout is being
 * rebuilt (cart-page.tsx), so the order is confirmed with us. Update it when checkout returns.
 */
const STEPS: readonly Step[] = [
  { title: 'Choose', text: 'Pick a product, then its size, paper or finish. Prices update as you choose.', icon: LayoutGrid, link: { label: `Browse ${totalProducts} products`, to: '/categories/view-all' } },
  { title: 'Customise', text: 'Design it in the Studio, starting from a template or a blank page.', icon: PenTool, link: { label: 'Start customising', to: productHref(CUSTOMISE_SLUG) } },
  { title: 'Review the preview', text: 'Check every side, fix what the print check flags, then approve your design.', icon: ScanEye, link: { label: 'See the 3D preview', to: '#studio-3d' } },
  { title: 'Place your order', text: 'Add it to your cart. Online checkout is being rebuilt, so for now we confirm your order with you directly.', icon: PackageCheck, link: { label: 'Contact us to order', to: '/contact' } },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-heading" className="border-t border-home-line bg-home-sand/60">
      <div className="container-page py-16 md:py-24">
        <SectionHeading
          id="how-heading"
          eyebrow="How it works"
          title="Four steps from idea to print."
          intro="All of it in your browser, and a person checks your file before it prints."
        />
        <ol className="home-rail pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-4 sm:gap-y-10 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
          {STEPS.map((step, index) => {
            const last = index === STEPS.length - 1;
            const Icon = step.icon;
            return (
              <li key={step.title} className="home-reveal group relative flex w-[84%] flex-col gap-5 sm:w-auto">
                {/* A numbered stop on a line that runs on to the next step, drawn in orange as it scrolls into view. */}
                <div aria-hidden="true" className="flex items-center gap-4">
                  <span className="headline grid size-14 shrink-0 place-items-center rounded-full bg-home-accent text-[1.25rem] font-[800] text-home-canvas tabular-nums ring-4 ring-home-sand transition-colors duration-300 ease-standard group-hover:bg-home-orange">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className={cn('relative h-0.5 flex-1 overflow-hidden rounded-full bg-home-accent/15', last ? 'invisible' : 'lg:-mr-4')}>
                    <span className="home-draw absolute inset-0 bg-linear-to-r from-home-orange to-home-accent/40" />
                  </span>
                </div>
                <div
                  className={cn(
                    'flex flex-1 flex-col gap-4 rounded-lg border p-6 transition duration-300 ease-standard motion-safe:group-hover:-translate-y-1 md:p-7',
                    last
                      ? 'border-home-accent bg-home-accent text-home-canvas group-hover:shadow-[0_24px_48px_-24px_rgb(18_28_96/0.7)]'
                      : 'border-home-line bg-home-canvas group-hover:border-home-accent/30 group-hover:shadow-[0_24px_48px_-28px_rgb(18_28_96/0.45)]',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-12 place-items-center rounded-md transition-colors duration-300 ease-standard',
                      last ? 'bg-home-canvas/10 text-home-orange-light' : 'bg-home-orange-soft text-home-orange-strong group-hover:bg-home-orange group-hover:text-home-canvas',
                    )}
                  >
                    <Icon className="size-5.5" strokeWidth={1.75} />
                  </span>
                  <h3 className={cn('headline text-[1.375rem] leading-tight font-[750] tracking-[-0.015em] md:text-[1.5rem]', last ? 'text-home-canvas' : 'text-home-accent')}>
                    <span className="sr-only">Step {index + 1}: </span>
                    {step.title}
                  </h3>
                  <p className={cn('flex-1 text-body', last ? 'text-home-on-accent-muted' : 'text-home-ink-muted')}>{step.text}</p>
                  <Link
                    to={step.link.to}
                    className={cn(
                      'mt-1 inline-flex w-fit items-center gap-1.5 text-body-sm font-semibold underline underline-offset-4',
                      last ? 'text-home-orange-light decoration-home-orange-light/40 hover:decoration-home-orange-light' : 'text-home-accent decoration-home-orange hover:decoration-home-accent',
                    )}
                  >
                    {step.link.label} <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
