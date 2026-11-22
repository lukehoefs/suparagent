"use client";

// A computer's screen on its Computers card, in a 16:10 frame that never changes size between its
// three states, so nothing on the card moves when the picture arrives:
// - loading: the computer is on and no picture is known yet (a skeleton in the frame);
// - a picture: the last one read (lib/screen-cache.ts keeps it for this page session). When it is
//   not current (the latest read failed, or the computer is no longer on) it is dimmed a little and
//   says when it was taken: "Last seen 5 min ago";
// - no picture at all: a quiet frame with an icon that says why (offline, no key, stopped, or not
//   read yet). Never a made-up desktop.
// The live view and the chat's panels keep their own screens (RemoteScreen).
import { Clock, KeyRound, Monitor, MonitorOff, PowerOff, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";
import { pictureKey, type RemoteComputerState } from "@/lib/remote-computers";
import { useT } from "@/lib/use-i18n";
import { Skeleton } from "@/components/ui/Skeleton";
import type { ScreenPicture } from "./useScreenPicture";

// The frame every state shares (and the page's skeleton card): 16:10, inset 6 px in a 14 px card,
// so its 8 px corners sit concentric with the card's.
export const SCREEN_FRAME = "relative aspect-[16/10] w-full overflow-hidden rounded-lg";

const EMPTY_ICON: Partial<Record<RemoteComputerState, LucideIcon>> = {
  offline: MonitorOff,
  needs_key: KeyRound,
  disabled: PowerOff,
};

export function ComputerScreen({
  state,
  screen,
  label,
}: {
  state: RemoteComputerState;
  screen: ScreenPicture;
  // What the picture shows, for its alt text ("Screen of Atlas computer").
  label: string;
}) {
  if (screen.url) {
    return (
      <div className={cn(SCREEN_FRAME, "bg-inset shadow-[inset_0_0_0_1px_var(--line)]")}>
        {/* A local object URL (the bytes sit behind the session), so next/image has nothing to optimise. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={screen.url}
          alt={label}
          className={cn(
            "h-full w-full object-cover object-top transition-[filter] duration-(--dur-base) ease-(--ease-ui) motion-safe:animate-fade-in",
            screen.stale && "brightness-90 grayscale-[40%]",
          )}
        />
        {/* The hairline sits over the picture, so a white desktop keeps its edge on a white card. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-lg shadow-[inset_0_0_0_1px_var(--line)]" />
        {screen.stale && screen.capturedAt !== null ? <LastSeen at={screen.capturedAt} /> : null}
      </div>
    );
  }
  if (screen.loading) {
    return (
      <div className={SCREEN_FRAME} aria-busy="true">
        <Skeleton className="absolute inset-0 rounded-lg" />
      </div>
    );
  }
  return <ScreenEmpty state={state} />;
}

// No picture: the frame on the inset ground with one icon in a small raised disc and the reason
// underneath, so it reads as a screen that is dark, not as an error.
export function ScreenEmpty({ state }: { state: RemoteComputerState }) {
  const t = useT();
  const Icon = EMPTY_ICON[state] ?? Monitor;
  return (
    <div className={cn(SCREEN_FRAME, "flex flex-col items-center justify-center gap-2.5 bg-inset p-4 text-center shadow-[inset_0_0_0_1px_var(--line)]")}>
      <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full border border-line bg-raised text-muted shadow-1">
        <Icon size={18} strokeWidth={1.7} />
      </span>
      <span className="max-w-[26ch] text-xs text-muted">{t(pictureKey(state))}</span>
    </div>
  );
}

// "Last seen 5 min ago" over a picture that is not current; the exact time is in its title.
function LastSeen({ at }: { at: number }) {
  const t = useT();
  const now = useClock(30_000);
  const iso = new Date(at).toISOString();
  const rel = relativeTime(iso, now);
  const when = rel === null ? "" : "date" in rel ? rel.date : t(rel.key, "n" in rel ? { n: rel.n } : undefined);
  return (
    <span className="glass-strong absolute bottom-2 left-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-pill px-2 py-0.5 text-2xs font-medium text-ink">
      <Clock size={12} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-muted" />
      <time dateTime={iso} title={new Date(at).toLocaleString()} className="truncate tabular-nums">
        {t("computers.lastSeen", { time: when })}
      </time>
    </span>
  );
}

// The wall clock, read again every `everyMs`, so a relative time keeps up while it shows.
function useClock(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return now;
}
