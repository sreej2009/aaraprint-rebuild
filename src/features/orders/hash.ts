import { canonicalJson } from '@/features/studio/persistence/fingerprint';

/**
 * SHA-256 for order integrity, with the Web Crypto API (browsers, Node 20+ and edge runtimes
 * alike), so the same code can run in the browser now and on the backend later.
 */

function subtle(): SubtleCrypto {
  const api = globalThis.crypto?.subtle;
  if (!api) throw new Error('SHA-256 needs the Web Crypto API, which this environment doesn’t have.');
  return api;
}

const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return hex(await subtle().digest('SHA-256', bytes as BufferSource));
}

/** SHA-256 of a value's canonical JSON: equal content, equal hash, whatever the key order. */
export function contentSha256(value: unknown): Promise<string> {
  return sha256Hex(canonicalJson(value));
}

export const isSha256 = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

/** A deep-frozen copy of plain JSON data (nothing shared with the input). */
export function frozenCopy<T>(value: T): T {
  const copy = JSON.parse(JSON.stringify(value)) as T;
  const freeze = (v: unknown) => {
    if (v && typeof v === 'object') {
      for (const child of Object.values(v)) freeze(child);
      Object.freeze(v);
    }
  };
  freeze(copy);
  return copy;
}
