"use client";

import { AlertTriangle, Bell, CalendarClock, Check, CircleAlert, Clock, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, useState, type CSSProperties } from "react";
import { api, type AppNotification } from "@/lib/api";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";
import { activityDays, activityHref, activityKind, activityRowCount, type ActivityGroup, type ActivityKind } from "@/lib/today";
import { useT } from "@/lib/use-i18n";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Illustration } from "@/components/ui/illustrations";
import { Skeleton } from "@/components/ui/Skeleton";
import { SECTION_IDS } from "./TodayHero";
import { TODAY_CARD } from "./TodaySection";
import type { TodayFormat } from "./useTodayFormat";

// How many rows show at first, and how many more each "Show more" adds.
const FIRST = 5;
const MORE = 10;

// Each kind's mark on the timeline's rail. Colour follows the status language (green finished, red
// failed, amber needs you) and is never the only cue: the entry's title says what happened.
const KINDS: Record<ActivityKind, { Icon: LucideIcon; tone: string }> = {
  done: { Icon: Check, tone: "text-success" },
  failed: { Icon: CircleAlert, tone: "text-danger" },
  due: { Icon: CalendarClock, tone: "text-muted" },
  needs: { Icon: Clock, tone: "text-warning" },
  alert: { Icon: AlertTriangle, tone: "text-danger" },
  other: { Icon: Bell, tone: "text-muted" },
};

// The activity timeline (the same feed as the workspace menu's Notifications): grouped by day, one
// mark per kind on a thin rail, newest first, how long ago each happened (the exact time on hover),
// and repeats (a routine failing every hour) folded into one row with how many there were. Opening
// a row marks all of its entries read there too.
export function ActivityCard({
  items,
  loading,
  failed,
  now,
  format,
  onRead,
}: {
  items: AppNotification[] | null;
  loading: boolean;
  failed: boolean;
  now: Date;
  format: TodayFormat;
  onRead: () => void;
}) {
  const t = useT();
  const titleId = useId();
  const [shown, setShown] = useState(FIRST);
  const open = (group: ActivityGroup<AppNotification>) => {
    const unread = items?.filter((item) => group.ids.includes(item.id) && !item.read_at) ?? [];
    if (unread.length === 0) return;
    void Promise.all(unread.map((item) => api.readNotification(item.id))).then(onRead, () => undefined);
  };
  const ago = (iso: string) => {
    const rel = relativeTime(iso, now.getTime());
    if (!rel) return "";
    return "key" in rel ? t(rel.key, "n" in rel ? { n: rel.n } : undefined) : rel.date;
  };
  const dayLabel = (when: "today" | "yesterday" | "earlier", day: string) =>
    when === "today" ? t("today.activity.today") : when === "yesterday" ? t("today.activity.yesterday") : format.shortDay(day);

  let body;
  if (loading) {
    // The timeline's shape: a day heading, then marks on the rail with two lines each.
    body = (
      <div role="status" aria-busy="true" className="flex flex-col gap-3">
        <span className="sr-only">{t("today.loading")}</span>
        <Skeleton className="h-3 w-14" />
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex gap-3">
            <Skeleton className="size-6 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1">
              <Skeleton className="h-3.5 w-11/12" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
        ))}
      </div>
    );
  } else if (failed && !items) {
    body = <p role="alert" className="text-label text-danger">{t("today.activity.loadFailed")}</p>;
  } else if (!items || items.length === 0) {
    body = (
      <EmptyState
        headingLevel={3}
        illustration={<Illustration name="activity" size={88} />}
        title={t("today.activity.emptyTitle")}
        description={t("today.activity.emptyBody")}
        className="px-2 py-6"
      />
    );
  } else {
    const days = activityDays(items, shown, now, format.timeZone);
    const total = activityRowCount(items);
    let index = 0;
    body = (
      <div className="flex flex-col gap-4">
        {days.map((day) => (
          <section key={day.day} aria-label={dayLabel(day.when, day.day)} className="flex flex-col gap-2">
            <h3 aria-hidden="true" className="text-2xs font-semibold uppercase tracking-[0.06em] text-muted">{dayLabel(day.when, day.day)}</h3>
            {/* The rail: a hairline through the middle of the marks, from the first to the last. */}
            <ol className="relative flex flex-col before:absolute before:bottom-3 before:left-3 before:top-3 before:w-px before:-translate-x-1/2 before:bg-line-strong">
              {day.groups.map((group) => {
                const { item, count } = group;
                const href = activityHref(item);
                const { Icon, tone } = KINDS[activityKind(item.kind)];
                const unread = group.ids.some((id) => !items.find((entry) => entry.id === id)?.read_at);
                const text = <span className="line-clamp-2 break-words">{item.title}</span>;
                return (
                  <li
                    key={item.id}
                    style={{ "--list-index": index++ } as CSSProperties}
                    className="relative flex gap-3 py-1.5 motion-safe:animate-list-in"
                  >
                    <span aria-hidden="true" className={cn("relative z-10 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-raised ring-1 ring-line-strong", tone)}>
                      <Icon size={13} strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      {href ? (
                        // On a phone the whole row is the link's 44 px target.
                        <Link
                          href={href}
                          onClick={() => open(group)}
                          className={cn("block text-label text-ink underline-offset-2 hover:underline max-sm:after:absolute max-sm:after:inset-0 max-sm:after:content-['']", unread && "font-medium")}
                        >
                          {text}
                        </Link>
                      ) : (
                        <span className={cn("block text-label text-ink", unread && "font-medium")}>{text}</span>
                      )}
                      <span className="mt-0.5 flex items-center gap-1.5 text-small text-muted">
                        <time dateTime={item.created_at} title={format.when(item.created_at, now)} className="tabular-nums">{ago(item.created_at)}</time>
                        {count > 1 && (
                          <span className="rounded-pill bg-inset px-1.5 font-medium tabular-nums text-ink">
                            <span aria-hidden="true">×{count}</span>
                            <span className="sr-only">{t("layoutPolish.today.repeated", { count })}</span>
                          </span>
                        )}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
        {total > shown && (
          <Button variant="ghost" size="sm" onClick={() => setShown((count) => count + MORE)} className="-ml-2 self-start text-muted hover:text-ink">
            {t("today.activity.showMore")}
          </Button>
        )}
      </div>
    );
  }
  return (
    <section id={SECTION_IDS.done} aria-labelledby={titleId} className={cn(TODAY_CARD, "flex scroll-mt-20 flex-col gap-3 p-4")}>
      <h2 id={titleId} className="text-h3 text-ink">{t("today.activity.title")}</h2>
      {body}
    </section>
  );
}
