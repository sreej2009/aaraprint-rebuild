import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { HeaderSearch } from '@/components/shell';
import { HomePicture } from './home-image';
import { IMAGES } from './imagery';
import { TypedHeadline } from './typed-headline';
import { cta } from './styles';
import { Eyebrow } from './ui';

function Caption({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="absolute bottom-3 left-3 hidden rounded-full whitespace-nowrap sm:inline-block bg-home-canvas px-3 py-1 text-caption font-medium text-home-ink md:bottom-4 md:left-4">
      {children}
    </span>
  );
}

export function Hero() {
  return (
    <section aria-labelledby="hero-heading" className="bg-home-canvas">
      <div className="container-page grid gap-12 pt-10 pb-16 md:pt-14 md:pb-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-14 lg:pt-16 lg:pb-24">
        <div className="flex flex-col items-start gap-6 motion-safe:animate-fade-in md:gap-7">
          <Eyebrow>Custom printing, designed by you</Eyebrow>
          <TypedHeadline
            id="hero-heading"
            className="font-sans text-[clamp(3.5rem,1.6rem+7.6vw,7rem)] leading-[0.92] font-semibold tracking-[-0.045em] text-home-accent"
          />
          <p className="max-w-md text-[1.125rem] leading-relaxed text-home-ink-muted md:text-[1.25rem]">
            Turn your ideas into beautifully printed products. Design, personalize and bring your vision to life.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link to="/categories/view-all" className={cta.primary}>
              Explore Products <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
            <a href="#inspiration" className={cta.secondary}>
              Get Inspired
            </a>
          </div>
          <HeaderSearch className="mt-2 max-w-md [&_input]:h-12 [&_input]:border-home-line [&_input]:bg-home-canvas" />
        </div>

        <div className="grid aspect-[6/5] grid-cols-12 grid-rows-2 gap-3 md:gap-4">
          <div className="relative col-span-7 row-span-2">
            <HomePicture image={IMAGES.notebook} priority className="size-full rounded-lg" />
            <Caption>Custom notebooks</Caption>
          </div>
          <div className="relative col-span-5">
            <HomePicture image={IMAGES.bottleSage} tone="orange" priority className="size-full rounded-lg" imgClassName="px-2 pt-3" />
            <Caption>Insulated bottles</Caption>
          </div>
          <div className="relative col-span-5">
            <HomePicture image={IMAGES.cardsRaisedFoil} priority className="size-full rounded-lg" />
            <Caption>Raised-foil cards</Caption>
          </div>
        </div>
      </div>
    </section>
  );
}
