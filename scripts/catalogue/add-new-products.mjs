#!/usr/bin/env node
/**
 * Put the new products (new-products/products.json) into the generated catalogue without a full
 * import (which needs the recovered site). The importer adds the same records, so both give the
 * same files. Safe to run again: records already there are replaced, never doubled.
 *
 * Usage: node scripts/catalogue/add-new-products.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildNewProduct, lowestPrice, readNewProducts, summaryOf } from './new-products/new-products.mjs';
import { PRODUCT_TYPES } from './product-types.mjs';

const OUT = path.join(process.cwd(), 'public', 'api', 'v1', 'catalogue');
const GENERATED = path.join(process.cwd(), 'src', 'data', 'generated');
const json = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));
const write = (file, data, pretty = false) => fs.writeFile(file, JSON.stringify(data, null, pretty ? 2 : 0) + '\n');

const added = (await readNewProducts()).map(buildNewProduct);
const slugs = new Set(added.map((p) => p.slug));
const summaries = [...(await json(path.join(OUT, 'products.json'))).filter((s) => !slugs.has(s.slug)), ...added.map(summaryOf)];
for (const product of added) await write(path.join(OUT, 'products', `${product.slug}.json`), product);
await write(path.join(OUT, 'products.json'), summaries);

const counted = (category) => {
  const items = summaries.filter((s) => s.categorySlug === category.slug);
  const types = (PRODUCT_TYPES[category.slug] ?? [])
    .map((rule) => ({ slug: rule.slug, name: rule.name, productCount: items.filter((s) => s.typeSlug === rule.slug).length }))
    .filter((t) => t.productCount > 0);
  return { ...category, productCount: items.length, fromPriceCents: lowestPrice(items), types };
};
await write(path.join(OUT, 'categories.json'), (await json(path.join(OUT, 'categories.json'))).map(counted));
await write(path.join(GENERATED, 'navigation.json'), (await json(path.join(GENERATED, 'navigation.json'))).map(counted), true);

const metaFile = path.join(GENERATED, 'catalogue-meta.json');
const meta = await json(metaFile);
const products = await Promise.all(summaries.map(({ slug }) => json(path.join(OUT, 'products', `${slug}.json`))));
Object.assign(meta.counts, {
  products: products.length,
  variants: products.reduce((n, p) => n + p.variants.length, 0),
  customisable: products.filter((p) => p.isCustomizable).length,
  withPrintConfig: products.filter((p) => p.print).length,
  withImage: products.filter((p) => p.images.length).length,
});
await write(metaFile, meta, true);
console.log(`Added ${added.length} new products: ${products.length} in the catalogue.`);
