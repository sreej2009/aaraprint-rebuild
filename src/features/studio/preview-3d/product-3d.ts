import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import type { Product } from '@/lib/catalogue/types';
import type { StudioProfile } from '../profile/types';
import { BOTTLE_REFERENCE_LABEL, bottle3DSupport, bottleMaterials, bottleModel, bottleModelledLabels, capacityText, type BottleMaterials } from './bottle-model';
import { printFromProfile, resolveProductGeometry } from '@/features/product-geometry/resolve';
import { card3DSupport, CARD_REFERENCE_LABEL, cardAppearance, cardShape, formatCardBuild, formatCardFinish, formatCardOutline, formatCardSize, type CardAppearance } from './card-model';
import { FLAT_REFERENCE_LABEL, flat3DSupport, flatAppearance, formatFlatMaterial, type FlatAppearance } from './flat-model';
import { hasMug3D, MUG_REFERENCE_LABEL, mugMaterials, type MugMaterials } from './mug-model';
import { UMBRELLA_REFERENCE_LABEL, umbrella3DSupport, umbrellaMaterials, type UmbrellaMaterials } from './umbrella-model';

/**
 * The 3D preview's product models (Phase 4 M7 mug, Drinkware V1 bottle, Umbrella Reference
 * V1 single-fold umbrella, BC-1 plain business cards) behind one entry point.
 * Preview and Review ask `preview3DFor(profile)` whether a product has a 3D model, and the model
 * what it draws for the design's product configuration. Each model keeps its own geometry,
 * materials, print mapping and camera in its own modules; the 2D | 3D toggle, the lazy loading
 * and the fallback to 2D are shared.
 */

export type Preview3DKind = 'mug' | 'bottle' | 'umbrella' | 'card' | 'flat';

/** What a model draws for one design: its kind and its part colours / configuration. */
export type Preview3DAppearance =
  | { kind: 'mug'; materials: MugMaterials }
  | { kind: 'bottle'; materials: BottleMaterials }
  | { kind: 'umbrella'; materials: UmbrellaMaterials }
  | { kind: 'card'; materials: CardAppearance }
  | { kind: 'flat'; materials: FlatAppearance };

/** `description`, when given, names the exact model drawn (e.g. its capacity) in place of the model's general one. */
export type Preview3DState = { status: 'ready'; appearance: Preview3DAppearance; description?: string } | { status: 'unavailable'; message: string };

export interface Preview3DModel {
  kind: Preview3DKind;
  /** "mug", "bottle": as in "could look on a bottle, in 3D". */
  noun: string;
  /** The footer's description of the model. */
  description: string;
  referenceLabel: string;
  /** What the model draws for this product and configuration, or why it can't (Preview stays 2D). */
  state(product: Pick<Product, 'slug' | 'optionGroups' | 'variants'>, configuration: Pick<ProductConfiguration, 'options' | 'studio'> & Partial<Pick<ProductConfiguration, 'orientation'>>): Preview3DState;
}

/** The 3D model can't draw this product: said in the 2D preview instead (never a blank 3D view). */
export const PREVIEW_3D_UNSUPPORTED = 'The 3D preview isn’t available for this product, so you’re seeing the 2D preview.';

/** The models draw some configurations only (e.g. ["500ml", "Screw Cap"], ["1L", "Screw Cap"]); any other stays 2D. */
export function bottleNotModelledMessage(configurations: readonly (readonly string[])[]): string {
  return `The 3D preview shows the ${configurations.map((labels) => labels.join(' ')).join(' or ')} bottle only, so you’re seeing the 2D preview. Your choices are unchanged.`;
}

const MUG: Preview3DModel = {
  kind: 'mug',
  noun: 'mug',
  description: '3D preview on a reference 11oz mug',
  referenceLabel: MUG_REFERENCE_LABEL,
  state(product, configuration) {
    const materials = mugMaterials(product, configuration);
    return materials ? { status: 'ready', appearance: { kind: 'mug', materials } } : { status: 'unavailable', message: PREVIEW_3D_UNSUPPORTED };
  },
};

const BOTTLE: Preview3DModel = {
  kind: 'bottle',
  noun: 'bottle',
  description: '3D preview on a reference aluminium bottle',
  referenceLabel: BOTTLE_REFERENCE_LABEL,
  state(product, configuration) {
    const materials = bottleMaterials(product, configuration);
    if (!materials) return { status: 'unavailable', message: PREVIEW_3D_UNSUPPORTED };
    if (!materials.modelled || !materials.modelId) return { status: 'unavailable', message: bottleNotModelledMessage(bottleModelledLabels(product)) };
    const capacity = capacityText(bottleModel(materials.modelId).manifest.referenceCapacity.nominalMl);
    return { status: 'ready', appearance: { kind: 'bottle', materials }, description: `3D preview on a reference ${capacity} aluminium bottle` };
  },
};

/** The umbrella's canopy takes the product colour the profile lists, so its model reads the profile. */
type UmbrellaProfile = Pick<StudioProfile, 'slug' | 'family' | 'print' | 'sides' | 'productView' | 'productColours' | 'mode'>;

/** The card is generated from the product's print size, so its model reads the profile too. */
type CardProfile = Pick<StudioProfile, 'slug' | 'family' | 'print' | 'sides' | 'trim' | 'geometryOptions'>;

function umbrellaModel(profile: UmbrellaProfile): Preview3DModel {
  return {
    kind: 'umbrella',
    noun: 'umbrella',
    description: '3D preview on a reference single-fold umbrella',
    referenceLabel: UMBRELLA_REFERENCE_LABEL,
    state(product, configuration) {
      const materials = umbrellaMaterials(profile, product, configuration);
      return materials ? { status: 'ready', appearance: { kind: 'umbrella', materials } } : { status: 'unavailable', message: PREVIEW_3D_UNSUPPORTED };
    },
  };
}

function cardModel(profile: CardProfile): Preview3DModel {
  return {
    kind: 'card',
    noun: 'business card',
    description: '3D preview on a reference business card',
    referenceLabel: CARD_REFERENCE_LABEL,
    state(product, configuration) {
      const result = cardAppearance(product, configuration);
      if (!result) return { status: 'unavailable', message: PREVIEW_3D_UNSUPPORTED };
      if (result.status === 'unavailable') return result;
      // The card is the print area the configuration resolves to (product-geometry: size, outline,
      // orientation), as the design itself has it; the drawing reads each design's own.
      const resolved = resolveProductGeometry({ profile, product, configuration: { options: configuration.options, studio: configuration.studio, orientation: configuration.orientation ?? null } });
      const shape = cardShape(resolved.surfaces[0]?.print ?? printFromProfile(profile), result.appearance);
      return {
        status: 'ready',
        appearance: { kind: 'card', materials: result.appearance },
        description: `3D preview on a reference ${formatCardSize(shape)} business card, ${formatCardOutline(shape)}${formatCardBuild(result.appearance)}${formatCardFinish(result.appearance.finishes)}`,
      };
    },
  };
}

/**
 * Phase 1 flat products (letterheads, stickers, labels, roll labels): their own model, not a
 * business card's. The description says what is drawn: its size and cut, from the shared sizing
 * function (as the design has it), and its paper or label stock (approximate).
 */
function flatModel(profile: CardProfile): Preview3DModel {
  return {
    kind: 'flat',
    noun: 'product',
    description: '3D preview on a reference flat product',
    referenceLabel: FLAT_REFERENCE_LABEL,
    state(product, configuration) {
      const appearance = flatAppearance(product, configuration);
      if (!appearance) return { status: 'unavailable', message: PREVIEW_3D_UNSUPPORTED };
      const resolved = resolveProductGeometry({ profile, product, configuration: { options: configuration.options, studio: configuration.studio, orientation: configuration.orientation ?? null } });
      const shape = cardShape(resolved.surfaces[0]?.print ?? printFromProfile(profile), { cornerRadiusMm: null });
      const cut = appearance.presentation === 'sheet' ? '' : `, ${formatCardOutline(shape)}`;
      const roll = appearance.presentation === 'roll' ? ' on a roll' : '';
      return {
        status: 'ready',
        appearance: { kind: 'flat', materials: appearance },
        description: `3D preview on a reference ${formatCardSize(shape)} ${appearance.noun}${roll}${cut}, ${formatFlatMaterial(appearance)} (approximate)`,
      };
    },
  };
}

/** The 3D model for a product, or null when it has none (no 2D | 3D toggle is shown). */
export function preview3DFor(profile: UmbrellaProfile & CardProfile): Preview3DModel | null {
  if (hasMug3D(profile)) return MUG;
  if (bottle3DSupport(profile).supported) return BOTTLE;
  if (umbrella3DSupport(profile).supported) return umbrellaModel(profile);
  if (card3DSupport(profile).supported) return cardModel(profile);
  if (flat3DSupport(profile).supported) return flatModel(profile);
  return null;
}
