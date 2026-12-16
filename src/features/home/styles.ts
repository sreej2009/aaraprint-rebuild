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

/** Large section title: Archivo set wide and heavy, as in the hero. */
export const titleClasses = 'headline text-[clamp(2rem,1.15rem+2.9vw,3.75rem)] leading-[1.02] font-[800] tracking-[-0.025em] text-balance';
