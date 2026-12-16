import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { categories } from '@/lib/catalogue/navigation';
import { cn } from '@/lib/cn';

/** The triangle from the Aaraprint logo, used as the separator. */
function Mark() {
  return (
    <svg viewBox="0 0 10 9" className="size-3.5 shrink-0 fill-home-orange md:size-5">
      <path d="M5 0l5 9H0z" />
    </svg>
  );
}

/**
 * A navy band of the catalogue's category names under the hero, drifting slowly sideways. It holds
 * still when the visitor asks for less motion, while hovered, and after the pause button (WCAG 2.2.2).
 * The names are decorative: the next section links to the same categories.
 */
export function CategoryMarquee() {
  const [paused, setPaused] = useState(false);
  return (
    <div data-testid="category-marquee" className={cn('home-marquee relative overflow-hidden bg-home-accent', paused && 'is-paused')}>
      <div aria-hidden="true" className="home-marquee-track flex w-max py-5 select-none md:py-7">
        {[0, 1].map((copy) => (
          <ul key={copy} className="flex shrink-0 items-center">
            {categories.map((category, index) => (
              <li key={category.slug} className="flex items-center gap-7 pr-7 md:gap-11 md:pr-11">
                <span
                  className={cn(
                    'headline text-[1.375rem] leading-none font-[800] tracking-[-0.01em] whitespace-nowrap md:text-[2.25rem]',
                    // Every other name is drawn in outline. The fill (the band's navy) is painted over the
                    // stroke, so only its outer half shows and the variable font's overlapping contours don't.
                    index % 2 ? 'text-home-accent [paint-order:stroke_fill] [-webkit-text-stroke:2.5px_var(--color-home-canvas)]' : 'text-home-canvas',
                  )}
                >
                  {category.name}
                </span>
                <Mark />
              </li>
            ))}
          </ul>
        ))}
      </div>
      {/* The names fade in and out at the edges; the pause button sits in the right-hand fade. */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-linear-to-r from-home-accent to-transparent md:w-24" />
      <div className="absolute inset-y-0 right-0 flex items-center bg-linear-to-l from-home-accent from-55% to-transparent pr-3 pl-14 md:pr-5 md:pl-24">
        <button
          type="button"
          aria-pressed={paused}
          onClick={() => setPaused((p) => !p)}
          className="home-marquee-toggle grid size-9 place-items-center rounded-full border border-home-canvas/30 bg-home-accent text-home-canvas transition-colors hover:border-home-canvas focus-visible:border-home-canvas"
        >
          {paused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
          <span className="sr-only">{paused ? 'Play the category band' : 'Pause the category band'}</span>
        </button>
      </div>
    </div>
  );
}
