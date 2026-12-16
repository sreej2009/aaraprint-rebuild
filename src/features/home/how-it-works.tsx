import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { SectionHeading } from './ui';

/**
 * Section H. The last step says what ordering is today: the cart works, but online checkout is being
 * rebuilt (cart-page.tsx), so the order is confirmed with us. Update it when checkout returns.
 */
const STEPS = [
  { title: 'Choose', text: 'Pick a product, then its size, paper or finish. Prices update as you choose.' },
  { title: 'Customise', text: 'Design it in the Studio, starting from a template or a blank page.' },
  { title: 'Review the preview', text: 'Check every side, fix what the print check flags, then approve your design.' },
  { title: 'Place your order', text: 'Add it to your cart. Online checkout is being rebuilt, so for now we confirm your order with you directly.' },
] as const;

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-heading" className="border-t border-home-line bg-home-sand/60">
      <div className="container-page py-16 md:py-24">
        <SectionHeading id="how-heading" eyebrow="How it works" title="Four steps from idea to print." />
        <ol className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="home-reveal group flex flex-col gap-6">
              {/* A numbered stop on a line that runs on to the next step. */}
              <div aria-hidden="true" className="flex items-center gap-4">
                <span className="headline grid size-14 shrink-0 place-items-center rounded-full bg-home-accent text-[1.25rem] font-[800] text-home-canvas tabular-nums transition-colors duration-300 ease-standard group-hover:bg-home-orange">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {/* On wide screens it runs across the gap to the next step; the last step has none. */}
                <span className={cn('h-0.5 flex-1 rounded-full bg-linear-to-r from-home-accent/50 to-home-accent/15', index === STEPS.length - 1 ? 'lg:invisible' : 'lg:-mr-8')} />
              </div>
              <div className="flex flex-col gap-2.5">
                <h3 className="headline text-[1.375rem] leading-tight font-[750] tracking-[-0.015em] text-home-accent md:text-[1.5rem]">
                  <span className="sr-only">Step {index + 1}: </span>
                  {step.title}
                </h3>
                <p className="text-body text-home-ink-muted">{step.text}</p>
                {index === STEPS.length - 1 && (
                  <Link to="/contact" className="mt-1 w-fit text-body-sm font-semibold text-home-accent underline decoration-home-orange underline-offset-4 hover:decoration-home-accent">
                    Contact us to order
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
