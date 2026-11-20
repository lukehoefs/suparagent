// Rules for the sidebar's lists. Its runtime imports are other pure rules files, so node tests
// can load it.

import { toolDisplayName } from "./approval-card.ts";
import { routineLabel, runThreadName } from "./today.ts";

type ThreadLike = { id: number; agent_id?: number | null; archived_at: string | null; updated_at: string };
type AgentLike = { id: number; name: string; pinned?: boolean; archived_at: string | null };

// Where an agent's row in the sidebar leads: its most recently active conversation that is not
// archived, or a new chat started with it when it has none.
export function agentTarget(threads: readonly ThreadLike[] | null, agentId: number): { kind: "thread"; id: number } | { kind: "new" } {
  let best: ThreadLike | null = null;
  for (const thread of threads ?? []) {
    if (thread.agent_id !== agentId || thread.archived_at !== null) continue;
    if (best === null || Date.parse(thread.updated_at) > Date.parse(best.updated_at)) best = thread;
  }
  return best ? { kind: "thread", id: best.id } : { kind: "new" };
}

// The agents to list: archived ones left out, pinned first, then by name (case-insensitive).
export function sidebarAgents<T extends AgentLike>(agents: readonly T[] | null): T[] {
  return (agents ?? [])
    .filter((agent) => agent.archived_at === null)
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/**
 * The name a conversation is listed by (Recent, the command palette). A routine's run is titled
 * "<routine> · <when it was due>", and a task's own routine "Task #3: <task>": it is listed by the
 * routine's or task's name, as Today names it (lib/today.ts). `full` is the whole title when the
 * name is shorter, for a tooltip and for searching; null otherwise.
 */
export function threadName(title: string | null | undefined): { name: string | null; full: string | null } {
  const run = runThreadName(title);
  if (run === null) return { name: title?.trim() ? title : null, full: null };
  return { name: routineLabel(run), full: title ?? null };
}

export type RowStatus = "waiting" | "working" | "reset" | "unread" | null;

// What a row shows when several things are true at once. Waiting on the person outranks
// everything because only they can move it on; a conversation that needs a new session is
// next to useless until fixed; unread is the quietest, shown alone only when nothing else is.
export function rowStatus(state: { waiting?: boolean; working?: boolean; brokenSession?: boolean; unread?: boolean }): RowStatus {
  if (state.waiting) return "waiting";
  if (state.working) return "working";
  if (state.brokenSession) return "reset";
  if (state.unread) return "unread";
  return null;
}

// Unread alongside a louder status gets its own small accent dot next to it.
export function showsUnreadDot(status: RowStatus, unread: boolean): boolean {
  return unread && status !== null && status !== "unread";
}

// The short default Recent list: the newest `limit` conversations, plus any that need attention
// (kept by `keep`), in their original order. `showAll` lifts the limit.
export function recentVisible<T extends { id: number }>(threads: readonly T[], limit: number, keep: (thread: T) => boolean, showAll: boolean): T[] {
  if (showAll || threads.length <= limit) return [...threads];
  let plain = 0;
  return threads.filter((thread) => {
    if (keep(thread)) return true;
    plain += 1;
    return plain <= limit;
  });
}

type AttentionRow = { kind: string; title: string; thread_id: number | null };

// What a conversation waits on the person for: a tool call to approve or a question to answer.
// Only the person can move these on. The "Waiting for you" count is Today's list (lib/today.ts
// waitingItems, read through components/shell/useWaiting.ts), which holds these and what stops
// an agent (engines, routines to fix); tasks due are Today's own card, never waiting here.
const WAITING_KINDS = new Set(["approval", "question"]);

export function waitingRows<T extends AttentionRow>(rows: readonly T[] | null | undefined): T[] {
  return (rows ?? []).filter((row) => WAITING_KINDS.has(row.kind));
}

/**
 * One status for every agent (design FINAL.md section 8), the same word and ring wherever the agent
 * shows: working (an answer is running), waiting (on you: a call to approve or a question), error
 * (its newest conversation failed or needs a new session, or an engine row names it) and idle
 * (nothing of that, and the page knows what runs, so idle is a fact rather than a guess).
 */
export type AgentStatus = "working" | "waiting" | "idle" | "error";

// The fields of a conversation the status and the rows read. GET /threads fills the last three
// (lib/api.ts Thread); an older server leaves them out, and nothing is then claimed from them.
type StatusThreadLike = {
  id: number;
  agent_id?: number | null;
  archived_at?: string | null;
  updated_at?: string;
  session_state?: string;
  last_turn_status?: string | null;
};

const time = (iso: string | null | undefined): number => {
  const ms = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
};

/** Each agent's newest conversation that is not archived (the one agentTarget opens), by agent id. */
export function newestThreads<T extends StatusThreadLike>(threads: readonly T[] | null | undefined): Map<number, T> {
  const out = new Map<number, T>();
  for (const thread of threads ?? []) {
    if (thread.agent_id == null || thread.archived_at != null) continue;
    const best = out.get(thread.agent_id);
    if (best === undefined || time(thread.updated_at) > time(best.updated_at)) out.set(thread.agent_id, thread);
  }
  return out;
}

/** A conversation that stopped on a failure: its last answer failed, or its session must be reset. */
export function threadFailed(thread: Pick<StatusThreadLike, "session_state" | "last_turn_status">): boolean {
  return thread.last_turn_status === "failed" || thread.session_state === "broken";
}

// Needs-you rows that say an agent cannot go on: its engine is signed out, out of credit or at its
// usage limit, or it failed the same way again and again.
const ERROR_KINDS = new Set(["signed_out", "out_of_credit", "usage_limit", "repeated_failure"]);

/** The agents an engine or repeated-failure row names: by its agent, else by its conversation. */
export function errorAgentIds(
  rows: readonly { kind: string; thread_id: number | null; agent_id?: number | null }[] | null | undefined,
  threads: readonly { id: number; agent_id?: number | null }[] | null | undefined,
): Set<number> {
  const agentOf = new Map((threads ?? []).map((thread) => [thread.id, thread.agent_id ?? null]));
  const ids = new Set<number>();
  for (const row of rows ?? []) {
    if (!ERROR_KINDS.has(row.kind)) continue;
    const agentId = row.agent_id ?? (row.thread_id === null ? null : agentOf.get(row.thread_id) ?? null);
    if (agentId != null) ids.add(agentId);
  }
  return ids;
}

/**
 * Each agent's status, from what this page knows for certain: the open conversation's live state,
 * the conversations that wait on the person (`waitingThreadIds`), those with an answer running now
 * (`workingThreadIds`, GET /today/running), the agents an engine row names (`errorAgentIds`), and
 * each agent's newest conversation (a failed last answer or a broken session is an error).
 * Waiting beats working (only the person can move it on), working beats error (it is going again),
 * and error beats idle. `idleAgentIds`: the agents to call idle when nothing else holds; pass them
 * only while what runs is known (the running answers were read), never as a guess.
 */
export function agentActivities(input: {
  live: { agentId: number | null; working: boolean; waiting: boolean };
  threads: readonly StatusThreadLike[] | null;
  waitingThreadIds: Iterable<number>;
  workingThreadIds?: Iterable<number>;
  errorAgentIds?: Iterable<number>;
  idleAgentIds?: Iterable<number> | null;
}): Map<number, AgentStatus> {
  const out = new Map<number, AgentStatus>();
  const agentOf = new Map((input.threads ?? []).map((thread) => [thread.id, thread.agent_id ?? null]));
  for (const threadId of input.waitingThreadIds) {
    const agentId = agentOf.get(threadId);
    if (agentId != null) out.set(agentId, "waiting");
  }
  for (const threadId of input.workingThreadIds ?? []) {
    const agentId = agentOf.get(threadId);
    if (agentId != null && !out.has(agentId)) out.set(agentId, "working");
  }
  const { agentId, working, waiting } = input.live;
  if (agentId !== null) {
    if (waiting) out.set(agentId, "waiting");
    else if (working && out.get(agentId) !== "waiting") out.set(agentId, "working");
  }
  for (const id of input.errorAgentIds ?? []) if (!out.has(id)) out.set(id, "error");
  for (const [id, thread] of newestThreads(input.threads)) {
    // The open conversation's own live state is newer than the list's last answer.
    if (!out.has(id) && threadFailed(thread) && !(id === agentId && working)) out.set(id, "error");
  }
  for (const id of input.idleAgentIds ?? []) if (!out.has(id)) out.set(id, "idle");
  return out;
}

// The thread fields an agent's row reads, on top of the status ones.
type RowThreadLike = StatusThreadLike & { title: string | null; updated_at: string; last_preview?: string | null; last_turn_at?: string | null };

/** What an agent's row says under its name: what waits on you, else the last answer (or prompt), else
 * the conversation's name; null with no conversation. */
export type AgentLine =
  | { kind: "waiting"; title: string; tool: string | null }
  | { kind: "preview"; text: string }
  | { kind: "title"; text: string };

export type AgentRow<A, T> = {
  agent: A;
  // The conversation the row opens: the newest one that waits on you, else the newest one; null
  // starts a new chat.
  thread: T | null;
  line: AgentLine | null;
  // When that conversation last moved (its last answer, else its last change), ISO; null without one.
  at: string | null;
  // How many of the agent's conversations moved since they were last opened here.
  unread: number;
  status: AgentStatus | null;
};

/**
 * The sidebar's agent rows, in the order given (lib/agent-groups.ts listTiles orders them): for each
 * agent the conversation it opens, the line under its name, when that moved, the unread count and
 * the status (agentActivities). `waiting` is waitingByThread's map, `unread` the unread thread ids.
 */
export function agentRows<A extends { id: number }, T extends RowThreadLike>(
  agents: readonly A[],
  threads: readonly T[] | null | undefined,
  known: { statuses: ReadonlyMap<number, AgentStatus>; waiting: ReadonlyMap<number, WaitingLine>; unread: ReadonlySet<number> },
): AgentRow<A, T>[] {
  const newest = newestThreads(threads);
  const waitingOf = new Map<number, T>();
  const unread = new Map<number, number>();
  for (const thread of threads ?? []) {
    if (thread.agent_id == null || thread.archived_at != null) continue;
    if (known.unread.has(thread.id)) unread.set(thread.agent_id, (unread.get(thread.agent_id) ?? 0) + 1);
    if (!known.waiting.has(thread.id)) continue;
    const best = waitingOf.get(thread.agent_id);
    if (best === undefined || time(thread.updated_at) > time(best.updated_at)) waitingOf.set(thread.agent_id, thread);
  }
  return agents.map((agent) => {
    const thread = waitingOf.get(agent.id) ?? newest.get(agent.id) ?? null;
    let line: AgentLine | null = null;
    const waiting = thread ? known.waiting.get(thread.id) : undefined;
    if (waiting) line = { kind: "waiting", ...waiting };
    else if (thread?.last_preview?.trim()) line = { kind: "preview", text: thread.last_preview.trim() };
    else if (thread) {
      const name = threadName(thread.title).name;
      if (name) line = { kind: "title", text: name };
    }
    return {
      agent,
      thread,
      line,
      at: thread ? thread.last_turn_at ?? thread.updated_at : null,
      unread: unread.get(agent.id) ?? 0,
      status: known.statuses.get(agent.id) ?? null,
    };
  });
}

/** A row's time, short as chat lists put it ("now", "4m", "2h", "Yesterday", "Tue", "3 Nov"). */
export type CompactTime =
  | { kind: "now" }
  | { kind: "minutes" | "hours"; n: number }
  | { kind: "yesterday" }
  | { kind: "weekday" | "date" | "year"; at: number };

export function compactTime(iso: string | null | undefined, now: number = Date.now()): CompactTime | null {
  const then = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(then)) return null;
  const diff = now - then;
  if (diff < 60_000) return { kind: "now" }; // also a slightly-ahead clock
  if (diff < 3_600_000) return { kind: "minutes", n: Math.floor(diff / 60_000) };
  const day = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((day(now) - day(then)) / 86_400_000);
  if (days <= 0) return { kind: "hours", n: Math.max(1, Math.floor(diff / 3_600_000)) };
  if (days === 1) return { kind: "yesterday" };
  if (days < 7) return { kind: "weekday", at: then };
  return { kind: new Date(then).getFullYear() === new Date(now).getFullYear() ? "date" : "year", at: then };
}

/** The compact time in a language: Intl's narrow units and dates, with the two words given. */
export function formatCompactTime(value: CompactTime, locale: string, words: { now: string; yesterday: string }): string {
  switch (value.kind) {
    case "now": return words.now;
    case "yesterday": return words.yesterday;
    case "minutes": return new Intl.NumberFormat(locale, { style: "unit", unit: "minute", unitDisplay: "narrow" }).format(value.n);
    case "hours": return new Intl.NumberFormat(locale, { style: "unit", unit: "hour", unitDisplay: "narrow" }).format(value.n);
    case "weekday": return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(value.at);
    case "date": return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(value.at);
    case "year": return new Intl.DateTimeFormat(locale, { year: "numeric", month: "short" }).format(value.at);
  }
}

// An answer running now (GET /today/running) and the tool calls it waits on.
type RunningCall = { id: string; tool: string; summary: string | null };
type RunningLike = { thread_id: number; approvals: readonly RunningCall[] };

// The conversations with an answer running now that waits for nothing: those show as working.
// One that waits on a call is in the needs-you card, and waiting outranks working anyway.
export function workingThreadIds(running: readonly RunningLike[] | null | undefined): Set<number> {
  return new Set((running ?? []).filter((turn) => turn.approvals.length === 0).map((turn) => turn.thread_id));
}

/**
 * The tool an approval row waits on, by the name the person knows ("searxng_web_search", not the
 * MCP alias): the row's own `tool` when the server sends it, else that call among the running
 * answers (matched by the row's key, "approval:<id>"). null for any other row, or when the tool is
 * not known; the row's own title is shown then.
 */
export function waitingTool(
  row: { kind: string; key?: string; title: string; tool?: string | null },
  running: readonly RunningLike[] | null | undefined,
): string | null {
  if (row.kind !== "approval") return null;
  if (row.tool) return toolDisplayName(row.tool, row.title);
  const id = row.key?.startsWith("approval:") ? row.key.slice("approval:".length) : "";
  if (!id) return null;
  for (const turn of running ?? []) {
    const call = turn.approvals.find((item) => item.id === id);
    if (call) return toolDisplayName(call.tool, call.summary);
  }
  return null;
}

export type WaitingLine = { title: string; tool: string | null };

// A conversation's waiting line, from the first row that names it: the tool an approval waits on
// (shown as "Atlas wants to use searxng_web_search" once the agent is known), and the row's title.
// While the answers running now are known, the calls come from them, as Today counts them
// (lib/today.ts waitingItems): a call asked since the rows were read shows, and one answered since
// does not.
export function waitingByThread(
  rows: readonly (AttentionRow & { key?: string; tool?: string | null })[] | null | undefined,
  running?: readonly RunningLike[] | null,
): Map<number, WaitingLine> {
  const map = new Map<number, WaitingLine>();
  for (const turn of running ?? []) {
    const call = turn.approvals[0];
    if (call && !map.has(turn.thread_id)) map.set(turn.thread_id, { title: call.summary || call.tool, tool: toolDisplayName(call.tool, call.summary) });
  }
  for (const row of waitingRows(rows)) {
    if (running && row.kind === "approval") continue;
    if (row.thread_id !== null && !map.has(row.thread_id)) map.set(row.thread_id, { title: row.title, tool: waitingTool(row, running) });
  }
  return map;
}

// True while a scrolled list has more below its visible end (the sidebar then fades its bottom
// edge, so a row cut there reads as "scroll for more" rather than as broken).
export function hasMoreBelow(box: { scrollTop: number; scrollHeight: number; clientHeight: number }): boolean {
  return box.scrollHeight - box.clientHeight - box.scrollTop > 1;
}

export type PersonRole = "owner" | "admin" | "member" | "viewer";
type SessionLike = { kind: string; scopes: readonly string[]; label: string | null; role?: PersonRole | null; display_name?: string | null };

// Whoever is signed in has no name on the session (the owner on this computer, the desktop app):
// the owner's name is in their profile, which an owner or admin may read (as Today's greeting does).
export function wantsProfileName(session: SessionLike | null): boolean {
  if (session?.display_name?.trim()) return false;
  return session === null || session.scopes.includes("admin");
}

/**
 * The person the sidebar footer names: the session's own name, else the owner's profile name,
 * else the session's label; null when none is known (the footer then says "You"). The role is the
 * session's, else the owner's when this computer's owner is acting (no session, or the desktop app
 * or this machine trusted with admin rights and no person behind it).
 */
export function signedInPerson(session: SessionLike | null, profileName: string | null): { name: string | null; role: PersonRole | null } {
  const own = session?.display_name?.trim() || null;
  const profile = wantsProfileName(session) ? profileName?.trim() || null : null;
  const name = own ?? profile ?? (session?.label?.trim() || null);
  const ownerHere = session === null || ((session.kind === "loopback" || session.kind === "desktop") && session.scopes.includes("admin"));
  return { name, role: session?.role ?? (ownerHere ? "owner" : null) };
}

// The avatar grid: pinned agents; with none pinned, the first agents of the list. At most `limit`.
export function gridAgents<T extends AgentLike>(listed: readonly T[], limit = 6): { agents: T[]; pinned: boolean } {
  const pinned = listed.filter((agent) => agent.pinned);
  return pinned.length > 0 ? { agents: pinned.slice(0, limit), pinned: true } : { agents: listed.slice(0, limit), pinned: false };
}

// The computer badge for an agent: on while its computer runs, off when it has one that is not
// running, none when it has no computer (state "missing" means it was never made).
export function computerBadge(state: string | null | undefined): "on" | "off" | null {
  if (!state || state === "missing" || state === "deleting") return null;
  return state === "running" ? "on" : "off";
}

// The badge for an agent's cloud computer (GET /agents remote_computer): on while its gateway
// answers, off (slashed) when it is offline, needs its key or is turned off. An agent with no cloud
// computer shows its own computer's badge (a Docker computer on a local install), else none.
export function agentComputerBadge(
  remote: { state: string } | null | undefined,
  localState: string | null | undefined,
): "on" | "off" | null {
  if (remote) return remote.state === "online" ? "on" : "off";
  return computerBadge(localState);
}
