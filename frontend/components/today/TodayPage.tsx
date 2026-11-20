"use client";

// The Today page, the home (design: Today.html; phone: MobileToday.html), inside the app shell:
// what waits for you, what is running, today's routine results and due tasks, this month and
// today's events, and the latest activity. Every row links to where it lives. Owner and admin
// only, like the Today brief it reads.
import { Sun } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type AppNotification, type Routine } from "@/lib/api";
import { planner, type WorkItem } from "@/lib/planner-api";
import { reportPresence } from "@/lib/presence";
import { todayApi, type TodayRuns } from "@/lib/today-api";
import {
  calendarRows, dayKey, doneToday, namesLine, routineResults, runningItems, runsCoverToday, startOfDay, waitingItems,
  type RunningTurn, type TodayBrief, type TodaySummary,
} from "@/lib/today";
import { useT } from "@/lib/use-i18n";
import { useAppShell } from "@/components/shell/AppShell";
import { shareRunningTurns } from "@/components/shell/useRunningTurns";
import { shareTodayBrief } from "@/components/shell/useWaiting";
import { EmptyState } from "@/components/ui/EmptyState";
import { LinkButton } from "@/components/ui/LinkButton";
import { Card } from "@/components/ui/Surface";
import { ActivityCard } from "./ActivityCard";
import { CalendarCard } from "./CalendarCard";
import { DueTasksSection, type TaskBoard } from "./DueTasksSection";
import { RoutineResultsSection } from "./RoutineResultsSection";
import { RunningSection } from "./RunningSection";
import { doneLine, namesText, TodayHeader, TodayStrip } from "./TodayHero";
import { usePolled } from "./usePolled";
import { useTodayFormat } from "./useTodayFormat";
import { WaitingSection } from "./WaitingSection";

// How often each part is read again while the tab shows. What runs changes fastest.
const RUNNING_EVERY_MS = 15_000;
const EVERY_MS = 60_000;
// The activity timeline reads the latest entries of the feed (the whole feed is the workspace
// menu's Notifications); repeats fold into one row, and "Show more" reveals the rest of what was read.
const ACTIVITY_READ = 40;

export function TodayPage() {
  const t = useT();
  const { isAdmin } = useAppShell();
  return (
    // isolate: the greeting's glow sits behind the page's content, never behind the shell.
    <div className="relative isolate flex flex-col gap-5 px-4 pb-10 pt-5 sm:gap-6 sm:px-8 sm:pt-7">
      {isAdmin ? <Today /> : (
        <>
          <NonAdminHeader />
          <Card>
            <EmptyState
              icon={<Sun size={24} strokeWidth={1.7} />}
              title={t("today.adminOnly.title")}
              description={t("today.adminOnly.body")}
              action={<LinkButton href="/chat/">{t("today.openChats")}</LinkButton>}
            />
          </Card>
        </>
      )}
    </div>
  );
}

// The wall clock, read again every minute (the greeting, "today" and what is overdue follow it).
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function NonAdminHeader() {
  const format = useTodayFormat();
  const now = useNow();
  return <TodayHeader now={now} format={format} running={null} waiting={null} refreshing={false} onRefresh={null} />;
}

function Today() {
  const t = useT();
  const format = useTodayFormat();
  const now = useNow();
  const { agents } = useAppShell();
  const [tick, setTick] = useState(0);
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set());
  const hideAnswered = useCallback((keys: readonly string[]) => setAnswered((current) => new Set([...current, ...keys])), []);
  const [refreshing, setRefreshing] = useState(false);
  // The next brief read re-reads connected apps (the Refresh button).
  const freshApps = useRef(false);

  // The person is here: the server keeps their time zone and writes the day's card in the lead's
  // chat, as opening the chat does. Where the card is does not matter here; this page shows it.
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState === "hidden") return;
      reportPresence().catch(() => undefined);
    };
    ping();
    document.addEventListener("visibilitychange", ping);
    return () => document.removeEventListener("visibilitychange", ping);
  }, []);

  // Each read is kept in the client cache (usePolled), so coming back to Today paints the last
  // answers at once. What runs and what waits never shows from an answer that failed to refresh.
  const live = { keepOnError: false };
  const running = usePolled<RunningTurn[]>("/today/running", todayApi.running, RUNNING_EVERY_MS, true, tick, live);
  const brief = usePolled<TodayBrief>("/today/brief", () => {
    const refresh = freshApps.current;
    freshApps.current = false;
    const read = todayApi.brief(refresh);
    return refresh ? read.finally(() => setRefreshing(false)) : read;
  }, EVERY_MS, true, tick, live);
  const routines = usePolled<Routine[]>("/routines", api.listRoutines, EVERY_MS, true, tick);
  // A short page of runs, and the long one only when the short one may not reach back to today.
  const today = dayKey(now, format.timeZone) ?? "";
  const runs = usePolled<TodayRuns>(`/routines/runs?day=${today}&tz=${format.timeZone}`, () => todayApi.todayRuns(today, format.timeZone), EVERY_MS, true, tick);
  const board = usePolled<TaskBoard>("/planner/board+items", async () => {
    const found = await planner.board();
    return { board: found, items: await planner.items(found.id) };
  }, EVERY_MS, true, tick);
  const activity = usePolled<AppNotification[]>(`/notifications?limit=${ACTIVITY_READ}`, () => api.listNotifications(ACTIVITY_READ), EVERY_MS, true, tick);
  // What was finished since the start of the person's day. An older server has no such route: the
  // strip then counts what this page read itself (lib/today.ts doneToday).
  const since = startOfDay(now, format.timeZone).toISOString();
  const summary = usePolled<TodaySummary>(`/today/summary?since=${since}`, () => todayApi.summary(since), EVERY_MS, true, tick);
  // The shell counts what waits from the same two reads (components/shell/useWaiting.ts): hand it
  // this page's, so the sidebar's band, the phone pill and the palette match the badge between polls.
  useEffect(() => { if (running.data) shareRunningTurns(running.data); }, [running.data]);
  useEffect(() => { if (brief.data) shareTodayBrief(brief.data.items); }, [brief.data]);

  // Refresh: everything at once, the brief with fresh app data; the button spins until the brief is in.
  const refresh = useCallback(() => {
    freshApps.current = true;
    setRefreshing(true);
    setTick((n) => n + 1);
  }, []);
  const names = useMemo(() => new Map((agents ?? []).map((agent) => [agent.id, agent.name])), [agents]);
  const agentName = useCallback((id: number | null) => (id === null ? null : names.get(id) ?? null), [names]);

  // Answered here and hidden until the next read drops them: the section and the strip both leave
  // them out at once.
  const waiting = waitingItems(running.data, brief.data?.items ?? null).filter((item) => !answered.has(item.key));
  // The calls that wait come from what is running; without that, from the brief.
  const waitingLoading = (running.data === null && !running.failed) || (brief.data === null && !brief.failed);
  const runList = runs.data?.runs ?? null;
  const results = routineResults(runList, routines.data, today, format.timeZone);
  const runsPartial = runs.data && !runsCoverToday(runs.data.runs, runs.data.limit, today, format.timeZone) ? runs.data.limit : null;
  const events = calendarRows(brief.data?.items ?? null);
  const runningList = runningItems(running.data, runList, routines.data, board.data?.items ?? null);
  const doneColumn = board.data?.board.columns.find((column) => column.key === "done")?.id ?? null;
  // The server's count when it has one; else the page's own runs and tasks (null until either is in).
  const done = doneToday(summary.data, summary.data ? null : runList, summary.data ? null : (board.data?.items ?? null), doneColumn, today, format.timeZone);
  const doneSettled = summary.data !== null || (summary.failed && (runs.data !== null || runs.failed) && (board.data !== null || board.failed));
  const runningKnown = running.data !== null;
  const waitingKnown = !waitingLoading && !(running.failed && running.data === null && brief.failed && brief.data === null);
  const whoLine = (ids: (number | null)[]) => namesText(format.tag, t, namesLine(ids.map(agentName)));

  const setBoard = board.set;
  const onTaskSaved = useCallback((saved: WorkItem) => {
    setBoard((current) => current && { ...current, items: current.items.map((item) => (item.id === saved.id ? saved : item)) });
  }, [setBoard]);

  return (
    <>
      <TodayHeader
        now={now}
        format={format}
        running={runningKnown ? runningList.length : null}
        waiting={waitingKnown ? waiting.length : null}
        refreshing={refreshing}
        onRefresh={refresh}
      />
      <TodayStrip
        running={{
          value: runningKnown ? runningList.length : null,
          failed: running.failed && !runningKnown,
          line: runningKnown ? (runningList.length > 0 ? whoLine(runningList.map((item) => item.agentId)) : t("today.hero.runningNone")) : null,
        }}
        waiting={{
          value: waitingKnown ? waiting.length : null,
          failed: !waitingLoading && !waitingKnown,
          line: waitingKnown ? (waiting.length > 0 ? whoLine(waiting.map((item) => item.agentId)) : t("today.hero.waitingNone")) : null,
        }}
        done={{
          value: doneSettled ? (done?.total ?? null) : null,
          failed: doneSettled && done === null,
          line: doneSettled ? doneLine(done, t) : null,
        }}
      />
      <div className="flex flex-wrap items-start gap-4 sm:gap-6">
        {/* The four cards two by two once their column has room for two of about 330 px, else one
            above another: never three and one. The cards of a row stretch to one height, so the
            next row starts under the taller. */}
        <div className="@container min-w-0 flex-[999_1_520px]">
          <div className="grid gap-x-5 gap-y-7 @2xl:grid-cols-2">
            <WaitingSection
              items={waiting}
              loading={waitingLoading}
              // Each read separately: engines, questions and routines come from the brief alone,
              // so nothing is said to be clear unless both were read.
              runningFailed={running.failed && running.data === null}
              briefFailed={brief.failed && brief.data === null}
              more={brief.data?.more ?? 0}
              agentName={agentName}
              hidden={answered}
              onHide={hideAnswered}
              onAnswered={() => { running.reload(); brief.reload(); }}
              now={now}
              format={format}
            />
            <RunningSection
              items={runningList}
              loading={running.data === null && !running.failed}
              failed={running.failed}
              agentName={agentName}
              now={now}
              format={format}
            />
            <RoutineResultsSection
              results={results}
              loading={(runs.data === null && !runs.failed) || (routines.data === null && !routines.failed)}
              failed={runs.failed || routines.failed}
              partialLimit={runsPartial}
              agentName={agentName}
              format={format}
            />
            <DueTasksSection
              data={board.data}
              loading={board.data === null && !board.failed}
              failed={board.failed}
              now={now}
              format={format}
              onSaved={onTaskSaved}
              reload={board.reload}
            />
          </div>
        </div>
        <aside className="flex min-w-0 flex-[1_1_260px] flex-col gap-4 lg:max-w-[320px]">
          <CalendarCard now={now} format={format} events={events} source={brief.data?.sources?.calendar} />
          <ActivityCard
            items={activity.data}
            loading={activity.data === null && !activity.failed}
            failed={activity.failed}
            now={now}
            format={format}
            onRead={activity.reload}
          />
        </aside>
      </div>
    </>
  );
}
