import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge, Button, Card, Dialog, DialogContent, Field, Input, NativeSelect, PageHeader, Spinner, Switch, Textarea, toast } from '@/design-system';
import { ProductImage } from '@/features/catalogue/product-image';
import { catalogueApi } from '@/lib/api/catalogue';
import type { Availability } from '@/lib/catalogue/launch';
import { categories } from '@/lib/catalogue/navigation';
import { hasConfirmedPrice } from '@/lib/catalogue/price-status';
import type { Product, ProductSummary } from '@/lib/catalogue/types';
import { formatINR } from '@/lib/format';
import { availabilityOfProduct, editedProduct, editedSummary, saveProductEdit, useProductEdits, type ProductEdit } from './product-edits';
import { useCatalogue } from './use-catalogue';

const PAGE = 25;

function save(slug: string, edit: ProductEdit | null): boolean {
  try {
    saveProductEdit(slug, edit);
    return true;
  } catch {
    toast({ tone: 'danger', title: 'That couldn’t be saved', description: 'This browser is out of storage space or blocks it.' });
    return false;
  }
}

export function AdminProducts() {
  const catalogue = useCatalogue();
  const edits = useProductEdits();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [availability, setAvailability] = useState<Availability | ''>('');
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<string | null>(null);

  const matching = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (catalogue ?? [])
      .map((p) => editedSummary(p, edits[p.slug]))
      .filter((p) => (!category || p.categorySlug === category) && (!availability || availabilityOfProduct(p) === availability) && words.every((w) => `${p.name} ${p.slug}`.toLowerCase().includes(w)));
  }, [catalogue, edits, search, category, availability]);

  if (!catalogue) return <Spinner />;
  const narrow = (change: () => void) => {
    change();
    setShown(PAGE);
  };
  return (
    <>
      <PageHeader title="Products" description="Change names, prices and what customers can order." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Search">
          <Input type="search" value={search} onChange={(e) => narrow(() => setSearch(e.target.value))} />
        </Field>
        <Field label="Category">
          <NativeSelect value={category} onChange={(e) => narrow(() => setCategory(e.target.value))}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Availability">
          <NativeSelect value={availability} onChange={(e) => narrow(() => setAvailability(e.target.value as Availability | ''))}>
            <option value="">All</option>
            <option value="available">Available</option>
            <option value="coming-soon">Coming Soon</option>
          </NativeSelect>
        </Field>
      </div>
      <output className="text-body-sm text-fg-muted" data-testid="product-count">
        {matching.length} {matching.length === 1 ? 'product' : 'products'}
      </output>
      <ul className="flex flex-col gap-3">
        {matching.slice(0, shown).map((product) => (
          <li key={product.slug}>
            <ProductRow product={product} edit={edits[product.slug]} onEdit={() => setEditing(product.slug)} />
          </li>
        ))}
      </ul>
      {matching.length > shown && (
        <Button variant="secondary" className="self-center" onClick={() => setShown(shown + PAGE)}>
          Show more
        </Button>
      )}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && <ProductEditor key={editing} slug={editing} edit={edits[editing]} onClose={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}

function ProductRow({ product, edit, onEdit }: { product: ProductSummary; edit: ProductEdit | undefined; onEdit: () => void }) {
  const priced = hasConfirmedPrice(product);
  const available = availabilityOfProduct(product) === 'available';
  return (
    <Card padding="sm" className="flex flex-wrap items-center gap-4" data-testid="product-row" data-slug={product.slug}>
      <ProductImage image={product.image} name={product.name} categorySlug={product.categorySlug} className="size-16 shrink-0 rounded-md border border-border" />
      <div className="min-w-48 flex-1">
        <h2 className="flex flex-wrap items-center gap-2 text-body font-semibold text-fg">
          {product.name} {edit && <Badge tone="accent">Edited</Badge>}
        </h2>
        <p className="text-body-sm text-fg-muted">
          {categories.find((c) => c.slug === product.categorySlug)?.name}, {priced ? `from ${formatINR(product.fromPriceCents)}` : 'no price yet'}
        </p>
      </div>
      <Switch
        label={available ? 'Available' : 'Coming Soon'}
        className="w-44"
        checked={available}
        disabled={!priced && !available}
        onCheckedChange={(on) => save(product.slug, { ...edit, availability: on ? 'available' : 'coming-soon' })}
      />
      <Button size="sm" variant="secondary" onClick={onEdit} aria-label={`Edit ${product.name}`}>
        Edit
      </Button>
    </Card>
  );
}

function ProductEditor({ slug, edit, onClose }: { slug: string; edit: ProductEdit | undefined; onClose: () => void }) {
  const [original, setOriginal] = useState<Product | null | 'failed'>(null);
  useEffect(() => {
    let live = true;
    catalogueApi.getProduct(slug).then(
      (product) => live && setOriginal(product ?? 'failed'),
      () => live && setOriginal('failed'),
    );
    return () => {
      live = false;
    };
  }, [slug]);
  if (original === null || original === 'failed') return <DialogContent title="Edit product">{original ? 'This product couldn’t be loaded. Close this and try again.' : <Spinner />}</DialogContent>;
  return <ProductForm original={original} edit={edit} onClose={onClose} />;
}

const rupees = (cents: number) => (cents > 0 ? String(cents / 100) : '');

function ProductForm({ original, edit, onClose }: { original: Product; edit: ProductEdit | undefined; onClose: () => void }) {
  const current = editedProduct(original, edit);
  const [words, setWords] = useState({ name: current.name, shortDescription: current.shortDescription, description: current.description });
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(current.variants.map((v) => [v.id, rupees(v.priceCents)])));
  const [percent, setPercent] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const label = (variant: Product['variants'][number]) => original.optionGroups.flatMap((g) => g.values.filter((v) => variant.optionValueIds.includes(v.id)).map((v) => v.label)).join(', ') || 'Price';
  // Options in the catalogue's own order, so sizes and quantities read in sequence.
  const position = (variant: Product['variants'][number]) => original.optionGroups.map((g) => String(g.values.findIndex((v) => variant.optionValueIds.includes(v.id))).padStart(3, '0')).join('.');
  const variants = [...original.variants].sort((a, b) => position(a).localeCompare(position(b)));

  const applyPercent = () => {
    const change = Number(percent);
    if (!percent.trim() || !Number.isFinite(change) || change <= -100 || change > 500) {
      setProblem('Enter a percentage, such as -10 or 5.');
      return;
    }
    setProblem(null);
    setPrices(Object.fromEntries(Object.entries(prices).map(([id, value]) => [id, Number(value) > 0 ? String(Math.max(1, Math.round(Number(value) * (1 + change / 100)))) : value])));
    setPercent('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cents = Object.fromEntries(Object.entries(prices).map(([id, value]) => [id, value.trim() ? Math.round(Number(value) * 100) : 0]));
    const entered = Object.values(cents).filter((c) => c !== 0);
    if (!words.name.trim() || !words.shortDescription.trim() || !words.description.trim()) {
      setProblem('The name and both descriptions can’t be empty.');
      return;
    }
    if (entered.some((c) => !Number.isInteger(c) || c < 0) || (entered.length > 0 && entered.length < variants.length)) {
      setProblem('Enter a price above ₹0 for every option.');
      return;
    }
    if (entered.length === 0 && hasConfirmedPrice(original)) {
      setProblem('Enter a price above ₹0 for every option.');
      return;
    }
    const samePrices = original.variants.every((v) => v.priceCents === cents[v.id]);
    const next: ProductEdit = {
      ...(words.name.trim() !== original.name ? { name: words.name.trim() } : {}),
      ...(words.shortDescription.trim() !== original.shortDescription ? { shortDescription: words.shortDescription.trim() } : {}),
      ...(words.description.trim() !== original.description ? { description: words.description.trim() } : {}),
      ...(edit?.availability ? { availability: edit.availability } : {}),
      ...(samePrices ? {} : { prices: cents }),
    };
    if (save(original.slug, Object.keys(next).length > 0 ? next : null)) {
      toast({ tone: 'success', title: `${words.name.trim()} saved` });
      onClose();
    }
  };

  return (
    <DialogContent
      title={`Edit ${current.name}`}
      size="lg"
      footer={
        <>
          {edit && (
            <Button
              variant="ghost"
              className="sm:mr-auto"
              onClick={() => {
                if (save(original.slug, null)) onClose();
              }}
            >
              Undo all changes
            </Button>
          )}
          <Button type="submit" form="product-form">
            Save product
          </Button>
        </>
      }
    >
      <form id="product-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Name" required>
          <Input name="name" maxLength={120} value={words.name} onChange={(e) => setWords({ ...words, name: e.target.value })} />
        </Field>
        <Field label="Short description" required>
          <Input name="shortDescription" maxLength={300} value={words.shortDescription} onChange={(e) => setWords({ ...words, shortDescription: e.target.value })} />
        </Field>
        <Field label="Description" required>
          <Textarea name="description" rows={4} maxLength={2000} value={words.description} onChange={(e) => setWords({ ...words, description: e.target.value })} />
        </Field>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-body font-semibold text-fg">Prices in rupees</legend>
          <div className="flex items-end gap-2">
            <Field label="Change all prices by %" className="w-48">
              <Input inputMode="text" value={percent} placeholder="-10" onChange={(e) => setPercent(e.target.value)} />
            </Field>
            <Button variant="secondary" onClick={applyPercent}>
              Apply
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {variants.map((variant) => (
              <Field key={variant.id} label={label(variant)}>
                <Input type="number" min={1} step="any" inputMode="decimal" value={prices[variant.id] ?? ''} onChange={(e) => setPrices({ ...prices, [variant.id]: e.target.value })} data-testid="variant-price" />
              </Field>
            ))}
          </div>
        </fieldset>
        {problem && (
          <p role="alert" className="text-body-sm font-medium text-danger">
            {problem}
          </p>
        )}
      </form>
    </DialogContent>
  );
}
