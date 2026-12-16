import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { USE_CASES } from './content';
import { HomePicture } from './home-image';
import { ArrowBadge, SectionHeading } from './ui';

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
                <span className="absolute inset-x-2 bottom-2 flex items-start justify-between gap-3 rounded-md bg-home-canvas p-3 transition-colors duration-300 ease-standard group-hover:bg-home-accent group-focus-visible:bg-home-accent md:inset-x-3 md:bottom-3 md:p-4">
                  <span className="flex flex-col gap-1">
                    <span className="headline text-[1rem] leading-tight font-[750] text-home-accent transition-colors duration-300 group-hover:text-home-canvas group-focus-visible:text-home-canvas md:text-[1.25rem]">{tile.title}</span>
                    <span className="hidden text-body-sm text-home-ink-muted transition-colors duration-300 group-hover:text-home-on-accent-muted group-focus-visible:text-home-on-accent-muted sm:block">{tile.text}</span>
                  </span>
                  <ArrowBadge className="hidden group-hover:border-home-orange group-hover:bg-home-orange group-focus-visible:bg-home-orange sm:grid" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
