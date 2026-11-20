"use client";

import { AppWindow, FileText, LayoutGrid, MessageSquare, Monitor, PanelLeftClose, PanelLeftOpen, Plus, Repeat, Search, SquareCheck, Sun, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import type { Agent, Thread } from "@/lib/api";
import { listTiles, type GridTile } from "@/lib/agent-groups";
import type { TeamState } from "@/lib/collaboration";
import { cn } from "@/lib/cn";
import { currentSheetPage, fullRowEntries, sheetPages, shellPages, TODAY_HREF, type SheetPageKey } from "@/lib/shell-nav";
import { useShellThreads } from "@/lib/shell-data";
import { arrangeNav, customPageHref, type UiNavKey } from "@/lib/ui-config";
import { useUiConfig } from "@/lib/use-ui-config";
import { can } from "@/lib/permissions";
import { useT } from "@/lib/use-i18n";
import {
  agentActivities,
  agentComputerBadge,
  agentRows,
  errorAgentIds,
  hasMoreBelow,
  recentVisible,
  sidebarAgents,
  waitingByThread,
  workingThreadIds,
} from "@/lib/sidebar";
import type { NeedsYouRow } from "@/lib/needs-you";
import { useSession } from "@/components/AuthGate";
import { ConversationSearch } from "@/components/chat/ConversationSearch";
import { type AvatarStatus } from "@/components/ui/Avatar";
import { IconButton } from "@/components/ui/IconButton";
import { Mark } from "@/components/ui/Logo";
import { SELECTED } from "@/components/ui/control-styles";
import { SlidersIcon } from "@/components/ui/SlidersIcon";
import { SkeletonList } from "@/components/ui/Skeleton";
import { Wordmark } from "@/components/ui/Wordmark";
import { SectionHeading } from "./AgentRow";
import { openCommandPalette } from "./CommandPalette";
import { PinnedAgents, useAgentGroups } from "./PinnedAgents";
import { useRailToggle } from "./SidebarFrame";
import { ThreadRow, type RowActions } from "./ThreadRow";
import { useSignedInPerson } from "./usePerson";
import { useUnread } from "./useUnread";
import { refreshWaiting, useWaiting } from "./useWaiting";
import { WorkspaceMenu } from "./WorkspaceMenu";
import { useVersionUpdate } from "@/lib/use-version-update";

export type SidebarLive = {
  // The open conversation and its agent are the only ones whose live state this page knows.
  threadId: number | null;
  agentId: number | null;
  working: boolean;
  waiting: boolean;
};

// How many conversations Recent lists before "Show all"; anything needing attention is always listed.
const RECENT_LIMIT = 8;
// How many agents (or groups) the list shows before "Show all agents"; one that needs attention
// (working, waiting on you, in error, unread, or the one open) is always listed. The phone sheet
// shows fewer, so its "Go to" tiles stay within reach.
const AGENT_LIMIT = 12;
const SHEET_AGENT_LIMIT = 6;

// The page you are on (design type-and-scales section 5): a raised white pill with step 1's shadow on
// the light canvas, its icon in accent-text. In dark the raised card colour is too close to the
// canvas (1.13:1), so the row takes the hover fill there, as before; the icon stays accent-text.
const NAV_CURRENT = "bg-raised text-ink shadow-1 hover:bg-raised [&_svg]:text-accent-text dark:bg-hover dark:shadow-none dark:hover:bg-hover";

const NAV_ITEM =
  "flex h-control-md min-w-0 cursor-pointer items-center gap-2.5 rounded-field px-2.5 text-label font-medium text-muted transition-colors duration-(--dur-fast) hover:bg-hover/60 hover:text-ink touch:h-touch";

// The phone menu's "Go to" tiles (design: MobileMenu.html): filled, 44 px, two across.
const SHEET_TILE =
  "flex h-touch w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-field bg-inset px-3 text-body font-medium text-ink transition-colors duration-(--dur-fast) hover:bg-hover";

// A notice beside a nav label ("Update"): accent-bg with its word, and the sentence for screen readers.
const NOTICE = "ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-bg px-1.5 text-[11px] font-semibold leading-[18px] text-accent-text";

// `notice`: a short word shown beside the label (a dot in the rail) and the sentence it stands for.
// `page:<id>` is a custom page an agent made (lib/ui-config.ts).
type NavEntry = { key: SheetPageKey | `page:${string}`; label: string; icon: ReactNode; href?: string; onClick?: () => void; notice?: { word: string; label: string } };

// The design's icons, drawn at its 1.7 stroke. Settings is the design's own two-slider glyph.
const NAV_ICONS: Record<Exclude<SheetPageKey, "settings">, LucideIcon> = {
  today: Sun,
  chat: MessageSquare,
  agents: Users,
  tasks: SquareCheck,
  results: FileText,
  routines: Repeat,
  apps: LayoutGrid,
  computers: Monitor,
};

function navIcon(key: SheetPageKey, size: number): ReactNode {
  if (key === "settings") return <SlidersIcon size={size} />;
  const Icon = NAV_ICONS[key];
  return <Icon size={size} strokeWidth={1.7} aria-hidden="true" />;
}

// True while the scrolling list that holds `node` (its parent) has more below its visible end.
function useMoreBelow(node: HTMLElement | null): boolean {
  const [more, setMore] = useState(false);
  useEffect(() => {
    const box = node?.parentElement;
    if (!node || !box) return;
    const update = () => setMore(hasMoreBelow(box));
    // A ResizeObserver reports once as soon as it observes, so the first state needs no call here.
    const observer = new ResizeObserver(update);
    observer.observe(box);
    observer.observe(node);
    box.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", update);
    };
  }, [node]);
  return node !== null && more;
}

// The app's left column (design: the FINAL preview). From the top: the lockup with New chat and the
// collapse key; the pages, compact and two across (agents' own pages in a group under them); the
// conversation search; what waits for you; the agents as a chat list (each with its status ring,
// one line of what it is doing, when it last moved and its unread count; pinned groups open in
// place); Recent, the chats with no agent (or the archived ones); and who is signed in with their
// menu. `rail` is the 72 px collapsed form: the mark, faces and icons only, every control keeping
// its accessible name. `sheet` is the phone menu (inside <MobileMenu>): what waits, the agents as
// 44 px rows, the "Go to" tiles, the conversation search and Recent (each row with its menu and
// the archive toggle), and who is signed in. Workflows, Clients, and Team & rooms are in the footer
// menu and the command palette.
export function Sidebar({
  agents,
  threads,
  selectedThreadId,
  selectedAgentId,
  live,
  showArchived,
  onToggleArchived,
  actions,
  error,
  onNewChat,
  onManageAgents,
  onDeleteAgent,
  onEditAgent,
  onChangeLead,
  leadAgentId = null,
  onNewAgent,
  onOpenWorkflows,
  admin = true,
  onNavigate,
  navigate,
  workspaces,
  attention = null,
  computers = null,
  person = null,
  team = null,
  rail = false,
  sheet = false,
  current = null,
  agentsHref,
}: {
  agents: Agent[] | null;
  threads: Thread[] | null;
  selectedThreadId: number | null;
  selectedAgentId: number | null;
  live: SidebarLive;
  showArchived: boolean;
  onToggleArchived: () => void;
  actions: RowActions;
  error: string | null;
  onNewChat: (agentId?: number) => void;
  onManageAgents?: () => void;
  onDeleteAgent?: (agent: Agent) => void;
  onEditAgent?: (agent: Agent) => void;
  onChangeLead?: (agent: Agent, remove: boolean) => Promise<void>;
  leadAgentId?: number | null;
  onNewAgent?: () => void;
  // Offered in the footer menu (it is not in the design's navigation).
  onOpenWorkflows?: () => void;
  // Owner or admin: Today, Tasks, Results, Routines, Apps and Computers (lib/shell-nav.ts), and in
  // the footer menu Clients and notifications.
  admin?: boolean;
  onNavigate?: () => void;
  // How the sidebar changes page itself (Message all, the footer menu); a host with a leave
  // guard passes its own. Default: the router.
  navigate?: (href: string) => void;
  // The hosted company switcher (components/shell/WorkspaceSwitcher.tsx); absent on the desktop and self-hosted.
  workspaces?: ReactNode;
  // The host's needs-you rows; null while unknown. The "Waiting for you" band and the waiting lines
  // come from Today's list (components/shell/useWaiting.ts); these count by the same rule only
  // while the Today brief cannot be read.
  attention?: NeedsYouRow[] | null;
  // Each agent's own (Docker) computer state by agent id; null while unknown. An agent's cloud
  // computer comes with the agent (remote_computer) and wins.
  computers?: Map<number, string> | null;
  // Who is signed in, for the footer. Left out: the session's person, or the owner's profile name
  // (components/shell/usePerson.ts).
  person?: { name: string; detail?: string | null } | null;
  // GET /team: its name is the workspace's in the footer ("Luke · LH Tech").
  team?: TeamState | null;
  rail?: boolean;
  sheet?: boolean;
  // The nav entry for the page on screen (lib/shell-nav.ts currentShellPage), marked as current.
  current?: string | null;
  // With it, the Agents entry is a link to the agents page instead of onManageAgents.
  agentsHref?: string;
}) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const { session } = useSession();
  const { updateAvailable, latestVersion } = useVersionUpdate();
  const ownPerson = useSignedInPerson();
  const toggleRail = useRailToggle();
  // What waits (owner and admin): the list Today shows under "Waiting for you", so the band says
  // its number; the answers running now give the working rings, the current steps and the tool an
  // approval waits on.
  const waiting = useWaiting(admin, attention);
  const running = waiting.running;
  // The conversation list moved (a message, a new chat): what waits may have too.
  const threadsVersion = useMemo(() => threads?.map((thread) => `${thread.id}:${thread.updated_at}`).join(",") ?? "", [threads]);
  useEffect(() => {
    if (admin && threadsVersion) refreshWaiting();
  }, [admin, threadsVersion]);
  const [showAll, setShowAll] = useState(false);
  const [showAllAgents, setShowAllAgents] = useState(false);
  // The group opened or closed by hand; until then (null) the group holding the selected agent is
  // open, so the agent on screen is always visible in the list.
  const [chosenGroup, setChosenGroup] = useState<{ id: number | null } | null>(null);
  const [listNode, setListNode] = useState<HTMLDivElement | null>(null);
  const moreBelow = useMoreBelow(listNode);
  const goToId = useId();
  const pagesId = useId();
  const agentsId = useId();
  const listed = sidebarAgents(agents);
  const { groups, settled: groupsSettled, reload: reloadGroups } = useAgentGroups(agents);
  // The agents' state comes from their live conversations, also while Recent shows the archived ones.
  const liveRead = useShellThreads(session, false, showArchived);
  const liveThreads = showArchived ? liveRead.data ?? null : threads;
  const unread = useUnread(liveThreads, selectedThreadId);
  const waitingCount = waiting.items?.length ?? 0;
  const waitingLines = waitingByThread(waiting.rows, running);
  const working = workingThreadIds(running);
  // The open conversation's own live state is newer than the last read of the running answers.
  if (live.threadId !== null) working.delete(live.threadId);
  let firstWaiting: number | null = null;
  for (const item of waiting.items ?? []) {
    const threadId = item.type === "approval" ? item.threadId : item.row.thread_id;
    if (threadId !== null) {
      firstWaiting = threadId;
      break;
    }
  }
  // One status per agent (lib/sidebar.ts): idle is said only while what runs is known (owner and
  // admin read the running answers); errors come from each agent's newest conversation and from the
  // engine rows that name it.
  const activities = agentActivities({
    live,
    threads: liveThreads,
    waitingThreadIds: waitingLines.keys(),
    workingThreadIds: working,
    errorAgentIds: errorAgentIds(waiting.rows ?? attention, liveThreads),
    idleAgentIds: running !== null ? listed.map((agent) => agent.id) : null,
  });
  // Each agent's row: the conversation it opens, its line, time and unread count.
  const rows = new Map(agentRows(listed, liveThreads, { statuses: activities, waiting: waitingLines, unread }).map((row) => [row.agent.id, row]));
  // What each working agent is doing now: its newest running answer's step.
  const steps = new Map<number, string>();
  for (const turn of [...(running ?? [])].sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))) {
    if (turn.agent_id !== null && turn.current_step && !steps.has(turn.agent_id)) steps.set(turn.agent_id, turn.current_step);
  }
  const latest = (agentId: number) => {
    const at = rows.get(agentId)?.at;
    const ms = at ? Date.parse(at) : Number.NaN;
    return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
  };
  // Until the groups are known, an agent in one waits for its group instead of showing on its own.
  const allTiles = listTiles(groupsSettled ? listed : listed.filter((agent) => agent.group_id == null), groups, latest);
  const selectedGroup = allTiles.find((tile) => tile.kind === "group" && tile.members.some((member) => member.id === selectedAgentId));
  const openGroupId = chosenGroup ? chosenGroup.id : selectedGroup?.kind === "group" ? selectedGroup.group.id : null;
  const needsAttention = (agentId: number) => {
    const row = rows.get(agentId);
    const status = activities.get(agentId);
    return agentId === selectedAgentId || (row?.unread ?? 0) > 0 || status === "waiting" || status === "working" || status === "error";
  };
  const keepTile = (tile: GridTile<Agent>) =>
    tile.kind === "agent" ? needsAttention(tile.agent.id) : tile.group.id === openGroupId || tile.members.some((member) => needsAttention(member.id));
  const agentLimit = sheet ? SHEET_AGENT_LIMIT : AGENT_LIMIT;
  const tiles = rail ? allTiles : recentVisible(allTiles, agentLimit, keepTile, showAllAgents);
  const push = navigate ?? ((href: string) => router.push(href));
  // Arranging groups is editing agents: the manage scope with the agents permission, or admin.
  const canArrange = session === null || session.scopes.includes("admin") || (session.scopes.includes("manage") && can(session.permissions, "agents"));

  const names = new Map((agents ?? []).map((agent) => [agent.id, agent.name]));
  const byId = new Map((agents ?? []).map((agent) => [agent.id, agent]));
  // Recent: the chats with no agent (each agent's are its row); the archived view lists every
  // archived conversation, so one can be found and restored whoever it was with.
  const recentThreads = showArchived ? threads ?? [] : (threads ?? []).filter((thread) => thread.agent_id == null);
  const shownThreads = recentVisible(
    recentThreads,
    RECENT_LIMIT,
    (thread) =>
      thread.id === selectedThreadId ||
      thread.id === live.threadId ||
      unread.has(thread.id) ||
      waitingLines.has(thread.id) ||
      thread.session_state === "broken",
    showAll,
  );

  const go = (run: () => void) => () => {
    run();
    onNavigate?.();
  };
  const newChat = (agentId?: number) => go(() => onNewChat(agentId))();
  const activityOf = (agentId: number): AvatarStatus => activities.get(agentId) ?? null;
  // The badge: the agent's cloud computer (green while its gateway answers), else its own computer.
  const computerOf = (agentId: number | null | undefined) =>
    agentId == null ? null : agentComputerBadge(byId.get(agentId)?.remote_computer, computers?.get(agentId));
  // What a waiting conversation's row says (design: "Atlas wants to use searxng_web_search"); the
  // needs-you row's own title while the tool or the agent is not known.
  const waitingText = (thread: Thread): string | undefined => {
    const line = waitingLines.get(thread.id);
    if (!line) return undefined;
    const name = thread.agent_id != null ? names.get(thread.agent_id) : undefined;
    return line.tool && name ? t("approval.wantsToUse", { name, tool: line.tool }) : line.title;
  };

  // The design's navigation, every entry a page: lib/shell-nav.ts lists them in order.
  const navLabels: Record<SheetPageKey, string> = {
    today: t("sidebar.today"),
    chat: t("sidebarMenu.chat"),
    agents: t("sidebar.agents"),
    tasks: t("sidebar.tasks"),
    results: t("results.nav"),
    routines: t("sidebar.routines"),
    apps: t("sidebar.apps"),
    computers: t("sidebarNav.computers"),
    settings: t("sidebar.settings"),
  };
  // The app's look (lib/ui-config.ts): an agent or the owner may rename, reorder or hide pages and add
  // custom ones; Settings always stays.
  const uiConfig = useUiConfig()?.config;
  const hiddenPages = new Set<string>((uiConfig?.nav?.hidden ?? []).filter((key) => key !== "settings"));
  const entryFor = (page: { key: SheetPageKey; href: string }, iconSize: number): NavEntry[] => {
    const label = uiConfig?.nav?.labels?.[page.key] || navLabels[page.key];
    const entry = { key: page.key, label, icon: navIcon(page.key, iconSize) };
    // Agents links to the agents pages once the list has loaded; a host without them opens its own.
    if (page.key === "agents") {
      if (agentsHref && agents !== null) return [{ ...entry, href: agentsHref }];
      return onManageAgents ? [{ ...entry, onClick: go(onManageAgents) }] : [];
    }
    if (page.key === "settings" && updateAvailable) {
      const label = latestVersion ? t("shell.updateAvailable", { version: latestVersion }) : t("shell.updateAvailableAny");
      return [{ ...entry, href: page.href, notice: { word: t("shell.update"), label } }];
    }
    return [{ ...entry, href: page.href }];
  };
  const shellByKey = new Map(shellPages(admin).map((page) => [page.key, page]));
  const nav: NavEntry[] = sheet ? [] : arrangeNav([...shellByKey.keys()] as UiNavKey[], uiConfig).flatMap((item): NavEntry[] => {
    if (item.kind === "custom") {
      return [{ key: `page:${item.id}`, label: item.title, icon: <AppWindow size={16} strokeWidth={1.7} aria-hidden="true" />, href: customPageHref(item.id) }];
    }
    return entryFor(shellByKey.get(item.key)!, 16);
  });
  // The side column shows the app's pages two across and the pages agents made in a list of their
  // own below them (the rail keeps one row of icons in the arranged order).
  const builtInNav = nav.filter((entry) => !entry.key.startsWith("page:"));
  const customNav = nav.filter((entry) => entry.key.startsWith("page:") && entry.href);
  const fullRow = fullRowEntries(builtInNav.map((entry) => !!entry.notice));
  const sheetNav: NavEntry[] = sheet
    ? sheetPages(admin).filter((page) => !hiddenPages.has(page.key)).flatMap((page) => entryFor(page, 18))
    : [];
  const sheetCurrent = sheet ? currentSheetPage(pathname) : null;

  const waitingRow = waitingCount > 0 && (() => {
    const label = t("sidebar.waitingLabel", { n: waitingCount });
    const body = (
      <>
        <span
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-full bg-warning-on px-1.5 text-2xs font-semibold text-surface tabular-nums",
            sheet ? "h-6 min-w-6" : "h-5 min-w-5",
          )}
        >
          {waitingCount}
        </span>
        {!rail && <span className="flex-1 truncate">{t("status.waiting")}</span>}
        {!rail && <span className={sheet ? undefined : "font-medium"}>{t("sidebar.review")}</span>}
      </>
    );
    const cls = cn(
      "flex shrink-0 cursor-pointer items-center gap-2.5 bg-warning-bg font-semibold text-warning-on transition-[filter] duration-(--dur-fast) hover:brightness-[0.98] dark:hover:brightness-110",
      // The phone sheet's band is the larger one (44 px and up, the card's corners).
      sheet ? "h-12 rounded-card px-3 text-body" : "h-9 rounded-field text-label touch:h-touch",
      !sheet && (rail ? "justify-center px-0" : "px-2.5"),
    );
    // Review: the Today page, which lists everything waiting with its answers; without it, the
    // first conversation that waits.
    const href = admin ? TODAY_HREF : firstWaiting !== null ? `/chat?thread=${firstWaiting}` : null;
    return href !== null ? (
      <Link href={href} onClick={onNavigate} aria-label={label} title={rail ? label : undefined} className={cls}>{body}</Link>
    ) : null;
  })();

  // Text controls at the foot of a list, shown at rest (touch has no hover).
  const footButton = "inline-flex min-h-8 cursor-pointer items-center rounded-field px-2.5 text-left text-small font-medium text-muted hover:bg-hover/60 hover:text-ink touch:min-h-touch";

  const agentsHeading = !rail && (
    <SectionHeading
      id={agentsId}
      action={onNewAgent && !sheet ? (
        <IconButton label={t("sidebar.newAgent")} size="sm" onClick={go(onNewAgent)} className="size-7">
          <Plus size={15} strokeWidth={1.8} />
        </IconButton>
      ) : undefined}
    >
      {t("sidebar.agents")}
    </SectionHeading>
  );

  const hiddenAgents = allTiles.length - tiles.length;
  const agentList = agents === null ? (
    !rail && <SkeletonList rows={3} label={t("sidebar.loading")} className="px-1" />
  ) : tiles.length > 0 ? (
    <PinnedAgents
      listed={listed}
      tiles={tiles}
      rows={rows}
      steps={steps}
      groups={groups}
      rail={rail}
      surface={sheet}
      labelledBy={rail ? undefined : agentsId}
      selectedAgentId={selectedAgentId}
      leadAgentId={leadAgentId}
      activityOf={activityOf}
      computerOf={computerOf}
      openGroupId={openGroupId}
      onOpenGroup={(id) => setChosenGroup({ id })}
      canArrange={canArrange}
      onArranged={reloadGroups}
      navigate={push}
      onNavigate={onNavigate}
      onNewChat={(agentId) => newChat(agentId)}
      menu={{
        onEdit: onEditAgent,
        onChangeLead: onChangeLead ? (agent) => void onChangeLead(agent, leadAgentId === agent.id) : undefined,
        onDelete: onDeleteAgent,
      }}
      header={agentsHeading}
      footer={!rail && (hiddenAgents > 0 || showAllAgents) && allTiles.length > agentLimit ? (
        <button type="button" aria-expanded={showAllAgents} onClick={() => setShowAllAgents((on) => !on)} className={cn(footButton, "self-start")}>
          {showAllAgents ? t("sidebar.showFewerAgents") : t("sidebar.showAllAgents", { n: listed.length })}
        </button>
      ) : undefined}
    />
  ) : !rail && listed.length === 0 && onNewAgent ? (
    <div className="flex flex-col gap-0.5">
      {agentsHeading}
      <button type="button" onClick={go(onNewAgent)} className={cn(footButton, "self-start")}>
        {t("sidebar.createAgent")}
      </button>
    </div>
  ) : null;

  const archiveToggle = (
    <button type="button" onClick={onToggleArchived} className={footButton}>
      {showArchived ? t("sidebar.hideArchived") : t("sidebar.showArchived")}
    </button>
  );
  const recentTitle = showArchived ? t("sidebarList.archived") : t("sidebar.recent");
  // With no chat outside the agents (and the archive closed) Recent is only its archive key.
  const recent = threads !== null && !showArchived && recentThreads.length === 0 ? (
    <div className="flex">{archiveToggle}</div>
  ) : (
    <section aria-label={recentTitle} className="flex flex-col gap-0.5">
      <SectionHeading>{recentTitle}</SectionHeading>
      <ul className="flex flex-col gap-px">
        {threads === null && (
          <li>
            <SkeletonList rows={3} className="px-1 pt-1" />
          </li>
        )}
        {threads !== null && recentThreads.length === 0 && (
          <li className="px-2.5 py-2 text-small text-muted">{t("sidebar.emptyArchived")}</li>
        )}
        {shownThreads.map((thread, index) => {
          const open = thread.id === live.threadId;
          return (
            <ThreadRow
              key={thread.id}
              thread={thread}
              index={index}
              selected={thread.id === selectedThreadId}
              agentName={thread.agent_id != null ? names.get(thread.agent_id) : undefined}
              status={{ working: open ? live.working : working.has(thread.id), waiting: (open && live.waiting) || waitingLines.has(thread.id) }}
              waitingLine={waitingText(thread)}
              computer={computerOf(thread.agent_id)}
              unread={unread.has(thread.id)}
              actions={actions}
              onNavigate={onNavigate}
            />
          );
        })}
      </ul>
      {threads !== null && (
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          {recentThreads.length > RECENT_LIMIT && (
            <button type="button" aria-expanded={showAll} onClick={() => setShowAll((on) => !on)} className={footButton}>
              {showAll ? t("sidebar.showFewer") : t("sidebar.showAll")}
            </button>
          )}
          {archiveToggle}
        </div>
      )}
    </section>
  );

  const footer = (
    <WorkspaceMenu
      person={person ?? ownPerson}
      workspace={team?.team?.name?.trim() || null}
      rail={rail}
      sheet={sheet}
      admin={admin}
      teamReady={team !== null}
      onOpenWorkflows={onOpenWorkflows}
      navigate={push}
      onNavigate={onNavigate}
    />
  );

  if (sheet) {
    return (
      <nav aria-label={t("sidebar.main")} className="flex flex-col gap-4 text-ink">
        {waitingRow}
        {agentList}
        <div className="flex flex-col gap-2">
          <div id={goToId} className="pl-0.5 text-2xs font-semibold uppercase tracking-[0.06em] text-faint">{t("sidebarMenu.goTo")}</div>
          <ul aria-labelledby={goToId} className="grid grid-cols-2 gap-2">
            {sheetNav.map((entry, index) => {
              const isCurrent = entry.key === sheetCurrent;
              // A last tile alone in its row takes the whole row.
              const wide = sheetNav.length % 2 === 1 && index === sheetNav.length - 1;
              const notice = entry.notice && (
                <span title={entry.notice.label} className={NOTICE}>
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
                  {entry.notice.word}
                  <span className="sr-only">{`: ${entry.notice.label}`}</span>
                </span>
              );
              const body = (
                <>
                  {entry.icon}
                  <span className="truncate">{entry.label}</span>
                  {notice}
                </>
              );
              return (
                <li key={entry.key} className={cn("min-w-0", wide && "col-span-2")}>
                  {entry.href ? (
                    <Link href={entry.href} onClick={onNavigate} aria-current={isCurrent ? "page" : undefined} className={cn(SHEET_TILE, isCurrent && SELECTED)}>
                      {body}
                    </Link>
                  ) : (
                    <button type="button" onClick={entry.onClick} aria-current={isCurrent ? "page" : undefined} className={cn(SHEET_TILE, isCurrent && SELECTED)}>
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        {/* The conversations, as in the side column: search over every title and message (archived
            ones too), and Recent with each row's menu (rename, archive, delete) and Show all and
            Show archived at its foot. A phone has no other place for them. Its field is the
            phone's 44 px whatever the pointer, as every control in this sheet. */}
        <div className="[&_input[type=text]]:h-touch [&_input[type=text]]:pr-3">
          <ConversationSearch agentNames={names} onNavigate={onNavigate}>
            {recent}
          </ConversationSearch>
        </div>
        {error && <p role="alert" className="text-small text-danger">{error}</p>}
        {workspaces}
        {footer}
      </nav>
    );
  }

  if (rail) {
    return (
      <nav aria-label={t("shell.conversations")} className="flex h-full min-h-0 flex-col items-stretch gap-3 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-4 text-ink">
        <div className="flex flex-col items-center gap-1">
          {/* The mark heads the rail as the lockup heads the full column, on the same 36 px row so
              it does not jump when the column folds; it is an image named "lukethomas". */}
          <div className="mb-1 flex h-9 items-center">
            <Mark size={28} />
          </div>
          {toggleRail && (
            <IconButton label={t("sidebarFrame.expand")} onClick={toggleRail}>
              <PanelLeftOpen size={17} strokeWidth={1.7} />
            </IconButton>
          )}
          <IconButton label={t("shell.newChat")} onClick={() => newChat()}>
            <Plus size={18} strokeWidth={1.7} />
          </IconButton>
          <IconButton label={t("palette.open")} onClick={openCommandPalette}>
            <Search size={17} strokeWidth={1.7} />
          </IconButton>
        </div>
        {waitingRow}
        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{agentList}</div>
        <ul aria-label={t("sidebar.main")} className="flex flex-col items-center gap-0.5 border-t border-line pt-2">
          {nav.map((entry) => {
            const name = entry.notice ? `${entry.label}: ${entry.notice.label}` : entry.label;
            const dot = entry.notice && <span aria-hidden="true" className="absolute right-1 top-1 size-2 rounded-full bg-accent" />;
            return (
              <li key={entry.key}>
                {entry.href ? (
                  <Link href={entry.href} onClick={onNavigate} aria-label={name} title={name} aria-current={entry.key === current ? "page" : undefined} className={cn(NAV_ITEM, "relative size-9 justify-center px-0", entry.key === current && NAV_CURRENT)}>
                    {entry.icon}
                    {dot}
                  </Link>
                ) : (
                  <button type="button" onClick={entry.onClick} aria-label={name} title={name} aria-current={entry.key === current ? "page" : undefined} className={cn(NAV_ITEM, "relative size-9 justify-center px-0", entry.key === current && NAV_CURRENT)}>
                    {entry.icon}
                    {dot}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {footer}
      </nav>
    );
  }

  return (
    <nav aria-label={t("shell.conversations")} className="flex h-full min-h-0 flex-col gap-3 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-4 text-ink">
      <div className="flex shrink-0 items-center justify-between gap-1 pl-2 pr-0.5">
        <Wordmark />
        <span className="inline-flex items-center">
          <IconButton label={t("shell.newChat")} size="sm" onClick={() => newChat()}>
            <Plus size={16} strokeWidth={1.7} />
          </IconButton>
          {toggleRail && (
            <IconButton label={t("sidebarFrame.collapse")} size="sm" onClick={toggleRail}>
              <PanelLeftClose size={16} strokeWidth={1.7} />
            </IconButton>
          )}
        </span>
      </div>

      {/* The pages, compact, two across (an entry with a notice, or left alone in its row, takes the
          whole row: lib/shell-nav.ts fullRowEntries); the pages agents made in a list under them. */}
      <div className="flex shrink-0 flex-col gap-1.5">
        <ul aria-label={t("sidebar.main")} className="grid grid-cols-2 gap-0.5">
          {builtInNav.map((entry, index) => {
            const notice = entry.notice && (
              <span title={entry.notice.label} className={NOTICE}>
                <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
                {entry.notice.word}
                <span className="sr-only">{`: ${entry.notice.label}`}</span>
              </span>
            );
            return (
              <li key={entry.key} className={cn("min-w-0", fullRow[index] && "col-span-2")}>
                {entry.href ? (
                  <Link href={entry.href} onClick={onNavigate} aria-current={entry.key === current ? "page" : undefined} className={cn(NAV_ITEM, entry.key === current && NAV_CURRENT)}>
                    {entry.icon}
                    <span className="truncate">{entry.label}</span>
                    {notice}
                  </Link>
                ) : (
                  <button type="button" onClick={entry.onClick} aria-current={entry.key === current ? "page" : undefined} className={cn(NAV_ITEM, "w-full", entry.key === current && NAV_CURRENT)}>
                    {entry.icon}
                    <span className="truncate">{entry.label}</span>
                    {notice}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {/* Pages an agent made have titles of any length, so they get a group of their own, one
            across: a long title is cut with an ellipsis and shown whole on hover. */}
        {customNav.length > 0 && (
          <div className="flex flex-col">
            <div id={pagesId} className="px-2.5 pb-0.5 text-2xs font-semibold uppercase tracking-[0.06em] text-faint">{t("layoutPolish.sidebar.pages")}</div>
            <ul aria-labelledby={pagesId} className="flex flex-col gap-0.5">
              {customNav.map((entry) => (
                <li key={entry.key} className="min-w-0">
                  <Link href={entry.href!} onClick={onNavigate} title={entry.label} aria-current={entry.key === current ? "page" : undefined} className={cn(NAV_ITEM, entry.key === current && NAV_CURRENT)}>
                    {entry.icon}
                    <span className="truncate">{entry.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* The search, then the list that scrolls under it: what waits, the agents, Recent. While more
          sits below, its last 24 px fade out, so a row cut at the edge reads as "scroll for more"
          (the scrollbar is hidden). */}
      <div className={cn("-mb-3 flex min-h-0 flex-1 flex-col", moreBelow && "[mask-image:linear-gradient(to_bottom,black_calc(100%_-_24px),transparent)]")}>
        <ConversationSearch agentNames={names} onNavigate={onNavigate} onJump={openCommandPalette}>
          <div ref={setListNode} className="flex flex-col gap-3">
            {waitingRow}
            {agentList}
            {recent}
          </div>
        </ConversationSearch>
      </div>

      {error && <p role="alert" className="px-2.5 text-small text-danger">{error}</p>}

      {workspaces}
      <div className="shrink-0 border-t border-line">{footer}</div>
    </nav>
  );
}
