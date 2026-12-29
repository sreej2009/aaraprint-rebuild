import type { PasswordHash } from './passwords';
import type { OfficeOrder, Vendor } from './types';

/** Where the back office keeps its records: IndexedDB in this browser, or memory in tests. */

export interface StoredVendor extends Vendor {
  readonly password: PasswordHash;
}
export interface StoredFile {
  readonly key: string;
  readonly blob: Blob;
}
export interface OfficeRecords {
  orders: OfficeOrder;
  vendors: StoredVendor;
  files: StoredFile;
}
export type OfficeTable = keyof OfficeRecords;

export interface OfficeDb {
  get<T extends OfficeTable>(table: T, key: string): Promise<OfficeRecords[T] | null>;
  all<T extends OfficeTable>(table: T): Promise<OfficeRecords[T][]>;
  /**
   * Read a record and write what `change` returns, in one step, so two tabs can't undo each other.
   * `change` may throw to write nothing.
   */
  change<T extends OfficeTable>(table: T, key: string, change: (current: OfficeRecords[T] | null) => OfficeRecords[T]): Promise<OfficeRecords[T]>;
  remove(table: OfficeTable, key: string): Promise<void>;
}

export function createMemoryDb(): OfficeDb {
  const tables = { orders: new Map<string, unknown>(), vendors: new Map<string, unknown>(), files: new Map<string, unknown>() };
  return {
    get: async (table, key) => (tables[table].get(key) ?? null) as never,
    all: async (table) => [...tables[table].values()] as never,
    async change(table, key, change) {
      const next = change((tables[table].get(key) ?? null) as never);
      tables[table].set(key, next);
      return next;
    },
    async remove(table, key) {
      tables[table].delete(key);
    },
  };
}

const DB_NAME = 'aaraprint-backoffice';
const KEY_PATH: Record<OfficeTable, string> = { orders: 'orderId', vendors: 'id', files: 'key' };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser can’t store orders.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      for (const [table, keyPath] of Object.entries(KEY_PATH)) if (!request.result.objectStoreNames.contains(table)) request.result.createObjectStore(table, { keyPath });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('This browser can’t store orders.'));
  });
}

export function createIdbDb(): OfficeDb {
  let database: Promise<IDBDatabase> | null = null;
  const connect = () => {
    database ??= open().catch((error: unknown) => {
      database = null;
      throw error;
    });
    return database;
  };
  const run = async <R>(table: OfficeTable, mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (value: R) => void, guard: (step: () => void) => void) => void): Promise<R> => {
    const db = await connect();
    return new Promise<R>((resolve, reject) => {
      const tx = db.transaction(table, mode);
      let result: R;
      let thrown: unknown = null;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(thrown ?? tx.error ?? new Error('The change couldn’t be saved.'));
      const guard = (step: () => void) => {
        try {
          step();
        } catch (error) {
          thrown = error;
          tx.abort();
        }
      };
      guard(() => work(tx.objectStore(table), (value) => (result = value), guard));
    });
  };
  return {
    get: (table, key) =>
      run(table, 'readonly', (store, done) => {
        const request = store.get(key);
        request.onsuccess = () => done((request.result ?? null) as never);
      }),
    all: (table) =>
      run(table, 'readonly', (store, done) => {
        const request = store.getAll();
        request.onsuccess = () => done(request.result as never);
      }),
    change: (table, key, change) =>
      run(table, 'readwrite', (store, done, guard) => {
        const request = store.get(key);
        request.onsuccess = () =>
          // An error thrown in a request callback must abort the change too.
          guard(() => {
            const next = change((request.result ?? null) as never);
            store.put(next);
            done(next as never);
          });
      }),
    remove: (table, key) =>
      run<void>(table, 'readwrite', (store) => {
        store.delete(key);
      }),
  };
}
