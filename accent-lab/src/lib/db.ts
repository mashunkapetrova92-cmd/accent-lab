// Minimal IndexedDB key-value storage with a localStorage fallback.

const DB_NAME = 'accent-lab';
const STORES = ['kv', 'blobs'] as const;
type StoreName = typeof STORES[number];

let dbp: Promise<IDBDatabase | null> | null = null;
/** undefined: no answer in time (Safari sometimes leaves the first request after a start without one) */
function openOnce(ms: number): Promise<IDBDatabase | null | undefined> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(undefined), ms);
    const end = (v: IDBDatabase | null) => { clearTimeout(timer); resolve(v); };
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
      req.onsuccess = () => {
        const db = req.result;
        // the system may close the connection while the app is in the background: the next call opens a new one
        db.onclose = () => { dbp = null; };
        db.onversionchange = () => { db.close(); dbp = null; };
        end(db);
      };
      req.onerror = () => end(null);
      req.onblocked = () => end(null);
    } catch { end(null); }
  });
}
function open(): Promise<IDBDatabase | null> {
  return dbp ||= openOnce(2500).then(async d => d === undefined ? (await openOnce(6000)) ?? null : d);
}

/** one request in its own transaction; tried again on a new connection when the old one is gone */
async function run<T>(store: StoreName, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<{ v?: T; db: boolean }> {
  for (let i = 0; i < 2; i++) {
    const db = await open();
    if (!db) return { db: false };
    const r = await new Promise<{ v?: T } | null>(resolve => {
      try {
        const tx = db.transaction(store, mode), q = f(tx.objectStore(store));
        if (mode === 'readonly') q.onsuccess = () => resolve({ v: q.result as T });
        tx.oncomplete = () => resolve({ v: q.result as T });
        tx.onerror = tx.onabort = () => resolve(null);
      } catch { resolve(null); }
    });
    if (r) return { ...r, db: true };
    dbp = null;
  }
  return { db: true };
}

export async function get<T>(key: string, store: StoreName = 'kv'): Promise<T | undefined> {
  const r = await run<T>(store, 'readonly', s => s.get(key));
  if (r.db) return r.v;
  try { const v = localStorage.getItem(`${store}:${key}`); return v ? JSON.parse(v) : undefined; } catch { return undefined; }
}

export async function set(key: string, value: unknown, store: StoreName = 'kv'): Promise<void> {
  const r = await run(store, 'readwrite', s => s.put(value, key));
  if (!r.db && store === 'kv') { try { localStorage.setItem(`${store}:${key}`, JSON.stringify(value)); } catch { /* storage full */ } }
}

export async function del(key: string, store: StoreName = 'kv'): Promise<void> {
  const r = await run(store, 'readwrite', s => s.delete(key));
  if (!r.db) { try { localStorage.removeItem(`${store}:${key}`); } catch { /* ignore */ } }
}

export async function clearAll(): Promise<void> {
  for (const s of STORES) await run(s, 'readwrite', x => x.clear());
  try { Object.keys(localStorage).filter(k => k.startsWith('kv:')).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ }
}

/** Ask the browser to keep this site's data (helps on iPhone home-screen apps). */
export async function persist() { try { await navigator.storage?.persist?.(); } catch { /* not supported */ } }
