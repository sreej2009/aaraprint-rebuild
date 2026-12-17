import type { StudioProfile } from '../profile/types';

/**
 * A stand-in "cut to the artwork" product for development (M3). No real product is cut to its
 * artwork yet: the Custom Die-Cut Calendar and the Acrylic Standee wait for their records, sizes
 * and prices (M1, decisions D1–D3) and their cutting values wait for the supplier (D4). So that the
 * Cutline tool can be seen and checked in the running app, `npm run dev` with
 * `?cutline-fixture=1` on any Studio page treats that product as cut around its artwork on its
 * first side, with the starting values below. Real profiles, records and saved designs are never
 * changed, production builds leave this out (the only caller is behind `import.meta.env.DEV`), and
 * `?cutline-fixture=0` turns it off again.
 */

export const CUTLINE_FIXTURE_PARAM = 'cutline-fixture';
const STORAGE_KEY = 'aaraprint:dev:cutline-fixture';

/** Development stand-ins only: NOT supplier values (D4). */
export const FIXTURE_OFFSET_MM = 3;
export const FIXTURE_SAFE_MARGIN_MM = 2;

/** On when the URL says so (remembered for the tab), off with `=0`. */
export function cutlineFixtureRequested(url: URL, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null): boolean {
  const asked = url.searchParams.get(CUTLINE_FIXTURE_PARAM);
  try {
    if (asked === '1') storage?.setItem(STORAGE_KEY, 'on');
    if (asked === '0') storage?.removeItem(STORAGE_KEY);
    return asked === '1' || (asked !== '0' && storage?.getItem(STORAGE_KEY) === 'on');
  } catch {
    return asked === '1';
  }
}

/** The profile, cut around the artwork on its first side. A profile that already has a cutline is kept as it is. */
export function withCutlineFixture(profile: StudioProfile): StudioProfile {
  const side = profile.sides[0];
  if (profile.cutline || !side) return profile;
  return { ...profile, devCutline: true, cutline: { sideId: side.id, offsetMm: FIXTURE_OFFSET_MM, safeMarginMm: FIXTURE_SAFE_MARGIN_MM } };
}
