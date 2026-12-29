#!/usr/bin/env node
/**
 * Apply product-images.json to the generated catalogue without a full import (which needs the
 * recovered site). The importer applies the same records, so both give the same files.
 *
 * Usage: node scripts/catalogue/apply-product-images.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { applyProductImages, fillFromStudioMockups, readProductImages } from './product-images.mjs';

const OUT = path.join(process.cwd(), 'public', 'api', 'v1', 'catalogue');
const json = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));
const write = (file, data) => fs.writeFile(file, JSON.stringify(data) + '\n');

const summaries = await json(path.join(OUT, 'products.json'));
const summaryOf = new Map(summaries.map((summary) => [summary.slug, summary]));
const records = await readProductImages();
const products = await Promise.all(summaries.map(({ slug }) => json(path.join(OUT, 'products', `${slug}.json`))));
const chosen = applyProductImages(products, records);
const filled = fillFromStudioMockups(products);
const changed = [...chosen, ...filled];
for (const product of products) {
  if (!changed.includes(product.slug)) continue;
  summaryOf.get(product.slug).image = product.images[0];
  await write(path.join(OUT, 'products', `${product.slug}.json`), product);
}
await write(path.join(OUT, 'products.json'), summaries);
console.log(`Applied ${chosen.length} product images and ${filled.length} Studio mockups.`);
