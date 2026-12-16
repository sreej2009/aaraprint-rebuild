import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { categories, categoryHref } from '@/lib/catalogue/navigation';
import { cn } from '@/lib/cn';
import { DISCOVERY, tileProductCount } from './content';
import { HomePicture } from './home-image';
import { ArrowBadge, SectionHeading } from './ui';

const totalProducts = categories.reduce((sum, c) => sum + c.productCount, 0);

/** Ranges the nine tiles don't lead to, so every category is one click from the homepage. */
const otherCategories = categories.filter((category) => !DISCOVERY.some((tile) => tile.href.split('?')[0] === categoryHref(category.slug)));

export function CategoryDiscovery() {
  return (
    <section id="categories" aria-labelledby="categories-heading" className="border-t border-home-line bg-home-canvas">
      <div className="container-page py-16 md:py-24">
        <SectionHeading
          id="categories-heading"
          eyebrow="Shop by category"
          title="Something for every idea."
          intro="Everyday essentials and keepsakes, all made to your design."
          action={
            <Link to="/categories/view-all" className="inline-flex shrink-0 items-center gap-1.5 text-body font-semibold text-home-accent underline decoration-home-orange decoration-2 underline-offset-[6px] hover:decoration-home-accent">
              All {totalProducts} products <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
          }
        />
        <ul className="home-rail pb-2 md:mx-0 md:grid md:grid-flow-dense md:grid-cols-4 md:gap-x-5 md:gap-y-10 md:overflow-visible md:px-0 md:pb-0">
          {DISCOVERY.map((tile, index) => {
            const lead = index === 0;
            const count = tileProductCount(tile.href);
            return (
              <li key={tile.title} className={cn('w-[70%] sm:w-[44%] md:w-auto', lead && 'md:col-span-2 md:row-span-2')}>
                <Link to={tile.href} className="group relative flex h-full flex-col gap-3.5">
                  <HomePicture
                    image={tile.image}
                    tone={tile.tone}
                    decorative
                    zoom
                    className={cn('rounded-md transition-shadow duration-500 ease-standard group-hover:shadow-[0_22px_44px_-26px_rgb(18_28_96/0.5)]', lead ? 'aspect-[5/4] md:aspect-auto md:min-h-0 md:flex-1' : 'aspect-[5/4] md:aspect-[4/3]')}
                    imgClassName={tile.image.cutout ? (lead ? 'p-[12%]' : 'p-[14%]') : undefined}
                  />
                  {count !== null && (
                    <span aria-hidden="true" className="absolute top-2.5 left-2.5 rounded-full bg-home-canvas/90 px-2.5 py-1 text-caption font-semibold text-home-accent tabular-nums backdrop-blur-sm md:top-3.5 md:left-3.5">
                      {count} {count === 1 ? 'product' : 'products'}
                    </span>
                  )}
                  <span className="flex items-start justify-between gap-3">
                    <span className="flex flex-col gap-1">
                      <span aria-hidden="true" className="text-caption font-semibold tracking-[0.08em] text-home-orange-strong tabular-nums">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className={cn('headline leading-tight font-[750] tracking-[-0.015em] text-home-accent', lead ? 'text-[1.25rem] md:text-[2rem]' : 'text-[1.125rem] md:text-[1.25rem]')}>{tile.title}</span>
                      <span className="text-body-sm text-home-ink-muted">{tile.text}</span>
                    </span>
                    <ArrowBadge className="mt-5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        {otherCategories.length > 0 && (
          <p className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-home-line pt-6 text-body text-home-ink-muted">
            <span>Also in the catalogue:</span>
            {otherCategories.map((category) => (
              <Link key={category.slug} to={categoryHref(category.slug)} className="font-medium text-home-accent underline decoration-home-line underline-offset-4 hover:decoration-home-orange">
                {category.name}
              </Link>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}
