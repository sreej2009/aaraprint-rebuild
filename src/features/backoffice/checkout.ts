import { cartService, type CartLine } from '@/features/cart/cart';
import type { OrderOption } from '@/features/orders/types';
import type { ProductConfiguration } from '@/features/product-workflow/configuration';
import { partsSetByCatalogue, productWorkflow } from '@/features/product-workflow/registry';
import type { SurfaceDefinition } from '@/features/product-workflow/types';
import { finishOffers } from '@/features/studio/finishes/finish-rules';
import { browserRepository } from '@/features/studio/persistence/repository';
import type { SurfacePrint } from '@/features/studio/schema/types';
import { parseDesign } from '@/features/studio/schema/validate';
import { catalogueApi } from '@/lib/api/catalogue';
import type { Product } from '@/lib/catalogue/types';
import { OfficeError, backOffice, type PlaceOrderLine } from './office';
import type { OfficeOrder } from './types';

export interface CheckoutDetails {
  name: string;
  phone: string;
  email: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  note: string;
}

export const EMPTY_DETAILS: CheckoutDetails = { name: '', phone: '', email: '', line1: '', line2: '', city: '', state: '', postalCode: '', note: '' };

/** What is wrong with each field; empty when the form can be sent. */
export function detailsProblems(d: CheckoutDetails): Partial<Record<keyof CheckoutDetails, string>> {
  const problems: Partial<Record<keyof CheckoutDetails, string>> = {};
  if (!d.name.trim()) problems.name = 'Enter your name.';
  if (!/^(\+?91[ -]?)?[6-9]\d{4}[ -]?\d{5}$/.test(d.phone.trim())) problems.phone = 'Enter a 10-digit mobile number.';
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(d.email.trim())) problems.email = 'Enter a valid email address.';
  if (!d.line1.trim()) problems.line1 = 'Enter your address.';
  if (!d.city.trim()) problems.city = 'Enter your town or city.';
  if (!d.state.trim()) problems.state = 'Enter your state.';
  if (!/^[1-9]\d{5}$/.test(d.postalCode.trim())) problems.postalCode = 'Enter the 6-digit PIN code.';
  return problems;
}

/**
 * Every choice in words, for the person who makes it: catalogue options, the artwork as it was
 * approved, then the Studio's own. The orientation asked for before designing is left out: many
 * products keep their one shape whatever was asked, so only the artwork itself is certain.
 */
export function orderOptions(product: Pick<Product, 'slug' | 'optionGroups'>, configuration: ProductConfiguration, print: Pick<SurfacePrint, 'widthPx' | 'heightPx' | 'dpi'>): OrderOption[] {
  const options: OrderOption[] = product.optionGroups.flatMap((group) => {
    const value = group.values.find((v) => v.id === configuration.options[group.id]);
    return value ? [{ name: group.name, value: value.label }] : [];
  });
  const inches = (px: number) => String(Number((px / print.dpi).toFixed(2)));
  const shape = print.widthPx === print.heightPx ? 'Square' : print.widthPx > print.heightPx ? 'Landscape' : 'Portrait';
  options.push({ name: 'Artwork', value: `${shape}, ${inches(print.widthPx)} in wide × ${inches(print.heightPx)} in high` });
  const workflow = productWorkflow(product.slug);
  for (const [key, choice] of Object.entries(configuration.studio)) {
    const [optionId, partId] = key.split(':');
    const option = workflow?.options.find((o) => o.id === optionId);
    if (option?.source !== 'studio') continue;
    // A part whose colour a catalogue option sets is already named above.
    if (partId && partsSetByCatalogue(option, product).has(partId)) continue;
    const part = Array.isArray(option.parts) ? (option.parts as readonly SurfaceDefinition[]).find((p) => p.id === partId) : undefined;
    const label = (valueId: string | null) => (option.values.status === 'known' ? option.values.values.find((v) => v.id === valueId)?.label : undefined);
    const value =
      choice.type === 'dimensions'
        ? [label(choice.presetId), `${choice.widthMm} × ${choice.heightMm} mm`].filter(Boolean).join(', ')
        : choice.type === 'colour'
          ? [label(choice.valueId), choice.hex].filter(Boolean).join(', ')
          : (label(choice.valueId) ?? choice.valueId);
    options.push({ name: part ? `${option.label}, ${part.label}` : option.label, value });
  }
  const sameDesign = workflow?.sameDesignBothSides;
  if (sameDesign?.available && (configuration.sameDesignBothSides ?? sameDesign.defaultOn)) options.push({ name: 'Both sides', value: 'Same design' });
  return options;
}

async function orderLine(line: CartLine): Promise<PlaceOrderLine> {
  const repository = browserRepository();
  const [version, product] = await Promise.all([repository.getVersion(line.design.versionId), catalogueApi.getProduct(line.productSlug)]);
  if (!version || !product) throw new OfficeError(`The approved design for ${line.productName} is no longer on this device. Remove it from your cart and add it again.`);
  const parsed = parseDesign(version.document);
  if (!parsed.ok) throw new OfficeError(`The approved design for ${line.productName} can’t be read. Open the design and approve it again.`);
  const { pictureOf, renderPrintFiles } = await import('./print-files');
  const files = await renderPrintFiles(parsed.document, finishOffers(product, line.configuration), repository);
  return {
    cartLine: line,
    // The cart line records the approval it was added with, so a later edit to the design can't slip in.
    approval: { versionId: line.design.versionId, fingerprint: line.design.fingerprint, approvedAt: line.design.approvedAt, variantId: line.variantId, sku: line.sku, quantity: line.quantity },
    approvedVersion: { versionId: version.versionId, fingerprint: version.fingerprint, document: version.document },
    options: orderOptions(product, line.configuration, parsed.document.surfaces[0]!.print),
    files,
    thumbnail: typeof version.thumbnail === 'string' && version.thumbnail.startsWith('data:image/png;base64,') ? version.thumbnail : await pictureOf(files[0]!.blob),
  };
}

/** Make the print files, store the order, and take its items out of the cart. */
export async function placeCartOrder(lines: readonly CartLine[], details: CheckoutDetails, onStep: (done: number) => void): Promise<OfficeOrder> {
  const made: PlaceOrderLine[] = [];
  for (const line of lines) {
    onStep(made.length);
    made.push(await orderLine(line));
  }
  onStep(made.length);
  const order = await backOffice().placeOrder({
    customer: { name: details.name.trim(), email: details.email.trim(), phone: details.phone.trim() },
    deliveryAddress: { line1: details.line1.trim(), line2: details.line2.trim() || null, city: details.city.trim(), state: details.state.trim(), postalCode: details.postalCode.trim(), country: 'India' },
    customerNote: details.note,
    lines: made,
  });
  for (const line of lines) cartService().remove(line.lineId);
  return order;
}
