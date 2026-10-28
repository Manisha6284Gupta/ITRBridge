import type { SessionState } from './store';

const DB_NAME = 'itrbridge';
const DB_VERSION = 1;
const STORE_NAME = 'session';
const KEY = 'current';

export type SessionMode = 'ok' | 'memory';

export interface SessionDb {
  mode(): SessionMode;
  read(): Promise<SessionState | null>;
  write(state: SessionState): Promise<void>;
  clear(): Promise<void>;
}

export function createSessionDb(factory?: () => IDBFactory | undefined): SessionDb {
  const resolveFactory = factory ?? (() => globalThis.indexedDB);
  const memory = new Map<string, SessionState>();
  let degraded = false;

  function mode(): SessionMode {
    return degraded || !resolveFactory() ? 'memory' : 'ok';
  }

  function degrade(error: unknown): void {
    degraded = true;
    console.warn('session storage degraded to memory', error);
  }

  function open(): Promise<IDBDatabase> {
    const indexed = resolveFactory();
    if (!indexed) return Promise.reject(new Error('IndexedDB unavailable'));
    return new Promise((resolveOpen, rejectOpen) => {
      const request = indexed.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
      request.onsuccess = () => resolveOpen(request.result);
      request.onerror = () => rejectOpen(request.error);
      request.onblocked = () => rejectOpen(new Error('IndexedDB open blocked'));
    });
  }

  function run(db: IDBDatabase, write: (store: IDBObjectStore) => void): Promise<void> {
    return new Promise<void>((resolveTx, rejectTx) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      write(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => resolveTx();
      tx.onerror = () => rejectTx(tx.error);
      tx.onabort = () => rejectTx(tx.error);
    });
  }

  async function write(state: SessionState): Promise<void> {
    if (mode() === 'memory') {
      memory.set(KEY, state);
      return;
    }
    try {
      const db = await open();
      try {
        await run(db, (store) => store.put(state, KEY));
      } finally {
        db.close();
      }
    } catch (error) {
      degrade(error);
      memory.set(KEY, state);
    }
  }

  async function read(): Promise<SessionState | null> {
    if (mode() === 'memory') return memory.get(KEY) ?? null;
    try {
      const db = await open();
      try {
        return await new Promise<SessionState | null>((resolveRead, rejectRead) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const request = tx.objectStore(STORE_NAME).get(KEY);
          request.onsuccess = () => resolveRead((request.result as SessionState) ?? null);
          request.onerror = () => rejectRead(request.error);
        });
      } finally {
        db.close();
      }
    } catch (error) {
      degrade(error);
      return memory.get(KEY) ?? null;
    }
  }

  async function clear(): Promise<void> {
    memory.clear();
    if (mode() === 'memory') return;
    try {
      const db = await open();
      try {
        await run(db, (store) => store.clear());
      } finally {
        db.close();
      }
    } catch (error) {
      degrade(error);
    }
  }

  return { mode, read, write, clear };
}
