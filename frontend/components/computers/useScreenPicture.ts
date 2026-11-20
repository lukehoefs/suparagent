"use client";

// A computer's screen as a picture: the last one kept this session (lib/screen-cache.ts) at once,
// then a fresh one about every `everyMs` while `active`, the tab shows and (with a `target`) the
// target is on screen. Cloud computers read GET /remote-computers/{id}/screenshot, local desktops
// GET /computers/{id}/screenshot; both are admin-only, so gate `active` on that.
//
//   const frame = useRef<HTMLDivElement>(null);
//   const screen = useScreenPicture({ source: "remote", id: computer.id, active: computer.state === "online", target: frame });
//   screen.loading → skeleton; screen.url → <img src={screen.url}>, with a "last seen" note when screen.stale;
//   neither → the placeholder.
//
// Every card or panel with the same computer shares one read and one picture, but each makes and
// revokes its own object URL, so one unmounting never breaks another's image. A failed read keeps
// the last picture and says `stale`; a busy server (429) keeps it as it is and tries again soon.

import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { api } from "@/lib/api";
import { fetchRemoteComputerScreenshot } from "@/lib/remote-computers";
import {
  captureScreen,
  firstReadDelay,
  nextReadDelay,
  peekScreen,
  screenKey,
  subscribeScreen,
  type CaptureTicket,
  type ScreenReader,
  type ScreenSource,
} from "@/lib/screen-cache";

export type ScreenPictureOptions = {
  source: ScreenSource;
  id: number;
  // Read pictures (the computer is on and this person may see it). The kept one shows either way.
  active: boolean;
  // Read only while this element is on screen.
  target?: RefObject<Element | null>;
  // How often to read while active. Default 10 s.
  everyMs?: number;
};

export type ScreenPicture = {
  // This component's own object URL for the last picture, or null when there is none.
  url: string | null;
  // When that picture was taken (ms since the epoch), or null.
  capturedAt: number | null;
  // A picture shows but is not current: the latest read failed, or reading is not active.
  stale: boolean;
  // Active, no picture yet and no failure so far: show a skeleton rather than the placeholder.
  loading: boolean;
};

const EVERY_MS = 10_000;

const READERS: Record<ScreenSource, (id: number) => ScreenReader> = {
  remote: (id) => (signal) => fetchRemoteComputerScreenshot(id, Date.now(), signal),
  local: (id) => (signal) => api.computerScreenshotBlob(id, signal),
};

export function useScreenPicture({ source, id, active, target, everyMs = EVERY_MS }: ScreenPictureOptions): ScreenPicture {
  const key = screenKey(source, id);
  const subscribe = useCallback((onChange: () => void) => subscribeScreen(key, onChange), [key]);
  const snapshot = useCallback(() => peekScreen(key), [key]);
  const state = useSyncExternalStore(subscribe, snapshot, () => undefined);
  const url = useObjectUrl(state?.blob ?? null);

  useEffect(() => {
    if (!active) return;
    const read = READERS[source](id);
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ticket: CaptureTicket | null = null;
    let failures = 0;
    const node = target?.current ?? null;
    const watchScreen = node !== null && typeof IntersectionObserver !== "undefined";
    let onScreen = !watchScreen;

    const schedule = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(capture, ms);
    };
    // Off screen or in a hidden tab the loop stops; wake() starts it again when that changes.
    function capture() {
      timer = undefined;
      if (!alive || !onScreen || document.hidden) return;
      const mine = captureScreen(key, read);
      ticket = mine;
      void mine.promise.then((outcome) => {
        mine.release();
        if (!alive || ticket !== mine) return;
        ticket = null;
        if (outcome === "aborted") return;
        failures = outcome === "failed" || outcome === "gone" ? failures + 1 : 0;
        schedule(nextReadDelay(everyMs, outcome, failures));
      });
    }
    const wake = () => {
      if (alive && onScreen && !document.hidden && timer === undefined && ticket === null) {
        schedule(firstReadDelay(peekScreen(key), everyMs, Date.now()));
      }
    };

    const observer = watchScreen
      ? new IntersectionObserver((entries) => {
          onScreen = entries.some((entry) => entry.isIntersecting);
          wake();
        })
      : null;
    if (observer && node) observer.observe(node);
    const onVisibility = () => wake();
    document.addEventListener("visibilitychange", onVisibility);
    wake();
    return () => {
      alive = false;
      clearTimeout(timer);
      ticket?.release();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [key, source, id, active, target, everyMs]);

  const failed = state?.failed ?? false;
  return {
    url,
    capturedAt: url ? state?.capturedAt ?? null : null,
    stale: url !== null && (failed || !active),
    loading: active && url === null && !failed,
  };
}

// This component's own object URL for `blob`. It is made while rendering, so the kept picture shows
// in the very first frame. Each one is numbered; once a picture is on screen, every URL made before
// it is revoked (never a newer one: React may already be rendering it), and all of them go on
// unmount. A URL made in a render React throws away is revoked when its owner is garbage-collected.
type OwnedUrl = { readonly url: string | null; readonly seq: number };
const NO_URL: OwnedUrl = { url: null, seq: 0 };

const leftovers = typeof FinalizationRegistry === "undefined"
  ? null
  : new FinalizationRegistry<Map<string, number>>((made) => {
      for (const url of made.keys()) URL.revokeObjectURL(url);
    });

function createUrlOwner() {
  let blob: Blob | null = null;
  let current: OwnedUrl | null = null;
  let seq = 0;
  // Every URL made and not yet revoked, with its number.
  const made = new Map<string, number>();
  const revokeBefore = (limit: number) => {
    for (const [url, number] of made) {
      if (number >= limit) continue;
      URL.revokeObjectURL(url);
      made.delete(url);
    }
  };
  const owner = {
    // The same object while the blob is the same (a useSyncExternalStore snapshot).
    urlFor(next: Blob | null): OwnedUrl {
      if (current === null || next !== blob) {
        blob = next;
        seq += 1;
        const url = next ? URL.createObjectURL(next) : null;
        if (url) made.set(url, seq);
        current = { url, seq };
      }
      return current;
    },
    commit: (shown: OwnedUrl) => revokeBefore(shown.seq),
    // Nothing to listen to. Leaving revokes everything; coming back (React's development remount)
    // makes a new URL, which urlFor then reports as a change.
    subscribe: () => () => {
      revokeBefore(Infinity);
      blob = null;
      current = null;
    },
  };
  leftovers?.register(owner, made);
  return owner;
}

function useObjectUrl(blob: Blob | null): string | null {
  const [owner] = useState(createUrlOwner);
  const shown = useSyncExternalStore(owner.subscribe, () => owner.urlFor(blob), () => NO_URL);
  useEffect(() => owner.commit(shown), [owner, shown]);
  return shown.url;
}
