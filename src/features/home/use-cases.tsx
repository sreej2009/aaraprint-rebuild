import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { USE_CASES } from './content';
import { HomePicture } from './home-image';
import { SectionHeading } from './ui';

/** Two wide tiles, then three tall ones on desktop; one wide and a 2 × 2 grid on smaller screens. */
const LAYOUT = [
  'col-span-2 aspect-[16/10] lg:col-span-3',
  'aspect-[4/5] lg:col-span-3 lg:aspect-[16/10]',
  'aspect-[4/5] lg:col-span-2',
  'aspect-[4/5] lg:col-span-2',
  'aspect-[4/5] lg:col-span-2',
];

export function UseCases() {
  return (
    <section id="inspiration" aria-labelledby="inspiration-heading" className="border-t border-home-line bg-home-canvas">
      <div className="container-page py-16 md:py-24">
        <SectionHeading
          id="inspiration-heading"
          eyebrow="Inspiration"
          title="Made for the way you work and celebrate."
          intro="Ideas to start from, whether you’re printing for a team of one or a team of hundreds."
        />
        <ul className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-6">
          {USE_CASES.map((tile, index) => (
            <li key={tile.title} className={cn('relative', LAYOUT[index])}>
              <Link to={tile.href} className="group block size-full overflow-hidden rounded-lg">
                <HomePicture image={tile.image} tone={tile.tone} decorative zoom className="size-full" />
                <span className="absolute inset-x-2 bottom-2 flex items-start justify-between gap-3 rounded-md bg-home-canvas p-3 md:inset-x-3 md:bottom-3 md:p-4">
                  <span className="flex flex-col gap-1">
                    <span className="text-body font-semibold text-home-ink md:text-lead">{tile.title}</span>
                    <span className="hidden text-body-sm text-home-ink-muted sm:block">{tile.text}</span>
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-home-ink transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
