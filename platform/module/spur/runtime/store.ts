/*
 * Storage seam. Two implementations behind one interface: IndexedDB for the
 * real thing, an in-memory ring for whenever IndexedDB is unavailable
 * (private windows, blocked storage, jsdom in tests) or gives up on quota.
 * The tracker must never be able to break the app it observes, so every
 * failure here has a fallback rather than a throw that reaches the caller.
 */
import type { Filter, Session, SpurEvent } from '../types';

export interface Store {
  write(events: SpurEvent[]): Promise<void>;
  putSession(session: Session): Promise<void>;
  read(filter?: Filter): Promise<SpurEvent[]>;
  sessions(): Promise<Session[]>;
  deleteSession(sessionId: string): Promise<void>;
  count(): Promise<number>;
  clear(): Promise<void>;
  close(): void;
}

const EVENTS_STORE = 'events';
const SESSIONS_STORE = 'sessions';

function matches(e: SpurEvent, filter?: Filter): boolean {
  if (!filter) return true;
  if (filter.session !== undefined && e.session !== filter.session) return false;
  if (filter.since !== undefined && e.time < filter.since) return false;
  if (filter.until !== undefined && e.time > filter.until) return false;
  if (filter.events !== undefined && !filter.events.includes(e.event)) return false;
  if (filter.kinds !== undefined && !filter.kinds.includes(e.kind)) return false;
  return true;
}

/* ---- in-memory ring: the always-available fallback ---- */

export function memoryStore(maxEvents: number): Store {
  let events: SpurEvent[] = [];
  let sessions = new Map<string, Session>();
  let nextId = 1;

  return {
    async write(batch) {
      for (const e of batch) events.push({ ...e, id: nextId++ });
      if (events.length > maxEvents) events = events.slice(events.length - maxEvents);
    },
    async putSession(session) {
      sessions.set(session.id, session);
    },
    async read(filter) {
      return events.filter((e) => matches(e, filter));
    },
    async sessions() {
      return [...sessions.values()];
    },
    async deleteSession(sessionId) {
      sessions.delete(sessionId);
      events = events.filter((e) => e.session !== sessionId);
    },
    async count() {
      return events.length;
    },
    async clear() {
      events = [];
      sessions = new Map();
    },
    close() {
      /* nothing to release */
    },
  };
}

/* ---- IndexedDB: the real store ---- */

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

/* Deletes the oldest `fraction` of rows via a forward primary-key cursor —
 * insertion order on an autoIncrement key IS chronological order, so no
 * index is needed for this. Also drops sessions left with no events. */
async function trim(db: IDBDatabase, keepFrom: number): Promise<void> {
  const tx = db.transaction([EVENTS_STORE, SESSIONS_STORE], 'readwrite');
  const store = tx.objectStore(EVENTS_STORE);
  const remainingSessions = new Set<string>();
  await new Promise<void>((res, rej) => {
    const cursorReq = store.openCursor();
    cursorReq.onerror = () => rej(cursorReq.error);
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return res();
      const row = cursor.value as SpurEvent;
      if ((row.id ?? 0) < keepFrom) cursor.delete();
      else remainingSessions.add(row.session);
      cursor.continue();
    };
  });
  const sessionStore = tx.objectStore(SESSIONS_STORE);
  const allSessions = await request(sessionStore.getAllKeys());
  for (const id of allSessions) {
    if (!remainingSessions.has(String(id))) sessionStore.delete(id);
  }
  await transactionDone(tx);
}

export async function openIndexedDbStore(dbName: string, maxEvents: number): Promise<Store> {
  if (typeof indexedDB === 'undefined') throw new Error('indexedDB is not available');

  const db = await new Promise<IDBDatabase>((res, rej) => {
    const openReq = indexedDB.open(dbName, 1);
    openReq.onupgradeneeded = () => {
      const database = openReq.result;
      if (!database.objectStoreNames.contains(EVENTS_STORE)) {
        const events = database.createObjectStore(EVENTS_STORE, { keyPath: 'id', autoIncrement: true });
        events.createIndex('time', 'time');
        events.createIndex('session', 'session');
      }
      if (!database.objectStoreNames.contains(SESSIONS_STORE)) {
        database.createObjectStore(SESSIONS_STORE, { keyPath: 'id' });
      }
    };
    openReq.onsuccess = () => res(openReq.result);
    openReq.onerror = () => rej(openReq.error);
    openReq.onblocked = () => rej(new Error(`opening IndexedDB "${dbName}" is blocked by another tab`));
  });

  /* Another tab is upgrading the schema — close and let the caller degrade. */
  let closed = false;
  db.onversionchange = () => {
    closed = true;
    db.close();
  };

  async function writeOnce(batch: SpurEvent[]): Promise<void> {
    const tx = db.transaction(EVENTS_STORE, 'readwrite');
    const store = tx.objectStore(EVENTS_STORE);
    for (const e of batch) {
      const { id: _omit, ...rest } = e;
      store.put(rest);
    }
    await transactionDone(tx);
  }

  return {
    async write(batch) {
      if (closed) throw new Error('IndexedDB connection is closed');
      try {
        await writeOnce(batch);
      } catch (err) {
        if ((err as DOMException)?.name !== 'QuotaExceededError') throw err;
        /* Make room — delete the oldest 20% — and retry exactly once. */
        const total = await request(db.transaction(EVENTS_STORE).objectStore(EVENTS_STORE).count());
        await trim(db, Math.floor(total * 0.2));
        await writeOnce(batch);
      }

      /* 10% hysteresis: trimming runs once every ~400 events, not every
       * write, and one count() request per flush is cheap. */
      const total = await request(db.transaction(EVENTS_STORE).objectStore(EVENTS_STORE).count());
      if (total > maxEvents * 1.1) {
        const cutoffTx = db.transaction(EVENTS_STORE);
        const cursorReq = cutoffTx.objectStore(EVENTS_STORE).openCursor();
        const overflow = total - maxEvents;
        let seen = 0;
        let cutoff = 0;
        await new Promise<void>((res, rej) => {
          cursorReq.onerror = () => rej(cursorReq.error);
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor || seen >= overflow) {
              cutoff = cursor ? (cursor.value as SpurEvent).id! : cutoff;
              return res();
            }
            seen++;
            cutoff = (cursor.value as SpurEvent).id! + 1;
            cursor.continue();
          };
        });
        await trim(db, cutoff);
      }
    },

    async putSession(session) {
      const tx = db.transaction(SESSIONS_STORE, 'readwrite');
      tx.objectStore(SESSIONS_STORE).put(session);
      await transactionDone(tx);
    },

    async read(filter) {
      const tx = db.transaction(EVENTS_STORE);
      const store = tx.objectStore(EVENTS_STORE);
      let cursorSource: IDBIndex | IDBObjectStore = store;
      let range: IDBKeyRange | undefined;
      if (filter?.session !== undefined) {
        cursorSource = store.index('session');
        range = IDBKeyRange.only(filter.session);
      } else if (filter?.since !== undefined || filter?.until !== undefined) {
        cursorSource = store.index('time');
        range = IDBKeyRange.bound(filter.since ?? -Infinity, filter.until ?? Infinity);
      }
      const all = await request<SpurEvent[]>((cursorSource as IDBIndex | IDBObjectStore).getAll(range));
      return all.filter((e) => matches(e, filter)).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
    },

    async sessions() {
      const tx = db.transaction(SESSIONS_STORE);
      return request(tx.objectStore(SESSIONS_STORE).getAll());
    },

    async deleteSession(sessionId) {
      const tx = db.transaction([EVENTS_STORE, SESSIONS_STORE], 'readwrite');
      tx.objectStore(SESSIONS_STORE).delete(sessionId);
      const eventsStore = tx.objectStore(EVENTS_STORE);
      const index = eventsStore.index('session');
      const cursorReq = index.openKeyCursor(IDBKeyRange.only(sessionId));
      const keysToDelete: IDBValidKey[] = [];
      await new Promise<void>((res, rej) => {
        cursorReq.onerror = () => rej(cursorReq.error);
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) return res();
          keysToDelete.push(cursor.primaryKey);
          cursor.continue();
        };
      });
      for (const k of keysToDelete) {
        eventsStore.delete(k);
      }
      await transactionDone(tx);
    },

    async count() {
      const tx = db.transaction(EVENTS_STORE);
      return request(tx.objectStore(EVENTS_STORE).count());
    },

    async clear() {
      const tx = db.transaction([EVENTS_STORE, SESSIONS_STORE], 'readwrite');
      tx.objectStore(EVENTS_STORE).clear();
      tx.objectStore(SESSIONS_STORE).clear();
      await transactionDone(tx);
    },

    close() {
      closed = true;
      db.close();
    },
  };
}

/* The one entry point runtime/spur.ts uses: try IndexedDB, degrade to memory
 * on any failure at all (unavailable, blocked, denied). */
export async function createStore(
  dbName: string,
  maxEvents: number
): Promise<{ store: Store; kind: 'indexeddb' | 'memory' }> {
  try {
    const store = await openIndexedDbStore(dbName, maxEvents);
    return { store, kind: 'indexeddb' };
  } catch {
    return { store: memoryStore(maxEvents), kind: 'memory' };
  }
}
