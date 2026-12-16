/** Pill buttons for the homepage (links styled as buttons). */
export const cta = {
  primary:
    'inline-flex h-12 shrink-0 items-center whitespace-nowrap justify-center gap-2 rounded-full bg-home-accent px-6 text-body font-semibold text-fg-on-accent transition-colors duration-200 hover:bg-home-accent-hover',
  secondary:
    'inline-flex h-12 shrink-0 items-center whitespace-nowrap justify-center gap-2 rounded-full border border-home-accent/25 px-6 text-body font-semibold text-home-accent transition-colors duration-200 hover:border-home-accent hover:bg-home-accent hover:text-home-canvas',
  /** On the dark (ink) and accent sections. */
  light:
    'inline-flex h-12 shrink-0 items-center whitespace-nowrap justify-center gap-2 rounded-full bg-home-canvas px-6 text-body font-semibold text-home-ink transition-colors duration-200 hover:bg-home-sand',
  outlineLight:
    'inline-flex h-12 shrink-0 items-center whitespace-nowrap justify-center gap-2 rounded-full border border-home-canvas/40 px-6 text-body font-semibold text-home-canvas transition-colors duration-200 hover:border-home-canvas hover:bg-home-canvas hover:text-home-ink',
};

/** Large editorial section title: Fraunces, as in the hero. */
export const titleClasses = 'font-serif text-[clamp(2.25rem,1.3rem+3.4vw,4.25rem)] leading-[1.02] font-[420] tracking-[-0.03em] text-balance';
