"use client";

import { ChevronRight, CircleAlert, Clock, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import type { Agent } from "@/lib/api";
import {
  activityCounts,
  canMessageAll,
  cleanGroupName,
  decodeDrag,
  DRAG_TYPE,
  encodeDrag,
  freeRoomName,
  groupActivity,
  groupChoices,
  groupOf,
  planGroupWith,
  planRemove,
  roomForGroup,
  STACK_FACES,
  type AgentGroup,
  type DragItem,
  type GridTile,
  type GroupOp,
  type GroupTarget,
} from "@/lib/agent-groups";
import { agentGroups, runGroupOps } from "@/lib/agent-groups-api";
import { collaboration } from "@/lib/collaboration";
import { cn } from "@/lib/cn";
import { roomHref } from "@/lib/rooms";
import type { AgentRow as AgentRowData } from "@/lib/sidebar";
import { useT } from "@/lib/use-i18n";
import { Avatar, type AvatarComputer, type AvatarStatus } from "@/components/ui/Avatar";
import { BUTTON_BASE, SELECTED, VARIANTS } from "@/components/ui/control-styles";
import { StatusText } from "@/components/ui/StatusPill";
import { useToast } from "@/components/ui/Toast";
import { AgentRow, UnreadBadge, useRowTime, type AgentRowMenu } from "./AgentRow";

// The groups last read, shared by every sidebar on the page.
let lastGroups: AgentGroup[] | null = null;

/**
 * The owner's agent groups, read again whenever the agent list changes. `groups` is null while
 * unknown, and stays null on a backend without groups (the list then shows agents only).
 */
export function useAgentGroups(agents: Agent[] | null): { groups: AgentGroup[] | null; settled: boolean; reload: () => Promise<void> } {
  // The last answer, so a sidebar that mounts again (drawer to inline, another page) starts arranged.
  const [groups, setGroups] = useState<AgentGroup[] | null>(lastGroups);
  // Answered at least once, either way. Until then an agent in a group is not shown on its own.
  const [settled, setSettled] = useState(lastGroups !== null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const take = useCallback((list: AgentGroup[] | null) => {
    lastGroups = list;
    setGroups(list);
    setSettled(true);
  }, []);
  const reload = useCallback(async () => {
    try {
      const list = await agentGroups.list();
      if (mounted.current) take(list);
    } catch {
      if (mounted.current) take(null);
    }
  }, [take]);
  useEffect(() => {
    if (agents === null) return;
    let alive = true;
    agentGroups.list().then((list) => { if (alive) take(list); }).catch(() => { if (alive) take(null); });
    return () => { alive = false; };
  }, [agents, take]);
  return { groups, settled, reload };
}

type TileMenu = {
  onEdit?: (agent: Agent) => void;
  onChangeLead?: (agent: Agent) => void;
  onDelete?: (agent: Agent) => void;
};

type Zone = {
  onDragOver: (event: DragEvent) => void;
  onDragLeave: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
};

/**
 * The sidebar's agents as a chat list (design: FINAL preview): one row per agent (AgentRow) with its
 * face and status ring, name, line, time and unread count, and a pinned group as one row that opens
 * in place to its members, with Message all, Rename and Ungroup. Grouping: drag an agent onto another
 * agent or a group, or out of an open group; or use "Group with…" / "Remove from group" in its menu.
 * Each move is confirmed in a toast. `canArrange` false: no grouping offered. `rail`: the 72 px
 * column's faces only, every one keeping its accessible name.
 */
export function PinnedAgents({
  listed,
  tiles,
  rows,
  steps,
  groups,
  rail,
  selectedAgentId,
  leadAgentId,
  activityOf,
  computerOf,
  openGroupId,
  onOpenGroup,
  canArrange,
  onArranged,
  navigate,
  onNavigate,
  onNewChat,
  menu,
  header,
  footer,
  surface = false,
  labelledBy,
}: {
  listed: Agent[];
  tiles: GridTile<Agent>[];
  // Each agent's row (lib/sidebar.ts agentRows), by agent id.
  rows: ReadonlyMap<number, AgentRowData<Agent, { id: number }>>;
  // What a working agent's running answer is doing now, by agent id.
  steps: ReadonlyMap<number, string>;
  groups: AgentGroup[] | null;
  rail: boolean;
  selectedAgentId: number | null;
  leadAgentId: number | null;
  activityOf: (agentId: number) => AvatarStatus;
  computerOf: (agentId: number) => AvatarComputer;
  openGroupId: number | null;
  onOpenGroup: (groupId: number | null) => void;
  canArrange: boolean;
  // The groups changed on the server: read them again.
  onArranged: () => Promise<void>;
  navigate: (href: string) => void;
  onNavigate?: () => void;
  onNewChat: (agentId: number) => void;
  menu: TileMenu;
  header?: ReactNode;
  footer?: ReactNode;
  // On the phone menu sheet (its fill is closest to bg-raised), so the badges cut out of that.
  surface?: boolean;
  // The heading that names the list.
  labelledBy?: string;
}) {
  const t = useT();
  const toast = useToast();
  const arranging = canArrange && groups !== null && !rail;
  const [drag, setDrag] = useState<DragItem | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameOf = (id: number) => listed.find((agent) => agent.id === id)?.name ?? "";

  const openStack = tiles.find((tile): tile is Extract<GridTile<Agent>, { kind: "group" }> => tile.kind === "group" && tile.group.id === openGroupId) ?? null;

  const run = async (ops: GroupOp[], done: string | null) => {
    if (ops.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    let created: AgentGroup | null = null;
    let ok = false;
    try {
      created = await runGroupOps(ops, t("groups.newName"));
      ok = true;
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t("groups.failed"));
    }
    // Read the groups again first, so the new group is on screen when it opens.
    await onArranged();
    setBusy(false);
    if (ok && done) toast(done);
    if (created) {
      // A new group opens with its name ready to change.
      onOpenGroup(created.id);
      setRenaming(created.id);
    }
  };
  // What a move says once it is done: which group the agent went into, or that two agents now make one.
  const groupWith = (agentId: number, target: GroupTarget) => {
    const into = target.kind === "group" ? (groups ?? []).find((group) => group.id === target.id) ?? null : groupOf(groups, target.id);
    const done = into
      ? t("agentList.movedTo", { name: nameOf(agentId), group: into.name })
      : target.kind === "agent" ? t("agentList.grouped", { name: nameOf(agentId), other: nameOf(target.id) }) : null;
    void run(planGroupWith(groups, agentId, target), done);
  };
  const removeFromGroup = (agentId: number) => {
    const from = groupOf(groups, agentId);
    void run(planRemove(groups, agentId), from ? t("agentList.leftGroup", { name: nameOf(agentId), group: from.name }) : null);
  };

  // Drag and drop. The item is kept here as well as in the transfer, which a page may only read on drop.
  const dragStart = (item: DragItem) => (event: DragEvent) => {
    event.dataTransfer.setData(DRAG_TYPE, encodeDrag(item));
    event.dataTransfer.effectAllowed = "move";
    setDrag(item);
  };
  const dragEnd = () => { setDrag(null); setOver(null); };
  const dropZone = (key: string, accepts: (item: DragItem) => boolean, onDrop: (item: DragItem) => void): Zone => ({
    onDragOver: (event: DragEvent) => {
      if (!drag) return;
      event.stopPropagation();
      if (!accepts(drag)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      if (over !== key) setOver(key);
    },
    onDragLeave: (event: DragEvent) => {
      if (over === key && !event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const item = decodeDrag(event.dataTransfer.getData(DRAG_TYPE)) ?? drag;
      dragEnd();
      if (item && accepts(item)) onDrop(item);
    },
  });

  const rowMenu = (agent: Agent): AgentRowMenu => {
    const own = groupOf(groups, agent.id);
    const choices = arranging ? groupChoices(listed, groups, agent.id) : null;
    const grouping = choices && (choices.groups.length > 0 || choices.agents.length > 0 || own !== null) ? {
      groups: choices.groups,
      agents: choices.agents,
      onGroupWith: (target: GroupTarget) => groupWith(agent.id, target),
      onRemove: own ? () => removeFromGroup(agent.id) : undefined,
    } : null;
    return {
      onEdit: menu.onEdit ? () => menu.onEdit?.(agent) : undefined,
      onChangeLead: menu.onChangeLead ? () => menu.onChangeLead?.(agent) : undefined,
      onDelete: menu.onDelete ? () => menu.onDelete?.(agent) : undefined,
      grouping,
    };
  };

  // `index`: the row's place in the list, for the shared entry motion's stagger (globals.css list-in).
  const rowFor = (agent: Agent, inGroup: AgentGroup | null, index = 0) => {
    const row = rows.get(agent.id);
    const status = activityOf(agent.id);
    const computer = computerOf(agent.id);
    const href = row?.thread ? `/chat?thread=${row.thread.id}` : null;
    if (rail) {
      return (
        <RailFace
          key={agent.id}
          agent={agent}
          status={status}
          computer={computer}
          isLead={leadAgentId === agent.id}
          selected={selectedAgentId === agent.id}
          href={href}
          onOpenChat={() => onNewChat(agent.id)}
          onNavigate={onNavigate}
          index={index}
        />
      );
    }
    return (
      <AgentRow
        key={agent.id}
        agent={agent}
        line={row?.line ?? null}
        step={steps.get(agent.id) ?? null}
        at={row?.at ?? null}
        unread={row?.unread ?? 0}
        status={status}
        computer={computer}
        isLead={leadAgentId === agent.id}
        selected={selectedAgentId === agent.id}
        href={href}
        onOpenChat={() => onNewChat(agent.id)}
        onNavigate={onNavigate}
        surface={surface}
        inGroup={inGroup !== null}
        index={index}
        menu={rowMenu(agent)}
        drag={arranging ? {
          onDragStart: dragStart({ agentId: agent.id, from: inGroup?.id ?? null }),
          onDragEnd: dragEnd,
          // Onto an agent: a group with it (or its group). Inside an open group, the group takes the drop.
          zone: inGroup ? null : dropZone(`a${agent.id}`, (item) => item.agentId !== agent.id && planGroupWith(groups, item.agentId, { kind: "agent", id: agent.id }).length > 0, (item) => groupWith(item.agentId, { kind: "agent", id: agent.id })),
          highlighted: over === `a${agent.id}`,
        } : null}
      />
    );
  };

  const groupRowFor = (group: AgentGroup, members: Agent[], index: number) => {
    const expanded = openGroupId === group.id;
    const zone = arranging
      ? dropZone(`g${group.id}`, (item) => groupOf(groups, item.agentId)?.id !== group.id, (item) => groupWith(item.agentId, { kind: "group", id: group.id }))
      : null;
    const activities = members.map((member) => activityOf(member.id));
    if (rail) {
      return <RailStack key={`g${group.id}`} group={group} members={members} activities={activities} expanded={expanded} onToggle={() => onOpenGroup(expanded ? null : group.id)} highlighted={over === `g${group.id}`} zone={zone} />;
    }
    const memberRows = members.map((member) => rows.get(member.id));
    return (
      <GroupRow
        key={`g${group.id}`}
        group={group}
        members={members}
        activities={activities}
        unread={memberRows.reduce((sum, row) => sum + (row?.unread ?? 0), 0)}
        at={memberRows.reduce<string | null>((best, row) => (row?.at && (!best || Date.parse(row.at) > Date.parse(best)) ? row.at : best), null)}
        expanded={expanded}
        onToggle={() => onOpenGroup(expanded ? null : group.id)}
        highlighted={over === `g${group.id}` || over === `t${group.id}`}
        zone={zone}
        surface={surface}
        index={index}
      >
        {expanded && (
          <GroupPanel
            group={group}
            members={members}
            renaming={renaming === group.id}
            onRenaming={(on) => setRenaming(on ? group.id : null)}
            canArrange={arranging}
            busy={busy}
            error={error}
            onError={setError}
            onClose={() => { setRenaming(null); onOpenGroup(null); }}
            onArranged={onArranged}
            navigate={navigate}
            onNavigate={onNavigate}
            zone={arranging ? dropZone(`t${group.id}`, (item) => item.from !== group.id && groupOf(groups, item.agentId)?.id !== group.id, (item) => groupWith(item.agentId, { kind: "group", id: group.id })) : null}
          >
            {members.map((member) => rowFor(member, group))}
          </GroupPanel>
        )}
      </GroupRow>
    );
  };

  // A member dragged out of an open group and let go anywhere else in this list leaves the group.
  const sectionZone = arranging && openStack
    ? dropZone("out", (item) => item.from !== null && item.from === openStack.group.id, (item) => removeFromGroup(item.agentId))
    : null;

  return (
    <section
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : t("sidebar.agents")}
      className={cn("flex flex-col gap-0.5 rounded-card", over === "out" && "bg-hover/40")}
      {...sectionZone}
    >
      {header}
      <ul className={cn("flex flex-col", rail ? "items-center gap-1" : "gap-px")}>
        {tiles.map((tile, index) => (tile.kind === "agent" ? rowFor(tile.agent, null, index) : groupRowFor(tile.group, tile.members, index)))}
      </ul>
      {rail && openStack && (
        <ul aria-label={t("groups.members", { name: openStack.group.name })} className="flex flex-col items-center gap-1 rounded-card bg-hover py-1">
          {openStack.members.map((member) => rowFor(member, openStack.group))}
        </ul>
      )}
      {error && !openStack && <p role="alert" className="px-2.5 text-small text-danger">{error}</p>}
      {footer}
    </section>
  );
}

// A group in the list: up to three faces overlapping, its name and size, what its members are doing
// (the most urgent status, counted), when it last moved and the unread total. It opens in place.
function GroupRow({
  group,
  members,
  activities,
  unread,
  at,
  expanded,
  onToggle,
  highlighted,
  zone,
  surface,
  index,
  children,
}: {
  group: AgentGroup;
  members: Agent[];
  activities: AvatarStatus[];
  index: number;
  unread: number;
  at: string | null;
  expanded: boolean;
  onToggle: () => void;
  highlighted: boolean;
  zone: Zone | null;
  surface: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const time = useRowTime(at);
  const shown = groupActivity(activities);
  const counts = activityCounts(activities);
  const label = [
    t("groups.stackLabel", { name: group.name, n: members.length }),
    counts.waiting > 0 ? t("groups.waitingCount", { n: counts.waiting }) : null,
    counts.working > 0 ? t("groups.workingCount", { n: counts.working }) : null,
    counts.error > 0 ? t("agentStatus.errorCount", { n: counts.error }) : null,
    unread > 0 ? t("agentRow.unread", { n: unread }) : null,
  ].filter(Boolean).join(", ");
  // The line: the most urgent status with how many members share it, else the members' names.
  const line = shown === "waiting" ? <StatusText status="waiting" className="font-medium">{t("agentList.groupWaiting", { n: counts.waiting })}</StatusText>
    : shown === "error" ? <StatusText status="denied" className="font-medium">{t("agentList.groupError", { n: counts.error })}</StatusText>
      : shown === "working" ? <StatusText status="running" className="font-medium">{t("agentList.groupWorking", { n: counts.working })}</StatusText>
        : <span className="truncate text-muted">{members.map((member) => member.name).join(", ")}</span>;
  return (
    <li className="min-w-0 animate-list-in" style={{ "--list-index": index } as CSSProperties} {...zone}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={label}
        onClick={onToggle}
        className={cn(
          "flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-card px-2 py-1.5 text-left transition-colors duration-(--dur-fast) touch:py-2",
          expanded ? "bg-hover/70" : "hover:bg-hover/60",
          highlighted && "ring-2 ring-inset ring-accent",
        )}
      >
        {/* Two or three faces in the 32 px square, overlapping, each cut out of the ground. */}
        <span aria-hidden="true" className="relative inline-flex size-8 shrink-0">
          {members.slice(0, STACK_FACES).map((member, index) => (
            <span
              key={member.id}
              className={cn("absolute inline-flex rounded-full ring-2", surface ? "ring-raised" : "ring-app", index === 0 ? "left-0 top-0" : index === 1 ? "bottom-0 right-0" : "bottom-0 left-0")}
              style={{ zIndex: STACK_FACES - index }}
            >
              <Avatar agentId={member.id} name={member.name} size="xs" />
            </span>
          ))}
        </span>
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
          <span className="col-start-1 row-start-1 flex min-w-0 items-baseline gap-1">
            <span className="truncate text-sm font-semibold leading-[18px] text-ink">{group.name}</span>
            <span className="shrink-0 text-2xs text-faint tabular-nums">{`· ${members.length}`}</span>
          </span>
          <span className="col-start-1 row-start-2 flex min-w-0 items-center text-small leading-[18px]">{line}</span>
          <span className="col-start-2 row-start-1 inline-flex items-center gap-1 justify-self-end">
            {time && <time dateTime={at ?? undefined} title={time.full} className="text-2xs leading-[18px] text-faint tabular-nums">{time.short}</time>}
            <ChevronRight size={14} strokeWidth={1.8} aria-hidden="true" className={cn("text-faint transition-transform duration-(--dur-fast)", expanded && "rotate-90")} />
          </span>
          <UnreadBadge n={unread} className="col-start-2 row-start-2 justify-self-end" />
        </span>
      </button>
      {children}
    </li>
  );
}

// An open group (in place, under its row): its members' rows, then Message all, Rename and Ungroup,
// and how grouping works.
function GroupPanel({
  group,
  members,
  renaming,
  onRenaming,
  canArrange,
  busy,
  error,
  onError,
  onClose,
  onArranged,
  navigate,
  onNavigate,
  zone,
  children,
}: {
  group: AgentGroup;
  members: Agent[];
  renaming: boolean;
  onRenaming: (on: boolean) => void;
  canArrange: boolean;
  busy: boolean;
  error: string | null;
  onError: (message: string | null) => void;
  onClose: () => void;
  onArranged: () => Promise<void>;
  navigate: (href: string) => void;
  onNavigate?: () => void;
  zone: Zone | null;
  children: ReactNode;
}) {
  const t = useT();
  const toast = useToast();
  const [working, setWorking] = useState(false);
  const memberIds = members.map((member) => member.id);

  const act = async (work: () => Promise<void>, failure: string, done?: string) => {
    setWorking(true);
    onError(null);
    try {
      await work();
      if (done) toast(done);
    } catch (err) {
      onError(err instanceof Error && err.message ? err.message : failure);
    } finally {
      setWorking(false);
    }
  };

  const saveName = (name: string) => {
    onRenaming(false);
    if (name === group.name) return;
    void act(async () => { await agentGroups.update(group.id, { name }); await onArranged(); }, t("groups.failed"), t("agentList.groupRenamed", { group: name }));
  };

  const ungroup = () => void act(async () => {
    await agentGroups.remove(group.id);
    onClose();
    await onArranged();
  }, t("groups.failed"), t("agentList.ungrouped", { group: group.name }));

  // An open room with exactly these agents, else a new one named after the group.
  const messageAll = () => void act(async () => {
    const rooms = await collaboration.rooms();
    const existing = roomForGroup(rooms, memberIds);
    const room = existing ?? await collaboration.createRoom({ name: freeRoomName(rooms, group.name), member_ids: memberIds, default_responder_kind: "everyone" });
    onNavigate?.();
    navigate(roomHref(room.id));
  }, t("groups.messageFailed"));

  const disabled = busy || working;
  return (
    <div
      role="region"
      aria-label={t("groups.trayLabel", { name: group.name })}
      className="mb-1 ml-[23px] mt-0.5 flex flex-col gap-1 border-l border-line-strong pl-1"
      {...zone}
    >
      {renaming && (
        <div className="flex flex-col gap-1 px-1 pt-1">
          <GroupNameField
            initial={group.name}
            onSave={saveName}
            onCancel={() => { onError(null); onRenaming(false); }}
            onInvalid={() => onError(t("groups.badName"))}
            onEdit={() => onError(null)}
          />
          <p className="text-small text-muted">{t("sidebar.renameHint")}</p>
        </div>
      )}
      <ul aria-label={t("groups.members", { name: group.name })} className="flex flex-col gap-px">
        {children}
      </ul>
      {canArrange && !renaming && (
        <div className="flex flex-wrap items-center gap-0.5 pb-0.5 pl-1">
          {canMessageAll(memberIds) && (
            <button type="button" onClick={messageAll} disabled={disabled} className={cn(BUTTON_BASE, VARIANTS.secondary, "h-7 px-2 text-small touch:h-touch")}>
              {t("groups.messageAll")}
            </button>
          )}
          <button type="button" disabled={disabled} onClick={() => onRenaming(true)} className={GROUP_ACTION}>{t("groups.rename")}</button>
          <button type="button" disabled={disabled} onClick={ungroup} className={GROUP_ACTION}>{t("groups.ungroup")}</button>
        </div>
      )}
      {error && <p role="alert" className="px-1 text-small text-danger">{error}</p>}
      {canArrange && <p className="px-1 pb-1 text-2xs text-faint">{t("agentList.groupHint")}</p>}
    </div>
  );
}

// The group's name, being changed: it starts as the current name, selected, ready to be typed over.
// Enter or leaving the field saves a usable name; Escape (or leaving it unusable) keeps the old one.
function GroupNameField({
  initial,
  onSave,
  onCancel,
  onInvalid,
  onEdit,
}: {
  initial: string;
  onSave: (name: string) => void;
  onCancel: () => void;
  onInvalid: () => void;
  onEdit: () => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <input
      ref={input}
      value={draft}
      maxLength={80}
      aria-label={t("groups.renameLabel")}
      onChange={(event) => { setDraft(event.target.value); onEdit(); }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          const name = cleanGroupName(draft);
          if (name === null) onInvalid();
          else onSave(name);
        }
        if (event.key === "Escape") { event.preventDefault(); onCancel(); }
      }}
      onBlur={() => {
        const name = cleanGroupName(draft);
        if (name === null) onCancel();
        else onSave(name);
      }}
      className="h-8 w-full min-w-0 rounded-field border border-line-field bg-raised px-2.5 text-label text-ink focus-visible:border-focus focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-(--focus-halo) touch:h-touch"
    />
  );
}

const GROUP_ACTION =
  "inline-flex h-7 cursor-pointer items-center rounded-field px-1.5 text-small font-medium text-muted not-disabled:hover:bg-hover not-disabled:hover:text-ink disabled:cursor-not-allowed disabled:text-faint touch:h-touch";

// One agent on the 72 px rail: its face with the status ring and computer badge, a link (or a new
// chat) whose name says who it is and what it is doing.
function RailFace({
  agent,
  status,
  computer,
  isLead,
  selected,
  href,
  onOpenChat,
  onNavigate,
  index,
}: {
  agent: Agent;
  status: AvatarStatus;
  computer: AvatarComputer;
  isLead: boolean;
  selected: boolean;
  href: string | null;
  onOpenChat: () => void;
  onNavigate?: () => void;
  index: number;
}) {
  const t = useT();
  const state = [
    status === "working" ? t("status.working") : status === "waiting" ? t("status.waiting") : status === "error" ? t("agentStatus.error") : null,
    computer === "on" ? t("sidebar.computerOn") : computer === "off" ? t("sidebar.computerOff") : null,
    isLead ? t("sidebar.lead") : null,
  ].filter(Boolean);
  const label = [t("sidebar.chatWith", { name: agent.name }), ...state].join(", ");
  const cls = cn("inline-flex size-12 cursor-pointer items-center justify-center rounded-card transition-colors duration-(--dur-fast)", selected ? SELECTED : "hover:bg-hover/60");
  const face = <Avatar agentId={agent.id} name={agent.name} size="md" status={status} computer={computer} edge={selected ? "selected" : "app"} />;
  return (
    <li className="animate-list-in" style={{ "--list-index": index } as CSSProperties}>
      {href !== null ? (
        <Link href={href} onClick={onNavigate} aria-label={label} title={label} aria-current={selected ? "true" : undefined} className={cls}>{face}</Link>
      ) : (
        <button type="button" onClick={onOpenChat} aria-label={label} title={label} aria-current={selected ? "true" : undefined} className={cls}>{face}</button>
      )}
    </li>
  );
}

// A group on the rail: two faces in a small square, with the most urgent status as a badge (its
// icon as well as its colour; the button's name says it in words). It opens its members below.
function RailStack({
  group,
  members,
  activities,
  expanded,
  onToggle,
  highlighted,
  zone,
}: {
  group: AgentGroup;
  members: Agent[];
  activities: AvatarStatus[];
  expanded: boolean;
  onToggle: () => void;
  highlighted: boolean;
  zone: Zone | null;
}) {
  const t = useT();
  const dot = groupActivity(activities);
  const counts = activityCounts(activities);
  const label = [
    t("groups.stackLabel", { name: group.name, n: members.length }),
    counts.waiting > 0 ? t("groups.waitingCount", { n: counts.waiting }) : null,
    counts.working > 0 ? t("groups.workingCount", { n: counts.working }) : null,
    counts.error > 0 ? t("agentStatus.errorCount", { n: counts.error }) : null,
  ].filter(Boolean).join(", ");
  return (
    <li {...zone}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={label}
        title={label}
        onClick={onToggle}
        className={cn("relative inline-flex size-12 cursor-pointer items-center justify-center rounded-card transition-colors duration-(--dur-fast) hover:bg-hover/60", highlighted && "ring-2 ring-inset ring-accent")}
      >
        <span aria-hidden="true" className={cn("grid size-8 auto-rows-[14px] grid-cols-[repeat(2,14px)] content-center justify-center gap-0.5 rounded-field border border-line bg-hover", expanded && "border-accent")}>
          {members.slice(0, 2).map((member) => <Avatar key={member.id} agentId={member.id} name={member.name} size="xs" className="size-3.5" />)}
        </span>
        {dot && dot !== "idle" && (
          <span aria-hidden="true" className={cn("absolute bottom-1 right-1 box-border inline-flex size-4 items-center justify-center rounded-full border-2 border-app text-white", dot === "working" ? "bg-running" : dot === "error" ? "bg-danger-fill" : "bg-warning-line")}>
            {dot === "working" ? <LoaderCircle size={9} strokeWidth={3} className="motion-safe:animate-spin" /> : dot === "error" ? <CircleAlert size={9} strokeWidth={3} /> : <Clock size={9} strokeWidth={3} />}
          </span>
        )}
      </button>
    </li>
  );
}
