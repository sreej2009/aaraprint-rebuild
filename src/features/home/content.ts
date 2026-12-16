import { categories, categoryHref } from '@/lib/catalogue/navigation';
import { IMAGES, type HomeImage } from './imagery';

export interface HomeTile {
  title: string;
  text: string;
  /** An existing storefront route: a category page, optionally filtered to one of its product types. */
  href: string;
  image: HomeImage;
  /** Background behind a cut-out photo. */
  tone?: 'mist' | 'orange' | 'sand' | 'canvas';
}

const category = (slug: string, type?: string) => `${categoryHref(slug)}${type ? `?type=${type}` : ''}`;

/** The nine ranges the homepage leads with (the full list of 11 is one click away). */
export const DISCOVERY: HomeTile[] = [
  { title: 'Mugs & Drinkware', text: 'Mugs, bottles, tumblers and flasks with your name, photo or logo.', href: category('drinkware'), image: IMAGES.tumbler, tone: 'mist' },
  { title: 'Business Cards', text: 'Foil, velvet, kraft and classic cards that leave an impression.', href: category('visiting-cards'), image: IMAGES.cardsFoil },
  { title: 'Umbrellas', text: 'Branded umbrellas and rainwear for teams and events.', href: category('umbrellas-rainwear'), image: IMAGES.umbrellaGolf, tone: 'sand' },
  { title: 'Pens', text: 'Ballpoint, gel and metal pens printed with your logo.', href: category('pens'), image: IMAGES.pens, tone: 'mist' },
  { title: 'Packaging', text: 'Boxes made to carry your brand all the way to the door.', href: category('labels-stickers-packaging', 'boxes'), image: IMAGES.packaging },
  { title: 'Marketing Materials', text: 'Brochures, flyers, banners and standees.', href: category('signs-posters-marketing-materials'), image: IMAGES.brochure },
  { title: 'Stickers & Labels', text: 'Stickers and seals for products, parcels and giveaways.', href: category('labels-stickers-packaging', 'stickers'), image: IMAGES.labels },
  { title: 'Photo Gifts', text: 'Frames, albums and keepsakes made from your photos.', href: category('mugs-albums-gifts', 'frames-albums'), image: IMAGES.acrylicFrame },
  { title: 'Stationery', text: 'Letterheads, envelopes, notebooks and invitations.', href: category('stationery-letterheads-notebooks'), image: IMAGES.envelopes },
];

/** How many products a tile leads to: its category's count, or its product type's when the link filters to one. */
export function tileProductCount(href: string): number | null {
  const [path, query = ''] = href.split('?');
  const category = categories.find((c) => categoryHref(c.slug) === path);
  if (!category) return null;
  const type = new URLSearchParams(query).get('type');
  return type ? (category.types.find((t) => t.slug === type)?.productCount ?? null) : category.productCount;
}

/** Who prints with Aaraprint, each linking to where they would start. */
export const USE_CASES: HomeTile[] = [
  { title: 'Small businesses', text: 'Stamps, boxes and cards that make a small brand look established.', href: category('stamps-and-ink'), image: IMAGES.stampPackaging },
  { title: 'Growing brands', text: 'Visiting cards and stationery that stay consistent as you grow.', href: category('visiting-cards'), image: IMAGES.cardsVelvet },
  { title: 'Corporate teams', text: 'Welcome kits, ID cards and desk gifting for every new joiner.', href: category('stationery-letterheads-notebooks', 'desk-gifting'), image: IMAGES.welcomeKit },
  { title: 'Events', text: 'Standees, banners and table displays for launches and conferences.', href: category('signs-posters-marketing-materials', 'banners-standees'), image: IMAGES.standee },
  { title: 'Personal gifting', text: 'Coasters, frames and mugs with a name or a memory on them.', href: category('mugs-albums-gifts', 'personalised-gifts'), image: IMAGES.coaster },
];
