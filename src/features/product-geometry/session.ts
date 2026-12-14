import { samePrint } from '@/features/studio/schema/compat';
import type { DesignDocument, SurfacePrint } from '@/features/studio/schema/types';
import type { StudioProfile } from '@/features/studio/profile/types';
import type { Product } from '@/lib/catalogue/types';
import { conformToGeometry } from './apply';
import { resolveProductGeometry, type ResolvedSurface } from './resolve';

/**
 * The Studio store's geometry for one product (Phase 1).
 *
 * - `target`: the print areas a design's configuration resolves to.
 * - `conform`: the same design with those print areas (artwork fitted); the same document back
 *   when nothing differs.
 * - `mismatch`: the sides whose saved print area differs from the target — a design saved before
 *   its product's sizing rule (or before the rule changed). Such a design is never changed on its
 *   own: the Studio offers to apply the new size, and only the customer's Apply does (one undo
 *   step).
 */
export interface GeometrySession {
  target(document: DesignDocument): readonly ResolvedSurface[];
  conform(document: DesignDocument): DesignDocument;
  mismatch(document: DesignDocument): GeometryMismatch[];
  /** Whether a change of configuration changes the print areas (a size or shape option, orientation). */
  changes(before: DesignDocument, after: DesignDocument): boolean;
}

export interface GeometryMismatch {
  surfaceId: string;
  label: string;
  current: SurfacePrint;
  target: SurfacePrint;
}

export function productGeometry(product: Pick<Product, 'optionGroups' | 'variants'>, profile: StudioProfile): GeometrySession {
  const target = (document: DesignDocument) => resolveProductGeometry({ profile, product, configuration: document.product.configuration }).surfaces;
  return {
    target,
    conform: (document) => conformToGeometry(document, { surfaces: target(document) }),
    mismatch: (document) =>
      target(document).flatMap((resolved) => {
        const surface = document.surfaces.find((s) => s.id === resolved.id);
        return surface && !samePrint(surface.print, resolved.print) ? [{ surfaceId: surface.id, label: surface.label, current: surface.print, target: resolved.print }] : [];
      }),
    changes: (before, after) => before.product.configuration !== after.product.configuration && !sameTargets(target(before), target(after)),
  };
}

/** Whether two configurations resolve to the same print areas (an option that doesn't change the size or shape). */
export function sameTargets(a: readonly ResolvedSurface[], b: readonly ResolvedSurface[]): boolean {
  return a.length === b.length && a.every((surface, i) => surface.id === b[i]!.id && samePrint(surface.print, b[i]!.print));
}
