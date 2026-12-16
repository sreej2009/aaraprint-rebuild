/**
 * Colour tokens mirrored from src/styles/theme.css for documentation and tests.
 * tokens.test.ts fails if the two drift apart, and checks every contrast pair below.
 */
export const colorTokens = {
  surface: '#ffffff',
  'surface-subtle': '#f5f6f8',
  'surface-sunken': '#eef0f3',
  'surface-inverse': '#171c26',
  fg: '#171c26',
  'fg-muted': '#626a7a',
  'fg-subtle': '#8b93a1',
  'fg-inverse': '#ffffff',
  'fg-on-accent': '#ffffff',
  accent: '#635bff',
  'accent-hover': '#5249e8',
  'accent-active': '#4b43d6',
  'accent-strong': '#4b43d6',
  'accent-soft': '#efeeff',
  'accent-soft-hover': '#e4e2ff',
  success: '#20b486',
  'success-strong': '#0a7454',
  'success-soft': '#e7f6f0',
  warning: '#e8930c',
  'warning-strong': '#a14a07',
  'warning-soft': '#fef3c7',
  danger: '#c8283b',
  'danger-hover': '#b0202f',
  'danger-soft': '#fdecee',
  border: '#e6e8ed',
  'border-strong': '#848c9a',
  'border-hover': '#626a7a',
  'guide-trim': '#171c26',
  'guide-bleed': '#e5484d',
  'guide-safe': '#0b7f5c',
  'guide-snap': '#f23da4',
  'home-canvas': '#f7f4ee',
  'home-ink': '#161a3a',
  'home-ink-muted': '#545a72',
  'home-on-ink-muted': '#b8bedb',
  'home-line': '#e2ddd2',
  'home-accent': '#121c60',
  'home-accent-hover': '#1f2d8a',
  'home-on-accent-muted': '#b8bedb',
  'home-orange': '#db4605',
  'home-orange-strong': '#b13804',
  'home-sand': '#eee9df',
  'home-mist': '#e7e9f3',
  'home-orange-soft': '#f9e6da',
  'home-orange-light': '#ff8a4c',
  'home-navy': '#121c60',
} as const;

export type ColorToken = keyof typeof colorTokens;

export const colorGroups: { name: string; description: string; tokens: ColorToken[] }[] = [
  { name: 'Surfaces', description: 'Page, section and well backgrounds.', tokens: ['surface', 'surface-subtle', 'surface-sunken', 'surface-inverse'] },
  { name: 'Text & icons', description: 'Muted text passes AA on every surface; subtle is for disabled text only.', tokens: ['fg', 'fg-muted', 'fg-subtle', 'fg-on-accent'] },
  {
    name: 'Accent',
    description: 'One action colour. Use accent-strong for accent-coloured text.',
    tokens: ['accent', 'accent-hover', 'accent-strong', 'accent-soft', 'accent-soft-hover'],
  },
  {
    name: 'Status',
    description: 'Base values are fills and icons; -strong values are for text; -soft values are backgrounds.',
    tokens: ['success', 'success-strong', 'success-soft', 'warning', 'warning-strong', 'warning-soft', 'danger', 'danger-soft'],
  },
  { name: 'Borders', description: 'Decorative borders, and ≥3:1 borders for form controls.', tokens: ['border', 'border-strong', 'border-hover'] },
  { name: 'Studio guides', description: 'Trim, bleed, safe zone and snapping guides in the Design Studio.', tokens: ['guide-trim', 'guide-bleed', 'guide-safe', 'guide-snap'] },
  {
    name: 'Homepage',
    description: 'The homepage only: warm off-white with the logo’s navy and orange. Orange is for large text, icons and fills; small orange text uses home-orange-strong.',
    tokens: ['home-canvas', 'home-ink', 'home-ink-muted', 'home-on-ink-muted', 'home-line', 'home-accent', 'home-accent-hover', 'home-on-accent-muted', 'home-orange', 'home-orange-strong', 'home-sand', 'home-mist', 'home-orange-soft', 'home-orange-light', 'home-navy'],
  },
];

export interface ContrastRequirement {
  foreground: ColorToken;
  background: ColorToken;
  /** 4.5 = body text (WCAG 1.4.3), 3 = large text / UI components (1.4.11). */
  minimum: number;
  usage: string;
}

export const contrastRequirements: ContrastRequirement[] = [
  { foreground: 'fg', background: 'surface', minimum: 4.5, usage: 'Body text' },
  { foreground: 'fg', background: 'surface-sunken', minimum: 4.5, usage: 'Text in wells' },
  { foreground: 'fg-muted', background: 'surface', minimum: 4.5, usage: 'Secondary text' },
  { foreground: 'fg-muted', background: 'surface-subtle', minimum: 4.5, usage: 'Secondary text on sections' },
  { foreground: 'fg-muted', background: 'surface-sunken', minimum: 4.5, usage: 'Secondary text in wells' },
  { foreground: 'fg-on-accent', background: 'accent', minimum: 4.5, usage: 'Primary button label' },
  { foreground: 'fg-on-accent', background: 'accent-hover', minimum: 4.5, usage: 'Primary button hover' },
  { foreground: 'accent-strong', background: 'surface', minimum: 4.5, usage: 'Links' },
  { foreground: 'accent-strong', background: 'accent-soft', minimum: 4.5, usage: 'Selected chip and soft button' },
  { foreground: 'success-strong', background: 'surface', minimum: 4.5, usage: 'Success text' },
  { foreground: 'success-strong', background: 'success-soft', minimum: 4.5, usage: 'Success badge' },
  { foreground: 'warning-strong', background: 'surface', minimum: 4.5, usage: 'Warning text' },
  { foreground: 'warning-strong', background: 'warning-soft', minimum: 4.5, usage: 'Warning badge' },
  { foreground: 'danger', background: 'surface', minimum: 4.5, usage: 'Error text' },
  { foreground: 'danger', background: 'danger-soft', minimum: 4.5, usage: 'Error badge' },
  { foreground: 'fg-on-accent', background: 'danger', minimum: 4.5, usage: 'Destructive button label' },
  { foreground: 'fg-inverse', background: 'surface-inverse', minimum: 4.5, usage: 'Tooltip text' },
  { foreground: 'border-strong', background: 'surface', minimum: 3, usage: 'Form control border' },
  { foreground: 'border-strong', background: 'surface-subtle', minimum: 3, usage: 'Form control border on sections' },
  { foreground: 'accent', background: 'surface', minimum: 3, usage: 'Focus ring and selected outline' },
  { foreground: 'accent', background: 'surface-subtle', minimum: 3, usage: 'Focus ring on sections' },
  { foreground: 'home-ink', background: 'home-canvas', minimum: 4.5, usage: 'Homepage text' },
  { foreground: 'home-ink-muted', background: 'home-canvas', minimum: 4.5, usage: 'Homepage secondary text' },
  { foreground: 'home-ink-muted', background: 'home-sand', minimum: 4.5, usage: 'Homepage secondary text on sand' },
  { foreground: 'home-ink-muted', background: 'surface', minimum: 4.5, usage: 'Homepage secondary text on white' },
  { foreground: 'home-accent', background: 'home-mist', minimum: 4.5, usage: 'Homepage navy text on mist' },
  { foreground: 'home-accent', background: 'home-orange-soft', minimum: 4.5, usage: 'Homepage navy text on soft orange' },
  { foreground: 'home-on-accent-muted', background: 'home-accent', minimum: 4.5, usage: 'Homepage secondary text on navy' },
  { foreground: 'home-orange', background: 'home-canvas', minimum: 3, usage: 'Homepage large orange headline text and icons' },
  { foreground: 'home-orange', background: 'home-accent', minimum: 3, usage: 'Homepage orange numerals, icons and rules on navy' },
  { foreground: 'home-orange-strong', background: 'home-canvas', minimum: 4.5, usage: 'Homepage small orange text' },
  { foreground: 'home-orange-strong', background: 'home-orange-soft', minimum: 4.5, usage: 'Homepage small orange text on soft orange' },
  { foreground: 'home-canvas', background: 'home-ink', minimum: 4.5, usage: 'Homepage text on dark sections' },
  { foreground: 'home-on-ink-muted', background: 'home-ink', minimum: 4.5, usage: 'Homepage secondary text on dark sections' },
  { foreground: 'fg-on-accent', background: 'home-accent', minimum: 4.5, usage: 'Homepage primary button' },
  { foreground: 'home-orange-light', background: 'home-accent', minimum: 4.5, usage: 'Homepage small orange text on navy' },
  { foreground: 'home-canvas', background: 'home-accent', minimum: 4.5, usage: 'Homepage text on navy bands' },
  { foreground: 'fg-on-accent', background: 'home-accent-hover', minimum: 4.5, usage: 'Homepage primary button hover' },
  { foreground: 'home-accent', background: 'home-canvas', minimum: 4.5, usage: 'Homepage links and focus ring' },
];

export const typeScale: { token: string; size: string; lineHeight: string; usage: string; sample: string }[] = [
  { token: 'text-display', size: '36–56px (fluid)', lineHeight: '1.1', usage: 'Home hero only', sample: 'Print that feels personal' },
  { token: 'text-h1', size: '28–32px (fluid)', lineHeight: '1.2', usage: 'Page titles', sample: 'Classic visiting cards' },
  { token: 'text-h2', size: '24px', lineHeight: '1.3', usage: 'Section titles', sample: 'Quantity and pricing' },
  { token: 'text-h3', size: '18px', lineHeight: '1.4', usage: 'Card and panel titles', sample: 'Print specifications' },
  { token: 'text-lead', size: '18px', lineHeight: '1.6', usage: 'Intro paragraphs', sample: 'Design online, see exactly what will print, and approve it.' },
  { token: 'text-body', size: '16px', lineHeight: '1.6', usage: 'Body text, inputs', sample: 'Most orders go to print within 24–48 hours.' },
  { token: 'text-body-sm', size: '14px', lineHeight: '1.5', usage: 'UI labels, tables', sample: 'Dispatch in 2–3 days' },
  { token: 'text-caption', size: '12px', lineHeight: '1.4', usage: 'Badges, helper text', sample: '₹1.52 per card · Save 33%' },
];
