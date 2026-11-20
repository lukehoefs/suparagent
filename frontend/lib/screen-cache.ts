// The last picture of each computer's screen, kept for this page session, so a card or panel that
// mounts again shows it at once instead of a grey placeholder while the next capture runs. Pure (no
// React; Blob and AbortController only) so node tests load it; the hook is
// components/computers/useScreenPicture.ts, which makes its own object URLs from these Blobs.
//
// Privacy: screens can show anything, so pictures live only in this module's memory: never
// localStorage or IndexedDB, a capped number of them, and swr.clear() (sign-out) forgets them all.
//
// What a read can end as (readOutcome):
//   ok       a new picture; it replaces the last one
//   busy     429 (the server's capture budget): the last picture stays, not marked stale, retry soon
//   gone     404 (the computer no longer exists): the picture is dropped
//   failed   anything else (offline, no key, gateway error): the last picture stays, marked failed
//   aborted  nobody wants it any more: nothing changes

import { swr } from "./swr.ts";

export type ScreenSource = "remote" | "local";
export type ReadOutcome = "ok" | "busy" | "gone" | "failed" | "aborted";

export type ScreenState = {
  // The last picture, or null when none was ever read (or it was dropped).
  readonly blob: Blob | null;
  // When it was read (ms since the epoch); null without one.
  readonly capturedAt: number | null;
  // The latest read failed: the picture shown, if any, is not current.
  readonly failed: boolean;
};

// Read a picture; `signal` aborts it once no one waits for it.
export type ScreenReader = (signal: AbortSignal) => Promise<Blob>;
export type CaptureTicket = {
  // Settles once the read is done; never rejects.
  promise: Promise<ReadOutcome>;
  // This caller no longer waits; the read is aborted when no caller does.
  release: () => void;
};

const MAX_PICTURES = 24;
const MAX_BYTES = 48 * 1024 * 1024;
// After a failure the next read waits longer, up to this (or the normal period, if longer).
const MAX_BACKOFF_MS = 60_000;
// First reads of many cards that mount at once go this far apart (the local capture budget is 4/s).
export const STAGGER_MS = 250;

const states = new Map<string, ScreenState>();
const listeners = new Map<string, Set<() => void>>();
const captures = new Map<string, { controller: AbortController; waiting: number; promise: Promise<ReadOutcome> }>();

export function screenKey(source: ScreenSource, id: number | string): string {
  return `${source}:${id}`;
}

/** The last state for `key`: the same object until it changes (a useSyncExternalStore snapshot). */
export function peekScreen(key: string): ScreenState | undefined {
  return states.get(key);
}

export function subscribeScreen(key: string, listener: () => void): () => void {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0 && listeners.get(key) === set) listeners.delete(key);
  };
}

function notify(key: string) {
  for (const listener of [...(listeners.get(key) ?? [])]) listener();
}

// Oldest written first. A picture something shows is never dropped, so the caps can be exceeded by
// what is on screen, but not by what was.
function trim(keep: string) {
  let bytes = 0;
  for (const state of states.values()) bytes += state.blob?.size ?? 0;
  for (const [key, state] of states) {
    if (states.size <= MAX_PICTURES && bytes <= MAX_BYTES) break;
    if (key === keep || listeners.get(key)?.size) continue;
    bytes -= state.blob?.size ?? 0;
    states.delete(key);
  }
}

function put(key: string, state: ScreenState | undefined) {
  states.delete(key);
  if (state) {
    states.set(key, state);
    trim(key);
  }
  notify(key);
}

/** A new picture for `key`. */
export function keepScreen(key: string, blob: Blob, capturedAt: number = Date.now()): void {
  put(key, { blob, capturedAt, failed: false });
}

/** What a finished read means for the kept picture (see the header). */
export function settleScreen(key: string, outcome: Exclude<ReadOutcome, "ok">): void {
  const state = states.get(key);
  if (outcome === "aborted" || outcome === "busy") return;
  const blob = outcome === "gone" ? null : state?.blob ?? null;
  // Already said: no change, so nothing showing it renders again.
  if (state?.failed && state.blob === blob) return;
  put(key, { blob, capturedAt: blob ? state?.capturedAt ?? null : null, failed: true });
}

/** Forgets every picture and stops every read (sign-out). */
export function clearScreens(): void {
  for (const capture of captures.values()) capture.controller.abort();
  captures.clear();
  const keys = [...states.keys()];
  states.clear();
  for (const key of keys) notify(key);
}

swr.onClear(clearScreens);

export function readOutcome(error: unknown): Exclude<ReadOutcome, "ok"> {
  const failure = error as { name?: unknown; status?: unknown } | null;
  if (failure?.name === "AbortError") return "aborted";
  if (failure?.status === 429) return "busy";
  if (failure?.status === 404) return "gone";
  return "failed";
}

/**
 * Reads `key` with `read`, or joins the read already running for it, and keeps the result. Each
 * caller releases its ticket when it stops waiting; the read is aborted once none waits.
 */
export function captureScreen(key: string, read: ScreenReader, now: () => number = Date.now): CaptureTicket {
  let capture = captures.get(key);
  if (!capture) {
    const controller = new AbortController();
    const current = () => captures.get(key)?.controller === controller;
    const promise = new Promise<Blob>((resolve) => resolve(read(controller.signal))).then(
      (blob): ReadOutcome => {
        if (!current()) return "aborted";
        keepScreen(key, blob, now());
        return "ok";
      },
      (error: unknown): ReadOutcome => {
        if (!current() || controller.signal.aborted) return "aborted";
        const outcome = readOutcome(error);
        settleScreen(key, outcome);
        return outcome;
      },
    ).finally(() => {
      if (current()) captures.delete(key);
    });
    capture = { controller, waiting: 0, promise };
    captures.set(key, capture);
  }
  const mine = capture;
  mine.waiting += 1;
  let released = false;
  return {
    promise: mine.promise,
    release: () => {
      if (released) return;
      released = true;
      mine.waiting -= 1;
      if (mine.waiting > 0 || captures.get(key) !== mine) return;
      captures.delete(key);
      mine.controller.abort();
    },
  };
}

/** Spaces out first reads: each call gets a slot `stepMs` after the one before (or now, if later). */
export function createStagger(stepMs: number = STAGGER_MS) {
  let next = 0;
  return (now: number): number => {
    const at = Math.max(next, now);
    next = at + stepMs;
    return at - now;
  };
}

const stagger = createStagger();

/**
 * How long to wait before the first read: until the kept picture is `everyMs` old, if it is fresher
 * than that and the last read did not fail; otherwise the next stagger slot.
 */
export function firstReadDelay(state: ScreenState | undefined, everyMs: number, now: number, slot: (now: number) => number = stagger): number {
  if (state?.capturedAt != null && !state.failed) {
    const age = now - state.capturedAt;
    if (age >= 0 && age < everyMs) return everyMs - age;
  }
  return slot(now);
}

/** How long to wait after a read: the period, sooner after "busy", longer after failures in a row. */
export function nextReadDelay(everyMs: number, outcome: ReadOutcome, failuresInARow: number, random: () => number = Math.random): number {
  if (outcome === "busy") return Math.min(everyMs, 1_000 + random() * 2_000);
  if (outcome !== "failed" && outcome !== "gone") return everyMs;
  const backoff = everyMs * 2 ** Math.min(Math.max(failuresInARow - 1, 0), 3);
  return Math.min(Math.max(everyMs, MAX_BACKOFF_MS), backoff);
}
