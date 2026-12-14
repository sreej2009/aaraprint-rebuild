import { resizeSurface } from '@/features/studio/commands/surfaces';
import { samePrint } from '@/features/studio/schema/compat';
import type { DesignDocument } from '@/features/studio/schema/types';
import type { ResolvedGeometry } from './resolve';

/**
 * Give a design the print areas its configuration resolves to (Phase 1). Each side that differs is
 * resized with its artwork scaled to fit and centred (`resizeSurface` 'fit', as a template is
 * fitted) — nothing is lost or left outside. Same document back when nothing differs, so a design
 * whose product has no geometry rule is never touched.
 */
export function conformToGeometry(document: DesignDocument, geometry: Pick<ResolvedGeometry, 'surfaces'> | null): DesignDocument {
  if (!geometry) return document;
  let next = document;
  for (const resolved of geometry.surfaces) {
    const surface = next.surfaces.find((s) => s.id === resolved.id);
    if (!surface || samePrint(surface.print, resolved.print)) continue;
    next = resizeSurface(next, surface.id, resolved.print, 'fit');
  }
  return next;
}
