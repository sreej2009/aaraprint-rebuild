import { Plus, Store } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Badge, Button, Callout, Card, Checkbox, Dialog, DialogContent, EmptyState, Field, Input, PageHeader, Spinner, Switch } from '@/design-system';
import { categories } from '@/lib/catalogue/navigation';
import { backOffice } from './office';
import { suggestPassword } from './passwords';
import type { Vendor, VendorInput } from './types';
import { useCatalogue } from './use-catalogue';
import { useOffice } from './use-office';

const BLANK: VendorInput = { name: '', contactName: '', phone: '', email: '', city: '', loginId: '', categorySlugs: [], productSlugs: [], active: true };
const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;

export function AdminVendors() {
  const { data: vendors, error } = useOffice((office) => office.listVendors(), []);
  const products = useCatalogue();
  const [editing, setEditing] = useState<Vendor | 'new' | null>(null);
  const [created, setCreated] = useState<{ name: string; loginId: string; password: string } | null>(null);

  if (error) return <Callout tone="danger" title="Vendors couldn’t be loaded">{error}</Callout>;
  if (!vendors) return <Spinner />;
  const productName = (slug: string) => products?.find((p) => p.slug === slug)?.name ?? slug;
  const add = (
    <Button onClick={() => setEditing('new')}>
      <Plus aria-hidden="true" /> Add vendor
    </Button>
  );
  return (
    <>
      <PageHeader title="Vendors" description="Each vendor signs in and sees only the work you assign to them." actions={vendors.length > 0 ? add : undefined} />
      {created && (
        <Callout tone="success" title={`Login for ${created.name}`} actions={<Button size="sm" variant="secondary" onClick={() => setCreated(null)}>Done</Button>}>
          <output data-testid="vendor-credentials">
            Login ID <strong>{created.loginId}</strong>, password <strong>{created.password}</strong>. Write the password down now: it isn’t shown again.
          </output>
        </Callout>
      )}
      {vendors.length === 0 ? (
        <EmptyState icon={Store} title="No vendors yet" description="Add the vendors who print for you, and what each one makes." action={add} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" data-testid="vendor-list">
          {vendors.map((vendor) => (
            <li key={vendor.id}>
              <Card className="flex h-full flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-h4 font-semibold text-fg">{vendor.name}</h2>
                  {!vendor.active && <Badge>Switched off</Badge>}
                </div>
                <p className="text-body-sm text-fg-muted">{[vendor.contactName, vendor.phone, vendor.city].filter(Boolean).join(', ')}</p>
                <p className="text-body-sm text-fg">
                  Makes: {[...vendor.categorySlugs.map(categoryName), ...vendor.productSlugs.map(productName)].join(', ')}
                </p>
                <p className="text-body-sm text-fg-muted">Login ID: {vendor.loginId}</p>
                <Button size="sm" variant="secondary" className="mt-auto w-fit" onClick={() => setEditing(vendor)} aria-label={`Edit ${vendor.name}`}>
                  Edit
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && (
          <VendorForm
            key={editing === 'new' ? 'new' : editing.id}
            vendor={editing === 'new' ? null : editing}
            onSaved={(vendor, password) => {
              setEditing(null);
              setCreated(password ? { name: vendor.name, loginId: vendor.loginId, password } : null);
            }}
          />
        )}
      </Dialog>
    </>
  );
}

function VendorForm({ vendor, onSaved }: { vendor: Vendor | null; onSaved: (vendor: Vendor, password: string) => void }) {
  const [form, setForm] = useState<VendorInput>(() => (vendor ? { name: vendor.name, contactName: vendor.contactName, phone: vendor.phone, email: vendor.email, city: vendor.city, loginId: vendor.loginId, categorySlugs: vendor.categorySlugs, productSlugs: vendor.productSlugs, active: vendor.active } : BLANK));
  const [password, setPassword] = useState(() => (vendor ? '' : suggestPassword()));
  const [search, setSearch] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const products = useCatalogue();
  const found = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q.length < 2 || !products ? [] : products.filter((p) => !form.productSlugs.includes(p.slug) && p.name.toLowerCase().includes(q)).slice(0, 6);
  }, [search, products, form.productSlugs]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setProblem(null);
    try {
      onSaved(await backOffice().saveVendor(vendor?.id ?? null, form, password), password);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The vendor couldn’t be saved.');
      setSaving(false);
    }
  };
  const text = (name: 'name' | 'contactName' | 'phone' | 'email' | 'city' | 'loginId', label: string, optional = true) => (
    <Field label={label} required={!optional} optional={optional}>
      <Input name={name} autoComplete="off" maxLength={120} value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
    </Field>
  );
  return (
    <DialogContent
      title={vendor ? `Edit ${vendor.name}` : 'Add vendor'}
      size="lg"
      footer={
        <Button type="submit" form="vendor-form" loading={saving}>
          Save vendor
        </Button>
      }
    >
      <form id="vendor-form" onSubmit={(e) => void submit(e)} className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {text('name', 'Business name', false)}
          {text('contactName', 'Contact person')}
          {text('phone', 'Phone')}
          {text('email', 'Email')}
          {text('city', 'City')}
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-body font-semibold text-fg">What do they make?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {categories.map((c) => (
              <Checkbox
                key={c.slug}
                label={c.name}
                checked={form.categorySlugs.includes(c.slug)}
                onCheckedChange={(on) => setForm({ ...form, categorySlugs: on === true ? [...form.categorySlugs, c.slug] : form.categorySlugs.filter((s) => s !== c.slug) })}
              />
            ))}
          </div>
          <Field label="Single products" optional hint="For a vendor who makes only some products of a category.">
            <Input type="search" name="productSearch" value={search} placeholder="Search products" onChange={(e) => setSearch(e.target.value)} />
          </Field>
          {found.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {found.map((p) => (
                <li key={p.slug}>
                  <Button size="sm" variant="secondary" onClick={() => setForm({ ...form, productSlugs: [...form.productSlugs, p.slug] })}>
                    <Plus aria-hidden="true" /> {p.name}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {form.productSlugs.length > 0 && (
            <ul className="flex flex-col gap-1">
              {form.productSlugs.map((slug) => (
                <li key={slug}>
                  <Checkbox label={products?.find((p) => p.slug === slug)?.name ?? slug} checked onCheckedChange={() => setForm({ ...form, productSlugs: form.productSlugs.filter((s) => s !== slug) })} />
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-body font-semibold text-fg">Login</legend>
          {text('loginId', 'Login ID', false)}
          <Field label={vendor ? 'New password' : 'Password'} required={!vendor} optional={Boolean(vendor)} hint={vendor ? 'Leave empty to keep the current one.' : 'At least 8 characters.'}>
            <Input name="password" autoComplete="off" value={password} maxLength={100} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        </fieldset>
        {vendor && <Switch label="Active" description="A switched-off vendor can’t sign in or be given new work." checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} />}
        {problem && (
          <p role="alert" className="text-body-sm font-medium text-danger">
            {problem}
          </p>
        )}
      </form>
    </DialogContent>
  );
}
