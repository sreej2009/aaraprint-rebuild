/**
 * Vendor passwords, kept only as a salted PBKDF2 hash. In the browser-only demo this keeps the
 * password itself out of storage; it is not protection from someone using the same browser.
 */

export interface PasswordHash {
  readonly salt: string;
  readonly hash: string;
  readonly iterations: number;
}

const ITERATIONS = 210_000;
export const MIN_PASSWORD_LENGTH = 8;

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text: string) => new Uint8Array((text.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16)));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256)));
}

export async function hashPassword(password: string): Promise<PasswordHash> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: hex(salt), hash: await derive(password, salt, ITERATIONS), iterations: ITERATIONS };
}

export async function passwordMatches(password: string, stored: PasswordHash): Promise<boolean> {
  const hash = await derive(password, unhex(stored.salt), stored.iterations);
  let difference = hash.length ^ stored.hash.length;
  for (let i = 0; i < hash.length; i++) difference |= hash.charCodeAt(i) ^ stored.hash.charCodeAt(i);
  return difference === 0;
}

/** An easy password to read out: no look-alike letters or digits. */
export function suggestPassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const limit = 256 - (256 % letters.length);
  let out = '';
  while (out.length < 10) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < limit && out.length < 10) out += letters[b % letters.length];
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}
