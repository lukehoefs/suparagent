"use client";

import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type CSSProperties } from "react";
import type { Thread } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/use-i18n";
import { rowStatus, threadName, type RowStatus } from "@/lib/sidebar";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/Menu";
import { StatusText } from "@/components/ui/StatusPill";
import { SELECTED } from "@/components/ui/control-styles";
import type { AvatarComputer, AvatarStatus } from "@/components/ui/Avatar";
import { useRowTime } from "./AgentRow";

export type RowActions = {
  onRename: (id: number, title: string) => void;
  onArchive: (id: number, archived: boolean) => void;
  onDelete: (id: number) => void;
};

// One conversation in Recent (a chat with no agent, or any archived one), drawn like an agent's row:
// the face (a chat glyph without an agent), the title and when it last moved, one line (the status
// word in its colour with its icon and what waits, else its last answer) and an unread dot. Its menu
// (the "…" in the time's place on hover, always shown on touch, or a right-click) renames, archives
// or deletes it; renaming and the delete question happen in place.
export function ThreadRow({
  thread,
  selected,
  agentName,
  status,
  unread = false,
  waitingLine,
  computer = null,
  actions,
  onNavigate,
  index = 0,
}: {
  thread: Thread;
  selected: boolean;
  agentName?: string;
  // Live state, known only for the open conversation until the list carries it.
  status: { working?: boolean; waiting?: boolean };
  // The conversation moved since it was last opened here.
  unread?: boolean;
  // What the conversation waits on, from the needs-you card ("Atlas wants to use fetch"), shown in
  // muted text beside the waiting word.
  waitingLine?: string;
  // The agent's computer, as the avatar badge.
  computer?: AvatarComputer;
  actions: RowActions;
  onNavigate?: () => void;
  // Its place in the list, for the shared entry motion's stagger (globals.css list-in).
  index?: number;
}) {
  const t = useT();
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // The rename field takes focus itself; the menu must not pull it back to its button.
  const keepFocus = useRef(false);
  const archived = thread.archived_at !== null;
  const at = thread.last_turn_at ?? thread.updated_at;
  const time = useRowTime(at);
  const shown: RowStatus = rowStatus({ ...status, unread, brokenSession: thread.session_state === "broken" });
  // A routine's run is named by its routine, as Today names it ("Production digest", not
  // "Production digest · Tue 17 Nov 07:35 PST"); the whole title stays in the tooltip.
  const { name: title, full: fullTitle } = threadName(thread.title);
  // The face's ring says what the line under the title says; a broken session is the error ring.
  const ring: AvatarStatus = shown === "waiting" ? "waiting" : shown === "working" ? "working" : shown === "reset" ? "error" : null;
  // The quiet line: its last answer (or prompt), else who it was with, and whether it is archived.
  const quiet = [thread.last_preview?.trim() || agentName, archived ? t("sidebar.archivedTag") : null].filter(Boolean).join(" · ");

  const startRename = () => {
    setDraft(thread.title ?? "");
    keepFocus.current = true;
    setRenaming(true);
  };

  const saveRename = () => {
    const title = draft.trim();
    setRenaming(false);
    if (title && title !== thread.title) actions.onRename(thread.id, title);
  };

  if (confirming) {
    return (
      <li className="flex flex-col gap-2 rounded-card border border-danger/40 bg-raised p-3 shadow-1">
        <p className="text-label font-semibold text-ink">{t("sidebar.deleteTitle")}</p>
        <p className="text-small text-muted">{t("sidebar.deleteBody")}</p>
        <div className="flex gap-2">
          <Button size="sm" variant="danger" onClick={() => { setConfirming(false); actions.onDelete(thread.id); }}>
            {t("common.delete")}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>{t("common.cancel")}</Button>
        </div>
      </li>
    );
  }

  if (renaming) {
    return (
      <li className="px-1 py-1">
        <input
          autoFocus
          value={draft}
          maxLength={200}
          aria-label={t("sidebar.renameLabel")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) saveRename();
            if (e.key === "Escape") setRenaming(false);
          }}
          onBlur={() => setRenaming(false)}
          className="h-8 w-full rounded-field border border-line-field bg-raised px-2.5 text-label text-ink focus-visible:border-focus focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-(--focus-halo) touch:h-touch"
        />
        <p className="px-1 pt-1 text-small text-muted">{t("sidebar.renameHint")}</p>
      </li>
    );
  }

  return (
    <li
      className="group relative animate-list-in"
      style={{ "--list-index": index } as CSSProperties}
      // Right-click and the ContextMenu key / Shift+F10 open the same menu as the "…" button.
      onContextMenu={(event) => { event.preventDefault(); setMenuOpen(true); }}
    >
      <Link
        href={`/chat?thread=${thread.id}`}
        onClick={onNavigate}
        aria-current={selected ? "page" : undefined}
        title={fullTitle ?? undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-card px-2 py-1.5 transition-colors duration-(--dur-fast) touch:py-2 touch:pr-11",
          selected ? SELECTED : "hover:bg-hover/60",
          archived && "text-muted",
        )}
      >
        <Avatar
          agentId={thread.agent_id ?? null}
          name={agentName}
          size="md"
          status={ring}
          computer={computer}
          computerLabel={computer === "on" ? t("chatPage.computerOn") : computer === "off" ? t("chatPage.computerOff") : undefined}
          edge={selected ? "selected" : "app"}
          className={archived ? "opacity-70" : undefined}
        />
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
          <span className={cn("col-start-1 row-start-1 truncate text-sm leading-[18px]", archived ? "font-medium text-muted" : unread ? "font-semibold text-ink" : "font-medium text-ink")}>
            {title || t("sidebar.untitled")}
          </span>
          {shown === "waiting" ? (
            // The status word in its colour with its clock, then what waits, in muted text.
            <span title={waitingLine} className="col-start-1 row-start-2 flex min-w-0 items-center text-small leading-[18px]">
              {/* The word is never cut; what waits gives way (down to nothing on a narrow row). */}
              <StatusText status="waiting" className="max-w-full shrink-0 font-medium">{t("status.waiting")}</StatusText>
              {waitingLine && <span className="min-w-0 truncate text-muted before:mx-1 before:content-['·']">{waitingLine}</span>}
            </span>
          ) : shown === "working" ? (
            <StatusText status="running" className="col-start-1 row-start-2 font-medium leading-[18px]">{t("status.working")}</StatusText>
          ) : shown === "reset" ? (
            <StatusText status="denied" className="col-start-1 row-start-2 font-medium leading-[18px]">{t("status.reset")}</StatusText>
          ) : (
            <span className="col-start-1 row-start-2 truncate text-small leading-[18px] text-muted">{quiet || " "}</span>
          )}
          {time && (
            <time
              dateTime={at}
              title={time.full}
              className={cn(
                "col-start-2 row-start-1 justify-self-end text-2xs leading-[18px] text-faint tabular-nums",
                !menuOpen && "transition-opacity duration-(--dur-fast) group-focus-within:opacity-0 group-hover:opacity-0 touch:opacity-100",
                menuOpen && "invisible",
              )}
            >
              {time.short}
            </time>
          )}
          {unread && <span role="img" aria-label={t("status.unread")} className="col-start-2 row-start-2 size-2 justify-self-end rounded-full bg-accent" />}
        </span>
      </Link>

      {/* Shown on hover or focus (the selected row too), in the time's place; always on touch. */}
      <div className={cn("absolute right-1.5 top-[3px] touch:right-1 touch:top-1/2 touch:-translate-y-1/2", !menuOpen && "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 touch:opacity-100")}>
        <Menu
          open={menuOpen}
          onOpenChange={setMenuOpen}
          trigger={
            <button
              type="button"
              aria-label={t("sidebar.rowActions")}
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-inner text-muted hover:bg-hover hover:text-ink touch:size-9"
            >
              <MoreHorizontal size={15} strokeWidth={1.7} aria-hidden="true" />
            </button>
          }
          onCloseAutoFocus={(event) => {
            if (keepFocus.current) {
              event.preventDefault();
              keepFocus.current = false;
            }
          }}
        >
          <MenuItem onSelect={startRename} icon={<Pencil size={14} strokeWidth={1.7} />}>{t("sidebar.rename")}</MenuItem>
          <MenuItem
            onSelect={() => actions.onArchive(thread.id, !archived)}
            icon={archived ? <ArchiveRestore size={14} strokeWidth={1.7} /> : <Archive size={14} strokeWidth={1.7} />}
          >
            {archived ? t("sidebar.unarchive") : t("sidebar.archive")}
          </MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={() => setConfirming(true)} danger icon={<Trash2 size={14} strokeWidth={1.7} />}>{t("sidebar.deleteAsk")}</MenuItem>
        </Menu>
      </div>
    </li>
  );
}
