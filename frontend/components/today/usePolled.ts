"use client";

import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from "react";
import { shellOwner } from "@/lib/shell-keys";
import { cacheKey, swr } from "@/lib/swr";
import { useSwr } from "@/lib/use-swr";
import { useSession } from "@/components/AuthGate";

export type Polled<T> = {
  // The last answer, kept while a later read fails; null until the first one.
  data: T | null;
  // The last read failed (with `data` null: nothing could be read yet).
  failed: boolean;
  set: Dispatch<SetStateAction<T | null>>;
  reload: () => void;
};

export type PolledOptions = {
  // After a failed read, show nothing rather than the last answer (what runs, what waits).
  keepOnError?: boolean;
};

/**
 * One of the Today page's reads, kept in the app's client cache (lib/swr.ts) under `path` for the
 * signed-in person, so coming back to Today shows the last answers at once and reads again behind
 * them. In memory only: the localStorage copy is kept for the frame's own lists. Reads on mount,
 * every `everyMs` while the tab shows, when the tab or window comes back, on `reload()`, and when
 * `tick` moves (the page's Refresh: a read in flight is dropped and a new one starts, so it runs
 * with the newest fetcher). Nothing is read while `enabled` is false. A failed read leaves the last
 * answer unless `keepOnError` is false.
 */
export function usePolled<T>(path: string, read: () => Promise<T>, everyMs: number, enabled: boolean, tick = 0, options: PolledOptions = {}): Polled<T> {
  const { session } = useSession();
  // Whose answers these are, as the frame's own lists are keyed (lib/shell-keys.ts).
  const key = enabled ? cacheKey(shellOwner(session), `today:${path}`) : null;
  const result = useSwr<T>(key, read, { refreshMs: everyMs, keepOnError: options.keepOnError ?? true });
  const { mutate, reload: readAgain } = result;

  // The page's Refresh: every read again at once (not on mount, which reads by itself).
  const lastTick = useRef(tick);
  useEffect(() => {
    if (lastTick.current === tick) return;
    lastTick.current = tick;
    if (key !== null) swr.invalidate(key);
  }, [tick, key]);

  const set = useCallback<Dispatch<SetStateAction<T | null>>>((next) => {
    mutate((current) => {
      const value = typeof next === "function" ? (next as (value: T | null) => T | null)(current ?? null) : next;
      return value ?? undefined;
    });
  }, [mutate]);
  const reload = useCallback(() => { void readAgain(); }, [readAgain]);
  return useMemo(() => ({ data: result.data ?? null, failed: result.failed, set, reload }), [result.data, result.failed, set, reload]);
}
