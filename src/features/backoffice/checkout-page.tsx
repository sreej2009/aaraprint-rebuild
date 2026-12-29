import { CircleCheck, ShoppingBag } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Breadcrumbs, Button, Callout, EmptyState, Field, Input, PageHeader, Spinner, Textarea } from '@/design-system';
import { useCartLines } from '@/features/cart/cart';
import { formatINR } from '@/lib/format';
import { useHydrated } from '@/lib/use-hydrated';
import { detailsProblems, EMPTY_DETAILS, placeCartOrder, type CheckoutDetails } from './checkout';

type FieldSpec = { name: keyof CheckoutDetails; label: string; autoComplete: string; type?: string; inputMode?: 'numeric' | 'tel' | 'email'; optional?: boolean; wide?: boolean };

const CONTACT: FieldSpec[] = [
  { name: 'name', label: 'Full name', autoComplete: 'name', wide: true },
  { name: 'phone', label: 'Mobile number', autoComplete: 'tel', type: 'tel', inputMode: 'tel' },
  { name: 'email', label: 'Email', autoComplete: 'email', type: 'email', inputMode: 'email' },
];
const ADDRESS: FieldSpec[] = [
  { name: 'line1', label: 'House number and street', autoComplete: 'address-line1', wide: true },
  { name: 'line2', label: 'Area or landmark', autoComplete: 'address-line2', optional: true, wide: true },
  { name: 'city', label: 'Town or city', autoComplete: 'address-level2' },
  { name: 'state', label: 'State', autoComplete: 'address-level1' },
  { name: 'postalCode', label: 'PIN code', autoComplete: 'postal-code', inputMode: 'numeric' },
];

/**
 * Checkout without online payment (owner, 29 December 2026): the customer's details, then the order
 * goes to the admin page. Until there is a server the order stays in this browser, and the page
 * says so before and after, so nobody thinks a real order was sent.
 */
export function CheckoutPage() {
  const hydrated = useHydrated();
  const lines = useCartLines();
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [problems, setProblems] = useState<Partial<Record<keyof CheckoutDetails, string>>>({});
  const [progress, setProgress] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{ orderId: string; phone: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (progress) return;
    const found = detailsProblems(details);
    setProblems(found);
    setFailure(null);
    const first = [...CONTACT, ...ADDRESS].find((f) => found[f.name]);
    if (first) {
      form.current?.querySelector<HTMLElement>(`[name="${first.name}"]`)?.focus();
      return;
    }
    setProgress('Placing your order…');
    try {
      const order = await placeCartOrder(lines, details, (done) => setProgress(done < lines.length ? `Preparing print files (${done + 1} of ${lines.length})…` : 'Placing your order…'));
      setPlaced({ orderId: order.orderId, phone: details.phone.trim() });
      window.scrollTo({ top: 0 });
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Your order couldn’t be placed. Try again.');
    } finally {
      setProgress(null);
    }
  };

  const field = ({ name, label, optional, wide, ...input }: FieldSpec) => (
    <Field key={name} label={label} error={problems[name]} required={!optional} optional={optional} className={wide ? 'sm:col-span-2' : undefined}>
      <Input name={name} value={details[name]} maxLength={160} onChange={(e) => setDetails({ ...details, [name]: e.target.value })} {...input} />
    </Field>
  );

  if (placed) {
    return (
      <div className="container-page grid flex-1 place-items-center py-16" data-testid="order-placed" data-order-id={placed.orderId}>
        <div className="flex max-w-reading flex-col gap-6">
          <EmptyState
            headingLevel={1}
            icon={CircleCheck}
            title={`Order ${placed.orderId} is placed`}
            description={`We’ll call ${placed.phone} to confirm the order and tell you how to pay.`}
            action={
              <Button asChild>
                <Link to="/categories/view-all">Continue shopping</Link>
              </Button>
            }
          />
          <PreviewNotice />
        </div>
      </div>
    );
  }

  const subtotal = lines.reduce((sum, l) => sum + l.totalPriceCents, 0);
  return (
    <div className="container-page flex flex-col gap-8 py-8 md:py-12">
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Your cart', href: '/cart' }, { label: 'Checkout' }]} />
      <PageHeader title="Checkout" description="No online payment. We call you to confirm the order." />
      {!hydrated ? (
        <Spinner size="sm" />
      ) : lines.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          description="Add a design to your cart first."
          action={
            <Button asChild>
              <Link to="/categories/view-all">Browse products</Link>
            </Button>
          }
        />
      ) : (
        <form ref={form} noValidate onSubmit={(e) => void submit(e)} className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="flex flex-col gap-8">
            <PreviewNotice />
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-4 text-h4 font-semibold text-fg">Contact</legend>
              {CONTACT.map(field)}
            </fieldset>
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-4 text-h4 font-semibold text-fg">Delivery address</legend>
              {ADDRESS.map(field)}
            </fieldset>
            <Field label="Note for us" optional>
              <Textarea name="note" rows={3} maxLength={1000} value={details.note} onChange={(e) => setDetails({ ...details, note: e.target.value })} />
            </Field>
          </div>
          <section aria-labelledby="checkout-summary" className="flex flex-col gap-4 rounded-lg border border-border bg-surface-subtle p-5">
            <h2 id="checkout-summary" className="text-h4 font-semibold text-fg">
              Your order
            </h2>
            <ul className="flex flex-col gap-3">
              {lines.map((line) => (
                <li key={line.lineId} className="grid grid-cols-[1fr_auto] gap-x-4 text-body-sm">
                  <span className="font-medium text-fg">{line.productName}</span>
                  <span className="font-semibold text-fg tabular-nums">{formatINR(line.totalPriceCents)}</span>
                  <span className="text-fg-muted">
                    {line.optionsLabel}
                    {line.quantity > 1 ? ` × ${line.quantity}` : ''}
                  </span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t border-border pt-3 text-body font-semibold text-fg">
              <span>Items total</span>
              <span className="tabular-nums">{formatINR(subtotal)}</span>
            </p>
            <p className="text-caption text-fg-muted">We confirm shipping and GST when we call you.</p>
            {failure && (
              <p role="alert" className="text-body-sm font-medium text-danger">
                {failure}
              </p>
            )}
            <Button type="submit" size="lg" fullWidth loading={progress !== null} data-testid="place-order">
              {progress ?? 'Place order'}
            </Button>
          </section>
        </form>
      )}
    </div>
  );
}

function PreviewNotice() {
  return (
    <Callout tone="warning" title="This shop is a preview">
      Orders placed here stay in this browser. They aren’t sent to Aaraprint, and nothing is printed or charged.
    </Callout>
  );
}
