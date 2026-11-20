"use client";

// The live view of one cloud computer: a fresh single-use ticket for the mode, then the RFB stream
// (lib/rfb-stream.ts) painted on the caller's canvas. Changing the mode reconnects. A stream that
// drops after showing a picture is retried once at once, quietly; a view that fails to open or drops
// again tries on its own with growing waits (lib/live-retry.ts: 2 s up to 30 s, six times), and
// reconnect() tries now and starts that count over. A tab that stays hidden for HIDDEN_GRACE_MS closes
// its stream (the backend allows only a few viewers per computer, and a hidden tab would keep pulling
// frames) and opens a new one when it shows again.
//
// The last frame it showed is kept in the page's screen cache (lib/screen-cache.ts) when the stream
// ends or the view goes away, so the next view of this computer (the chat's panel again, the
// Computers page, a thumbnail) starts from that picture instead of a black box.
import { useCallback, useEffect, useRef, useState } from "react";
import { REMOTE_DESKTOP_LIMITS, type DesktopRfb } from "@/lib/desktop-rfb";
import { HIDDEN_GRACE_MS, pauseWhileHidden } from "@/lib/hidden-pause";
import { retryDelay } from "@/lib/live-retry";
import { openRfbStream, type RfbStream } from "@/lib/rfb-stream";
import { remoteComputerViewerUrl, remoteErrorKey, viewerCloseKey, viewerEnded, viewerTicket, type ViewerMode } from "@/lib/remote-computers";
import { keepScreen, screenKey } from "@/lib/screen-cache";

// idle: nothing to show, or paused while the tab is hidden; connecting: asking for a ticket or
// waiting for the first picture; failed: it never showed one; lost: it showed one, then dropped.
export type ViewerStatus = "idle" | "connecting" | "live" | "failed" | "lost";

const QUICK_RETRY_MS = 2000;

// The canvas's picture into the screen cache, as a JPEG (a few hundred KB, not a multi-MB PNG).
function keepFrame(computerId: number, canvas: HTMLCanvasElement | null) {
  if (!canvas || canvas.width === 0 || canvas.height === 0 || typeof canvas.toBlob !== "function") return;
  try {
    canvas.toBlob((blob) => { if (blob && blob.size > 0) keepScreen(screenKey("remote", computerId), blob); }, "image/jpeg", 0.85);
  } catch {
    // A canvas that cannot be read (it never can here: frames are put, not drawn from elsewhere).
  }
}

type Result = {
  key: string;
  status: ViewerStatus;
  // A message key for why it failed or dropped, when the backend said (too many viewers, ...).
  reason: string | null;
  // When it will try again by itself (ms since the epoch); null when it will not.
  retryAt: number | null;
  // How many automatic tries have run since it last showed a picture (or Reconnect was pressed).
  tries: number;
  // Opening again right after a picture dropped (the quiet first retry).
  again?: boolean;
};

export function useRemoteViewer({
  computerId,
  mode,
  enabled,
  onControlLost,
}: {
  computerId: number;
  mode: ViewerMode;
  // False while there is no live view to open (offline, no key): nothing connects.
  enabled: boolean;
  // A control stream was refused or ended because control was handed back elsewhere.
  onControlLost?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const client = useRef<DesktopRfb | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${computerId}|${mode}|${attempt}`;
  // Automatic tries in a row for this computer and mode (counted where they are scheduled).
  const tries = useRef({ base: "", count: 0 });
  const base = `${computerId}|${mode}`;
  // Results belong to the connection they came from; any other key reads as connecting.
  const [result, setResult] = useState<Result>({ key: "", status: "connecting", reason: null, retryAt: null, tries: 0 });
  const [frame, setFrame] = useState<{ width: number; height: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const lost = useRef(onControlLost);
  useEffect(() => { lost.current = onControlLost; }, [onControlLost]);

  // Hidden for a while: close the stream. Shown again: a fresh ticket and stream.
  useEffect(() => {
    if (!enabled) return;
    const stop = pauseWhileHidden(document, HIDDEN_GRACE_MS, () => setPaused(true), () => {
      setPaused(false);
      setAttempt((n) => n + 1);
    });
    return () => { stop(); setPaused(false); };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || paused) return;
    if (tries.current.base !== base) tries.current = { base, count: 0 };
    const done = tries.current.count;
    // A connection opened again (the computer came back online) starts over, not at the last result.
    setResult({ key, status: "connecting", reason: null, retryAt: null, tries: done });
    let alive = true;
    let stream: RfbStream | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let retried = false;
    // The canvas while it shows this connection's picture, to keep its last frame when it ends.
    let painted: HTMLCanvasElement | null = null;
    const report = (status: ViewerStatus, reason: string | null = null, retryAt: number | null = null, again = false) => {
      if (alive) setResult({ key, status, reason, retryAt, tries: done, again });
    };
    // Not shown, or dropped: say so, and when the next automatic try is due (if one is left).
    const fail = (status: "failed" | "lost", reason: string | null) => {
      const wait = retryDelay(done + 1);
      report(status, reason, wait === null ? null : Date.now() + wait);
    };
    const open = async () => {
      let ticket: string;
      try {
        ticket = (await viewerTicket(computerId, mode)).ticket;
      } catch (err) {
        fail("failed", remoteErrorKey((err as { code?: unknown } | null)?.code));
        return;
      }
      if (!alive) return;
      stream = openRfbStream({
        url: remoteComputerViewerUrl(computerId, ticket, window.location.href),
        canvas: () => canvasRef.current,
        limits: REMOTE_DESKTOP_LIMITS,
        hiddenRefreshMs: 1000,
        onReady: (width, height) => { if (alive) setFrame((current) => (current?.width === width && current.height === height ? current : { width, height })); },
        onLive: () => {
          retried = false;
          painted = canvasRef.current;
          // A picture again: the next failure starts the automatic tries over.
          tries.current = { base, count: 0 };
          report("live");
        },
        onEnd: (end) => {
          stream = null;
          client.current = null;
          if (painted) keepFrame(computerId, painted);
          painted = null;
          if (!alive) return;
          if (end.kind === "closed" && viewerEnded(mode, end.code)) {
            // Handed back or unlinked elsewhere: the page reads the computer again and opens anew.
            report("lost");
            lost.current?.();
            return;
          }
          if (end.kind === "closed" && end.live && !retried) {
            retried = true;
            report("connecting", null, null, true);
            retry = setTimeout(() => void open(), QUICK_RETRY_MS);
            return;
          }
          fail(end.kind === "closed" && end.live ? "lost" : "failed", end.kind === "closed" ? viewerCloseKey(end.code) : null);
        },
      });
      client.current = stream.client;
    };
    void open();
    return () => {
      alive = false;
      clearTimeout(retry);
      // Leaving while it shows a picture: keep that picture for the next view of this computer.
      if (painted) keepFrame(computerId, painted);
      painted = null;
      stream?.close();
      client.current = null;
    };
  }, [computerId, mode, enabled, paused, key, base]);

  // The automatic try, when one is due for this connection.
  useEffect(() => {
    if (!enabled || paused || result.key !== key || result.retryAt === null) return;
    const timer = setTimeout(() => {
      tries.current = { base, count: tries.current.base === base ? tries.current.count + 1 : 1 };
      setAttempt((n) => n + 1);
    }, Math.max(0, result.retryAt - Date.now()));
    return () => clearTimeout(timer);
  }, [enabled, paused, key, base, result]);

  const current = result.key === key;
  const status: ViewerStatus = !enabled || paused ? "idle" : current ? result.status : "connecting";
  const reason = status === "failed" || status === "lost" ? result.reason : null;
  const retryAt = status === "failed" || status === "lost" ? result.retryAt : null;
  // Trying again after a failure (automatically): "Reconnecting…" rather than a first "Connecting…".
  const reconnecting = status === "connecting" && current && (result.tries > 0 || result.again === true);
  // Now, by hand: the automatic count starts over.
  const reconnect = useCallback(() => {
    tries.current = { base, count: 0 };
    setAttempt((n) => n + 1);
  }, [base]);
  return { canvasRef, client, status, reason, frame, reconnect, retryAt, reconnecting };
}
