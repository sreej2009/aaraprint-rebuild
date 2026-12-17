import { contentSha256 } from './hash';
import type { EmailKind, EmailMessage } from './types';

/**
 * The email outbox (plan §5): emails are queued after the order is saved, and sent by a worker
 * that retries with backoff. An email is "sent" only when the mail provider accepts it and returns
 * a message id. A failure never touches the order.
 *
 * - **Idempotency.** A job's id is its idempotency key (`<order id>:<kind>`). Queuing it again
 *   returns the existing job; queuing different content under the same key is refused.
 * - **No duplicate sends.** A worker claims a job before sending: the job moves to `processing`
 *   under a lease and a claim id. A second worker can't claim it while the lease runs. After a
 *   crash the lease expires and the job is retried. The provider receives the same idempotency key
 *   on every attempt, so a provider that supports it drops a repeat that follows a lost
 *   acknowledgement.
 * - **States.** `pending` → `processing` → `sent`, or back to `pending` with a retry time, or
 *   `failed` after a permanent rejection or the last attempt. A failed job is kept for a manual
 *   retry.
 *
 * The in-memory store and transport are for tests and development only. Real ones come in M6.
 */

export type OutboxStatus = 'pending' | 'processing' | 'sent' | 'failed';

export interface OutboxEvent {
  readonly at: number;
  readonly event: 'queued' | 'claimed' | 'sent' | 'retry-scheduled' | 'failed' | 'manual-retry' | 'stale-result-ignored';
  readonly detail?: string;
}

export interface OutboxJob {
  /** The idempotency key. */
  readonly id: string;
  readonly orderId: string;
  readonly kind: EmailKind;
  readonly message: EmailMessage;
  readonly messageSha256: string;
  readonly status: OutboxStatus;
  readonly attempts: number;
  readonly maxAttempts: number;
  /** When a `pending` job may next be tried. */
  readonly nextAttemptAt: number;
  /** While `processing`: the claim and how long it holds. */
  readonly claimId: string | null;
  readonly leaseUntil: number | null;
  readonly providerMessageId: string | null;
  readonly lastError: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly history: readonly OutboxEvent[];
}

/** What a mail provider says about one attempt. Throwing counts as a temporary failure. */
export type SendOutcome = { readonly status: 'accepted'; readonly providerMessageId: string } | { readonly status: 'rejected'; readonly permanent: boolean; readonly reason: string };

export interface MailTransport {
  send(message: EmailMessage, options: { idempotencyKey: string }): Promise<SendOutcome>;
}

export interface OutboxStore {
  /** Add the job unless one with its id exists; then return the existing one, unchanged. */
  insertIfAbsent(job: OutboxJob): Promise<{ inserted: boolean; job: OutboxJob }>;
  get(id: string): Promise<OutboxJob | null>;
  list(): Promise<OutboxJob[]>;
  /**
   * Atomically claim up to `limit` jobs that are due: `pending` with `nextAttemptAt <= now`, or
   * `processing` whose lease has expired. Each is moved to `processing` with `claimId`.
   */
  claimDue(options: { now: number; limit: number; leaseMs: number; claimId: string }): Promise<OutboxJob[]>;
  /** Replace the job if it is still at `expected.updatedAt` and status (compare and set). */
  replace(job: OutboxJob, expected: { updatedAt: number; status: OutboxStatus }): Promise<boolean>;
}

export interface RetryPolicy {
  readonly maxAttempts: number;
  /** Delay before attempt n + 1 after n failed attempts: base × 2^(n − 1), capped. */
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  /** How long a claimed job is held before another worker may take it over. */
  readonly leaseMs: number;
}

/** Sensible starting values; the backend can tune them (M6). Not a provider requirement. */
export const DEFAULT_RETRY_POLICY: RetryPolicy = { maxAttempts: 6, baseDelayMs: 60_000, maxDelayMs: 60 * 60_000, leaseMs: 5 * 60_000 };

export function retryDelay(policy: RetryPolicy, failedAttempts: number): number {
  return Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** Math.max(0, failedAttempts - 1));
}

export const outboxKey = (orderId: string, kind: EmailKind) => `${orderId}:${kind}`;

export type EnqueueResult = { readonly status: 'queued' | 'exists'; readonly job: OutboxJob } | { readonly status: 'conflict'; readonly job: OutboxJob };

export interface ProcessReport {
  readonly claimed: number;
  readonly sent: number;
  readonly retrying: number;
  readonly failed: number;
}

function event(job: OutboxJob, at: number, e: OutboxEvent['event'], detail?: string): readonly OutboxEvent[] {
  return [...job.history, detail === undefined ? { at, event: e } : { at, event: e, detail }];
}

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 500);

export function createEmailOutbox({ store, transport, policy = DEFAULT_RETRY_POLICY, newClaimId }: { store: OutboxStore; transport: MailTransport; policy?: RetryPolicy; newClaimId: () => string }) {
  async function enqueue({ orderId, kind, message, now }: { orderId: string; kind: EmailKind; message: EmailMessage; now: number }): Promise<EnqueueResult> {
    if (message.to.length === 0) throw new RangeError('An email needs at least one recipient.');
    const id = outboxKey(orderId, kind);
    const messageSha256 = await contentSha256(message);
    const job: OutboxJob = {
      id,
      orderId,
      kind,
      message,
      messageSha256,
      status: 'pending',
      attempts: 0,
      maxAttempts: policy.maxAttempts,
      nextAttemptAt: now,
      claimId: null,
      leaseUntil: null,
      providerMessageId: null,
      lastError: null,
      createdAt: now,
      updatedAt: now,
      history: [{ at: now, event: 'queued' }],
    };
    const { inserted, job: stored } = await store.insertIfAbsent(job);
    if (inserted) return { status: 'queued', job: stored };
    return stored.messageSha256 === messageSha256 ? { status: 'exists', job: stored } : { status: 'conflict', job: stored };
  }

  /** Apply an attempt's outcome to the job the worker claimed. */
  async function settle(claimed: OutboxJob, outcome: SendOutcome | { status: 'error'; reason: string }, now: number): Promise<'sent' | 'retrying' | 'failed' | 'stale'> {
    const current = await store.get(claimed.id);
    if (!current) return 'stale';
    const ours = current.status === 'processing' && current.claimId === claimed.claimId;
    const accepted = outcome.status === 'accepted' && typeof outcome.providerMessageId === 'string' && outcome.providerMessageId.length > 0;

    if (!ours) {
      // Another worker took the job over after our lease expired. A confirmed send still counts,
      // so it isn't sent again; anything else is left to the worker that now holds it.
      if (accepted && current.status !== 'sent') {
        const done: OutboxJob = { ...current, status: 'sent', providerMessageId: outcome.providerMessageId, claimId: null, leaseUntil: null, lastError: null, updatedAt: now, history: event(current, now, 'sent', `${outcome.providerMessageId} (after the lease expired)`) };
        if (await store.replace(done, current)) return 'sent';
      }
      await store.replace({ ...current, updatedAt: now, history: event(current, now, 'stale-result-ignored', outcome.status) }, current);
      return 'stale';
    }

    if (accepted) {
      const done: OutboxJob = { ...current, status: 'sent', providerMessageId: outcome.providerMessageId, claimId: null, leaseUntil: null, lastError: null, updatedAt: now, history: event(current, now, 'sent', outcome.providerMessageId) };
      return (await store.replace(done, current)) ? 'sent' : 'stale';
    }
    const reason = outcome.status === 'accepted' ? 'The provider accepted the email without a message id, so delivery isn’t confirmed.' : outcome.reason;
    const permanent = outcome.status === 'rejected' && outcome.permanent;
    if (permanent || current.attempts >= current.maxAttempts) {
      const failed: OutboxJob = { ...current, status: 'failed', claimId: null, leaseUntil: null, lastError: reason, updatedAt: now, history: event(current, now, 'failed', reason) };
      return (await store.replace(failed, current)) ? 'failed' : 'stale';
    }
    const nextAttemptAt = now + retryDelay(policy, current.attempts);
    const retry: OutboxJob = { ...current, status: 'pending', nextAttemptAt, claimId: null, leaseUntil: null, lastError: reason, updatedAt: now, history: event(current, now, 'retry-scheduled', reason) };
    return (await store.replace(retry, current)) ? 'retrying' : 'stale';
  }

  /** Send what is due. Safe to run from several workers at once. */
  async function processDue({ now, limit = 25 }: { now: number; limit?: number }): Promise<ProcessReport> {
    const claimId = newClaimId();
    const jobs = await store.claimDue({ now, limit, leaseMs: policy.leaseMs, claimId });
    const report = { claimed: jobs.length, sent: 0, retrying: 0, failed: 0 };
    for (const job of jobs) {
      let outcome: SendOutcome | { status: 'error'; reason: string };
      try {
        outcome = await transport.send(job.message, { idempotencyKey: job.id });
      } catch (error) {
        outcome = { status: 'error', reason: describeError(error) };
      }
      const result = await settle(job, outcome, now);
      if (result === 'sent') report.sent += 1;
      else if (result === 'retrying') report.retrying += 1;
      else if (result === 'failed') report.failed += 1;
    }
    return report;
  }

  /** Put a failed job back in the queue, for someone who has fixed the cause. Its history stays. */
  async function retryFailed(id: string, now: number): Promise<boolean> {
    const current = await store.get(id);
    if (!current || current.status !== 'failed') return false;
    const again: OutboxJob = { ...current, status: 'pending', attempts: 0, nextAttemptAt: now, lastError: current.lastError, updatedAt: now, history: event(current, now, 'manual-retry') };
    return store.replace(again, current);
  }

  return { enqueue, processDue, retryFailed, get: (id: string) => store.get(id), list: () => store.list() };
}

export type EmailOutbox = ReturnType<typeof createEmailOutbox>;

// ------------------------------------------------------------------ In-memory adapters

/** A copy that shares nothing with the store, so callers can't change stored jobs. */
const clone = (job: OutboxJob): OutboxJob => structuredClone(job);

/** An in-memory outbox store. `failNext` makes the next write throw, to test storage failures. */
export function createMemoryOutboxStore(): OutboxStore & { failNext(operation: 'insert' | 'replace' | 'claim', error?: Error): void } {
  const jobs = new Map<string, OutboxJob>();
  const failures: { operation: 'insert' | 'replace' | 'claim'; error: Error }[] = [];
  const maybeFail = (operation: 'insert' | 'replace' | 'claim') => {
    const index = failures.findIndex((f) => f.operation === operation);
    if (index >= 0) throw failures.splice(index, 1)[0]!.error;
  };
  return {
    failNext(operation, error = new Error(`Simulated ${operation} failure`)) {
      failures.push({ operation, error });
    },
    async insertIfAbsent(job) {
      maybeFail('insert');
      const existing = jobs.get(job.id);
      if (existing) return { inserted: false, job: clone(existing) };
      jobs.set(job.id, clone(job));
      return { inserted: true, job: clone(job) };
    },
    async get(id) {
      const job = jobs.get(id);
      return job ? clone(job) : null;
    },
    async list() {
      return [...jobs.values()].map(clone);
    },
    async claimDue({ now, limit, leaseMs, claimId }) {
      maybeFail('claim');
      const due = [...jobs.values()]
        .filter((j) => (j.status === 'pending' && j.nextAttemptAt <= now) || (j.status === 'processing' && j.leaseUntil !== null && j.leaseUntil <= now))
        .sort((a, b) => a.nextAttemptAt - b.nextAttemptAt || a.createdAt - b.createdAt)
        .slice(0, Math.max(0, limit));
      // Single-threaded: nothing can run between the filter above and these writes.
      return due.map((j) => {
        const claimed: OutboxJob = { ...j, status: 'processing', attempts: j.attempts + 1, claimId, leaseUntil: now + leaseMs, updatedAt: now, history: event(j, now, 'claimed', `attempt ${j.attempts + 1}`) };
        jobs.set(j.id, claimed);
        return clone(claimed);
      });
    },
    async replace(job, expected) {
      maybeFail('replace');
      const current = jobs.get(job.id);
      if (!current || current.updatedAt !== expected.updatedAt || current.status !== expected.status) return false;
      jobs.set(job.id, clone({ ...job, updatedAt: Math.max(job.updatedAt, current.updatedAt + (job.updatedAt === current.updatedAt ? 1 : 0)) }));
      return true;
    },
  };
}

type Scripted = 'accept' | 'accept-without-id' | 'reject-temporary' | 'reject-permanent' | 'throw' | 'hang';

/**
 * A mail transport that sends nothing. It records every attempt and answers from a script, one
 * step per attempt; when the script runs out, it accepts. `hang` never answers, to simulate a
 * lost acknowledgement.
 */
export function createMemoryTransport(script: readonly Scripted[] = []) {
  const steps = [...script];
  const attempts: { idempotencyKey: string; message: EmailMessage; outcome: Scripted }[] = [];
  let ids = 0;
  const transport: MailTransport = {
    async send(message, { idempotencyKey }) {
      const step = steps.shift() ?? 'accept';
      attempts.push({ idempotencyKey, message, outcome: step });
      switch (step) {
        case 'accept':
          ids += 1;
          return { status: 'accepted', providerMessageId: `memory-${ids}` };
        case 'accept-without-id':
          return { status: 'accepted', providerMessageId: '' };
        case 'reject-temporary':
          return { status: 'rejected', permanent: false, reason: 'Simulated temporary rejection (rate limited)' };
        case 'reject-permanent':
          return { status: 'rejected', permanent: true, reason: 'Simulated permanent rejection (mailbox does not exist)' };
        case 'throw':
          throw new Error('Simulated network failure');
        case 'hang':
          return new Promise<never>(() => {});
      }
    },
  };
  return {
    transport,
    attempts,
    /** Attempts the provider accepted, per idempotency key: more than one would be a duplicate. */
    acceptedCount: (key: string) => attempts.filter((a) => a.idempotencyKey === key && a.outcome === 'accept').length,
  };
}
