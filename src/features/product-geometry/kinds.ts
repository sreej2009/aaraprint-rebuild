import { LAUNCH_LINES, MISSING_LAUNCH_LINES } from '@/lib/catalogue/launch';

/**
 * The nine product families of the 25-product roadmap (25_PRODUCT_2D_3D_MASTER_ROADMAP.md §6),
 * named "kinds" so they stay apart from the workflow families (product-workflow) and the Studio
 * profile families, which drive the Studio's behaviour and are not changed. A kind says which 3D
 * geometry and 2D surface model a product belongs to. Products outside the 25 have none.
 */
export type ProductKind = 'flat-slab' | 'folded-sheet' | 'bound' | 'large-format' | 'display-hardware' | 'wrap' | 'apparel' | 'packaging' | 'award';

export const PRODUCT_KINDS: readonly ProductKind[] = ['flat-slab', 'folded-sheet', 'bound', 'large-format', 'display-hardware', 'wrap', 'apparel', 'packaging', 'award'];

/** Each launch product's kind. */
export const LINE_KIND: Readonly<Record<string, ProductKind>> = {
  'Business Cards': 'flat-slab',
  'Flyers and Brochures': 'flat-slab',
  Letterheads: 'flat-slab',
  Envelopes: 'folded-sheet',
  'Bill Books': 'bound',
  'Product Stickers': 'flat-slab',
  'Roll Labels': 'flat-slab',
  'Industrial Safety Labels': 'flat-slab',
  'Vinyl Banners': 'large-format',
  'Roll-up Standees': 'display-hardware',
  'Acrylic QR Stands': 'display-hardware',
  'Acrylic Nameplates': 'flat-slab',
  'Machine Nameplates': 'flat-slab',
  'Laser Engraved Tags': 'flat-slab',
  'Custom Trophies': 'award',
  Medals: 'award',
  Keychains: 'flat-slab',
  Calendars: 'flat-slab',
  Mugs: 'wrap',
  Notebooks: 'bound',
  Pens: 'wrap',
  'T-shirts': 'apparel',
  Caps: 'apparel',
  'Paper Bags': 'packaging',
  'Gift Boxes': 'packaging',
  'Custom Cartons': 'packaging',
};

/** Records whose kind differs from their product's (folded brochures, the booklet). */
const RECORD_KIND: Readonly<Record<string, ProductKind>> = {
  'brochure-bifold-a4': 'folded-sheet',
  'brochure-trifold-a4': 'folded-sheet',
  'brochure-zfold-a4': 'folded-sheet',
  'flyer-brochure': 'folded-sheet',
  'flyer-booklet': 'bound',
  'calendar-wall-wiro': 'bound',
};

const BY_SLUG = new Map<string, ProductKind>(LAUNCH_LINES.flatMap((line) => line.slugs.map((slug) => [slug, RECORD_KIND[slug] ?? LINE_KIND[line.name]!] as const)));

/** The kind of a catalogue record, or null when it isn't one of the 26 launch products. */
export function productKindOf(slug: string): ProductKind | null {
  return BY_SLUG.get(slug) ?? null;
}

/** The 26 products' names (the 5 without records included), for checks. */
export const KIND_PRODUCTS: readonly string[] = [...LAUNCH_LINES.map((l) => l.name), ...MISSING_LAUNCH_LINES.map((l) => l.name)];
