"use client";

// The lists the app frame shows (the sidebar's agents and conversations, the team, the computers'
// states and what needs you), read through the client cache (lib/use-swr.ts) under fixed keys
// (lib/shell-keys.ts). AppShell, the chat and any page share one answer and one read per list, so a
// move between pages shows the last answer at once and refreshes it in the background. Use these
// hooks for these lists rather than a useSwr of your own, so the keys stay one.
//
//   const { session } = useSession();
//   const agents = useShellAgents(session);            // .data: Agent[] | null (null: no agents API)
//   const threads = useShellThreads(session, false);   // read again every 15 s while the tab shows
//   agents.mutate((list) => list?.map(...) ?? list);   // optimistic; reads in flight are dropped
//   agents.refresh();                                   // after a write: read again at once
//
// The agents and the recent conversations are also kept in localStorage (scoped, size-capped,
// cleared at sign-out: lib/swr.ts), so the frame appears at once after a reload too. What needs you
// and the computers' states are owner and admin reads; after a failed read they say nothing rather
// than an old answer ("unknown is unknown"), as before. useRunningTurns and useWaiting keep their own
// stores (components/shell).

import { useCallback, useEffect, useMemo } from "react";
import { picturesListUnavailable, prunePictures } from "@/components/ui/AvatarPictures";
import { api, ApiError, type Agent, type Computer, type Thread } from "@/lib/api";
import { collaboration, type TeamState } from "@/lib/collaboration";
import type { NeedsYouRow, NeedsYouSnapshot } from "@/lib/needs-you";
import type { SessionInfo } from "@/lib/session";
import { ATTENTION_EVERY_MS, shellKeys, THREADS_EVERY_MS, type ShellKeys } from "@/lib/shell-keys";
import { swr } from "@/lib/swr";
import { useSwr, type SwrResult } from "@/lib/use-swr";

export type ShellRead<T> = SwrResult<T> & {
  // Reads again at once after a write, dropping a read already in flight (it may predate the write).
  refresh: () => void;
};

function useKeys(session: SessionInfo | null): ShellKeys {
  return useMemo(() => shellKeys(session), [session]);
}

function useRefresh(prefix: string | null): () => void {
  return useCallback(() => {
    if (prefix !== null) swr.invalidate(prefix);
  }, [prefix]);
}

// Every agent, archived ones included (the sidebar, the roster and the pickers filter). An older
// backend without agents answers 404: that is null, "no agents here", never an error. Each fresh list
// also tells the picture store which agents exist (components/ui/AvatarPictures.ts).
function pruneWith(list: readonly Agent[]): void {
  prunePictures(list.map((agent) => ({ id: agent.id, created_at: agent.created_at, has_avatar: agent.has_avatar })));
}

async function readAgents(): Promise<Agent[] | null> {
  try {
    const list = await api.listAgents(true);
    pruneWith(list);
    return list;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      picturesListUnavailable();
      return null;
    }
    throw err;
  }
}

/** The workspace's agents (GET /agents?include_archived=true); kept in localStorage too. */
export function useShellAgents(session: SessionInfo | null, enabled = true): ShellRead<Agent[] | null> {
  const keys = useKeys(session);
  const key = enabled ? keys.agents : null;
  const read = useSwr(key, readAgents, { persist: true });
  // The list kept in localStorage is shown before any read: tell the picture store about it too, or
  // the avatars it draws would ask for pictures of agents the list says have none (a 404 each).
  // Declared here, this runs before the caller's own setPicturesEnabled effect (AppShell, ChatApp),
  // which reads the pictures the avatars asked for.
  const listed = read.data;
  useEffect(() => {
    if (Array.isArray(listed)) pruneWith(listed);
  }, [listed]);
  const refresh = useRefresh(key);
  return { ...read, refresh };
}

/**
 * The conversations, newest first, without or with the archived ones (GET /threads), read again
 * every 15 s while the tab shows. The recent list is kept in localStorage too; refresh() reads both.
 */
export function useShellThreads(session: SessionInfo | null, archived: boolean, enabled = true): ShellRead<Thread[]> {
  const keys = useKeys(session);
  const key = enabled ? keys.threads(archived) : null;
  const read = useSwr(key, () => api.listThreads(archived), { persist: !archived, refreshMs: THREADS_EVERY_MS });
  const refresh = useRefresh(enabled ? keys.threads(false) : null);
  return { ...read, refresh };
}

/** The team: its lead, members and limits (GET /team). Callers decide what a failed read shows. */
export function useShellTeam(session: SessionInfo | null, enabled = true): ShellRead<TeamState> {
  const keys = useKeys(session);
  const key = enabled ? keys.team : null;
  const read = useSwr(key, () => collaboration.team());
  const refresh = useRefresh(key);
  return { ...read, refresh };
}

/**
 * The computers (GET /computers, owner and admin: pass `enabled` false for anyone else), read again
 * every minute; `states` is each agent's computer state for the sidebar's badges. Null while unknown,
 * and after a failed read.
 */
export function useShellComputers(session: SessionInfo | null, enabled: boolean): ShellRead<Computer[]> & { states: Map<number, string> | null } {
  const keys = useKeys(session);
  const key = enabled ? keys.computers : null;
  const read = useSwr(key, () => api.listComputers(), { refreshMs: ATTENTION_EVERY_MS, keepOnError: false });
  const refresh = useRefresh(key);
  const list = read.data;
  const states = useMemo(() => (list ? new Map(list.map((computer) => [computer.agent_id, computer.state])) : null), [list]);
  return { ...read, refresh, states };
}

/**
 * What needs the person (GET /needs-you, owner and admin: pass `enabled` false for anyone else),
 * read again every minute; `rows` are its items. Null while unknown, and after a failed read.
 */
export function useShellAttention(session: SessionInfo | null, enabled: boolean): ShellRead<NeedsYouSnapshot> & { rows: NeedsYouRow[] | null } {
  const keys = useKeys(session);
  const key = enabled ? keys.attention : null;
  const read = useSwr(key, () => api.peekNeedsYou(), { refreshMs: ATTENTION_EVERY_MS, keepOnError: false });
  const refresh = useRefresh(key);
  return { ...read, refresh, rows: read.data?.items ?? null };
}
