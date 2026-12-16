#!/usr/bin/env node
/**
 * Capture the homepage hero's still picture (public/home/hero-composition.webp) from the 3D scene
 * itself, so the picture shown first, on phones and with "reduce motion" is exactly the 3D one at rest.
 *
 * Run it whenever src/features/home/hero-3d changes, with the site running (dev server or a build):
 *   node scripts/home/capture-hero.mjs [--url http://localhost:5173/] [--out public/home/hero-composition.webp]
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
const URL = String(args.url ?? 'http://localhost:5173/');
const OUT = path.resolve(String(args.out ?? 'public/home/hero-composition.webp'));
// The picture's size: the hero's 6 : 5 frame at twice its widest on-screen size.
const [WIDTH, HEIGHT] = [1320, 1100];

const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => (window.__AARAPRINT_HERO_STILL__ = true));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="hero-visual"][data-scene="3d"]', { timeout: 30_000 });
  await page.waitForTimeout(500);
  const dataUrl = await page.evaluate(
    ([width, height]) => {
      const source = document.querySelector('[data-testid="hero-visual"] canvas');
      if (!(source instanceof HTMLCanvasElement)) throw new Error('No hero canvas');
      const out = document.createElement('canvas');
      out.width = width;
      out.height = height;
      out.getContext('2d').drawImage(source, 0, 0, width, height);
      return out.toDataURL('image/webp', 0.86);
    },
    [WIDTH, HEIGHT],
  );
  if (!dataUrl.startsWith('data:image/webp')) throw new Error('This browser cannot write WebP');
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log(`${path.relative(process.cwd(), OUT)}  ${WIDTH}×${HEIGHT}  ${Math.round(fs.statSync(OUT).size / 1024)} KB`);
} finally {
  await browser.close();
}
