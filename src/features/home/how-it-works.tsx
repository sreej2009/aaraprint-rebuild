import { Link } from 'react-router';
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
        <ol className="grid gap-px overflow-hidden rounded-lg border border-home-line bg-home-line sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="home-reveal flex flex-col gap-5 bg-home-canvas p-6 md:gap-10 md:p-8">
              <span aria-hidden="true" className="font-serif text-[3.5rem] leading-none font-[350] text-home-ink/25 tabular-nums">
                {index + 1}
              </span>
              <div className="flex flex-col gap-2">
                <h3 className="font-serif text-[1.5rem] leading-tight font-[450] tracking-[-0.015em] text-home-ink">
                  <span className="sr-only">Step {index + 1}: </span>
                  {step.title}
                </h3>
                <p className="text-body text-home-ink-muted">{step.text}</p>
                {index === STEPS.length - 1 && (
                  <Link to="/contact" className="mt-1 w-fit text-body-sm font-semibold text-home-ink underline decoration-home-line underline-offset-4 hover:decoration-home-ink">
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
