"use client";

// Pieces every cloud computer view shares: the status pill, the neutral placeholder, and the
// screen itself (the live view when there is one, else the last picture or the placeholder).
import { Monitor, WifiOff } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { secondsUntil } from "@/lib/live-retry";
import { pictureKey, remoteComputerStatus, remoteStateKey, type RemoteComputer, type RemoteComputerState } from "@/lib/remote-computers";
import { useT } from "@/lib/use-i18n";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { StatusPill } from "@/components/ui/StatusPill";
import { RfbCanvas } from "./RfbCanvas";
import type { useRemoteViewer } from "./useRemoteViewer";

export function RemoteStatusPill({ state, className }: { state: RemoteComputerState; className?: string }) {
  const t = useT();
  return <StatusPill status={remoteComputerStatus(state)} className={className}>{t(remoteStateKey(state))}</StatusPill>;
}

// No picture: a quiet box that says why, never a made-up desktop (design: States, "Computer:
// stopped": a plain block on the selection grey with a 28 px monitor, no frame). The line under the
// monitor is the reason, so it is there for everyone, not only a screen reader.
export function ScreenPlaceholder({ state, children }: { state: RemoteComputerState; children?: ReactNode }) {
  const t = useT();
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-hover p-4 text-center text-small text-muted">
      <Monitor size={28} strokeWidth={1.7} aria-hidden="true" />
      <span>{t(pictureKey(state))}</span>
      {children}
    </div>
  );
}

type Viewer = ReturnType<typeof useRemoteViewer>;

// Seconds until `at`, ticking once a second while there is a time to count to.
function useCountdown(at: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (at === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [at]);
  return at === null ? null : secondsUntil(at, now);
}

// The live view inside `className`'s box: the canvas fills it (letterboxed). Until it shows a
// picture (connecting, reconnecting, dropped), `picture` (the last one kept: lib/screen-cache.ts)
// stands in under it, with a quiet chip in a corner saying what is happening: "Connecting…",
// "Reconnecting…", or that it dropped with the countdown to the next automatic try and Try now. With
// no picture to show, the same words sit in a small card on black, with the hint and Reconnect. In
// control the canvas keeps its focus and every key while the stream reconnects, so typing meant for
// the desktop never lands on the page. Without a live view: `picture` or the placeholder.
export function RemoteScreen({
  computer,
  viewer,
  interactive,
  label,
  picture,
  glass = false,
  className,
  style,
}: {
  computer: Pick<RemoteComputer, "state" | "live_view" | "name">;
  viewer: Viewer;
  interactive: boolean;
  label: string;
  // A screenshot to show when the live view is not available or failed.
  picture?: string | null;
  // The floating note in frosted glass over the screen, on the Computers page. Inside the chat's
  // live computer sheet and panel the note stays solid, as they are.
  glass?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const t = useT();
  // Counting down to the next automatic try of a dropped view (a hook, so before any early return).
  const seconds = useCountdown(viewer.status === "failed" || viewer.status === "lost" ? viewer.retryAt : null);
  const still = picture ? (
    // A local object URL (the bytes sit behind the session), so next/image has nothing to optimise.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={picture} alt={label} className="absolute inset-0 h-full w-full object-contain" />
  ) : null;
  if (!computer.live_view) {
    // A picture keeps its hairline frame; the placeholder is a plain block (ScreenPlaceholder).
    return (
      <div className={cn("relative overflow-hidden rounded-field", still ? "border border-line bg-inset" : "bg-hover", className)} style={style}>
        {still ?? <ScreenPlaceholder state={computer.state} />}
      </div>
    );
  }
  const broken = viewer.status === "failed" || viewer.status === "lost";
  const live = viewer.status === "live";
  // The last picture shows until the live view has one of its own (a paused, hidden view keeps it too).
  const standIn = !live && still !== null;
  // A specific reason says what to do; otherwise (or for a stream that did not open, whose own words
  // name the gateway) one plain line says what to check.
  const reason = viewer.reason && viewer.reason !== "computers.error.streamFailed" ? viewer.reason : null;
  const headline = broken
    ? t(viewer.status === "lost" ? "liveComputer.dropped" : "liveComputer.unavailable")
    : viewer.reconnecting ? t("liveComputer.reconnecting") : t("computers.live.connecting");
  // Dropped: the next automatic try ("Trying again in 8 s"), or, once those are used up, why.
  const detail = broken ? (seconds !== null ? t("liveComputer.retryIn", { seconds }) : t(reason ?? "polishStates.live.hint")) : null;
  const again = broken ? (
    <Button size="sm" onClick={viewer.reconnect}>{seconds !== null ? t("liveComputer.tryNow") : t("computers.live.reconnect")}</Button>
  ) : null;
  return (
    <div className={cn("relative overflow-hidden rounded-field border border-line bg-black", className)} style={style}>
      {standIn && still}
      <RfbCanvas
        canvasRef={viewer.canvasRef}
        client={viewer.client}
        interactive={interactive}
        sending={live}
        label={label}
        className={cn("absolute inset-0 h-full w-full", standIn && "invisible")}
      />
      {!live && viewer.status !== "idle" && (standIn ? (
        // Over the last picture: a chip in the bottom corner, so the picture itself stays readable.
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex justify-start">
          <div role="status" className={cn("pointer-events-auto flex min-w-0 max-w-full animate-fade-in items-center gap-2 rounded-card py-1.5 pl-2.5 pr-1.5 text-xs text-ink", glass ? "glass-strong" : "bg-raised shadow-float")}>
            {broken ? <WifiOff size={14} strokeWidth={1.7} aria-hidden="true" className="shrink-0 text-muted" /> : <Spinner size={13} label="" className="shrink-0 text-muted" />}
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{headline}</span>
              {detail && <span className="truncate text-muted" title={t(reason ?? "polishStates.live.hint")}>{detail}</span>}
            </span>
            {again ?? <span className="w-1" aria-hidden="true" />}
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center p-3">
          <div role="status" className={cn("flex max-w-full flex-col items-center gap-2 rounded-card px-4 py-3 text-center text-small text-ink", glass ? "glass-strong" : "bg-raised shadow-float")}>
            {broken ? (
              <>
                <span className="inline-flex items-center gap-2 font-medium">
                  <WifiOff size={15} strokeWidth={1.7} aria-hidden="true" className="shrink-0 text-muted" />
                  {headline}
                </span>
                {seconds !== null && <span className="text-muted">{t("liveComputer.retryIn", { seconds })}</span>}
                <span className="text-muted">{t(reason ?? "polishStates.live.hint")}</span>
                {again}
              </>
            ) : (
              <span className="inline-flex items-center gap-2">
                <Spinner size={14} label="" />
                {headline}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
