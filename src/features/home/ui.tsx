import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { titleClasses } from './styles';

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('inline-flex items-center gap-2.5 text-caption font-semibold tracking-[0.16em] text-home-ink-muted uppercase', className)}>
      <span aria-hidden="true" className="h-0.5 w-6 rounded-full bg-home-orange" />
      {children}
    </p>
  );
}

export function SectionHeading({ id, eyebrow, title, intro, action }: { id: string; eyebrow: string; title: ReactNode; intro?: string; action?: ReactNode }) {
  return (
    <div className="mb-10 flex flex-col gap-6 md:mb-14 md:flex-row md:items-end md:justify-between md:gap-10">
      <div className="flex max-w-2xl flex-col gap-4">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 id={id} className={cn(titleClasses, 'text-home-accent')}>
          {title}
        </h2>
        {intro && <p className="max-w-xl text-lead text-home-ink-muted">{intro}</p>}
      </div>
      {action}
    </div>
  );
}

/** A round arrow that fills with navy when its `group` link is hovered or focused. */
export function ArrowBadge({ className, tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full border transition-colors duration-300 ease-standard',
        tone === 'light'
          ? 'border-home-accent/20 text-home-accent group-hover:border-home-accent group-hover:bg-home-accent group-hover:text-home-canvas group-focus-visible:bg-home-accent group-focus-visible:text-home-canvas'
          : 'border-home-canvas/30 text-home-canvas group-hover:border-home-orange group-hover:bg-home-orange',
        className,
      )}
    >
      <ArrowUpRight className="size-4 transition-transform duration-300 ease-standard group-hover:translate-x-px group-hover:-translate-y-px" />
    </span>
  );
}
