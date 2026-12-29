import { useSyncExternalStore } from 'react';

/** Who is signed in on the admin and vendor pages, for this browser tab only. */

const KEYS = { admin: 'aaraprint-admin-session', vendor: 'aaraprint-vendor-session' } as const;
type Role = keyof typeof KEYS;

const listeners = new Set<() => void>();

function read(role: Role): string | null {
  try {
    return sessionStorage.getItem(KEYS[role]);
  } catch {
    return null;
  }
}

export function setSession(role: Role, value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(KEYS[role]);
    else sessionStorage.setItem(KEYS[role], value);
  } catch {
    /* storage blocked: signing in isn't possible */
  }
  for (const listener of listeners) listener();
}

export function useSession(role: Role): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => read(role),
    () => null,
  );
}
