import type { TrimOutline } from '@/features/studio/schema/types';
import type { Cutline, PixelRect } from './types';

/**
 * The cutline as a schema v5 `TrimOutline` (0–1 coordinates of a box), so the Studio's clip,
 * Print check and proof can use it like any die-cut outline (M3). `box` is where the outline's
 * 0–1 square lies, in the same artwork pixels as the cutline (normally the cutline's own bounds,
 * or the trim box the artwork is placed in). Only geometry is copied, never artwork.
 */
export function toTrimOutline(cutline: Cutline, box: PixelRect, id = 'artwork-silhouette'): TrimOutline {
  if (!(box.width > 0 && box.height > 0)) throw new RangeError('The outline box needs a size.');
  return { id, points: cutline.points.map(([x, y]) => [(x - box.x) / box.width, (y - box.y) / box.height] as const) };
}
