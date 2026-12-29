/**
 * Launch catalogue: the single source of truth for which products can be ordered now.
 *
 * The launch catalogue is 25 product lines, plus the calendars added on 29 December 2026 at the
 * owner's request. 21 of the 26 map to existing catalogue records, listed here by exact slug. The other 5 have no record yet (see `MISSING_LAUNCH_LINES`). Every
 * product not listed here stays in the catalogue, keeps its URL and data, and is "Coming Soon":
 * browsable and searchable, but it can't be designed or ordered.
 *
 * Where two records are duplicates (same description, prices, options and print size), only the
 * canonical one is listed. The other stays Coming Soon (see `LAUNCH_DUPLICATES`).
 */

export type Availability = 'available' | 'coming-soon';

export const AVAILABILITY_LABELS: Record<Availability, string> = { available: 'Available', 'coming-soon': 'Coming Soon' };

export type LaunchGroup = 'Stationery' | 'Labels' | 'Signs' | 'Industrial' | 'Awards' | 'Merchandise' | 'Packaging';

export interface LaunchLine {
  name: string;
  group: LaunchGroup;
  /** Exact catalogue slugs. */
  slugs: readonly string[];
}

export const LAUNCH_LINES: readonly LaunchLine[] = [
  {
    name: 'Business Cards',
    group: 'Stationery',
    slugs: [
      'business-card-bulk',
      'business-card-circle',
      'business-card-classic',
      'business-card-custom-shape',
      'business-card-diamond',
      'business-card-eco-recycled',
      'business-card-extra-thick',
      'business-card-foil',
      'business-card-glossy',
      'business-card-kraft',
      'business-card-leaf',
      'business-card-linen-textured',
      'business-card-magnetic',
      'business-card-matte',
      'business-card-non-tearable',
      'business-card-oval',
      'business-card-pearl',
      'business-card-premium-matte',
      'business-card-premium-plus',
      'business-card-qr-code',
      'business-card-rounded-corner',
      'business-card-spot-uv',
      'business-card-square',
      'business-card-standard',
      'business-card-transparent',
      'business-card-velvet-touch',
    ],
  },
  {
    name: 'Flyers and Brochures',
    group: 'Stationery',
    slugs: [
      'brochure-bifold-a4',
      'brochure-trifold-a4',
      'brochure-zfold-a4',
      'flyer-a4-standard',
      'flyer-a5-heavyweight',
      'flyer-a5-matte',
      'flyer-a5-recycled',
      'flyer-a5-standard',
      'flyer-a6-mini',
      'flyer-booklet',
      'flyer-brochure',
      'flyer-bulk',
      'flyer-dl-slim',
      'flyer-standard',
    ],
  },
  { name: 'Letterheads', group: 'Stationery', slugs: ['stationery-letterheads-standard', 'stationery-letterhead', 'stationery-letterheads-bulk', 'stationery-letterhead-pads-custom'] },
  { name: 'Envelopes', group: 'Stationery', slugs: ['stationery-envelopes-standard', 'stationery-envelope-dl'] },
  { name: 'Bill Books', group: 'Stationery', slugs: ['stationery-bill-books-standard'] },
  { name: 'Product Stickers', group: 'Labels', slugs: ['sticker-label-product-packaging'] },
  { name: 'Roll Labels', group: 'Labels', slugs: ['label-roll-product', 'packaging-label-roll'] },
  { name: 'Industrial Safety Labels', group: 'Labels', slugs: ['sticker-label-industrial'] },
  { name: 'Vinyl Banners', group: 'Signs', slugs: ['banner-vinyl-standard'] },
  { name: 'Roll-up Standees', group: 'Signs', slugs: ['standee-rollup-retractable', 'sign-standee-rollup', 'sign-standee-fabric-elegant', 'sign-standee-tabletop'] },
  { name: 'Acrylic QR Stands', group: 'Signs', slugs: ['sign-qr-code-stand'] },
  { name: 'Keychains', group: 'Merchandise', slugs: ['flyer-custom-keychain', 'stationery-keychain-acrylic', 'stationery-keychain-light', 'stationery-keychain-oval-metal'] },
  {
    name: 'Mugs',
    group: 'Merchandise',
    slugs: [
      'gift-mug-custom-black',
      'gift-mug-custom-decorative',
      'gift-mug-magic-colour-change',
      'gift-mug-personalised',
      'mug-classic-photo',
      'mug-insulated-travel',
      'mug-large-latte-15oz',
      'mug-two-tone-colour',
    ],
  },
  {
    name: 'Calendars',
    group: 'Merchandise',
    slugs: ['calendar-acrylic-wall', 'calendar-wall-wiro', 'calendar-die-cut', 'calendar-table-acrylic', 'calendar-daily-tamil'],
  },
  { name: 'Notebooks', group: 'Merchandise', slugs: ['stationery-notebook-a4', 'stationery-notebook-hardcover', 'stationery-notebooks-personalised'] },
  {
    name: 'Pens',
    group: 'Merchandise',
    slugs: [
      'pen-ballpoint-classic',
      'pen-black-matte-ball',
      'pen-black-matte-roller',
      'pen-bulk-ball',
      'pen-custom-full-white',
      'pen-customized-basic',
      'pen-executive-metal-ball',
      'pen-executive-roller',
      'pen-fountain-gift-set',
      'pen-gel-ink',
      'pen-getz-cap-type',
      'pen-getz-opaque-push-type',
      'pen-gold-click',
      'pen-grand-opaque-ballpoint',
      'pen-green-silver-ball',
      'pen-highlighter-set',
      'pen-marble-design-metal-ball',
      'pen-metal-twist',
      'pen-multi-function',
      'pen-multicolor-ball',
      'pen-new-cap-plastic-ball',
      'pen-parker-aster-deluxe',
      'pen-parker-odyssey-chrome',
      'pen-parker-odyssey-gold',
      'pen-personalised-basic',
      'pen-plastic-basic',
      'pen-premium-brass-golden',
      'pen-premium-brush-stone-black',
      'pen-premium-magnetic-roller',
      'pen-premium-matte',
      'pen-promotional-basic',
      'pen-recycled-paper',
      'pen-sleek-metal-ballpoint',
      'pen-stylus-combo',
      'pen-submarine-artistic-round-ring',
      'pen-submarine-fountain',
      'pen-submarine-gold-plated-ball',
      'pen-submarine-liberty-watermark',
      'pen-submarine-mini-rose-gold-tip',
      'pen-submarine-roller-swarovski',
      'pen-submarine-sleek-roller',
      'pen-submarine-xylo-steel-roller',
      'pen-swissbrand-eternia',
      'pen-swissbrand-legacy',
      'pen-swissbrand-zenith',
      'pen-triangle-wire-clip',
      'pen-twist-plastic-ball',
      'pen-wheat-straw',
      'pen-white-opaque-assorted',
    ],
  },
  {
    name: 'T-shirts',
    group: 'Merchandise',
    slugs: [
      'apparel-tshirt-basic-polyester-colours',
      'apparel-tshirt-classic-cotton',
      'apparel-tshirt-full-sleeves',
      'apparel-tshirt-jack-jones-printed',
      'apparel-tshirt-kids',
      'apparel-tshirt-limited-edition-cotton',
      'apparel-tshirt-mark-spencer-round-neck',
      'apparel-tshirt-mens',
      'apparel-tshirt-mens-premium-cotton',
      'apparel-tshirt-performance',
      'apparel-tshirt-polyester',
      'apparel-tshirt-vneck-premium',
      'apparel-tshirt-womens',
    ],
  },
  {
    name: 'Caps',
    group: 'Merchandise',
    slugs: [
      'apparel-cap-chef',
      'apparel-cap-cotton',
      'apparel-cap-dad-hat',
      'apparel-cap-embroidered',
      'apparel-cap-embroidered-denim',
      'apparel-cap-premium-cotton',
      'apparel-cap-printed',
      'apparel-cap-promotional-plain',
      'apparel-cap-puma',
      'apparel-cap-structured',
      'apparel-cap-woodland',
    ],
  },
  { name: 'Paper Bags', group: 'Packaging', slugs: ['flyer-paper-bag', 'pkg-bag-paper-custom', 'bag-paper-kraft', 'bag-paper-laminated', 'sign-paper-bag-full-print'] },
  { name: 'Gift Boxes', group: 'Packaging', slugs: ['packaging-rigid-gift-box', 'pkg-box-pull-out'] },
  { name: 'Custom Cartons', group: 'Packaging', slugs: ['pkg-box-auto-lock-bottom', 'pkg-box-chocolate-bar', 'pkg-box-lock-bottom', 'pkg-box-popcorn', 'pkg-box-soap', 'pkg-box-tuck-top'] },
];

/** Launch lines with no catalogue record yet. Nothing is substituted for them. */
export const MISSING_LAUNCH_LINES: readonly { name: string; group: LaunchGroup }[] = [
  { name: 'Acrylic Nameplates', group: 'Signs' },
  { name: 'Machine Nameplates', group: 'Industrial' },
  { name: 'Laser Engraved Tags', group: 'Industrial' },
  { name: 'Custom Trophies', group: 'Awards' },
  { name: 'Medals', group: 'Awards' },
];

/** Duplicate records: the canonical one is in `LAUNCH_LINES`, the duplicate stays Coming Soon. */
export const LAUNCH_DUPLICATES: readonly { canonical: string; duplicate: string }[] = [
  { canonical: 'banner-vinyl-standard', duplicate: 'sign-banner-vinyl' },
  { canonical: 'business-card-foil', duplicate: 'business-card-raised-foil' },
  { canonical: 'gift-mug-magic-colour-change', duplicate: 'mug-magic-colour-change' },
];

const LAUNCH_SLUGS: ReadonlySet<string> = new Set(LAUNCH_LINES.flatMap((line) => line.slugs));

export function availabilityOf(slug: string): Availability {
  return LAUNCH_SLUGS.has(slug) ? 'available' : 'coming-soon';
}

export function isComingSoon(slug: string): boolean {
  return !LAUNCH_SLUGS.has(slug);
}
