import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router';
import { categories, categoryHref } from '@/lib/catalogue/navigation';
import { cn } from '@/lib/cn';
import { DISCOVERY } from './content';
import { HomePicture } from './home-image';
import { SectionHeading } from './ui';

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
            <Link to="/categories/view-all" className="inline-flex shrink-0 items-center gap-1.5 text-body font-semibold text-home-ink hover:underline">
              All {totalProducts} products <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
          }
        />
        <ul className="grid grid-flow-dense grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-5 md:gap-y-10">
          {DISCOVERY.map((tile, index) => {
            const lead = index === 0;
            return (
              <li key={tile.title} className={cn(lead && 'col-span-2 md:row-span-2')}>
                <Link to={tile.href} className="group flex h-full flex-col gap-3.5">
                  <HomePicture
                    image={tile.image}
                    tone={tile.tone}
                    decorative
                    zoom
                    className={cn('rounded-md', lead ? 'aspect-[4/3] md:aspect-auto md:min-h-0 md:flex-1' : 'aspect-[4/3]')}
                    imgClassName={tile.image.cutout ? (lead ? 'p-[12%]' : 'p-[14%]') : undefined}
                  />
                  <span className="flex items-start justify-between gap-3">
                    <span className="flex flex-col gap-1">
                      <span className={cn('font-semibold tracking-[-0.01em] text-home-ink', lead ? 'text-[1.375rem] md:text-[1.625rem]' : 'text-[1.0625rem]')}>{tile.title}</span>
                      <span className={cn('text-body-sm text-home-ink-muted', !lead && 'hidden sm:block')}>{tile.text}</span>
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="mt-1 size-5 shrink-0 text-home-ink transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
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
              <Link key={category.slug} to={categoryHref(category.slug)} className="font-medium text-home-ink underline decoration-home-line underline-offset-4 hover:decoration-home-ink">
                {category.name}
              </Link>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}
