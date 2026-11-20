"use client";

// React binding for the client cache (lib/swr.ts): a component shows the last answer for its key at
// once, from memory (or localStorage with `persist`), and reads again in the background on mount,
// every `refreshMs` while the tab shows, when the tab or window comes back, and when the network
// returns. Components with the same key share one entry and one read.
//
//   const { session } = useSession();
//   const agents = useSwr(cacheKey(session?.user_id, "/agents"), () => api.listAgents(), { persist: true });
//   if (agents.loading) return <SkeletonList rows={4} />;          // nothing known yet
//   if (agents.failed && !agents.data) return <ErrorState onRetry={agents.reload} />;
//   // agents.data is the last answer; agents.validating says a read is in flight.
//
//   agents.mutate((list) => list?.filter((agent) => agent.id !== removedId)); // optimistic, then:
//   await api.deleteAgent(removedId); void agents.reload();
//
// Status that must never come from an old answer (what is running, what waits on you) passes
// `keepOnError: false`: after a failed read it shows nothing rather than the last answer.
// A fetcher resolves with a value (null for "none"): undefined means "not known yet".

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { isOnline, subscribeOnline } from "@/lib/connectivity";
import { swr, type CacheEntry } from "@/lib/swr";

// Mounting several components with one key within this long reads once.
const DEDUPE_MS = 2_000;

export type SwrOptions = {
  // Read again this often (ms) while the tab shows; 0, the default, does not poll.
  refreshMs?: number;
  // Read again when the tab is shown or the window focused again. Default true.
  revalidateOnFocus?: boolean;
  // Read again when the browser comes back online. Default true.
  revalidateOnReconnect?: boolean;
  // False reads nothing and shows nothing (as a null key does). Default true.
  enabled?: boolean;
  // Keep showing the last answer after a failed read. Default true.
  keepOnError?: boolean;
  // A read is skipped when the last good answer is younger than this (ms). Default 2 s.
  dedupeMs?: number;
  // Also keep the answer in localStorage (lib/swr.ts header); pass it wherever this key is used.
  persist?: boolean;
};

export type SwrResult<T> = {
  // The last answer, or undefined when none is known (or it is hidden after a failure, keepOnError false).
  data: T | undefined;
  // Why the last read failed, or null.
  error: unknown;
  // The last read failed. With `data` undefined nothing could be read yet.
  failed: boolean;
  // Enabled, nothing known yet and no failure: show the skeleton.
  loading: boolean;
  // A read is in flight (with or without data on screen).
  validating: boolean;
  // Sets the data now (a value or a function of the current data); reads already in flight are dropped.
  mutate: (next: T | undefined | ((current: T | undefined) => T | undefined)) => void;
  // Reads now (or joins the read in flight). Never rejects: a failure shows in `failed`.
  reload: () => Promise<void>;
};

const ignore = () => {};
const nothing = (): undefined => undefined;

export function useSwr<T>(key: string | null, fetcher: () => Promise<T>, options: SwrOptions = {}): SwrResult<T> {
  const {
    refreshMs = 0,
    revalidateOnFocus = true,
    revalidateOnReconnect = true,
    enabled = true,
    keepOnError = true,
    dedupeMs = DEDUPE_MS,
    persist = false,
  } = options;
  const active = enabled ? key : null;

  // The newest fetcher, so an inline arrow does not restart the effects on every render.
  const latest = useRef(fetcher);
  useEffect(() => {
    latest.current = fetcher;
  });
  const read = useCallback(() => latest.current(), []);

  const subscribe = useCallback((onChange: () => void) => (active === null ? ignore : swr.subscribe(active, onChange)), [active]);
  const snapshot = useCallback(() => (active === null ? undefined : swr.peek<T>(active, { persist })), [active, persist]);
  const entry: CacheEntry<T> | undefined = useSyncExternalStore(subscribe, snapshot, nothing);

  useEffect(() => {
    if (active === null) return;
    const revalidate = (dedupe: number) => {
      swr.fetch(active, read, { dedupeMs: dedupe, persist }).catch(ignore);
    };
    // On mount even in a hidden tab, so a page opened in the background has its data when shown.
    revalidate(dedupeMs);
    const stops: Array<() => void> = [];
    if (refreshMs > 0) {
      // Two components polling one key at once read about once per period between them.
      const timer = window.setInterval(() => {
        if (!document.hidden) revalidate(Math.max(dedupeMs, refreshMs / 2));
      }, refreshMs);
      stops.push(() => window.clearInterval(timer));
    }
    if (revalidateOnFocus) {
      const onShow = () => {
        if (!document.hidden) revalidate(dedupeMs);
      };
      document.addEventListener("visibilitychange", onShow);
      window.addEventListener("focus", onShow);
      stops.push(() => {
        document.removeEventListener("visibilitychange", onShow);
        window.removeEventListener("focus", onShow);
      });
    }
    if (revalidateOnReconnect) {
      stops.push(subscribeOnline(() => {
        if (isOnline()) revalidate(0);
      }));
    }
    return () => {
      for (const stop of stops) stop();
    };
  }, [active, read, refreshMs, revalidateOnFocus, revalidateOnReconnect, dedupeMs, persist]);

  const mutate = useCallback<SwrResult<T>["mutate"]>((next) => {
    if (active !== null) swr.mutate<T>(active, next);
  }, [active]);
  const reload = useCallback(async () => {
    if (active !== null) await swr.fetch(active, read, { persist }).catch(ignore);
  }, [active, read, persist]);

  const failed = entry !== undefined && entry.error !== null;
  const data = failed && !keepOnError ? undefined : entry?.data;
  return {
    data,
    error: entry?.error ?? null,
    failed,
    loading: active !== null && data === undefined && !failed,
    validating: entry?.inflight != null,
    mutate,
    reload,
  };
}
