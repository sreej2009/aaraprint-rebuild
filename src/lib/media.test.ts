import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- a plain script without type declarations
import { ASSET_RIGHTS } from '../../scripts/studio/studio-rules.mjs';
import { isPublicMedia, OWNER_CLEARED_FOLDERS } from './media';

describe('media that may be published', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('is the business’s own photos and exactly the folders the owner cleared', () => {
    const cleared = Object.entries(ASSET_RIGHTS as Record<string, { status: string }>).filter(([key, rights]) => key.endsWith('/') && rights.status === 'cleared').map(([key]) => key);
    expect([...OWNER_CLEARED_FOLDERS].sort()).toEqual(cleared.sort());
    expect(isPublicMedia('product-media/visiting-cards/business-card-foil/1.jpeg')).toBe(true);
    for (const ref of ['products/clothing-caps-bags-2d/apparel-cap-puma-front.png', 'products/polo/front.png', 'products/signs-posters-2d/x.png', 'models/polo-shirt.glb']) expect(isPublicMedia(ref), ref).toBe(false);
  });

  it('hides every other mockup on the GitHub Pages preview only', async () => {
    const mockup = 'products/signs-posters-2d/x.png';
    const own = 'product-media/a/b/1.jpg';
    expect((await import('./media')).hasMedia(mockup)).toBe(true);

    vi.resetModules();
    vi.stubEnv('VITE_MEDIA_BASE_URL', 'https://media.example/base');
    vi.stubEnv('VITE_MEDIA_PUBLIC_ONLY', 'true');
    const pages = await import('./media');
    expect(pages.hasMedia(mockup)).toBe(false);
    expect(pages.hasMedia(own)).toBe(true);
    expect(pages.hasMedia('product-images/pen-gel-ink.webp'), 'images made for our products ship with the app').toBe(true);
    expect(pages.hasMedia('https://images.unsplash.com/photo-1')).toBe(true);
    expect(pages.mediaUrl(own)).toBe('https://media.example/base/product-media/a/b/1.jpg');
  });
});
