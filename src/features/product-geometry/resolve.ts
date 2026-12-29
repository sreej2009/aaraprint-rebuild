import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { Product } from '@/lib/catalogue/types';
import type { StudioProfile } from '@/features/studio/profile/types';
import type { SurfacePrint, TrimOutline } from '@/features/studio/schema/types';
import { buildOutline, rotateOutline } from './outlines';
import { geometryRuleFor, type GeometryChoice, type GeometryRule } from './rules';

/**
 * The shared sizing function (Phase 1): one place that says what a product's print area is for a
 * configuration — size, DPI, bleed, safe zone and cut shape — read by the design (its surfaces'
 * `print`), and through it by the 2D editor, Print check and the 3D preview. Pure.
 *
 * A product without a geometry rule gets exactly its Studio profile's print area (as every design
 * had before), so products outside Phase 1 are unchanged.
 */

export interface GeometryInput {
  profile: Pick<StudioProfile, 'slug' | 'print' | 'trim' | 'sides' | 'geometryOptions'>;
  /** The catalogue product: option value keys and the default variant. Null: options are ignored. */
  product: Pick<Product, 'optionGroups' | 'variants'> | null;
  configuration: Pick<ProductConfiguration, 'options' | 'orientation' | 'studio'>;
}

export interface ResolvedSurface {
  id: string;
  label: string;
  print: SurfacePrint;
}

export interface ResolvedGeometry {
  slug: string;
  surfaces: ResolvedSurface[];
  /** The rule used, or null (profile as is). */
  rule: string | null;
  /** The size or shape chosen comes from a practical default, not yet confirmed by the printer. */
  provisional: boolean;
  /** Catalogue options that change the real size or shape but aren't applied (profile `geometryOptions` not handled). */
  unresolved: string[];
}

const MM_PER_INCH = 25.4;
const px = (mm: number, dpi: number) => Math.max(1, Math.round((mm / MM_PER_INCH) * dpi));

/** The profile's own print area: what every design had before Phase 1. */
export function printFromProfile(profile: Pick<StudioProfile, 'print' | 'trim'>): SurfacePrint {
  const { widthPx, heightPx, dpi, bleedPx, safeZonePx } = profile.print;
  return { widthPx, heightPx, dpi, bleedPx, safeZonePx, trim: { shape: profile.trim.shape, cornerRadiusPx: profile.trim.cornerRadiusPx } };
}

/** The value chosen for the rule's option: a catalogue value key, a Studio value id, or a size. */
function chosen(rule: GeometryRule, input: GeometryInput): { key: string | null; dimensions: { widthMm: number; heightMm: number } | null } {
  const from = rule.choice?.from;
  if (!from) return { key: null, dimensions: null };
  if ('studioOption' in from) {
    const choice = input.configuration.studio[from.studioOption];
    if (choice?.type === 'choice') return { key: choice.valueId, dimensions: null };
    if (choice?.type === 'dimensions') return { key: choice.presetId, dimensions: { widthMm: choice.widthMm, heightMm: choice.heightMm } };
    return { key: null, dimensions: null };
  }
  const group = input.product?.optionGroups.find((g) => g.name === from.catalogueGroup);
  if (!group) return { key: null, dimensions: null };
  const defaults = input.product?.variants.find((v) => v.isDefault)?.optionValueIds ?? [];
  const valueId = input.configuration.options[group.id] ?? group.values.find((v) => defaults.includes(v.id))?.id;
  return { key: group.values.find((v) => v.id === valueId)?.key ?? null, dimensions: null };
}

/** The same print area at another resolution. */
function atDpi(print: SurfacePrint, dpi: number): SurfacePrint {
  const scale = (value: number) => Math.round((value * dpi) / print.dpi);
  return {
    ...print,
    dpi,
    widthPx: scale(print.widthPx),
    heightPx: scale(print.heightPx),
    bleedPx: scale(print.bleedPx),
    safeZonePx: scale(print.safeZonePx),
    trim: { ...print.trim, cornerRadiusPx: scale(print.trim.cornerRadiusPx) },
  };
}

/** Apply one choice to the profile's print area. */
function applyChoice(profilePrint: SurfacePrint, choice: GeometryChoice): SurfacePrint {
  const base = choice.dpi ? atDpi(profilePrint, choice.dpi) : profilePrint;
  let widthPx = choice.widthMm ? px(choice.widthMm, base.dpi) : base.widthPx;
  let heightPx = choice.heightMm ? px(choice.heightMm, base.dpi) : base.heightPx;
  if (choice.fit === 'square') widthPx = heightPx = Math.min(widthPx, heightPx);
  const shape = choice.shape ?? base.trim.shape;
  const half = Math.floor(Math.min(widthPx, heightPx) / 2);
  const radius =
    shape !== 'rounded-rectangle' ? 0 : choice.keepProfileRadius ? base.trim.cornerRadiusPx : choice.cornerRadiusMm !== undefined ? px(choice.cornerRadiusMm, base.dpi) : base.trim.cornerRadiusPx;
  const trim: SurfacePrint['trim'] = { shape, cornerRadiusPx: Math.min(radius, half) };
  if (shape === 'path' && choice.outline) {
    trim.outline = buildOutline(choice.outline, (widthPx / base.dpi) * MM_PER_INCH, (heightPx / base.dpi) * MM_PER_INCH);
  }
  // Bleed and safe zone (px) stay the profile's; they never exceed what the area can hold.
  return { ...base, widthPx, heightPx, bleedPx: Math.min(base.bleedPx, half), safeZonePx: Math.min(base.safeZonePx, Math.max(half - 1, 0)), trim };
}

/** Lay the area as the orientation asks: Vertical upright, Horizontal flat (a quarter turn when needed). */
function orient(print: SurfacePrint, orientation: GeometryInput['configuration']['orientation']): SurfacePrint {
  if (!orientation || print.widthPx === print.heightPx) return print;
  const upright = print.heightPx > print.widthPx;
  if ((orientation === 'vertical') === upright) return print;
  const outline: TrimOutline | undefined = print.trim.outline ? rotateOutline(print.trim.outline) : undefined;
  return { ...print, widthPx: print.heightPx, heightPx: print.widthPx, trim: outline ? { ...print.trim, outline } : { ...print.trim } };
}

export function resolveProductGeometry(input: GeometryInput): ResolvedGeometry {
  const { profile } = input;
  const base = printFromProfile(profile);
  const rule = geometryRuleFor(profile.slug);
  let print = base;
  let provisional = false;
  if (rule?.choice) {
    const { key, dimensions } = chosen(rule, input);
    if (rule.choice.dimensions && dimensions) {
      print = applyChoice(base, { widthMm: dimensions.widthMm, heightMm: dimensions.heightMm });
      provisional = true;
    } else if (key !== null || 'studioOption' in rule.choice.from) {
      // An unset Studio choice is the first listed value (the profile's own shape). A catalogue
      // choice is the configuration's, or the default variant's; without the product, nothing changes.
      const value = (key ? rule.choice.values[key] : undefined) ?? Object.values(rule.choice.values)[0];
      if (value) {
        print = applyChoice(base, value);
        provisional = value.provisional === true;
      }
    }
  }
  if (rule?.orientation === 'swap') print = orient(print, input.configuration.orientation);
  const handled = new Set(rule?.handles ?? []);
  return {
    slug: profile.slug,
    surfaces: profile.sides.map((side) => ({ id: side.id, label: side.label, print: copyPrint(print) })),
    rule: rule ? rule.slug : null,
    provisional,
    unresolved: profile.geometryOptions.filter((name) => !handled.has(name)),
  };
}

/** Options that change the printed size or shape and are not applied yet (for Print check's note). */
export function unresolvedGeometryOptions(profile: Pick<StudioProfile, 'slug' | 'geometryOptions'>): string[] {
  const handled = new Set(geometryRuleFor(profile.slug)?.handles ?? []);
  return profile.geometryOptions.filter((name) => !handled.has(name));
}

/** A copy that shares nothing mutable with another surface's print. */
function copyPrint(print: SurfacePrint): SurfacePrint {
  return { ...print, trim: { ...print.trim } };
}
