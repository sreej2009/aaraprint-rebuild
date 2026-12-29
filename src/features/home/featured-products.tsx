import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { availabilityOfProduct, useEditedSummaries } from '@/features/backoffice/product-edits';
import { productHref } from '@/features/catalogue/links';
import { categories } from '@/lib/catalogue/navigation';
import type { ProductSummary } from '@/lib/catalogue/types';
import { cn } from '@/lib/cn';
import { formatINR } from '@/lib/format';
import { HomePicture } from './home-image';
import { rightsOf, type HomeImage } from './imagery';
import { SectionHeading } from './ui';

const categoryName = (slug: string | null) => categories.find((c) => c.slug === slug)?.name ?? '';

function pictureOf(product: ProductSummary): HomeImage | null {
  const rights = product.image ? rightsOf(product.image.src) : null;
  if (!product.image || !rights) return null;
  return { src: product.image.src, alt: product.image.alt || product.name, rights, cutout: product.image.kind === 'mockup' || product.image.kind === 'render' };
}

function Price({ product }: { product: ProductSummary }) {
  return (
    <p className="inline-flex w-fit items-baseline gap-1 rounded-full bg-home-mist px-3 py-1 text-body-sm text-home-accent">
      <span>from</span>{' '}
      <span className="text-body font-semibold tabular-nums">{formatINR(product.fromPriceCents)}</span>
    </p>
  );
}

function ProductLink({ product, className }: { product: ProductSummary; className?: string }) {
  return (
    <Link to={productHref(product.slug)} className={cn('after:absolute after:inset-0 after:content-[""] group-hover:underline', className)}>
      {product.name}
    </Link>
  );
}

/** An editorial showcase: one product large, the rest as a list beside it. Data and prices come straight from the catalogue. */
export function FeaturedProducts({ products: published }: { products: ProductSummary[] }) {
  const products = useEditedSummaries(published).filter((p) => availabilityOfProduct(p) === 'available');
  const [lead, ...rest] = products;
  if (!lead) return null;
  const leadPicture = pictureOf(lead);

  return (
    <section aria-labelledby="bestsellers-heading" className="border-t border-home-line bg-home-canvas">
      <div className="container-page py-16 md:py-24">
        <SectionHeading
          id="bestsellers-heading"
          eyebrow="Featured products"
          title="Picked to personalise."
          action={
            <Link to="/categories/view-all" className="inline-flex shrink-0 items-center gap-1.5 text-body font-semibold text-home-accent underline decoration-home-orange decoration-2 underline-offset-[6px] hover:decoration-home-accent">
              Browse the catalogue <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
          }
        />
        <div className="grid gap-8 md:gap-12 lg:grid-cols-12 lg:gap-14">
          <article className="group relative flex flex-col gap-6 lg:col-span-7">
            {leadPicture && <HomePicture image={leadPicture} tone="canvas" decorative zoom className="aspect-[16/10] rounded-lg lg:aspect-[5/4]" imgClassName="object-cover" />}
            <div className="flex flex-col gap-2.5 md:flex-row md:items-end md:justify-between md:gap-10">
              <div className="flex max-w-lg flex-col gap-2">
                <p className="text-caption font-semibold tracking-[0.08em] text-home-orange-strong uppercase">{categoryName(lead.categorySlug)}</p>
                <h3 className="headline text-[clamp(1.5rem,1.1rem+1.2vw,2.125rem)] leading-tight font-[750] tracking-[-0.02em] text-home-accent">
                  <ProductLink product={lead} />
                </h3>
                <p className="text-body text-home-ink-muted">{lead.shortDescription}</p>
              </div>
              <Price product={lead} />
            </div>
          </article>

          <ul className="home-rail min-w-0 pb-2 sm:mx-0 sm:flex-col sm:gap-0 sm:overflow-visible sm:px-0 sm:pb-0 lg:col-span-5">
            {rest.map((product) => {
              const picture = pictureOf(product);
              return (
                <li key={product.slug} className="w-[62%] sm:w-auto sm:border-t sm:border-home-line sm:py-6 sm:first:border-t-0 sm:first:pt-0 sm:last:pb-0 lg:first:border-t lg:first:pt-6">
                  <article className="group relative flex flex-col gap-3 sm:grid sm:grid-cols-[10rem_1fr] sm:items-center sm:gap-5 lg:grid-cols-[9rem_1fr] xl:grid-cols-[11rem_1fr]">
                    {picture ? (
                      <HomePicture image={picture} tone="sand" decorative zoom className="aspect-square rounded-md" imgClassName={picture.cutout ? 'p-[12%]' : undefined} />
                    ) : (
                      <div aria-hidden="true" className="aspect-square rounded-md bg-home-sand" />
                    )}
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <p className="text-caption font-semibold tracking-[0.08em] text-home-orange-strong uppercase">{categoryName(product.categorySlug)}</p>
                      <h3 className="headline text-[1.125rem] leading-snug font-[700] tracking-[-0.01em] text-home-accent">
                        <ProductLink product={product} />
                      </h3>
                      <p className="hidden text-body-sm text-home-ink-muted sm:block">
                        <span className="line-clamp-2">{product.shortDescription}</span>
                      </p>
                      <Price product={product} />
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
