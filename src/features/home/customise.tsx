import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { productHref } from '@/features/catalogue/links';
import { cn } from '@/lib/cn';
import { CUSTOMISE_SLUG } from './hero';
import { cta, titleClasses } from './styles';
import { Eyebrow } from './ui';

const shot = (name: string) => `${import.meta.env.BASE_URL}home/${name}.webp`;

/** Real screenshots of the Design Studio (scripts/home/capture-studio.mjs), with a Studio template's placeholder text. */
const STUDIO_SHOTS = {
  editor: { src: shot('studio-editor'), alt: 'The Aaraprint Design Studio editing a visiting card: templates on the left, the card in the middle, text properties on the right' },
  preview: { src: shot('studio-preview-3d'), alt: 'The same visiting card in the Studio’s 3D preview, turned to a three-quarter view' },
} as const;

const FEATURES = [
  { title: 'Templates and text', text: 'Start from a layout made for the product, then change every word, font and colour.' },
  { title: 'Your photos and logo', text: 'Upload your own images, or add shapes and graphics from the Studio.' },
  { title: 'Print check', text: 'The Studio flags artwork past the edge, low-resolution photos and empty sides before you order.' },
  { title: 'Preview in 2D and 3D', text: 'See the finished piece side by side, or in 3D on selected products.' },
];

/** Section F: the customisation experience, shown with the real application. */
export function Customise() {
  return (
    <section aria-labelledby="studio-heading" className="relative overflow-hidden bg-home-accent text-home-canvas">
      <div className="container-page grid gap-12 py-16 md:gap-14 md:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-16">
        <div className="flex min-w-0 flex-col gap-7 md:gap-8">
          <div className="flex flex-col gap-5">
            <Eyebrow className="text-home-on-accent-muted">The Design Studio</Eyebrow>
            <h2 id="studio-heading" className={cn(titleClasses, 'text-home-canvas')}>
              Design it in your <span className="text-home-orange">browser.</span>
            </h2>
            <p className="max-w-md text-lead text-home-on-accent-muted">No software to install and nothing to send back and forth. What you design is what we print.</p>
          </div>
          {/* On phones it scrolls sideways with nothing to tab to inside, so the list itself takes focus (for arrow keys). */}
          <ul
            aria-label="What the Studio does"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable region must be keyboard-reachable
            tabIndex={0}
            className="home-rail rounded-md pb-2 focus-visible:outline-offset-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-8 sm:gap-y-6 sm:overflow-visible sm:px-0 sm:pb-0"
          >
            {FEATURES.map((feature) => (
              <li key={feature.title} className="flex w-[72%] flex-col gap-1.5 rounded-md bg-home-canvas/[0.06] p-4 sm:w-auto sm:rounded-none sm:border-t sm:border-home-canvas/15 sm:bg-transparent sm:p-0 sm:pt-4">
                <h3 className="headline text-[1.0625rem] font-[700] text-home-canvas">{feature.title}</h3>
                <p className="text-body-sm text-home-on-accent-muted">{feature.text}</p>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link to={productHref(CUSTOMISE_SLUG)} className={cta.light}>
              Start Customising <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
          </div>
        </div>

        <figure className="relative pb-[14%]">
          {/* One ring in the logo's orange behind the screenshots. */}
          <span aria-hidden="true" className="absolute -top-[12%] -right-[10%] aspect-square w-[46%] rounded-full border-[clamp(14px,2.4vw,34px)] border-home-orange" />
          <img
            src={STUDIO_SHOTS.editor.src}
            alt={STUDIO_SHOTS.editor.alt}
            width={1600}
            height={1000}
            loading="lazy"
            decoding="async"
            className="home-reveal relative w-full rounded-md border border-home-canvas/10 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.6)]"
          />
          <img
            src={STUDIO_SHOTS.preview.src}
            alt={STUDIO_SHOTS.preview.alt}
            width={1000}
            height={810}
            loading="lazy"
            decoding="async"
            className="home-reveal absolute right-[-3%] bottom-0 w-[40%] rounded-md border border-home-canvas/10 shadow-[0_30px_70px_-25px_rgb(0_0_0/0.7)] sm:right-[-6%]"
          />
          <figcaption className="sr-only">Screenshots of the Design Studio</figcaption>
        </figure>
      </div>
    </section>
  );
}
