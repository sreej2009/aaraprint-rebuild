import { ImageOff } from 'lucide-react';
import { cn } from '@/lib/cn';
import { homeImageUrl, type HomeImage } from './imagery';

const TONES = { navy: 'bg-home-navy-soft', orange: 'bg-home-orange-soft', sand: 'bg-home-sand', canvas: 'bg-home-canvas' } as const;

export interface HomePictureProps {
  image: HomeImage;
  /** Background behind a cut-out photo (full-frame photos cover it). */
  tone?: keyof typeof TONES;
  /** Load immediately (above the fold) instead of lazily. */
  priority?: boolean;
  /** The picture sits in a link whose text already names it: leave it out of the accessible name. */
  decorative?: boolean;
  /** Ease the photo in slightly when the surrounding `group` link is hovered. */
  zoom?: boolean;
  className?: string;
  imgClassName?: string;
}

/**
 * A homepage picture in a frame the caller sizes. Cut-outs are contained and multiplied into a soft
 * tone so their white background disappears; photos fill the frame. When the media library isn't
 * published (the GitHub Pages preview) the frame keeps its size and shows a quiet placeholder.
 */
export function HomePicture({ image, tone = 'sand', priority = false, decorative = false, zoom = false, className, imgClassName }: HomePictureProps) {
  const url = homeImageUrl(image);
  return (
    <div className={cn('relative overflow-hidden', image.cutout || !url ? TONES[tone] : 'bg-home-sand', className)}>
      {url ? (
        <img
          src={url}
          alt={decorative ? '' : image.alt}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          className={cn(
            'size-full',
            image.cutout ? 'object-contain mix-blend-multiply' : 'object-cover',
            zoom && 'transition-transform duration-700 ease-standard motion-safe:group-hover:scale-[1.03]',
            imgClassName,
          )}
        />
      ) : (
        <div className="grid size-full place-items-center text-home-ink-muted/60">
          <ImageOff aria-hidden="true" className="size-6" />
          {!decorative && <span className="sr-only">{image.alt}</span>}
        </div>
      )}
    </div>
  );
}
