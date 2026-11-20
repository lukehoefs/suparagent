// A small client cache for server reads, stale-while-revalidate style: a page shows the last answer
// at once and reads again in the background, so moving between pages never starts from a blank
// skeleton. React-free so node tests load it; components use the hook in lib/use-swr.ts.
//
// Keys come from cacheKey(): the hosted workspace, the signed-in person and the API path, so rows
// one person saw never show to the next on a shared browser. swr.clear() forgets everything and is
// called on sign-out (lib/auth.ts) and when the server says the session ended (AuthGate).
//
//   const key = cacheKey(session?.user_id, "/agents");
//   const agents = await swr.fetch(key, () => api.listAgents(), { dedupeMs: 2_000 });
//   swr.mutate(key, (list) => list?.filter((agent) => agent.id !== removedId)); // optimistic
//   swr.invalidate(cacheKey(session?.user_id, "/agents")); // after a write: /agents and below
//
// Rules worth knowing:
// - A read that lands after mutate(), invalidate() or clear() was called is dropped: the newer
//   answer wins. Each entry carries a generation for this; generations are never reused.
// - A failed read keeps the last data and records the error; the hook decides whether to show it
//   (keepOnError). A success clears the error.
// - Memory only by default. `persist: true` (pass it at every use of that key) also keeps the
//   answer in localStorage under `lt-swr:<scope>:…`, size-capped and dropped after a week; only for
//   lists that make the frame appear at once (agents, conversations), never for private content.

import { workspaceScope } from "./workspace-scope.ts";

export type CacheEntry<T = unknown> = {
  // The last answer; undefined until one arrives.
  readonly data: T | undefined;
  // When `data` arrived (ms since the epoch); 0 before any answer and after invalidate().
  readonly at: number;
  // Why the last read failed, or null when it succeeded (or none ran yet). `data` is kept.
  readonly error: unknown;
  // The read in flight, if any; fetch() joins it instead of starting another.
  readonly inflight: Promise<T> | null;
  // Bumped by mutate() and invalidate(): a read begun under an older generation is dropped.
  readonly gen: number;
};

export type FetchOptions = {
  // Skip the read when the last good answer is younger than this (ms). 0 reads unless one is in flight.
  dedupeMs?: number;
  // Keep this key's answer in localStorage too (see the header).
  persist?: boolean;
};

type Fetcher<T> = () => Promise<T>;
type Next<T> = T | undefined | ((current: T | undefined) => T | undefined);
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export type SwrCache = {
  /** The entry for `key`, or undefined. The same object until it changes (a useSyncExternalStore snapshot). */
  peek<T>(key: string, options?: { persist?: boolean }): CacheEntry<T> | undefined;
  /** Reads `key` with `fetcher` (or joins the read in flight) and resolves with its answer; rejects when it fails. */
  fetch<T>(key: string, fetcher: Fetcher<T>, options?: FetchOptions): Promise<T>;
  /** Sets the data now (a value, or a function of the current data); older reads in flight are dropped. Undefined forgets it. */
  mutate<T>(key: string, next: Next<T>): T | undefined;
  /** Calls `listener` whenever the entry for `key` changes. Returns the unsubscribe. */
  subscribe(key: string, listener: () => void): () => void;
  /** Marks every key starting with `prefix` stale and drops reads in flight; keys something shows are read again at once. */
  invalidate(prefix: string): void;
  /** Forgets everything, in memory and in localStorage (sign-out), and tells onClear listeners. */
  clear(): void;
  /** Calls `listener` after each clear(), for other session caches (computer screens). Returns the unsubscribe. */
  onClear(listener: () => void): () => void;
};

/** The cache key for an API path: the hosted workspace, then the signed-in person, then the path. */
export function cacheKey(userId: string | number | null | undefined, path: string, scope: string = workspaceScope()): string {
  return `${scope}|${userId ?? ""}|${path}`;
}

export const STORAGE_PREFIX = "lt-swr:";
const MEMORY_ENTRIES = 300;
const STORED_ENTRIES = 12;
const STORED_CHARS = 64_000;
const STORED_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const FORMAT = 1;

// `lt-swr:<scope>:<person>|<path>` for a cacheKey(); other keys keep an empty scope.
function storageName(key: string): string {
  const bar = key.indexOf("|");
  return bar < 0 ? `${STORAGE_PREFIX}:${key}` : `${STORAGE_PREFIX}${key.slice(0, bar)}:${key.slice(bar + 1)}`;
}

function browserStorage(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const ignore = () => {};

export function createCache({
  storage = browserStorage,
  now = Date.now,
  memoryEntries = MEMORY_ENTRIES,
}: { storage?: () => Store | null; now?: () => number; memoryEntries?: number } = {}): SwrCache {
  const entries = new Map<string, CacheEntry>();
  const listeners = new Map<string, Set<() => void>>();
  // The last fetcher used per key, so invalidate() can read again what is on screen.
  const fetchers = new Map<string, Fetcher<unknown>>();
  const persisted = new Set<string>();
  const clearListeners = new Set<() => void>();
  let generation = 0;

  const notify = (key: string) => {
    for (const listener of [...(listeners.get(key) ?? [])]) listener();
  };

  // Least recently written first, so the oldest unwatched answers go when memory is full.
  const write = (key: string, entry: CacheEntry) => {
    entries.delete(key);
    entries.set(key, entry);
    if (entries.size > memoryEntries) {
      for (const [old, value] of entries) {
        if (entries.size <= memoryEntries) break;
        if (old === key || value.inflight || listeners.get(old)?.size) continue;
        entries.delete(old);
        fetchers.delete(old);
      }
    }
    notify(key);
  };

  const storedKeys = (store: Store): string[] => {
    const names: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const name = store.key(i);
      if (name?.startsWith(STORAGE_PREFIX)) names.push(name);
    }
    return names;
  };

  const storedAt = (store: Store, name: string): number => {
    try {
      const at = JSON.parse(store.getItem(name) ?? "null")?.at;
      return typeof at === "number" ? at : 0;
    } catch {
      return 0;
    }
  };

  const restore = (key: string): CacheEntry | undefined => {
    const store = storage();
    if (!store) return undefined;
    const name = storageName(key);
    try {
      const raw = store.getItem(name);
      if (!raw) return undefined;
      const saved = JSON.parse(raw);
      const age = now() - saved?.at;
      if (saved?.v !== FORMAT || typeof saved.at !== "number" || !("data" in saved) || !(age >= 0 && age <= STORED_MAX_AGE_MS)) {
        store.removeItem(name);
        return undefined;
      }
      return { data: saved.data, at: saved.at, error: null, inflight: null, gen: ++generation };
    } catch {
      try { store.removeItem(name); } catch { /* storage blocked */ }
      return undefined;
    }
  };

  const save = (key: string, data: unknown, at: number) => {
    if (!persisted.has(key)) return;
    const store = storage();
    if (!store) return;
    const name = storageName(key);
    try {
      const raw = data === undefined ? null : JSON.stringify({ v: FORMAT, at, data });
      if (raw === null || raw.length > STORED_CHARS) {
        store.removeItem(name);
        return;
      }
      store.setItem(name, raw);
      const names = storedKeys(store);
      if (names.length > STORED_ENTRIES) {
        const oldest = names.filter((other) => other !== name).map((other) => [other, storedAt(store, other)] as const).sort((a, b) => a[1] - b[1]);
        for (const [other] of oldest.slice(0, names.length - STORED_ENTRIES)) store.removeItem(other);
      }
    } catch {
      // Full or blocked: drop this key's copy rather than leave an older one to show later.
      try { store.removeItem(name); } catch { /* storage blocked */ }
    }
  };

  const peek = <T>(key: string, { persist = false }: { persist?: boolean } = {}): CacheEntry<T> | undefined => {
    const entry = entries.get(key);
    if (!persist) return entry as CacheEntry<T> | undefined;
    persisted.add(key);
    if (entry) return entry as CacheEntry<T>;
    const restored = restore(key);
    // No notify: this is the key's first read, and peek runs during render.
    if (restored) entries.set(key, restored);
    return restored as CacheEntry<T> | undefined;
  };

  const blank = (): CacheEntry => ({ data: undefined, at: 0, error: null, inflight: null, gen: ++generation });

  const fetch = <T>(key: string, fetcher: Fetcher<T>, { dedupeMs = 0, persist = false }: FetchOptions = {}): Promise<T> => {
    const entry = (peek<T>(key, { persist }) ?? blank()) as CacheEntry<T>;
    fetchers.set(key, fetcher as Fetcher<unknown>);
    if (entry.inflight) return entry.inflight;
    if (dedupeMs > 0 && entry.data !== undefined && entry.error === null && now() - entry.at < dedupeMs) return Promise.resolve(entry.data);
    const gen = entry.gen;
    const current = () => entries.get(key)?.gen === gen;
    const read = new Promise<T>((resolve) => resolve(fetcher())).then(
      (data) => {
        if (current()) {
          const at = now();
          write(key, { data, at, error: null, inflight: null, gen });
          save(key, data, at);
        }
        return data;
      },
      (reason: unknown) => {
        const error = reason ?? new Error("read failed");
        const latest = entries.get(key);
        if (latest && current()) write(key, { ...latest, error, inflight: null });
        throw error;
      },
    );
    // Callers may ignore the promise; the error is kept on the entry either way.
    read.catch(ignore);
    write(key, { ...entry, inflight: read });
    return read;
  };

  const mutate = <T>(key: string, next: Next<T>): T | undefined => {
    const previous = peek<T>(key, { persist: persisted.has(key) })?.data;
    const data = typeof next === "function" ? (next as (current: T | undefined) => T | undefined)(previous) : next;
    const at = data === undefined ? 0 : now();
    write(key, { data, at, error: null, inflight: null, gen: ++generation });
    save(key, data, at);
    return data;
  };

  const subscribe = (key: string, listener: () => void) => {
    let set = listeners.get(key);
    if (!set) listeners.set(key, (set = new Set()));
    set.add(listener);
    return () => {
      set.delete(listener);
      if (set.size === 0 && listeners.get(key) === set) listeners.delete(key);
    };
  };

  const invalidate = (prefix: string) => {
    const keys = [...entries.keys()].filter((key) => key.startsWith(prefix));
    for (const key of keys) {
      const entry = entries.get(key);
      if (entry) write(key, { ...entry, at: 0, inflight: null, gen: ++generation });
    }
    for (const key of keys) {
      const fetcher = fetchers.get(key);
      if (fetcher && listeners.get(key)?.size) fetch(key, fetcher, { persist: persisted.has(key) }).catch(ignore);
    }
  };

  const clear = () => {
    entries.clear();
    fetchers.clear();
    persisted.clear();
    const store = storage();
    if (store) {
      try {
        for (const name of storedKeys(store)) store.removeItem(name);
      } catch {
        // storage blocked: nothing was kept there either
      }
    }
    for (const key of [...listeners.keys()]) notify(key);
    for (const listener of [...clearListeners]) {
      try { listener(); } catch { /* one cache failing must not keep the others */ }
    }
  };

  const onClear = (listener: () => void) => {
    clearListeners.add(listener);
    return () => { clearListeners.delete(listener); };
  };

  return { peek, fetch, mutate, subscribe, invalidate, clear, onClear };
}

/** The page's one cache. */
export const swr: SwrCache = createCache();

/** Signing out by a path other than auth.logout (the desktop account's sign-out, reset and delete):
 *  forget every kept list (agent names, conversation titles) before the page reloads signed out. */
export function clearAndReload(): void {
  swr.clear();
  window.location.reload();
}
