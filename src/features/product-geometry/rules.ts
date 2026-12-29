import type { OutlineId } from './outlines';

/**
 * Product geometry rules (Phase 1 flat products): how a product's chosen options and orientation
 * change its print area. A product without a rule keeps its Studio profile's print area exactly,
 * so every other product is unchanged.
 *
 * Every rule says where its numbers come from; `provisional` numbers are practical defaults until
 * the printer confirms them (never presented as supplier specifications).
 */

/** What a choice sets on the print area. Sizes in mm (converted at the profile's DPI). */
export interface GeometryChoice {
  widthMm?: number;
  heightMm?: number;
  /** `square`: a circle/ellipse in the largest square that fits the profile's area. */
  fit?: 'square';
  shape?: 'rectangle' | 'rounded-rectangle' | 'ellipse' | 'path';
  cornerRadiusMm?: number;
  /** Keep the profile's corner radius (px) for a rounded rectangle. */
  keepProfileRadius?: true;
  outline?: OutlineId;
  /** Another resolution for a large print (the profile's bleed and safe zone keep their size in mm). */
  dpi?: number;
  provisional?: boolean;
}

/** Where a choice is read from: a catalogue option group (by name), or a Studio option (by id). */
export type ChoiceSource = { catalogueGroup: string } | { studioOption: string };

export interface GeometryRule {
  slug: string;
  /**
   * Orientation (the "Design it" step): `swap` — Vertical puts the long side upright, Horizontal
   * lays it flat (the area is turned a quarter turn when it doesn't match). Absent: ignored.
   */
  orientation?: 'swap';
  /** One option that sets the size or shape, with its values (catalogue value key / Studio value id). */
  choice?: { from: ChoiceSource; values: Readonly<Record<string, GeometryChoice>>; dimensions?: true };
  /** Catalogue option names this rule applies (no longer "not applied" in Print check). */
  handles: readonly string[];
  source: string;
}

const CARD_ORIENTATION = 'Live on the original: business-card-classic Vertical → 5.1 × 8.9 cm (product-workflow families.ts, visiting-card entry)';

const CARD_SLUGS = [
  'business-card-bulk',
  'business-card-classic',
  'business-card-diamond',
  'business-card-eco-recycled',
  'business-card-extra-thick',
  'business-card-foil',
  'business-card-glossy',
  'business-card-kraft',
  'business-card-linen-textured',
  'business-card-magnetic',
  'business-card-matte',
  'business-card-non-tearable',
  'business-card-pearl',
  'business-card-premium-matte',
  'business-card-premium-plus',
  'business-card-qr-code',
  'business-card-raised-foil',
  'business-card-spot-uv',
  'business-card-square',
  'business-card-standard',
  'business-card-transparent',
  'business-card-velvet-touch',
] as const;

const LETTERHEADS = ['stationery-letterheads-standard', 'stationery-letterhead', 'stationery-letterheads-bulk', 'stationery-letterhead-pads-custom'] as const;

/** Studio option ids (defined in product-workflow options.ts). */
export const CUT_SHAPE_OPTION = 'cut-shape';
export const STICKER_SHAPE_OPTION = 'sticker-shape';
export const LABEL_SIZE_OPTION = 'label-size';

/** Provisional: a label's rounded corners when the shape asks for them (no radius in the catalogue). */
const LABEL_CORNER_MM = 3;

/**
 * The products added after the recovered site (scripts/catalogue/new-products/products.json, which a
 * test compares with this): width × height in mm of each size. PROVISIONAL, from the Blender models.
 */
const NEW_PRODUCT_SIZES: Readonly<Record<string, Readonly<Record<string, readonly [number, number]>>>> = {
  'calendar-acrylic-wall': { 'size-8x6': [152.4, 203.2], 'size-12x8': [203.2, 304.8], 'size-15x10': [254, 381], 'size-18x12': [304.8, 457.2] },
  'calendar-wall-wiro': { 'size-15x10': [254, 381], 'size-18x12': [304.8, 457.2] },
  'calendar-die-cut': { 'size-12x8': [203.2, 304.8], 'size-15x10': [254, 381], 'size-18x12': [304.8, 457.2] },
  'calendar-table-acrylic': { 'size-6in': [136.5, 152.4], 'size-8in': [181.8, 203.2], 'size-10in': [227, 254] },
  'award-acrylic': { 'size-8in': [98.93, 183.2], 'size-11in': [140.08, 259.4], 'size-14in': [181.22, 335.6] },
  'gift-standee-acrylic': { 'size-4in': [101.6, 101.6], 'size-6-5in': [165.1, 165.1], 'size-9in': [228.6, 228.6] },
  'calendar-daily-tamil': { 'size-15x10': [254, 381], 'size-18x12': [304.8, 457.2] },
};

/** New products whose panel has a fixed shape (the others are rectangles, or cut around the artwork). */
const NEW_PRODUCT_OUTLINES: Readonly<Record<string, OutlineId>> = { 'award-acrylic': 'award-peak' };

/**
 * Products whose original canvas matched none of the sizes they are sold in, so the design didn't
 * fit the product in its picture (aaraprint-3d-lab product-images/WEBSITE-ISSUES.md): option group,
 * then width × height in mm of each value. PROVISIONAL until the supplier confirms. Designs already
 * saved keep their size; the Studio only offers the new one.
 */
const MATCHED_SIZES: Readonly<Record<string, { group: string; sizes: Readonly<Record<string, readonly [number, number]>>; dpi?: number; handles?: readonly string[]; source: string }>> = {
  'flyer-booklet': {
    group: 'Page Count',
    sizes: { 'pages-8': [210, 297], 'pages-16': [210, 297], 'pages-24': [210, 297] },
    handles: [],
    source: 'A4 cover (owner). The original canvas added a 14.8 mm hardback spine that a stapled booklet doesn’t have',
  },
  'sign-standee-fabric-elegant': {
    group: 'Stand Width',
    sizes: { 'width-80cm': [800, 1880], 'width-100cm': [1000, 1880], 'width-120cm': [1200, 1880] },
    dpi: 100,
    source: 'Catalogue stand widths; the visible height 1880 mm is the BL-04 model’s estimate',
  },
  'sign-standee-tabletop': { group: 'Size', sizes: { 'size-5x7': [127, 177.8], 'size-8x10': [203.2, 254], 'size-11x14': [279.4, 355.6] }, source: 'Catalogue sizes, read as the visible panel (BL-04)' },
  'sign-qr-code-stand': { group: 'Size', sizes: { 'size-4x6': [101.6, 152.4], 'size-tent-5x7': [127, 177.8] }, source: 'Catalogue sizes (BL-05). About 10 mm at the foot is likely to be in the bend' },
  'pkg-box-auto-lock-bottom': { group: 'Size', sizes: { 'size-small': [152.4, 76.2], 'size-medium': [228.6, 101.6] }, source: 'Front panel of the box, the sizes read as length × width × height (BL-07)' },
  'pkg-box-lock-bottom': { group: 'Size', sizes: { 'size-small': [152.4, 76.2], 'size-medium': [228.6, 101.6] }, source: 'Front panel of the box, the sizes read as length × width × height (BL-07)' },
  'sign-paper-bag-full-print': { group: 'Bag Size', sizes: { 'size-small': [203.2, 254], 'size-medium': [254, 330.2], 'size-large': [330.2, 431.8] }, source: 'Front of the bag, the sizes read as width × height (BL-09). The side gussets are not designed here' },
};

export const GEOMETRY_RULES: readonly GeometryRule[] = [
  // Business cards: Vertical swaps the print area (as the original). Shapes below.
  ...CARD_SLUGS.map((slug): GeometryRule => ({ slug, orientation: 'swap', handles: [], source: CARD_ORIENTATION })),
  {
    slug: 'business-card-circle',
    choice: {
      from: { catalogueGroup: 'Diameter' },
      values: { 'diameter-55mm': { widthMm: 55, heightMm: 55, shape: 'ellipse' }, 'diameter-65mm': { widthMm: 65, heightMm: 65, shape: 'ellipse' } },
    },
    handles: ['Diameter'],
    source: 'Catalogue option labels "Standard (55mm)" and "Large (65mm)"',
  },
  {
    slug: 'business-card-oval',
    orientation: 'swap',
    choice: {
      from: { catalogueGroup: 'Oval Style' },
      // Classic keeps the Studio profile's 91.4 × 55.9 mm oval; Elongated is a practical default.
      values: { 'oval-classic': { shape: 'ellipse' }, 'oval-elongated': { widthMm: 101.6, heightMm: 50.8, shape: 'ellipse', provisional: true } },
    },
    handles: ['Oval Style'],
    source: 'Classic: Studio profile. Elongated: PROVISIONAL 101.6 × 50.8 mm (4 × 2 in), pending the printer',
  },
  {
    slug: 'business-card-rounded-corner',
    orientation: 'swap',
    choice: {
      from: { catalogueGroup: 'Corner Radius' },
      values: { 'radius-3mm': { shape: 'rounded-rectangle', keepProfileRadius: true }, 'radius-6mm': { shape: 'rounded-rectangle', cornerRadiusMm: 6 } },
    },
    handles: ['Corner Radius'],
    source: 'Catalogue option labels "Standard (3mm)" (the profile’s 35 px ≈ 2.96 mm) and "Large (6mm)"',
  },
  {
    slug: 'business-card-leaf',
    orientation: 'swap',
    choice: {
      from: { catalogueGroup: 'Leaf Style' },
      values: {
        'leaf-single': { shape: 'path', outline: 'leaf-single', provisional: true },
        'leaf-double-cluster': { shape: 'path', outline: 'leaf-double', provisional: true },
        'leaf-branch-silhouette': { shape: 'path', outline: 'leaf-branch', provisional: true },
      },
    },
    handles: ['Leaf Style'],
    source: 'Studio profile size (76.2 × 93.1 mm); PROVISIONAL indicative leaf outlines (outlines.ts)',
  },
  {
    slug: 'business-card-custom-shape',
    orientation: 'swap',
    choice: {
      from: { studioOption: CUT_SHAPE_OPTION },
      values: {
        'rounded-square': { shape: 'rounded-rectangle', keepProfileRadius: true },
        ticket: { widthMm: 88.9, heightMm: 50.8, shape: 'path', outline: 'ticket' },
        arch: { widthMm: 50.8, heightMm: 88.9, shape: 'path', outline: 'arch' },
        tag: { widthMm: 50.8, heightMm: 88.9, shape: 'path', outline: 'tag', provisional: true },
        'leaf-corners': { widthMm: 88.9, heightMm: 50.8, shape: 'path', outline: 'leaf-corners' },
        circle: { widthMm: 63.5, heightMm: 63.5, shape: 'ellipse' },
        oval: { widthMm: 88.9, heightMm: 50.8, shape: 'ellipse' },
      },
    },
    handles: [],
    source: 'Card lab outlines (card-presets.json): ticket, arch, tag, leaf corners, circle 63.5, oval 88.9 × 50.8. Rounded square: the Studio profile',
  },
  // Letterheads: A4 (the profile), portrait by default; Horizontal lays it landscape.
  ...LETTERHEADS.map((slug): GeometryRule => ({ slug, orientation: 'swap', handles: [], source: 'Studio profile: A4 210 × 297 mm at 300 DPI' })),
  {
    slug: 'sticker-label-product-packaging',
    choice: {
      from: { studioOption: STICKER_SHAPE_OPTION },
      values: {
        rectangle: { shape: 'rectangle' },
        'rounded-rectangle': { shape: 'rounded-rectangle', cornerRadiusMm: LABEL_CORNER_MM, provisional: true },
        circle: { fit: 'square', shape: 'ellipse', provisional: true },
      },
    },
    handles: [],
    source: 'Studio profile size; rounded corners 3 mm and the circle (largest that fits) are PROVISIONAL',
  },
  {
    slug: 'label-roll-product',
    choice: {
      from: { catalogueGroup: 'Shape' },
      values: {
        'shape-rect': { shape: 'rectangle' },
        'shape-rounded': { shape: 'rounded-rectangle', cornerRadiusMm: LABEL_CORNER_MM, provisional: true },
        'shape-circle': { fit: 'square', shape: 'ellipse' },
      },
    },
    handles: ['Shape'],
    source: 'Catalogue Shape option; rounded corners 3 mm PROVISIONAL',
  },
  {
    slug: 'packaging-label-roll',
    choice: {
      from: { catalogueGroup: 'Shape' },
      values: { 'shape-rect': { shape: 'rectangle' }, 'shape-circle': { fit: 'square', shape: 'ellipse' } },
    },
    handles: ['Shape'],
    source: 'Catalogue Shape option; a circle is the largest that fits the label’s area',
  },
  {
    slug: 'sticker-label-industrial',
    choice: { from: { studioOption: LABEL_SIZE_OPTION }, values: {}, dimensions: true },
    handles: [],
    source: 'Studio size presets (PROVISIONAL common label sizes) or a custom size; the profile’s 150.1 × 152.4 mm is the default',
  },
  // Products matched to the sizes they are sold in, and to their pictures.
  ...Object.entries(MATCHED_SIZES).map(([slug, { group, sizes, dpi, handles, source }]): GeometryRule => ({
    slug,
    choice: {
      from: { catalogueGroup: group },
      values: Object.fromEntries(Object.entries(sizes).map(([key, [widthMm, heightMm]]): [string, GeometryChoice] => [key, { widthMm, heightMm, ...(dpi ? { dpi } : {}), provisional: true }])),
    },
    handles: handles ?? [group],
    source: `PROVISIONAL. ${source}`,
  })),
  // Calendars, award and standee: each size sets the print area.
  ...Object.entries(NEW_PRODUCT_SIZES).map(([slug, sizes]): GeometryRule => {
    const outline = NEW_PRODUCT_OUTLINES[slug];
    return {
      slug,
      choice: {
        from: { catalogueGroup: 'Size' },
        values: Object.fromEntries(Object.entries(sizes).map(([key, [widthMm, heightMm]]): [string, GeometryChoice] => [key, { widthMm, heightMm, ...(outline ? { shape: 'path', outline } : { shape: 'rectangle' }), provisional: true }])),
      },
      handles: ['Size'],
      source: 'PROVISIONAL sizes of the Blender models BL-11 to BL-17, not supplier-verified',
    };
  }),
];

const BY_SLUG = new Map(GEOMETRY_RULES.map((rule) => [rule.slug, rule]));

export function geometryRuleFor(slug: string): GeometryRule | null {
  return BY_SLUG.get(slug) ?? null;
}

/** Practical label sizes for industrial safety labels (mm). PROVISIONAL until the printer confirms. */
export const INDUSTRIAL_LABEL_SIZES: readonly { id: string; label: string; widthMm: number; heightMm: number }[] = [
  { id: 'standard', label: 'Standard 150 × 152 mm', widthMm: 150.1, heightMm: 152.4 },
  { id: '50x25', label: '50 × 25 mm', widthMm: 50, heightMm: 25 },
  { id: '75x50', label: '75 × 50 mm', widthMm: 75, heightMm: 50 },
  { id: '100x50', label: '100 × 50 mm', widthMm: 100, heightMm: 50 },
  { id: '100x100', label: '100 × 100 mm', widthMm: 100, heightMm: 100 },
  { id: '150x100', label: '150 × 100 mm', widthMm: 150, heightMm: 100 },
  { id: '200x150', label: '200 × 150 mm', widthMm: 200, heightMm: 150 },
  { id: '300x200', label: '300 × 200 mm', widthMm: 300, heightMm: 200 },
];
