import { ArrowRight, Box, PenLine, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { productHref } from '@/features/catalogue/links';
import { cn } from '@/lib/cn';
import { HomePicture } from './home-image';
import { IMAGES } from './imagery';
import { cta, titleClasses } from './styles';
import { PrintMark } from './ui';

/** The mug with live 3D preview in the Design Studio. */
const MUG_3D_SLUG = 'gift-mug-personalised';

const steps = [
  { Icon: PenLine, title: 'Design in 2D', text: 'Add your text, photos and logo in the Design Studio, right in your browser. Start from a template or a blank canvas.' },
  { Icon: Box, title: 'Preview in 3D', text: 'Turn your design around on the product before you order. Available on selected products, starting with mugs.' },
  { Icon: ShieldCheck, title: 'Approve before printing', text: 'Check the final proof and approve it yourself. Our team reviews every file before it prints.' },
];

/** Promotes the Design Studio. Links to a product page only; the Studio itself is untouched. */
export function DesignExperience() {
  return (
    <section aria-labelledby="studio-heading" className="bg-home-ink text-home-canvas">
      <div className="container-page grid items-center gap-14 py-20 md:py-28 lg:grid-cols-2 lg:gap-20">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-5">
            <p className="inline-flex items-center gap-2.5 text-body-sm font-medium text-home-on-ink-muted">
              <span aria-hidden="true" className="h-0.5 w-6 rounded-full bg-home-orange" />
              The Design Studio
            </p>
            <h2 id="studio-heading" className={cn(titleClasses, 'text-home-canvas')}>
              From your idea to your hands.
            </h2>
            <p className="text-[1.125rem] leading-relaxed text-home-on-ink-muted md:text-[1.25rem]">Design in 2D. Preview in 3D. Approve before printing.</p>
          </div>
          <ol className="flex flex-col">
            {steps.map(({ Icon, title, text }, index) => (
              <li key={title} className="grid grid-cols-[2.5rem_1fr] gap-4 border-t border-home-canvas/15 py-5 last:pb-0">
                <span className="grid size-10 place-items-center rounded-full bg-home-canvas/10 text-home-canvas">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="font-sans text-lead font-semibold text-home-canvas">
                    <span className="sr-only">Step {index + 1}: </span>
                    {title}
                  </h3>
                  <p className="text-body text-home-on-ink-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div>
            <Link to={productHref(MUG_3D_SLUG)} className={cta.light}>
              Try it on a personalised mug <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
          </div>
        </div>

        <div aria-hidden="true" className="relative">
          <div className="overflow-hidden rounded-lg bg-home-canvas p-[6%] pt-[18%]">
            <div className="relative aspect-[1448/1086]">
              <HomePicture image={IMAGES.mugPersonalised} tone="canvas" className="absolute inset-0" />
              {/* The artwork wraps the right-hand mug's printable face. */}
              <PrintMark className="absolute top-[37%] left-[60.4%] w-[15.6%] mix-blend-multiply" />
            </div>
          </div>
          <div className="absolute top-[5%] left-[5%] flex items-center gap-3 text-home-ink">
            <span className="grid size-14 place-items-center rounded-md border border-home-line bg-home-canvas p-1.5 md:size-18">
              <PrintMark className="h-full" />
            </span>
            <ArrowRight className="size-4 text-home-ink-muted" />
            <span className="rounded-full bg-home-navy-soft px-3 py-1 text-caption font-semibold text-home-accent">Preview in 3D</span>
          </div>
        </div>
      </div>
    </section>
  );
}
