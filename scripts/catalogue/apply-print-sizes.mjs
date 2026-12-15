#!/usr/bin/env node
/**
 * Apply print-sizes.json to the generated catalogue without a full import (which needs the
 * recovered site). The importer applies the same records, so both give the same files.
 *
 * Usage: node scripts/catalogue/apply-print-sizes.mjs   (then npm run studio:profiles)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { applyPrintSizes, readPrintSizes } from './print-sizes.mjs';

const OUT = path.join(process.cwd(), 'public', 'api', 'v1', 'catalogue', 'products');
const records = await readPrintSizes();
const products = await Promise.all(records.map(async ({ slug }) => JSON.parse(await fs.readFile(path.join(OUT, `${slug}.json`), 'utf8'))));
const changed = applyPrintSizes(products, records);
for (const product of products) if (changed.includes(product.slug)) await fs.writeFile(path.join(OUT, `${product.slug}.json`), `${JSON.stringify(product)}\n`);
console.log(`Corrected ${changed.length} print sizes${changed.length ? `: ${changed.join(', ')}` : ''}.`);
