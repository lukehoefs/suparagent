"use client";

import { Activity, Monitor } from "lucide-react";
import Link from "next/link";
import { useRef, type CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { elapsedSince, stepLine, workingCards, type RunningItem, type WorkingCard } from "@/lib/today";
import type { Agent, Computer } from "@/lib/api";
import { useT } from "@/lib/use-i18n";
import { useSession } from "@/components/AuthGate";
import { useScreenPicture } from "@/components/computers/useScreenPicture";
import { useAppShell } from "@/components/shell/AppShell";
import { agentThemeStyle } from "@/components/ui/AgentTheme";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { useShellComputers } from "@/lib/shell-data";
import { SECTION_IDS } from "./TodayHero";
import { SectionEmpty, SectionNote, TODAY_CARD, TodaySection } from "./TodaySection";
import type { TodayFormat } from "./useTodayFormat";

// "Working now" (design: preview.png): one live card per agent at work, its face with the turning
// ring, its name and "Working", how long it has been at it, what it is doing this moment (the
// latest tool call's summary, GET /today/running current_step) and, for owners and admins, a small
// picture of its computer's screen while that computer is on. The engines report no progress, so
// no card draws a progress bar. Each conversation it works in opens from the card.
export function RunningSection({
  items,
  loading,
  failed,
  agentName,
  now,
  format,
}: {
  items: RunningItem[];
  loading: boolean;
  failed: boolean;
  agentName: (id: number | null) => string | null;
  now: Date;
  format: TodayFormat;
}) {
  const t = useT();
  const { session } = useSession();
  const { agents, isAdmin } = useAppShell();
  // The computers' states (local Docker computers; a cloud computer's state is on its agent).
  const computers = useShellComputers(session, isAdmin);
  let body;
  if (loading) {
    body = (
      <div role="status" aria-busy="true" className={cn(TODAY_CARD, "flex gap-3 p-3.5 sm:p-4")}>
        <span className="sr-only">{t("today.loading")}</span>
        <Skeleton className="size-8 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
          <Skeleton className="h-3.5 w-2/5" />
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
        <Skeleton className="aspect-[16/10] w-24 shrink-0 rounded-field sm:w-28" />
      </div>
    );
  } else if (failed && items.length === 0) {
    body = <div className={TODAY_CARD}><SectionNote tone="danger">{t("today.running.loadFailed")}</SectionNote></div>;
  } else if (items.length === 0) {
    body = (
      <div className={TODAY_CARD}>
        <SectionEmpty icon={Activity} title={t("layoutPolish.today.runningTitle")} description={t("today.running.empty")} />
      </div>
    );
  } else {
    body = (
      <ul className="flex flex-col gap-3">
        {workingCards(items).map((card, index) => (
          <WorkingCardView
            key={card.key}
            card={card}
            index={index}
            name={agentName(card.agentId)}
            screen={isAdmin ? screenOf(agents, computers.data ?? null, card.agentId) : null}
            now={now}
            format={format}
          />
        ))}
      </ul>
    );
  }
  return <TodaySection id={SECTION_IDS.running} title={t("today.working.title")} cards>{body}</TodaySection>;
}

type Screen = { source: "remote" | "local"; id: number };

// "12 min" or "2 hr 5 min", with the units in the page's language (Intl's short unit names).
function durationText(tag: string, { hours, minutes }: { hours: number; minutes: number }): string {
  const unit = (value: number, name: "hour" | "minute") => {
    try {
      return new Intl.NumberFormat(tag, { style: "unit", unit: name, unitDisplay: "short" }).format(value);
    } catch {
      return `${value} ${name === "hour" ? "h" : "min"}`;
    }
  };
  if (hours === 0) return unit(minutes, "minute");
  return minutes === 0 ? unit(hours, "hour") : `${unit(hours, "hour")} ${unit(minutes, "minute")}`;
}

// The agent's computer while it is on: its cloud computer when it has one (online), else its own
// local computer (running). None for an agent without one, or with one that is off.
function screenOf(agents: Agent[] | null, computers: Computer[] | null, agentId: number | null): Screen | null {
  if (agentId === null) return null;
  const remote = agents?.find((agent) => agent.id === agentId)?.remote_computer;
  if (remote) return remote.state === "online" ? { source: "remote", id: remote.id } : null;
  const local = computers?.find((computer) => computer.agent_id === agentId);
  return local && local.state === "running" ? { source: "local", id: local.id } : null;
}

function WorkingCardView({ card, index, name, screen, now, format }: { card: WorkingCard; index: number; name: string | null; screen: Screen | null; now: Date; format: TodayFormat }) {
  const t = useT();
  const [lead, ...rest] = card.turns;
  const label = (item: RunningItem) => item.routineName ?? item.title ?? t("today.running.untitled");
  const elapsed = elapsedSince(card.since, now);
  const elapsedText = elapsed ? durationText(format.tag, elapsed) : t("today.working.justNow");
  const step = stepLine(lead.step);
  return (
    <li
      // The agent's identity as a faint wash at the top of its card (a tint, never a flood); the
      // status keeps its own colours.
      style={agentThemeStyle(card.agentId, { "--list-index": index } as CSSProperties)}
      className={cn(TODAY_CARD, "relative flex min-w-0 gap-3 bg-[linear-gradient(180deg,var(--agent-accent-soft),transparent_72%)] p-3.5 motion-safe:animate-list-in sm:p-4")}
    >
      <Avatar agentId={card.agentId} name={name} size="md" status="working" edge="raised" className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-body font-semibold text-ink">{name ?? label(lead)}</span>
          <StatusPill status="running">{t("today.running.working")}</StatusPill>
        </div>
        {/* The conversation, and how long the agent has been at it. The whole card opens the
            conversation (a stretched link), its title the link's name. */}
        <p className="flex min-w-0 items-baseline gap-1.5 text-small text-muted">
          <Link
            href={lead.href}
            className="min-w-0 truncate underline-offset-2 after:absolute after:inset-0 after:rounded-card after:content-[''] hover:text-ink hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
          >
            {label(lead)}
          </Link>
          <span aria-hidden="true">·</span>
          <time dateTime={card.since} title={t("today.running.since", { time: format.time(card.since) })} className="shrink-0 tabular-nums">
            <span className="sr-only">{elapsed ? t("today.working.elapsed", { time: elapsedText }) : elapsedText}</span>
            <span aria-hidden="true">{elapsedText}</span>
          </time>
        </p>
        {step && (
          <p className="line-clamp-2 break-words text-body text-ink">
            {"text" in step ? step.text : t("today.working.using", { name: step.name })}
          </p>
        )}
        {rest.length > 0 && (
          // Its other conversations, each its own link above the card's.
          <p className="relative z-10 text-small text-muted">
            {t("today.working.more", { count: rest.length })}:{" "}
            {rest.map((item, i) => (
              <span key={item.key}>
                {i > 0 && ", "}
                <Link href={item.href} className="text-ink underline underline-offset-2 hover:text-accent-text">{label(item)}</Link>
              </span>
            ))}
          </p>
        )}
      </div>
      {screen && <ScreenThumb screen={screen} name={name ?? label(lead)} format={format} now={now} />}
    </li>
  );
}

// The computer's screen at 16:10, read only while it is on screen and the tab shows, about every
// 15 s, and kept between visits (components/computers/useScreenPicture.ts): a skeleton until the
// first picture, the last one with when it was taken once the computer stops answering.
function ScreenThumb({ screen, name, format, now }: { screen: Screen; name: string; format: TodayFormat; now: Date }) {
  const t = useT();
  const frame = useRef<HTMLDivElement>(null);
  const picture = useScreenPicture({ source: screen.source, id: screen.id, active: true, target: frame, everyMs: 15_000 });
  const seen = picture.stale && picture.capturedAt ? format.when(new Date(picture.capturedAt).toISOString(), now) : null;
  return (
    <div ref={frame} className="relative aspect-[16/10] w-24 shrink-0 self-start overflow-hidden rounded-field border border-line bg-inset sm:w-32">
      {picture.url ? (
        // A local object URL (the bytes sit behind the session), so next/image has nothing to optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={picture.url} alt={t("today.working.screen", { name })} draggable={false} className="size-full object-cover object-top" />
      ) : picture.loading ? (
        <Skeleton className="size-full rounded-none" />
      ) : (
        <span className="flex size-full items-center justify-center text-faint">
          <Monitor size={18} strokeWidth={1.7} aria-hidden="true" />
        </span>
      )}
      {seen && (
        <span className="absolute inset-x-0 bottom-0 truncate bg-[color-mix(in_srgb,var(--bg-raised)_86%,transparent)] px-1.5 py-0.5 text-2xs text-muted">
          {t("today.working.lastSeen", { time: seen })}
        </span>
      )}
    </div>
  );
}
