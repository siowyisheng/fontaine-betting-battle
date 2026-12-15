// Client side of /api/doc: a JSON document several devices read and change at once.
// Falls back to this browser's localStorage when the server store is not set up,
// so all pages still work across tabs of one browser (useful for local development).
import { useCallback, useEffect, useRef, useState } from 'react';

export type Storage = 'server' | 'this-browser';

interface Snapshot<T> {
  doc: T | null;
  version: number;
}

/** A change to apply: return the new document, or a string explaining why the change is not allowed. */
export type Change<T> = (doc: T | null, serverNow: number) => T | string;

let serverOffsetMs = 0; // server clock minus this device's clock
export const serverNow = () => Date.now() + serverOffsetMs;

const localKey = (name: string) => `doc:${name}`;

function readLocal<T>(name: string): Snapshot<T> {
  try {
    const saved = JSON.parse(localStorage.getItem(localKey(name)) ?? 'null');
    if (saved && typeof saved.version === 'number') return saved;
  } catch {
    /* fall through */
  }
  return { doc: null, version: 0 };
}

async function fetchServer<T>(name: string): Promise<Snapshot<T> | undefined> {
  try {
    const sent = Date.now();
    const res = await fetch(`/api/doc?name=${name}`, { cache: 'no-store' });
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return undefined;
    const body = await res.json();
    serverOffsetMs = body.now - (sent + Date.now()) / 2;
    return { doc: body.doc, version: body.version };
  } catch {
    return undefined;
  }
}

async function read<T>(name: string): Promise<{ snapshot: Snapshot<T>; storage: Storage }> {
  const server = await fetchServer<T>(name);
  return server ? { snapshot: server, storage: 'server' } : { snapshot: readLocal<T>(name), storage: 'this-browser' };
}

/** Writes `doc` if nobody else wrote since `expectedVersion`. Returns the new version, or null on conflict. */
async function write<T>(name: string, storage: Storage, expectedVersion: number, doc: T): Promise<number | null> {
  if (storage === 'this-browser') {
    if (readLocal(name).version !== expectedVersion) return null;
    localStorage.setItem(localKey(name), JSON.stringify({ doc, version: expectedVersion + 1 }));
    return expectedVersion + 1;
  }
  const res = await fetch('/api/doc', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, expectedVersion, doc }),
  });
  if (res.status === 409) return null;
  if (!res.ok) throw new Error(`Saving failed (${res.status})`);
  return (await res.json()).version;
}

/**
 * Keeps a shared document in sync (polling every `pollMs` while the page is visible)
 * and applies changes with compare-and-set, retrying when another device wrote first.
 */
export function useSharedDoc<T>(name: string, pollMs: number) {
  const [snapshot, setSnapshot] = useState<Snapshot<T> | null>(null);
  const [storage, setStorage] = useState<Storage | null>(null);
  const latest = useRef<Snapshot<T> | null>(null);
  const storageRef = useRef<Storage | null>(null);

  const accept = useCallback((s: Snapshot<T>, st: Storage) => {
    storageRef.current = st;
    setStorage(st);
    // Ignore a stale poll that lands after a newer write.
    if (latest.current && s.version < latest.current.version) return;
    latest.current = s;
    setSnapshot(s);
  }, []);

  const refresh = useCallback(async () => {
    const { snapshot: s, storage: st } = await read<T>(name);
    accept(s, st);
    return { s, st };
  }, [name, accept]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && refresh(), pollMs);
    const onStorage = (e: StorageEvent) => e.key === localKey(name) && refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [name, pollMs, refresh]);

  /** Applies a change. Resolves to an error message if the change was refused, otherwise null. */
  const update = useCallback(
    async (change: Change<T>): Promise<string | null> => {
      let current = latest.current;
      let st = storageRef.current;
      for (let attempt = 0; attempt < 6; attempt++) {
        if (!current || !st || attempt > 0) {
          const fresh = await refresh();
          current = fresh.s;
          st = fresh.st;
        }
        const next = change(current.doc, serverNow());
        if (typeof next === 'string') return next;
        const version = await write(name, st, current.version, next);
        if (version !== null) {
          accept({ doc: next, version }, st);
          return null;
        }
      }
      return 'Too many people changing things at once. Try again.';
    },
    [name, refresh, accept],
  );

  return { doc: snapshot?.doc ?? null, loaded: snapshot !== null, storage, update };
}
