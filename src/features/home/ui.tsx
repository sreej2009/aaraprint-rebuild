import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { titleClasses } from './styles';

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('inline-flex items-center gap-2.5 text-body-sm font-medium text-home-ink-muted', className)}>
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

/** The sample customer artwork printed on the hero mug and shown flat in the Studio promo. */
export function PrintMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 140" aria-hidden="true" focusable="false" className={className}>
      <circle cx="60" cy="50" r="40" fill="var(--color-home-orange)" />
      <path d="M22 50h76" stroke="var(--color-home-canvas)" strokeWidth="3" />
      <path d="M28 64h64" stroke="var(--color-home-canvas)" strokeWidth="3" />
      <path d="M38 77h44" stroke="var(--color-home-canvas)" strokeWidth="3" />
      <text x="60" y="128" textAnchor="middle" fontFamily="Inter Variable, Inter, sans-serif" fontSize="30" fontWeight="700" letterSpacing="-1.5" fill="var(--color-home-accent)">
        yours.
      </text>
    </svg>
  );
}
