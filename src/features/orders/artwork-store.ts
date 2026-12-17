import { sha256Hex } from './hash';
import { isPrivateStorageKey } from './snapshot';

/**
 * Private storage for production artwork (plan §5). Two rules every adapter keeps:
 *
 * - **Write once.** A key holds one file forever. Writing the same bytes again is accepted (a
 *   retry); writing different bytes is refused, so a later edit can never replace ordered artwork.
 * - **No public URLs.** Files are reached only through access tokens that expire. Turning a token
 *   into a download link is the backend's job (M6), behind its own authentication.
 *
 * The in-memory adapter is for tests and development. Object storage replaces it in M6.
 */

export interface StoredArtwork {
  readonly key: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly mediaType: string;
}

export interface AccessToken {
  readonly token: string;
  readonly key: string;
  readonly expiresAt: number;
}

export class ArtworkConflictError extends Error {
  constructor(key: string) {
    super(`Storage key "${key}" already holds different artwork; ordered artwork can't be replaced.`);
    this.name = 'ArtworkConflictError';
  }
}

export interface PrivateArtworkStore {
  put(key: string, content: Uint8Array, mediaType: string): Promise<StoredArtwork>;
  head(key: string): Promise<StoredArtwork | null>;
  /** A copy of the file: changing it doesn't change what is stored. */
  read(key: string): Promise<(StoredArtwork & { readonly content: Uint8Array }) | null>;
  issueAccessToken(key: string, options: { now: number; ttlMs: number }): Promise<AccessToken>;
  /** The key a token gives access to, or null when it is unknown or expired. */
  redeemAccessToken(token: string, now: number): Promise<string | null>;
}

/** The longest an access token may live: links in an email shouldn't outlast a working day. */
export const MAX_ACCESS_TTL_MS = 24 * 60 * 60 * 1000;

/** The key for an order's production file: `orders/<order>/<line>/<role>-<side>.<ext>`. */
export function artworkStorageKey(orderId: string, lineIndex: number, role: 'print-artwork' | 'cutline', surfaceId: string, extension: string): string {
  const key = `orders/${orderId}/line-${lineIndex + 1}/${role}-${surfaceId}.${extension}`;
  if (!isPrivateStorageKey(key)) throw new RangeError(`"${key}" is not a valid private storage key.`);
  return key;
}

function randomToken(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createMemoryArtworkStore({ token = randomToken }: { token?: () => string } = {}): PrivateArtworkStore {
  const files = new Map<string, StoredArtwork & { content: Uint8Array }>();
  const tokens = new Map<string, AccessToken>();
  const meta = ({ key, sha256, bytes, mediaType }: StoredArtwork): StoredArtwork => ({ key, sha256, bytes, mediaType });

  return {
    async put(key, content, mediaType) {
      if (!isPrivateStorageKey(key)) throw new RangeError(`"${key}" is not a valid private storage key.`);
      if (!(content instanceof Uint8Array) || content.length === 0) throw new RangeError('Artwork can’t be empty.');
      if (typeof mediaType !== 'string' || mediaType.length === 0) throw new RangeError('Artwork needs a media type.');
      const sha256 = await sha256Hex(content);
      const existing = files.get(key);
      if (existing) {
        if (existing.sha256 !== sha256 || existing.mediaType !== mediaType) throw new ArtworkConflictError(key);
        return meta(existing);
      }
      const stored = { key, sha256, bytes: content.length, mediaType, content: content.slice() };
      files.set(key, stored);
      return meta(stored);
    },
    async head(key) {
      const f = files.get(key);
      return f ? meta(f) : null;
    },
    async read(key) {
      const f = files.get(key);
      return f ? { ...meta(f), content: f.content.slice() } : null;
    },
    async issueAccessToken(key, { now, ttlMs }) {
      if (!files.has(key)) throw new RangeError(`No artwork at "${key}".`);
      if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > MAX_ACCESS_TTL_MS) throw new RangeError('An access token must expire within 24 hours.');
      const issued = { token: token(), key, expiresAt: now + ttlMs };
      tokens.set(issued.token, issued);
      return issued;
    },
    async redeemAccessToken(value, now) {
      const t = tokens.get(value);
      if (!t) return null;
      if (now >= t.expiresAt) {
        tokens.delete(value);
        return null;
      }
      return t.key;
    },
  };
}

/** Whether the stored file is still exactly the one a snapshot recorded. */
export async function artworkIntact(store: PrivateArtworkStore, file: { storageKey: string; sha256: string; bytes: number }): Promise<boolean> {
  const stored = await store.read(file.storageKey);
  if (!stored) return false;
  return stored.bytes === file.bytes && stored.sha256 === file.sha256 && (await sha256Hex(stored.content)) === file.sha256;
}
