"use client";

// The top of the Today page (design: preview.png, "Today"): the date as an overline, the greeting
// in the display face over a soft iris glow, one calm line about the day, and the strip of three
// counts (Running, Waiting on you, Done today). Each count opens its section further down.
import { Check, Clock, LoaderCircle, RefreshCw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { profileApi } from "@/lib/profile";
import { dayKey, firstName, greeting, todayMood, zonedParts, type DoneToday } from "@/lib/today";
import { useT } from "@/lib/use-i18n";
import { useSession } from "@/components/AuthGate";
import { useAppShell } from "@/components/shell/AppShell";
import { Button } from "@/components/ui/Button";
import { WAITING_WASH } from "@/components/ui/control-styles";
import { Skeleton } from "@/components/ui/Skeleton";
import type { TodayFormat } from "./useTodayFormat";

// Where each count leads (the ids of the sections below).
export const SECTION_IDS = { waiting: "needs-you", running: "working-now", done: "activity" } as const;

export function TodayHeader({
  now,
  format,
  running,
  waiting,
  refreshing,
  onRefresh,
  actions,
}: {
  now: Date;
  format: TodayFormat;
  // How many are working and how many things wait, for the line under the greeting; null while unknown.
  running: number | null;
  waiting: number | null;
  refreshing: boolean;
  onRefresh: (() => void) | null;
  actions?: ReactNode;
}) {
  const t = useT();
  const { session } = useSession();
  const { isAdmin } = useAppShell();
  const [profileName, setProfileName] = useState<string | null>(null);
  const own = session?.display_name?.trim() || null;
  // A signed-in member has a name on the session; the owner's is in their profile.
  useEffect(() => {
    if (own || !isAdmin) return;
    let alive = true;
    profileApi.getProfile().then((profile) => { if (alive) setProfileName(profile.name?.trim() || null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [own, isAdmin]);
  const hello = greeting(zonedParts(now, format.timeZone).hour, firstName(own ?? profileName));
  const mood = onRefresh ? todayMood(running, waiting) : null;
  return (
    <header className="relative">
      {/* The soft iris glow behind the greeting: the accent at a few percent, fading out. Decorative,
          behind the text, and it never reaches the counts below. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-24 -z-10 h-56 w-[min(40rem,100%)] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--accent)_13%,transparent),transparent)] opacity-90 dark:opacity-70 sm:-left-24"
      />
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="text-2xs font-semibold uppercase tracking-[0.07em] text-muted">
            <time dateTime={dayKey(now, format.timeZone) ?? undefined}>{format.longDate(now)}</time>
          </p>
          <h1 className="mt-1.5 text-h1 text-ink sm:text-d2">{t(hello.key, hello.params)}</h1>
          {onRefresh && (
            // Kept one line tall while the counts load, so nothing below moves when it arrives.
            <p className="mt-1 min-h-6 text-body text-muted sm:text-lead">
              {mood ? t(`today.mood.${mood}`) : <Skeleton className="mt-1.5 h-3.5 w-56 max-w-full" />}
            </p>
          )}
        </div>
        {(onRefresh || actions) && (
          <div className="flex flex-wrap items-center gap-2">
            {/* Quiet chrome: every part is read again on its own every 15 to 60 seconds. This one also
                re-reads connected apps now, with its word beside the icon. */}
            {onRefresh && (
              <Button
                variant="ghost"
                aria-busy={refreshing || undefined}
                onClick={() => { if (!refreshing) onRefresh(); }}
                icon={<RefreshCw size={16} strokeWidth={1.7} aria-hidden="true" className={cn(refreshing && "motion-safe:animate-spin")} />}
                className="text-muted hover:text-ink"
              >
                {refreshing ? t("common.refreshing") : t("common.refresh")}
              </Button>
            )}
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}

// One count of the strip: the number when known (a skeleton while it loads, a dash when it could
// not be read), the status word with its own mark, and a short line of who or what.
export type StripCount = { value: number | null; failed: boolean; line: string | null };

const TILES = {
  running: { word: "today.hero.running", mark: "text-running", Icon: LoaderCircle },
  waiting: { word: "today.hero.waiting", mark: "text-warning", Icon: Clock },
  done: { word: "today.hero.done", mark: "text-success", Icon: Check },
} as const;

export function TodayStrip({ running, waiting, done }: { running: StripCount; waiting: StripCount; done: StripCount }) {
  const t = useT();
  return (
    // The strip card: the panel radius, step 1's shadow and the brand gradient as its 2 px top edge
    // (one of the gradient's four places, design FINAL.md).
    <nav aria-label={t("today.hero.label")} className="relative overflow-hidden rounded-panel border border-line bg-raised shadow-1">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-accent-gradient" />
      <ul className="grid grid-cols-3 divide-x divide-line">
        <Tile kind="running" count={running} />
        <Tile kind="waiting" count={waiting} />
        <Tile kind="done" count={done} />
      </ul>
    </nav>
  );
}

function Tile({ kind, count }: { kind: keyof typeof TILES; count: StripCount }) {
  const t = useT();
  const { word, mark, Icon } = TILES[kind];
  // While something waits on the person, its tile wears the amber wash of an approval card and its
  // word turns amber; at zero it is as quiet as the others.
  const urgent = kind === "waiting" && (count.value ?? 0) > 0;
  const spin = kind === "running" && (count.value ?? 0) > 0;
  let number: ReactNode;
  if (count.value !== null) {
    // Keyed by the value, so a new number rises in (160 ms, nothing under reduced motion).
    number = <span key={count.value} className="inline-block motion-safe:animate-list-in">{count.value}</span>;
  } else if (count.failed) {
    number = (
      <>
        <span aria-hidden="true">–</span>
        <span className="sr-only">{t("today.hero.unknown")}</span>
      </>
    );
  } else {
    number = <Skeleton className="mt-1.5 h-6 w-8 sm:h-8 sm:w-10" />;
  }
  return (
    <li className="min-w-0">
      <a
        href={`#${SECTION_IDS[kind]}`}
        className={cn(
          "press flex h-full min-w-0 flex-col px-3 pb-3 pt-3.5 hover:bg-hover focus-visible:outline-offset-[-2px] sm:px-5 sm:pb-4 sm:pt-[18px]",
          urgent && cn(WAITING_WASH, "hover:bg-hover"),
        )}
      >
        {/* Two lines tall on a phone, where "Waiting on you" wraps, so the three numbers stay level. */}
        <span className={cn("flex min-w-0 items-start gap-1.5 text-label font-medium max-sm:min-h-9", urgent ? "text-warning" : "text-muted")}>
          <Icon size={13} strokeWidth={2.2} aria-hidden="true" className={cn("mt-[2.5px] shrink-0", mark, spin && "motion-safe:animate-spin")} />
          <span className="min-w-0">{t(word)}</span>
        </span>
        <span className="mt-1 block font-display text-h1 leading-9 font-semibold tracking-[-0.028em] text-ink sm:mt-1.5 sm:text-d2">{number}</span>
        <span className="mt-0.5 block min-w-0 truncate text-small text-muted">{count.line ?? " "}</span>
      </a>
    </li>
  );
}

/** "Atlas, Mercer and 2 more" in the page's language (`tag`: TodayFormat.tag); null for nobody. */
export function namesText(tag: string, t: ReturnType<typeof useT>, names: { shown: string[]; more: number }): string | null {
  if (names.shown.length === 0) return null;
  const items = names.more > 0 ? [...names.shown, t("today.hero.more", { count: names.more })] : names.shown;
  try {
    return new Intl.ListFormat(tag, { style: "long", type: "conjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}

/** The line under Done today: what the server counted, or what the page read itself. */
export function doneLine(done: DoneToday | null, t: ReturnType<typeof useT>): string | null {
  if (!done) return null;
  if (done.total === 0) return t("today.hero.doneNone");
  const parts: string[] = [];
  if (done.answers !== null && done.answers > 0) parts.push(t("today.hero.answers", { count: done.answers }));
  if (done.routineRuns !== null && done.routineRuns > 0) parts.push(t("today.hero.routineRuns", { count: done.routineRuns }));
  if (done.tasks > 0) parts.push(t("today.hero.tasks", { count: done.tasks }));
  return parts.join(" · ");
}
