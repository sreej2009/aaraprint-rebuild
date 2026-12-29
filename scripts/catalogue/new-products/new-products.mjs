/**
 * Products added after the recovered site (products.json), as full catalogue products. They have no
 * confirmed price: `priceConfirmed: false` and amounts of 0, which no page may show, sort or filter
 * by (src/lib/catalogue/price-status.ts). Ids are derived from the slug, so every run gives the same.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { productTypeFor } from '../product-types.mjs';

const BLEED_MM = 3;
const SAFE_MM = 5;
const px = (mm, dpi) => Math.round((mm / 25.4) * dpi);

/** A stable id in UUID form for a name. */
function idFor(name) {
  const h = createHash('sha256').update(`aaraprint-new-product:${name}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function readNewProducts() {
  const read = async (file) => JSON.parse(await fs.readFile(new URL(file, import.meta.url), 'utf8'));
  const [{ products }, { assets }] = await Promise.all([read('./products.json'), read('./assets.json')]);
  const assetOf = new Map(assets.map((asset) => [asset.workingSlug, asset]));
  return products.map((record) => ({ ...record, asset: assetOf.get(record.slug) })).filter((record) => record.asset?.integrate);
}

/** The full catalogue product of one record. */
export function buildNewProduct(record) {
  const { slug, dpi, sizes } = record;
  const groupId = idFor(`${slug}/size`);
  const values = sizes.map((size) => ({ id: idFor(`${slug}/size/${size.key}`), key: `size-${size.key}`, label: size.label, priceDeltaCents: 0 }));
  const [width, height] = (sizes.find((size) => size.default) ?? sizes[0]).area;
  return {
    id: idFor(slug),
    slug,
    name: record.name,
    categorySlug: record.category,
    typeSlug: productTypeFor(record.category, slug).slug,
    shortDescription: record.short,
    description: record.description,
    isCustomizable: true,
    isFeatured: false,
    isNew: true,
    priceConfirmed: false,
    basePriceCents: 0,
    fromPriceCents: 0,
    toPriceCents: 0,
    freeShippingThresholdCents: null,
    quantityStepper: 'units',
    hasPriceBreaks: false,
    dispatchDays: null,
    images: record.asset.renders.map((render) => ({ kind: 'render', src: `product-images/${render.webp}`, alt: render.alt })),
    optionGroups: [{ id: groupId, name: 'Size', values }],
    variants: sizes.map((size, i) => ({
      id: idFor(`${slug}/variant/${size.key}`),
      sku: `${slug}-${size.key}`.toUpperCase(),
      priceCents: 0,
      compareAtPriceCents: null,
      stockStatus: 'made_to_order',
      isDefault: Boolean(size.default),
      optionValueIds: [values[i].id],
    })),
    print: {
      category: 'flat_print',
      canvasWidthPx: px(width, dpi),
      canvasHeightPx: px(height, dpi),
      dpi,
      bleedPx: px(BLEED_MM, dpi),
      safeZonePx: px(SAFE_MM, dpi),
      trimShape: 'rectangle',
      mockups: { front: null, back: null },
      model3d: null,
      printAreaSizeMultiplier: 1,
    },
  };
}

/** The listing summary of a full product (the importer and add-new-products.mjs share it). */
export function summaryOf(p) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    categorySlug: p.categorySlug,
    typeSlug: p.typeSlug,
    shortDescription: p.shortDescription,
    fromPriceCents: p.fromPriceCents,
    toPriceCents: p.toPriceCents,
    ...(p.priceConfirmed === false ? { priceConfirmed: false } : {}),
    isCustomizable: p.isCustomizable,
    isFeatured: p.isFeatured,
    isNew: p.isNew,
    image: p.images[0] ?? null,
    printCategory: p.print?.category ?? null,
    /** Option values by group name, for listing filters. */
    options: Object.fromEntries(p.optionGroups.map((g) => [g.name, g.values.map((v) => v.label)])),
  };
}

/** Lowest confirmed price of these products, or null. */
export function lowestPrice(items) {
  const prices = items.filter((p) => p.priceConfirmed !== false).map((p) => p.fromPriceCents);
  return prices.length ? Math.min(...prices) : null;
}
