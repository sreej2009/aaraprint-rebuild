import { artworkStorageKey } from '@/features/orders/artwork-store';
import { sha256Hex } from '@/features/orders/hash';
import { createOrderSnapshot } from '@/features/orders/snapshot';
import type { ArtworkFileRef, OrderAddress, OrderCustomer, OrderLineInput } from '@/features/orders/types';
import { createIdbDb, type OfficeDb, type StoredVendor } from './local-db';
import { hashPassword, MIN_PASSWORD_LENGTH, passwordMatches } from './passwords';
import type { PrintFile } from './print-files';
import { NEXT_STATUSES, type Assignment, type JobStatus, type OfficeOrder, type OrderFile, type Vendor, type VendorInput, type VendorJob } from './types';

/** A refusal the page can show as it is. */
export class OfficeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OfficeError';
  }
}

export interface PlaceOrderLine extends Omit<OrderLineInput, 'artwork' | 'requiresCutline'> {
  readonly files: readonly PrintFile[];
  readonly thumbnail: string | null;
}

export interface PlaceOrderInput {
  readonly customer: OrderCustomer;
  readonly deliveryAddress: OrderAddress;
  readonly customerNote: string;
  readonly lines: readonly PlaceOrderLine[];
}

export interface BackOffice {
  placeOrder(input: PlaceOrderInput): Promise<OfficeOrder>;
  /** Newest first. */
  listOrders(): Promise<OfficeOrder[]>;
  closeOrder(orderId: string, closed: 'delivered' | 'cancelled'): Promise<void>;
  assign(orderId: string, lineId: string, job: { vendorId: string; instructions: string; neededBy: string | null }): Promise<void>;
  listVendors(): Promise<Vendor[]>;
  /** Without an id a new vendor is added, and needs a password. An empty password keeps the old one. */
  saveVendor(id: string | null, vendor: VendorInput, password: string): Promise<Vendor>;
  signInVendor(loginId: string, password: string): Promise<Vendor | null>;
  getVendor(id: string): Promise<Vendor | null>;
  /** The vendor's own jobs only, without the customer's details. Newest first. */
  jobsFor(vendorId: string): Promise<VendorJob[]>;
  updateJob(vendorId: string, orderId: string, lineId: string, status: JobStatus, note: string): Promise<void>;
  readFile(key: string): Promise<Blob | null>;
  subscribe(listener: () => void): () => void;
}

const publicVendor = ({ password: _password, ...vendor }: StoredVendor): Vendor => vendor;
const LOGIN_ID = /^[a-z0-9][a-z0-9._-]{2,39}$/;

/** `AP-261229-7KQ2`: the date and four letters or digits that can't be mistaken for one another. */
export function newOrderId(now: number): string {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const day = new Date(now);
  const date = [day.getFullYear() % 100, day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('');
  return `AP-${date}-${[...crypto.getRandomValues(new Uint8Array(4))].map((b) => letters[b % letters.length]).join('')}`;
}

const fileNamePart = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function createBackOffice(db: OfficeDb, { clock = Date.now, channel = null }: { clock?: () => number; channel?: BroadcastChannel | null } = {}): BackOffice {
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  channel?.addEventListener('message', notify);
  const changed = () => {
    notify();
    channel?.postMessage('changed');
  };
  const changeOrder = async (orderId: string, change: (order: OfficeOrder) => OfficeOrder) => {
    await db.change('orders', orderId, (order) => {
      if (!order) throw new OfficeError('This order no longer exists.');
      return change(order);
    });
    changed();
  };

  return {
    async placeOrder({ customer, deliveryAddress, customerNote, lines }) {
      const placedAt = clock();
      let orderId = newOrderId(placedAt);
      while (await db.get('orders', orderId)) orderId = newOrderId(placedAt);

      const files: OrderFile[] = [];
      const blobs: { key: string; blob: Blob }[] = [];
      const inputs: OrderLineInput[] = [];
      for (const [index, line] of lines.entries()) {
        const artwork: ArtworkFileRef[] = [];
        for (const file of line.files) {
          const key = file.role === 'print-artwork' ? artworkStorageKey(orderId, index, 'print-artwork', file.surfaceId, 'png') : `orders/${orderId}/line-${index + 1}/${file.role}-${file.surfaceId}.png`;
          blobs.push({ key, blob: file.blob });
          files.push({
            key,
            lineId: line.cartLine.lineId,
            role: file.role,
            surfaceLabel: file.surfaceLabel,
            fileName: [orderId, index + 1, fileNamePart(line.cartLine.productName), fileNamePart(file.surfaceLabel), ...(file.role === 'finish-plate' ? ['finish-plate'] : [])].join('_') + '.png',
            bytes: file.blob.size,
            widthPx: file.widthPx,
            heightPx: file.heightPx,
            dpi: file.dpi,
          });
          if (file.role === 'print-artwork') {
            artwork.push({ role: 'print-artwork', surfaceId: file.surfaceId, storageKey: key, sha256: await sha256Hex(new Uint8Array(await file.blob.arrayBuffer())), bytes: file.blob.size, mediaType: 'image/png', format: null });
          }
        }
        inputs.push({ cartLine: line.cartLine, approval: line.approval, approvedVersion: line.approvedVersion, options: line.options, requiresCutline: false, artwork });
      }
      const made = await createOrderSnapshot({ orderId, placedAt, customer, deliveryAddress, lines: inputs });
      if (!made.ok) throw new OfficeError(made.problems.join(' '));

      // Files first: an order never appears without them. If anything fails, take them away again.
      const order: OfficeOrder = {
        orderId,
        snapshot: made.snapshot,
        customerNote: customerNote.trim(),
        files,
        thumbnails: Object.fromEntries(lines.flatMap((l) => (l.thumbnail ? [[l.cartLine.lineId, l.thumbnail]] : []))),
        assignments: {},
        closed: null,
      };
      try {
        for (const blob of blobs) await db.change('files', blob.key, () => blob);
        await db.change('orders', orderId, () => order);
      } catch (error) {
        await Promise.allSettled(blobs.map((b) => db.remove('files', b.key)));
        throw error;
      }
      changed();
      return order;
    },

    async listOrders() {
      return (await db.all('orders')).sort((a, b) => b.snapshot.placedAt - a.snapshot.placedAt);
    },

    closeOrder: (orderId, closed) =>
      changeOrder(orderId, (order) => {
        if (order.closed) throw new OfficeError('This order is already closed.');
        return { ...order, closed };
      }),

    async assign(orderId, lineId, { vendorId, instructions, neededBy }) {
      const vendor = await db.get('vendors', vendorId);
      if (!vendor?.active) throw new OfficeError('Choose an active vendor.');
      const at = clock();
      const assignment: Assignment = { vendorId, assignedAt: at, instructions: instructions.trim(), neededBy, status: 'assigned', history: [{ status: 'assigned', at, note: null }] };
      await changeOrder(orderId, (order) => {
        if (order.closed) throw new OfficeError('This order is already closed.');
        if (!order.snapshot.lines.some((l) => l.lineId === lineId)) throw new OfficeError('This item isn’t in the order.');
        return { ...order, assignments: { ...order.assignments, [lineId]: assignment } };
      });
    },

    async listVendors() {
      return (await db.all('vendors')).map(publicVendor).sort((a, b) => a.name.localeCompare(b.name, 'en'));
    },

    async saveVendor(id, input, password) {
      const loginId = input.loginId.trim().toLowerCase();
      if (!input.name.trim()) throw new OfficeError('Enter the vendor’s name.');
      if (!LOGIN_ID.test(loginId)) throw new OfficeError('The login ID needs 3 to 40 letters, digits, dots, hyphens or underscores.');
      if (input.categorySlugs.length + input.productSlugs.length === 0) throw new OfficeError('Choose at least one category or product this vendor makes.');
      if ((await db.all('vendors')).some((v) => v.loginId === loginId && v.id !== id)) throw new OfficeError('Another vendor already uses this login ID.');
      if ((!id || password) && password.length < MIN_PASSWORD_LENGTH) throw new OfficeError(`The password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
      const hashed = password ? await hashPassword(password) : null;
      const key = id ?? crypto.randomUUID();
      const saved = await db.change('vendors', key, (current) => {
        const kept = hashed ?? current?.password;
        if (!kept || (id && !current)) throw new OfficeError('This vendor no longer exists.');
        return { ...input, name: input.name.trim(), loginId, id: key, createdAt: current?.createdAt ?? clock(), password: kept };
      });
      changed();
      return publicVendor(saved);
    },

    async signInVendor(loginId, password) {
      const vendor = (await db.all('vendors')).find((v) => v.loginId === loginId.trim().toLowerCase());
      if (!vendor?.active || !(await passwordMatches(password, vendor.password))) return null;
      return publicVendor(vendor);
    },

    async getVendor(id) {
      const vendor = await db.get('vendors', id);
      return vendor ? publicVendor(vendor) : null;
    },

    async jobsFor(vendorId) {
      const orders = (await db.all('orders')).filter((o) => o.closed !== 'cancelled');
      const jobs = orders.flatMap((order) =>
        order.snapshot.lines.flatMap((line): VendorJob[] => {
          const assignment = order.assignments[line.lineId];
          if (assignment?.vendorId !== vendorId) return [];
          return [
            {
              orderId: order.orderId,
              lineId: line.lineId,
              productName: line.productName,
              sku: line.sku,
              options: line.options,
              quantity: line.quantity,
              thumbnail: order.thumbnails[line.lineId] ?? null,
              files: order.files.filter((f) => f.lineId === line.lineId),
              assignment,
            },
          ];
        }),
      );
      return jobs.sort((a, b) => b.assignment.assignedAt - a.assignment.assignedAt);
    },

    updateJob: (vendorId, orderId, lineId, status, note) =>
      changeOrder(orderId, (order) => {
        const job = order.assignments[lineId];
        if (!job || job.vendorId !== vendorId || order.closed) throw new OfficeError('This job is no longer yours. Refresh the page.');
        if (!NEXT_STATUSES[job.status].includes(status)) throw new OfficeError('This job has already moved on. Refresh the page.');
        return { ...order, assignments: { ...order.assignments, [lineId]: { ...job, status, history: [...job.history, { status, at: clock(), note: note.trim() || null }] } } };
      }),

    async readFile(key) {
      return (await db.get('files', key))?.blob ?? null;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

let shared: BackOffice | null = null;

export function backOffice(): BackOffice {
  shared ??= createBackOffice(createIdbDb(), { channel: typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('aaraprint-backoffice') });
  return shared;
}

export function setBackOfficeForTests(next: BackOffice | null): void {
  shared = next;
}
