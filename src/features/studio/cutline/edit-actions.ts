import type { EditResult } from '@/features/cutline';
import * as cmd from '../commands';
import type { SurfaceCutline } from '../schema/types';
import type { StudioStore } from '../store';
import { rounded } from './model';

/**
 * Run an M2 edit on a side's cutline as one undo step (rounded for storage). Every edit is a new
 * revision with no confirmation, so a cutline changed after confirming must be confirmed again.
 * Returns why the edit couldn't be made, or null.
 */
export function applyCutlineEdit(store: StudioStore, sideId: string, saved: SurfaceCutline, result: EditResult, label: string, options: { coalesceKey?: string } = {}): string | null {
  if (!result.ok) return result.reason;
  store.getState().actions.execute(label, (d) => cmd.setSurfaceCutline(d, sideId, { ...saved, cutline: rounded(result.cutline) }), { surfaceId: sideId, ...options });
  return null;
}
