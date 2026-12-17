import type { EmailOutbox } from './outbox';
import { verifyOrderSnapshot } from './snapshot';
import type { EmailKind, EmailMessage, OrderSnapshot } from './types';

/**
 * Saving an order, then queuing its emails (plan §5): the order is written first and on its own,
 * so an email problem can never lose or undo it. Queuing is idempotent, so running this again for
 * the same order queues only what is missing and creates no duplicate order or email. That is
 * also how a failed queue step is recovered.
 */

export interface OrderRepository {
  /** Write once: the same snapshot again is `exists`; a different one under the same id is `conflict`. */
  insert(snapshot: OrderSnapshot): Promise<'inserted' | 'exists' | 'conflict'>;
  get(orderId: string): Promise<OrderSnapshot | null>;
  list(): Promise<OrderSnapshot[]>;
}

export function createMemoryOrderRepository(): OrderRepository & { failNextInsert(error?: Error): void } {
  const orders = new Map<string, OrderSnapshot>();
  let failure: Error | null = null;
  return {
    failNextInsert(error = new Error('Simulated order storage failure')) {
      failure = error;
    },
    async insert(snapshot) {
      if (failure) {
        const error = failure;
        failure = null;
        throw error;
      }
      const existing = orders.get(snapshot.orderId);
      if (existing) return existing.contentSha256 === snapshot.contentSha256 ? 'exists' : 'conflict';
      orders.set(snapshot.orderId, structuredClone(snapshot));
      return 'inserted';
    },
    async get(orderId) {
      const order = orders.get(orderId);
      return order ? structuredClone(order) : null;
    },
    async list() {
      return [...orders.values()].map((o) => structuredClone(o));
    },
  };
}

export type QueueStatus = 'queued' | 'exists' | 'conflict' | 'queue-failed';

export type RecordResult =
  | { readonly order: 'recorded' | 'already-recorded'; readonly emails: readonly { readonly kind: EmailKind; readonly status: QueueStatus; readonly error?: string }[] }
  | { readonly order: 'invalid' | 'conflict'; readonly emails: readonly [] };

/**
 * Record the order and queue its emails. If saving the order throws, nothing is queued and the
 * error is passed on, for the caller to retry. If queuing an email fails, the order stays saved
 * and the email is reported as `queue-failed`; running this again queues it.
 */
export async function recordOrderAndQueueEmails({
  snapshot,
  orders,
  outbox,
  emails,
  now,
}: {
  snapshot: OrderSnapshot;
  orders: OrderRepository;
  outbox: EmailOutbox;
  emails: readonly { kind: EmailKind; message: EmailMessage }[];
  now: number;
}): Promise<RecordResult> {
  if (!(await verifyOrderSnapshot(snapshot))) return { order: 'invalid', emails: [] };
  const saved = await orders.insert(snapshot);
  if (saved === 'conflict') return { order: 'conflict', emails: [] };
  const results: { kind: EmailKind; status: QueueStatus; error?: string }[] = [];
  for (const { kind, message } of emails) {
    try {
      const { status } = await outbox.enqueue({ orderId: snapshot.orderId, kind, message, now });
      results.push({ kind, status });
    } catch (error) {
      results.push({ kind, status: 'queue-failed', error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { order: saved === 'inserted' ? 'recorded' : 'already-recorded', emails: results };
}
