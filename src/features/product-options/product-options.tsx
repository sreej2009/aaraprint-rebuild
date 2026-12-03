import { CircleAlert, Redo2, Undo2 } from 'lucide-react';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { Button, OptionChips, QuantityStepper, Switch } from '@/design-system';
import { OptionGroupField } from '@/features/product/option-group-field';
import type { Orientation } from '@/features/product-workflow/configuration';
import { applicableOptions, bindCatalogueOptions, partsSetByCatalogue, type ProductWorkflow } from '@/features/product-workflow/registry';
import type { EntryOptionDefinition, OrderOptionDefinition, StudioOptionDefinition, SurfaceDefinition } from '@/features/product-workflow/types';
import { issuesFor, type ConfigurationIssue } from '@/features/product-workflow/validation';
import { mugPhotoShowsColours } from '@/features/studio/product-view/mug-tint';
import type { StudioStore } from '@/features/studio/store';
import type { Product } from '@/lib/catalogue/types';
import { CataloguePartField, StudioOptionField, type CataloguePart } from './studio-option-field';

/**
 * Product options from the product-family registry (Phase 4 M2), rendered for one product and
 * bound to its design's product configuration in the Studio store. Nothing here decides business
 * rules: options and values come from the registry and catalogue, validation from
 * `validateConfiguration`, and every change is one M1 product command (one undo step).
 */

export interface ProductOptionsProps {
  product: Product;
  workflow: ProductWorkflow;
  store: StudioStore;
  issues: readonly ConfigurationIssue[];
  /**
   * Where the options are shown. `page` (the product page, M2) shows every option. `studio` (the
   * Design Studio's Product options panel, M4) shows only what the registry marks editable in the
   * Studio; the Studio's own Undo and Redo cover these changes.
   */
  mode?: 'page' | 'studio';
}

function IssueText({ issues }: { issues: readonly ConfigurationIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <p className="flex items-start gap-1.5 text-caption font-medium text-danger" data-option-issue>
      <CircleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
      <span>{issues.map((i) => i.message).join(' ')}</span>
    </p>
  );
}

export function ProductOptions({ product, workflow, store, issues, mode = 'page' }: ProductOptionsProps) {
  const inStudio = mode === 'studio';
  const configuration = useStore(store, (s) => s.document.product.configuration);
  const actions = useStore(store, (s) => s.actions);
  const undoLabel = useStore(store, (s) => s.history.past.at(-1)?.label ?? null);
  const redoLabel = useStore(store, (s) => s.history.future.at(-1)?.label ?? null);

  const designable = product.isCustomizable;
  const editable = (behaviour: { editableInStudio: boolean }) => !inStudio || behaviour.editableInStudio;
  const bound = useMemo(() => bindCatalogueOptions(workflow, product).filter(({ definition }) => !inStudio || definition.behaviour.editableInStudio), [workflow, product, inStudio]);
  const orientationOption = designable ? workflow.options.find((o): o is EntryOptionDefinition => o.source === 'entry' && o.role === 'orientation') : undefined;
  const orientation = orientationOption && editable(orientationOption.behaviour) ? orientationOption : undefined;
  const orderOption = workflow.options.find((o): o is OrderOptionDefinition => o.source === 'order');
  const orderQuantity = orderOption && editable(orderOption.behaviour) ? orderOption : undefined;
  const studioOptions = useMemo(() => (designable ? applicableOptions(workflow, product).filter((o): o is StudioOptionDefinition => o.source === 'studio') : []), [designable, workflow, product]);
  const sameDesign = designable && workflow.sameDesignBothSides.available ? workflow.sameDesignBothSides : null;
  // Part colours a catalogue option sets (a mug's Handle Colour) have that one control. On the page
  // it is the catalogue option above; in the Studio the part shows that same option's values among
  // the part colours, and a choice is the same catalogue option change (variant, SKU and price
  // through the catalogue resolver; one undo step; saved with the design).
  const partColourHelp = (option: StudioOptionDefinition): { hint: string | undefined; catalogueParts: CataloguePart[]; partOrder: readonly SurfaceDefinition[] | undefined } => {
    const original = workflow.options.find((o): o is StudioOptionDefinition => o.id === option.id && o.source === 'studio');
    const parts = original?.parts && original.parts !== 'per-product' ? original.parts : [];
    const set = [...partsSetByCatalogue(original ?? option, product)].map(([partId, group]) => ({ id: partId, label: parts.find((p) => p.id === partId)?.label ?? group.name, group }));
    // Mugs with a model show their colours on the Studio's mug (2D and 3D); the page photo doesn't change.
    const shown = option.hint !== undefined && mugPhotoShowsColours(product.slug);
    const hints = shown
      ? [inStudio ? 'Shown on the mug as you choose them, here and in Preview (2D and 3D). Saved with your design as the colours to produce.' : `${option.hint} In the Design Studio they’re shown on the mug, in 2D and in the 3D preview.`]
      : [option.hint];
    if (!inStudio) for (const s of set) hints.push(`${s.label}: chosen with ${s.group.name} above.`);
    const noun = workflow.family.id === 'mug' ? 'mug' : 'product';
    return {
      hint: hints.filter(Boolean).join(' ') || undefined,
      catalogueParts: inStudio
        ? set.map((s) => ({
            id: s.id,
            field: (
              <CataloguePartField
                label={s.label}
                product={product}
                group={s.group}
                selection={configuration.options}
                onChange={(groupId, valueId) => actions.setProductOption(groupId, valueId)}
                hint={`${s.label} colour changes the ${noun} variant and price.`}
              />
            ),
          }))
        : [],
      partOrder: inStudio && set.length > 0 ? parts : undefined,
    };
  };
  const orientationIssues = orientation ? issuesFor(issues, orientation.id) : [];

  return (
    <section aria-labelledby="product-options-heading" className="flex flex-col gap-6" data-product-options={workflow.family.id}>
      <div className="flex items-center justify-between gap-3">
        {inStudio ? (
          <h3 id="product-options-heading" className="text-body-sm font-semibold text-fg">
            Your choices
          </h3>
        ) : (
          <h2 id="product-options-heading" className="text-h4 font-semibold text-fg">
            Your choices
          </h2>
        )}
        {!inStudio && (
        <div className="flex items-center gap-1">
          <Button type="button" size="sm" variant="ghost" disabled={!undoLabel} onClick={() => actions.undo()} aria-label={undoLabel ? `Undo: ${undoLabel}` : 'Undo'}>
            <Undo2 aria-hidden="true" /> Undo
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={!redoLabel} onClick={() => actions.redo()} aria-label={redoLabel ? `Redo: ${redoLabel}` : 'Redo'}>
            <Redo2 aria-hidden="true" /> Redo
          </Button>
        </div>
        )}
      </div>

      {inStudio && bound.length === 0 && !orientation && !orderQuantity && studioOptions.length === 0 && !sameDesign && (
        <p className="text-body-sm text-fg-muted" data-no-studio-options>
          This product’s options are chosen on the product page.
        </p>
      )}

      {orientation && (
        <div className="flex flex-col gap-1.5" data-option={orientation.id} data-option-source="entry">
          <OptionChips
            label={orientation.label}
            hint={orientation.behaviour.required ? 'Required before you design' : undefined}
            required={orientation.behaviour.required}
            value={configuration.orientation ?? undefined}
            onValueChange={(value) => actions.setOrientation(value as Orientation)}
            options={orientation.values.map((v) => ({ value: v.id, label: v.label }))}
          />
          <IssueText issues={orientationIssues} />
        </div>
      )}

      {bound.map(({ definition, group }) => (
        <div key={group.id} className="flex flex-col gap-1.5" data-option={definition.id} data-option-source="catalogue">
          <OptionGroupField product={product} group={group} selection={configuration.options} onChange={(groupId, valueId) => actions.setProductOption(groupId, valueId)} />
          <IssueText issues={issuesFor(issues, definition.id, group.id)} />
        </div>
      ))}

      {orderQuantity && (
        <div className="flex flex-col gap-1.5" data-option={orderQuantity.id} data-option-source="order">
          <QuantityStepper
            label={product.quantityStepper === 'sets' ? 'Number of sets' : 'Quantity'}
            value={configuration.quantity}
            onValueChange={(quantity) => actions.setOrderQuantity(quantity)}
            min={orderQuantity.min}
            max={orderQuantity.max}
          />
          <IssueText issues={issuesFor(issues, orderQuantity.id)} />
        </div>
      )}

      {(studioOptions.length > 0 || sameDesign) && (
        <div className={inStudio && bound.length === 0 ? 'flex flex-col gap-5' : 'flex flex-col gap-5 border-t border-border pt-5'} data-studio-options>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-body font-semibold text-fg">Product details</h3>
            <p className="text-caption text-fg-muted">{inStudio ? 'Saved with your design. Changes can be undone.' : 'Saved with your design. You can change these again in the Design Studio.'}</p>
          </div>
          {studioOptions.map((option) => (
            <div key={option.id} data-option={option.id} data-option-source="studio">
              <StudioOptionField option={option} choices={configuration.studio} onChoose={(key, choice) => actions.setStudioChoice(key, choice)} {...(option.role === 'part-colour' ? partColourHelp(option) : {})} />
            </div>
          ))}
          {sameDesign && (
            <Switch
              label="Same design on both sides"
              description="The back repeats the front. Turn off to design each side separately."
              checked={configuration.sameDesignBothSides ?? sameDesign.defaultOn}
              onCheckedChange={(on) => actions.setSameDesignBothSides(on)}
            />
          )}
        </div>
      )}
    </section>
  );
}
