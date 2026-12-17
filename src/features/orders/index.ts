/**
 * Order snapshot and email outbox foundation (M5). Backend-independent and not used by the app
 * yet: checkout, the order backend, private object storage and the mail provider are M6. Nothing
 * here sends email or takes payment.
 */
export { createOrderSnapshot, isPrivateStorageKey, matchesOrderedDesign, orderInputProblems, verifyOrderSnapshot, ORDER_ID, type SnapshotResult } from './snapshot';
export { artworkIntact, artworkStorageKey, ArtworkConflictError, createMemoryArtworkStore, MAX_ACCESS_TTL_MS, type AccessToken, type PrivateArtworkStore, type StoredArtwork } from './artwork-store';
export { attachmentsFor, buildProductionManifest, type ManifestFile, type ProductionManifest } from './manifest';
export { buildOrderConfirmationEmail, buildProductionNoticeEmail, formatOrderTime, type EmailOptions, type EmailResult, type SecureLink } from './email';
export {
  createEmailOutbox,
  createMemoryOutboxStore,
  createMemoryTransport,
  DEFAULT_RETRY_POLICY,
  outboxKey,
  retryDelay,
  type EmailOutbox,
  type EnqueueResult,
  type MailTransport,
  type OutboxJob,
  type OutboxStatus,
  type OutboxStore,
  type ProcessReport,
  type RetryPolicy,
  type SendOutcome,
} from './outbox';
export { createMemoryOrderRepository, recordOrderAndQueueEmails, type OrderRepository, type RecordResult } from './record';
export { contentSha256, sha256Hex } from './hash';
export type * from './types';
