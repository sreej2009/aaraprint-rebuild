import { ArrowLeft, Inbox } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, Callout, Card, ConfirmDialog, EmptyState, Field, Input, NativeSelect, PageHeader, SegmentedControl, Spinner, Textarea, toast } from '@/design-system';
import type { OrderSnapshotLine } from '@/features/orders/types';
import { formatINR } from '@/lib/format';
import { formatDay, formatTime } from './dates';
import { backOffice } from './office';
import { DesignThumbnail, FileList, JobBadge, JobHistory, OptionList, StageBadge } from './office-shell';
import { orderStage, vendorMakes, type OfficeOrder, type Vendor } from './types';
import { useCategoryOf } from './use-catalogue';
import { useOffice } from './use-office';

type Filter = 'open' | 'new' | 'closed';

const failed = (error: unknown) => toast({ tone: 'danger', title: 'That didn’t work', description: error instanceof Error ? error.message : 'Try again.' });

export function AdminOrders() {
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('open');
  const { data: orders, error } = useOffice((office) => office.listOrders(), []);
  const { data: vendors } = useOffice((office) => office.listVendors(), []);

  if (error) return <Callout tone="danger" title="Orders couldn’t be loaded">{error}</Callout>;
  if (!orders || !vendors) return <Spinner />;

  const openId = params.get('order');
  if (openId) {
    const order = orders.find((o) => o.orderId === openId);
    return order ? <OrderDetail order={order} vendors={vendors} /> : <EmptyState headingLevel={1} icon={Inbox} title="This order isn’t in this browser" action={<BackToOrders />} />;
  }

  const withStage = orders.map((order) => ({ order, stage: orderStage(order) }));
  const matches: Record<Filter, typeof withStage> = {
    open: withStage.filter((o) => !o.order.closed),
    new: withStage.filter((o) => o.stage === 'new'),
    closed: withStage.filter((o) => o.order.closed),
  };
  return (
    <>
      <PageHeader title="Orders" />
      <SegmentedControl
        label="Show"
        value={filter}
        onValueChange={(value) => setFilter(value as Filter)}
        options={[
          { value: 'open', label: `Open (${matches.open.length})` },
          { value: 'new', label: `Needs a vendor (${matches.new.length})` },
          { value: 'closed', label: `Closed (${matches.closed.length})` },
        ]}
      />
      {matches[filter].length === 0 ? (
        <EmptyState icon={Inbox} title="No orders here" description={orders.length === 0 ? 'Orders placed from the cart in this browser appear here.' : undefined} />
      ) : (
        <ul className="flex flex-col gap-3" data-testid="admin-orders">
          {matches[filter].map(({ order, stage }) => (
            <li key={order.orderId}>
              <Card className="relative flex flex-wrap items-center gap-x-6 gap-y-2" interactive>
                <h2 className="text-body font-semibold text-fg">
                  <Link to={`/admin?order=${order.orderId}`} className="after:absolute after:inset-0">
                    {order.orderId}
                  </Link>
                </h2>
                <StageBadge stage={stage} />
                <p className="min-w-0 flex-1 text-body-sm text-fg-muted max-sm:basis-full">
                  {order.snapshot.customer.name}, {order.snapshot.lines.map((l) => l.productName).join(', ')}
                </p>
                <p className="text-body-sm text-fg-muted">{formatTime(order.snapshot.placedAt)}</p>
                <p className="font-semibold text-fg tabular-nums">{formatINR(order.snapshot.itemsSubtotalCents)}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function BackToOrders() {
  return (
    <Button asChild variant="ghost" size="sm" className="w-fit">
      <Link to="/admin">
        <ArrowLeft aria-hidden="true" /> All orders
      </Link>
    </Button>
  );
}

function OrderDetail({ order, vendors }: { order: OfficeOrder; vendors: Vendor[] }) {
  const { snapshot } = order;
  const stage = orderStage(order);
  const address = snapshot.deliveryAddress;
  const close = (closed: 'delivered' | 'cancelled') => void backOffice().closeOrder(order.orderId, closed).catch(failed);
  return (
    <>
      <BackToOrders />
      <PageHeader
        title={`Order ${order.orderId}`}
        description={`Placed ${formatTime(snapshot.placedAt)}`}
        actions={
          order.closed ? undefined : (
            <>
              {stage === 'dispatched' && <Button onClick={() => close('delivered')}>Mark as delivered</Button>}
              <ConfirmDialog
                trigger={<Button variant="secondary">Cancel order</Button>}
                title="Cancel this order?"
                description="Its vendors no longer see it. This can’t be undone."
                confirmLabel="Cancel order"
                cancelLabel="Keep order"
                tone="danger"
                onConfirm={() => close('cancelled')}
              />
            </>
          )
        }
      />
      <div>
        <StageBadge stage={stage} />
      </div>
      <Card className="grid gap-6 md:grid-cols-3">
        <section>
          <h2 className="text-body-sm font-semibold text-fg-muted">Customer</h2>
          <p className="font-semibold text-fg">{snapshot.customer.name}</p>
          <p className="text-body-sm text-fg">{snapshot.customer.phone}</p>
          <p className="text-body-sm break-all text-fg">{snapshot.customer.email}</p>
        </section>
        <section>
          <h2 className="text-body-sm font-semibold text-fg-muted">Deliver to</h2>
          {address && (
            <p className="text-body-sm text-fg">
              {[address.line1, address.line2, address.city, `${address.state} ${address.postalCode}`].filter(Boolean).map((part) => (
                <span key={part} className="block">
                  {part}
                </span>
              ))}
            </p>
          )}
        </section>
        <section>
          <h2 className="text-body-sm font-semibold text-fg-muted">Items total</h2>
          <p className="font-semibold text-fg tabular-nums">{formatINR(snapshot.itemsSubtotalCents)}</p>
          <p className="text-body-sm text-fg-muted">Not paid online</p>
          {order.customerNote && <p className="mt-2 text-body-sm text-fg">“{order.customerNote}”</p>}
        </section>
      </Card>
      <ul className="flex flex-col gap-4">
        {snapshot.lines.map((line) => (
          <li key={line.lineId}>
            <OrderLine order={order} line={line} vendors={vendors} />
          </li>
        ))}
      </ul>
    </>
  );
}

function OrderLine({ order, line, vendors }: { order: OfficeOrder; line: OrderSnapshotLine; vendors: Vendor[] }) {
  const assignment = order.assignments[line.lineId];
  const [changing, setChanging] = useState(false);
  const choosing = !order.closed && (!assignment || assignment.status === 'declined' || changing);
  const vendor = vendors.find((v) => v.id === assignment?.vendorId);
  return (
    <Card className="grid gap-6 lg:grid-cols-2" data-testid="admin-line">
      <div className="flex gap-4 max-sm:flex-col">
        <DesignThumbnail src={order.thumbnails[line.lineId] ?? null} name={line.productName} />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <h2 className="text-h4 font-semibold text-fg">{line.productName}</h2>
            <p className="text-caption break-all text-fg-muted">
              SKU {line.sku}, {formatINR(line.totalPriceCents)}
            </p>
          </div>
          <OptionList options={line.options} quantity={line.quantity} />
          <FileList files={order.files.filter((f) => f.lineId === line.lineId)} />
        </div>
      </div>
      <div className="flex flex-col gap-3 border-border max-lg:border-t max-lg:pt-4 lg:border-l lg:pl-6">
        {assignment && (
          <div className="flex flex-col gap-2" data-testid="line-assignment">
            <p className="flex flex-wrap items-center gap-2 font-semibold text-fg">
              {vendor?.name ?? 'Unknown vendor'} <JobBadge status={assignment.status} />
            </p>
            {assignment.neededBy && <p className="text-body-sm text-fg">Needed by {formatDay(assignment.neededBy)}</p>}
            {assignment.instructions && <p className="text-body-sm text-fg">{assignment.instructions}</p>}
            <JobHistory history={assignment.history} />
          </div>
        )}
        {choosing ? (
          <AssignForm order={order} line={line} vendors={vendors} onDone={() => setChanging(false)} />
        ) : (
          !order.closed && (
            <Button size="sm" variant="secondary" className="w-fit" onClick={() => setChanging(true)}>
              Change vendor
            </Button>
          )
        )}
      </div>
    </Card>
  );
}

function AssignForm({ order, line, vendors, onDone }: { order: OfficeOrder; line: OrderSnapshotLine; vendors: Vendor[]; onDone: () => void }) {
  const categoryOf = useCategoryOf();
  const [vendorId, setVendorId] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [instructions, setInstructions] = useState('');
  const active = vendors.filter((v) => v.active);
  const product = { slug: line.productSlug, categorySlug: categoryOf(line.productSlug) };
  const makers = active.filter((v) => vendorMakes(v, product));
  const others = active.filter((v) => !makers.includes(v));

  if (active.length === 0) {
    return (
      <Callout tone="info" title="Add a vendor first">
        <Link to="/admin/vendors" className="font-semibold underline underline-offset-2">
          Go to Vendors
        </Link>
      </Callout>
    );
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    backOffice()
      .assign(order.orderId, line.lineId, { vendorId, instructions, neededBy: neededBy || null })
      .then(onDone, failed);
  };
  const option = (v: Vendor) => (
    <option key={v.id} value={v.id}>
      {v.name}
      {v.city ? `, ${v.city}` : ''}
    </option>
  );
  return (
    <form onSubmit={submit} className="flex flex-col gap-3" data-testid="assign-form">
      <Field label="Vendor" required hint={makers.length === 0 ? 'No vendor is listed for this product, so all are shown.' : `${makers.length} ${makers.length === 1 ? 'vendor makes' : 'vendors make'} this product.`}>
        <NativeSelect name="vendor" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
          <option value="">Choose a vendor</option>
          {makers.length > 0 && <optgroup label="Makes this product">{makers.map(option)}</optgroup>}
          {others.length > 0 && <optgroup label="Other vendors">{others.map(option)}</optgroup>}
        </NativeSelect>
      </Field>
      <Field label="Needed by" optional>
        <Input type="date" name="neededBy" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
      </Field>
      <Field label="Instructions for the vendor" optional>
        <Textarea name="instructions" rows={2} maxLength={1000} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
      </Field>
      <Button type="submit" disabled={!vendorId} className="w-fit">
        Assign to vendor
      </Button>
    </form>
  );
}
