#!/usr/bin/env node
/**
 * Capture the homepage's Design Studio screenshots (public/home/studio-*.webp) from the real Studio:
 * a fresh design for a product, one of the Studio's own templates applied (placeholder text only,
 * no customer data), then the editor and the same card in the 3D preview. Runs in a throwaway browser profile, so no
 * saved design or approval anywhere is touched.
 *
 *   node scripts/home/capture-studio.mjs [--url http://localhost:5173]
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .map((arg, i, all) => (arg.startsWith('--') ? [arg.slice(2), all[i + 1] ?? 'true'] : null))
    .filter(Boolean),
);
const BASE = String(args.url ?? 'http://localhost:5173').replace(/\/$/, '');
const OUT = path.resolve('public/home');

async function save(page, name, { width = 1600, clip } = {}) {
  const png = await page.screenshot({ clip });
  const dataUrl = await page.evaluate(
    async ([b64, w]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${b64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = Math.round((image.height / image.width) * w);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return `${canvas.width}x${canvas.height}|${canvas.toDataURL('image/webp', 0.86)}`;
    },
    [png.toString('base64'), width],
  );
  const [size, url] = dataUrl.split('|');
  const file = path.join(OUT, `${name}.webp`);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${path.relative(process.cwd(), file)}  ${size}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
}

/** Opens a new design for the product and applies the named template (or the first that fits). */
async function openWithTemplate(page, slug, template) {
  await page.goto(`${BASE}/products/${slug}/design`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Templates' }).click();
  const choice = template ? page.getByRole('button', { name: new RegExp(`^${template}`) }) : page.getByRole('button', { name: /Fits this product\.$/ }).first();
  await choice.click();
  await page.getByRole('button', { name: /^Apply/ }).first().click();
  await page.waitForTimeout(2500);
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
try {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });

  // 1. The editor: a business card template, its name selected and its properties open.
  await openWithTemplate(page, 'business-card-standard', 'Classic emblem');
  await page.getByRole('button', { name: /^Your Name, text/ }).first().click();
  await page.waitForTimeout(1200);
  await save(page, 'studio-editor');

  // 2. The same card in the 3D preview, turned to an angle.
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.getByRole('dialog').getByText('3D', { exact: true }).click();
  await page.waitForTimeout(5000);
  await page.getByRole('button', { name: '3/4 view' }).click();
  await page.waitForTimeout(2500);
  // Just the card and the space around it, without the dialog's header and toolbar.
  await save(page, 'studio-preview-3d', { width: 1000, clip: { x: 300, y: 130, width: 840, height: 680 } });
} finally {
  await browser.close();
}
