"use client";

import { Crown, Layers, MessageSquarePlus, MoreHorizontal, Settings, Trash2, UserMinus } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import type { Agent } from "@/lib/api";
import type { AgentGroup, GroupTarget } from "@/lib/agent-groups";
import { cn } from "@/lib/cn";
import { compactTime, formatCompactTime, type AgentLine, type AgentStatus } from "@/lib/sidebar";
import { LANGUAGE_TAGS } from "@/lib/i18n";
import { useLanguageChoice, useT } from "@/lib/use-i18n";
import { Avatar, type AvatarComputer } from "@/components/ui/Avatar";
import { agentThemeStyle } from "@/components/ui/AgentTheme";
import { Menu, MenuItem, MenuSeparator, MenuSub } from "@/components/ui/Menu";
import { StatusText, type Status } from "@/components/ui/StatusPill";
import { SELECTED } from "@/components/ui/control-styles";

// The status words a row writes in their colour, with their icon (design FINAL.md section 8).
// Idle says nothing: the row's line is its last activity.
const WORD: Partial<Record<AgentStatus, { status: Status; key: string }>> = {
  working: { status: "running", key: "status.working" },
  waiting: { status: "waiting", key: "status.waiting" },
  error: { status: "denied", key: "agentStatus.error" },
};

export type AgentRowMenu = {
  onEdit?: () => void;
  onChangeLead?: () => void;
  onDelete?: () => void;
  grouping: {
    groups: AgentGroup[];
    agents: Agent[];
    onGroupWith: (target: GroupTarget) => void;
    onRemove?: () => void;
  } | null;
};

export type AgentRowDrag = {
  onDragStart: (event: DragEvent) => void;
  onDragEnd: () => void;
  zone: { onDragOver: (event: DragEvent) => void; onDragLeave: (event: DragEvent) => void; onDrop: (event: DragEvent) => void } | null;
  highlighted: boolean;
};

/** The short time of a row and its whole date for the tooltip, in the reader's language. */
export function useRowTime(at: string | null): { short: string; full: string } | null {
  const t = useT();
  const locale = LANGUAGE_TAGS[useLanguageChoice()];
  const value = compactTime(at);
  if (!at || value === null) return null;
  return {
    short: formatCompactTime(value, locale, { now: t("agentRow.now"), yesterday: t("agentRow.yesterday") }),
    full: new Date(at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }),
  };
}

// The unread count (design: 18 px, flat accent, 11/600 white), with its words for a screen reader.
export function UnreadBadge({ n, className }: { n: number; className?: string }) {
  const t = useT();
  if (n <= 0) return null;
  return (
    <span className={cn("inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold leading-none text-accent-fg tabular-nums", className)}>
      <span aria-hidden="true">{n > 99 ? "99+" : n}</span>
      <span className="sr-only">{t("agentRow.unread", { n })}</span>
    </span>
  );
}

// One agent in the sidebar's chat list (design: the FINAL preview's agent rows): its face with the
// status ring and computer badge, its name, when it last moved, one line (the status word in its
// colour with its icon, then what it is doing, what waits on you, or its last answer) and the
// unread count. The whole row opens the conversation (`href`), or starts one (`onOpenChat`). Its
// menu (the "…" in the time's place on hover, always shown on touch, or a right-click): a new chat,
// settings, lead, grouping and delete. It can be dragged onto another agent or a group to group them.
// The face's ring and the agent's identity tint (a hairline at the selected row's left edge) are
// decorative; the words carry the status.
export function AgentRow({
  agent,
  line,
  step,
  at,
  unread,
  status,
  computer,
  isLead,
  selected,
  href,
  onOpenChat,
  onNavigate,
  surface = false,
  inGroup = false,
  index = 0,
  menu,
  drag,
}: {
  agent: Agent;
  line: AgentLine | null;
  // What a working agent is doing now (its running answer's latest step), when known.
  step?: string | null;
  at: string | null;
  unread: number;
  status: AgentStatus | null;
  computer: AvatarComputer;
  isLead: boolean;
  selected: boolean;
  href: string | null;
  onOpenChat: () => void;
  onNavigate?: () => void;
  // On the phone sheet (its fill is closest to bg-raised): the badges cut out of that.
  surface?: boolean;
  // Inside an open group: the group's tinted well is the ground.
  inGroup?: boolean;
  // Its place in the list, for the shared entry motion's stagger (globals.css list-in).
  index?: number;
  menu: AgentRowMenu | null;
  drag: AgentRowDrag | null;
}) {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const time = useRowTime(at);
  const word = status ? WORD[status] : undefined;
  // What follows the status word: a working agent's step, what waits on you, else the last answer
  // or the conversation's name; with no conversation at all, the agent's role.
  const lineText = line === null
    ? null
    : line.kind === "waiting"
      ? line.tool ? t("agentRow.wantsTool", { tool: line.tool }) : line.title
      : line.text;
  const detail = (status === "working" && step?.trim()) || lineText || (word ? null : agent.title?.trim() || null);
  const grouping = menu?.grouping ?? null;
  const offersGroupWith = grouping !== null && (grouping.groups.length > 0 || grouping.agents.length > 0);
  const hasMenu = menu !== null;
  const edge = selected ? "selected" : inGroup ? "hover" : surface ? "raised" : "app";

  const body = (
    <>
      <Avatar
        agentId={agent.id}
        name={agent.name}
        size="md"
        status={status}
        computer={computer}
        computerLabel={computer === "on" ? t("chatPage.computerOn") : computer === "off" ? t("chatPage.computerOff") : undefined}
        edge={edge}
      />
      {/* Name and time on top, the line and the unread count under them; read in that order. */}
      <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1">
          <span className="truncate text-sm font-semibold leading-[18px] text-ink">{agent.name}</span>
          {isLead && (
            <span role="img" aria-label={t("sidebar.lead")} title={t("sidebar.lead")} className="inline-flex shrink-0 text-faint">
              <Crown size={12} strokeWidth={1.9} aria-hidden="true" />
            </span>
          )}
        </span>
        <span title={detail ?? undefined} className="col-start-1 row-start-2 flex min-w-0 items-center text-small leading-[18px]">
          {word && <StatusText status={word.status} className="max-w-full shrink-0 font-medium">{t(word.key)}</StatusText>}
          {detail && <span className={cn("min-w-0 truncate text-muted", word && "before:mx-1 before:content-['·']")}>{detail}</span>}
        </span>
        {time && (
          <time
            dateTime={at ?? undefined}
            title={time.full}
            className={cn(
              "col-start-2 row-start-1 justify-self-end text-2xs leading-[18px] text-faint tabular-nums",
              hasMenu && !menuOpen && "transition-opacity duration-(--dur-fast) group-focus-within:opacity-0 group-hover:opacity-0 touch:opacity-100",
              hasMenu && menuOpen && "invisible",
            )}
          >
            {time.short}
          </time>
        )}
        <UnreadBadge n={unread} className="col-start-2 row-start-2 justify-self-end" />
      </span>
    </>
  );

  const cls = cn(
    "relative flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-card px-2 py-1.5 text-left transition-colors duration-(--dur-fast) touch:py-2",
    hasMenu && "touch:pr-11",
    selected ? SELECTED : inGroup ? "hover:bg-surface/60" : "hover:bg-hover/60",
    // A long press must not open the phone's own link preview over the row.
    "touch:[-webkit-touch-callout:none]",
    drag?.highlighted && "ring-2 ring-inset ring-accent",
  );
  return (
    <li
      className="group relative min-w-0 animate-list-in"
      style={agentThemeStyle(selected ? agent.id : null, { "--list-index": index } as CSSProperties)}
      draggable={drag !== null}
      onDragStart={drag?.onDragStart}
      onDragEnd={drag?.onDragEnd}
      {...drag?.zone}
      onContextMenu={hasMenu ? (event) => { event.preventDefault(); setMenuOpen(true); } : undefined}
    >
      {href !== null ? (
        <Link href={href} onClick={onNavigate} draggable={false} aria-current={selected ? "true" : undefined} className={cls}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onOpenChat} draggable={false} aria-current={selected ? "true" : undefined} className={cls}>
          {body}
        </button>
      )}
      {/* The agent's own colour, as a short mark at the selected row's left edge (identity, not status). */}
      {selected && <span aria-hidden="true" className="pointer-events-none absolute inset-y-3 left-0 w-[3px] rounded-r-full bg-agent" />}
      {hasMenu && (
        <div className={cn("absolute right-1.5 top-[3px] touch:right-1 touch:top-1/2 touch:-translate-y-1/2", !menuOpen && "opacity-0 focus-within:opacity-100 group-hover:opacity-100 touch:opacity-100")}>
          <Menu
            open={menuOpen}
            onOpenChange={setMenuOpen}
            trigger={
              <button
                type="button"
                aria-label={t("sidebar.agentActions", { name: agent.name })}
                className="inline-flex size-6 cursor-pointer items-center justify-center rounded-inner text-muted hover:bg-hover hover:text-ink touch:size-9"
              >
                <MoreHorizontal size={15} strokeWidth={1.7} aria-hidden="true" />
              </button>
            }
          >
            <MenuItem onSelect={onOpenChat} icon={<MessageSquarePlus size={14} strokeWidth={1.7} />}>{t("shell.newChat")}</MenuItem>
            {menu.onEdit && <MenuItem onSelect={menu.onEdit} icon={<Settings size={14} strokeWidth={1.7} />}>{t("sidebar.agentSettings")}</MenuItem>}
            {menu.onChangeLead && (
              <MenuItem onSelect={menu.onChangeLead} icon={<Crown size={14} strokeWidth={1.7} />}>{isLead ? t("sidebar.removeLead") : t("sidebar.makeLead")}</MenuItem>
            )}
            {grouping && (offersGroupWith || grouping.onRemove) && (
              <>
                <MenuSeparator />
                {offersGroupWith && (
                  <MenuSub label={t("groups.groupWith")} icon={<Layers size={14} strokeWidth={1.7} />}>
                    {grouping.groups.map((group) => (
                      <MenuItem key={`g${group.id}`} onSelect={() => grouping.onGroupWith({ kind: "group", id: group.id })} icon={<Layers size={14} strokeWidth={1.7} />}>
                        <span className="min-w-0 flex-1 truncate">{group.name}</span>
                        <span className="shrink-0 text-small text-muted">{group.agent_ids.length}</span>
                      </MenuItem>
                    ))}
                    {grouping.groups.length > 0 && grouping.agents.length > 0 && <MenuSeparator />}
                    {grouping.agents.map((other) => (
                      <MenuItem key={`a${other.id}`} onSelect={() => grouping.onGroupWith({ kind: "agent", id: other.id })} icon={<Avatar agentId={other.id} name={other.name} size="xs" />}>
                        <span className="min-w-0 flex-1 truncate">{other.name}</span>
                      </MenuItem>
                    ))}
                  </MenuSub>
                )}
                {grouping.onRemove && <MenuItem onSelect={grouping.onRemove} icon={<UserMinus size={14} strokeWidth={1.7} />}>{t("groups.removeFrom")}</MenuItem>}
              </>
            )}
            {menu.onDelete && (
              <>
                <MenuSeparator />
                <MenuItem onSelect={menu.onDelete} danger icon={<Trash2 size={14} strokeWidth={1.7} />}>{t("sidebar.deleteAgent")}</MenuItem>
              </>
            )}
          </Menu>
        </div>
      )}
    </li>
  );
}

// A small overline heading for a sidebar section ("AGENTS"), with an optional action at its end.
export function SectionHeading({ id, children, action }: { id?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-7 items-center justify-between pl-2.5 pr-1">
      <span id={id} className="truncate text-2xs font-semibold uppercase tracking-[0.06em] text-faint">{children}</span>
      {action}
    </div>
  );
}
