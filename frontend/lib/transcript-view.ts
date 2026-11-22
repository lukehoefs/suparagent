// Presentation rules for the transcript, with no runtime imports so node tests can load them.

type Keyed = { kind: string; key: string };

export type ToolRun<T> = { kind: "tool_run"; key: string; tools: T[] };

// Runs of three or more tool calls in a row are shown as one collapsible group so a busy turn
// does not bury the answer. One or two calls stay as single rows. Anything else in between
// (an approval, a message) ends a run.
export const MIN_RUN = 3;

export function groupToolRuns<T extends Keyed>(items: readonly T[]): (T | ToolRun<T>)[] {
  const out: (T | ToolRun<T>)[] = [];
  let run: T[] = [];
  const flush = () => {
    if (run.length >= MIN_RUN) out.push({ kind: "tool_run", key: `run-${run[0].key}`, tools: run });
    else out.push(...run);
    run = [];
  };
  for (const item of items) {
    if (item.kind === "tool") run.push(item);
    else {
      flush();
      out.push(item);
    }
  }
  flush();
  return out;
}

export function toolRunSummary(tools: readonly { state: string }[]): { total: number; running: number; failed: number } {
  return {
    total: tools.length,
    running: tools.filter((tool) => tool.state === "running").length,
    failed: tools.filter((tool) => tool.state === "error").length,
  };
}

// Message text as it should be spoken: code fences and Markdown marks are dropped, links keep
// their words.
export function spokenText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " code block ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_>#|~]/g, "")
    .replace(/^\s*[-+]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

type AnnounceItem = { kind: string; key: string; text?: string; incomplete?: boolean; status?: string };

// What the Announcer says, by i18n key ({text}: the answer's start). The English is the fallback
// for callers without a translator (tests); lib/locales/redesign-p4-extra.ts holds the same words.
type Say = (key: string, params?: Record<string, string | number>) => string;
const SPOKEN: Record<string, string> = {
  "transcript.announce.waiting": "Your agent is waiting for your approval.",
  "transcript.announce.failed": "The run failed.",
  "transcript.announce.replied": "Agent replied: {text}",
};
const english: Say = (key, params = {}) => (SPOKEN[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ""));

// What a screen reader should be told, once, about the newest thing that needs attention: an
// approval waiting, a finished answer, a failed run. The transcript itself is not a live
// region (it would re-read every tool tick); this picks the few events worth speaking. Give it the
// items without the system noise (withoutNoise), so a keep-alive's "ok" is never read out.
export function announcement(items: readonly AnnounceItem[], say: Say = english): { key: string; text: string } | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === "approval" && item.status === "pending") return { key: item.key, text: say("transcript.announce.waiting") };
    if (item.kind === "turn_end" && item.status === "failed") return { key: item.key, text: say("transcript.announce.failed") };
    if (item.kind === "assistant" && !item.incomplete && item.text) {
      const text = spokenText(item.text);
      return { key: item.key, text: say("transcript.announce.replied", { text: text.length > 240 ? `${text.slice(0, 240)}…` : text }) };
    }
  }
  return null;
}

// ------------------------------------------------------------------------------- system noise
// What the app does by itself shows as one dim line, not as messages: the cache keep-alive ping (a
// turn the app sends to keep the engine's prompt cache warm, and its "ok"), a reset session, earlier
// messages folded into a summary, a switch to the fallback engine, and memory recalled for a
// message. Consecutive noise folds into one row that opens to show each event. Noise is left out of
// what is announced, of where usage lines go, of reactions and of "the latest answer".

type NoiseItem = { kind: string; key: string; turnId?: number | null; system?: string; ts?: unknown; text?: string; status?: string };

const NOISE_KINDS = new Set(["session_reset", "compacted", "engine_switched", "recalled"]);
type NoiseKind = "session_reset" | "compacted" | "engine_switched" | "recalled";

export type NoiseGroup<T> = { kind: "noise"; key: string; items: T[] };

/** The turns the app sent itself (their opening message carries `system`). */
export function systemTurnIds(items: readonly NoiseItem[]): Set<number> {
  const turns = new Set<number>();
  for (const item of items) {
    if (item.kind === "user" && item.system && typeof item.turnId === "number") turns.add(item.turnId);
  }
  return turns;
}

/** Noise: a system event, or anything a system turn did. An approval never is: it needs a person. */
export function isNoise(item: NoiseItem, systemTurns: ReadonlySet<number>): boolean {
  if (NOISE_KINDS.has(item.kind)) return true;
  if (item.kind === "approval") return false;
  return typeof item.turnId === "number" && systemTurns.has(item.turnId);
}

/** The items with the noise left out. */
export function withoutNoise<T extends NoiseItem>(items: readonly T[]): T[] {
  const turns = systemTurnIds(items);
  return items.filter((item) => !isNoise(item, turns));
}

/** Each run of consecutive noise as one group, keyed by its first item (so the key holds while the
 * run grows and an open row stays open). Everything else is kept as it is, in order. */
export function collapseSystemNoise<T extends NoiseItem>(items: readonly T[]): (T | NoiseGroup<T>)[] {
  const turns = systemTurnIds(items);
  const out: (T | NoiseGroup<T>)[] = [];
  let group: NoiseGroup<T> | null = null;
  for (const item of items) {
    if (!isNoise(item, turns)) {
      group = null;
      out.push(item);
      continue;
    }
    if (!group) {
      group = { kind: "noise", key: `noise-${item.key}`, items: [] };
      out.push(group);
    }
    group.items.push(item);
  }
  return out;
}

/** Whether the turn running now is one the app sent itself (its typing and "working" stay quiet). */
export function systemTurnRunning(items: readonly NoiseItem[], runningTurnId: number | null): boolean {
  return runningTurnId !== null && systemTurnIds(items).has(runningTurnId);
}

export type KeepAliveEvent = { kind: "keep_alive"; key: string; ts: string | null; reply: string; ended: string | null };
export type NoiseEvent<T> = KeepAliveEvent | { kind: NoiseKind; key: string; item: T };

/** A noise group's events, oldest first, each keep-alive turn folded into one event: when it was
 * sent, what came back ("ok"), and how it ended (null while it runs). */
export function noiseEvents<T extends NoiseItem>(items: readonly T[]): NoiseEvent<T>[] {
  const out: NoiseEvent<T>[] = [];
  const pings = new Map<number, KeepAliveEvent>();
  for (const item of items) {
    if (NOISE_KINDS.has(item.kind)) {
      out.push({ kind: item.kind as NoiseKind, key: item.key, item });
      continue;
    }
    if (typeof item.turnId !== "number") continue;
    let ping = pings.get(item.turnId);
    if (!ping) {
      ping = { kind: "keep_alive", key: item.key, ts: typeof item.ts === "string" ? item.ts : null, reply: "", ended: null };
      pings.set(item.turnId, ping);
      out.push(ping);
    }
    if (item.kind === "assistant" && item.text) ping.reply = ping.reply ? `${ping.reply} ${item.text}` : item.text;
    if (item.kind === "turn_end") ping.ended = item.status ?? null;
  }
  return out;
}

/** The collapsed row's words: how many events, and of which kinds, most frequent first (ties keep
 * the order they first appeared in). */
export function noiseSummary(events: readonly { kind: string }[]): { count: number; kinds: { kind: string; count: number }[] } {
  const counts = new Map<string, number>();
  for (const event of events) counts.set(event.kind, (counts.get(event.kind) ?? 0) + 1);
  const kinds = [...counts].map(([kind, count]) => ({ kind, count }));
  kinds.sort((a, b) => b.count - a.count);
  return { count: events.length, kinds };
}

// The design's tool-call group: every run of tool calls (one or more in a row) is one card, and a
// decided approval for one of its calls shows on that call's row ("Allowed once") instead of as a
// card of its own. An approval matches the nearest call of the same tool that has none yet, before
// or after it. Anything else ends the run; an approval that matches no call stays a standalone item.
export type ToolGroup<T> = { kind: "tool_group"; key: string; tools: T[]; approvals: Record<string, T> };

type Step = Keyed & { name?: string; tool?: string; status?: string };

export function groupToolCalls<T extends Step>(items: readonly T[]): (T | ToolGroup<T>)[] {
  const out: (T | ToolGroup<T>)[] = [];
  let group: ToolGroup<T> | null = null;
  let waiting: T[] = []; // decided approvals seen before their call
  const flush = () => {
    if (group) out.push(group);
    out.push(...waiting);
    group = null;
    waiting = [];
  };
  for (const item of items) {
    if (item.kind === "tool") {
      if (!group) group = { kind: "tool_group", key: `group-${item.key}`, tools: [], approvals: {} };
      group.tools.push(item);
      const early = waiting.findIndex((approval) => approval.tool === item.name);
      if (early >= 0) {
        group.approvals[item.key] = waiting[early];
        waiting.splice(early, 1);
      }
      continue;
    }
    if (item.kind === "approval" && item.status !== "pending") {
      const open = group?.tools.slice().reverse().find((tool) => tool.name === item.tool && !group!.approvals[tool.key]);
      if (group && open) group.approvals[open.key] = item;
      else waiting.push(item);
      continue;
    }
    flush();
    out.push(item);
  }
  flush();
  return out;
}

// ------------------------------------------------------------------------------------- retry
type RetryItem = { kind: string; key: string; turnId?: number | null; text?: string; attachments?: readonly { id: string }[]; skills?: readonly string[]; status?: string };

export type RetryPlan = {
  // The turn being asked again, and the item that carries the Retry action: the turn's end when it
  // failed or was stopped, else its last written answer.
  turnId: number;
  anchor: string;
  // What is sent again: the person's message as they sent it (not a later steer), its attachments
  // by id and the skills they picked.
  prompt: { text: string; attachmentIds: string[]; skills: string[] };
};

/** Retry for the conversation's last turn, once it has ended: null while it runs, when it has no
 * message of the person's to send again, or when it ended with nothing to put the action on. Give
 * it the items without the system noise, so a keep-alive is never the "last turn". */
export function retryPlan(items: readonly RetryItem[]): RetryPlan | null {
  let turnId: number | null = null;
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === "user" && typeof item.turnId === "number") {
      turnId = item.turnId;
      break;
    }
  }
  if (turnId === null) return null;
  const prompt = items.find((item) => item.kind === "user" && item.turnId === turnId);
  const text = prompt?.text ?? "";
  if (!text.trim()) return null;
  const end = items.find((item) => item.kind === "turn_end" && item.turnId === turnId);
  if (!end) return null;
  let anchor: string | null = null;
  if (end.status === "failed" || end.status === "cancelled" || end.status === "interrupted") anchor = end.key;
  else {
    for (let i = items.length - 1; i >= 0 && anchor === null; i--) {
      const item = items[i];
      if (item.kind === "assistant" && item.turnId === turnId && item.text) anchor = item.key;
    }
  }
  if (anchor === null) return null;
  return {
    turnId,
    anchor,
    prompt: { text, attachmentIds: (prompt?.attachments ?? []).map((file) => file.id), skills: [...(prompt?.skills ?? [])] },
  };
}
