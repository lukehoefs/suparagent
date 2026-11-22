// Rules for the chat page (design: Chat.html): the header's engine pill and status note, the
// tool-call rows (main argument, result count, duration), where a turn's usage line goes, and
// whether the live computer panel is open for an agent. Pure: no React, no network, so node
// tests can load it. Keys are i18n message keys (lib/locales/chat-page-extra.ts).

type EngineLike = {
  label: string;
  version?: string | null;
  available?: boolean;
  default_model?: string | null;
  models?: readonly { id: string; label: string; default?: boolean }[];
  capabilities?: { tools?: boolean };
};

/** The model's name as the engine lists it: the chosen model, else the engine's default; null
 * when neither is known (the pill then names the engine alone). */
export function modelName(engine: EngineLike | undefined, model: string | null): string | null {
  const models = engine?.models ?? [];
  if (model) return models.find((item) => item.id === model)?.label ?? model;
  const fallback = models.find((item) => item.default) ?? models.find((item) => item.id === engine?.default_model);
  return fallback?.label ?? engine?.default_model ?? null;
}

/** The header's quiet engine pill: "OpenRouter · Claude Opus 4", or the engine alone. */
export function enginePillText(engineLabel: string, model: string | null): string {
  return model ? `${engineLabel} · ${model}` : engineLabel;
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** What used to sit beside the header as "Ready · chat only": the engine's version (or whether
 * it is ready), "chat only" when it cannot use tools, and how the agent asks before acting.
 * Now the status pill's hint. Null when nothing is known. */
export function engineNote(t: Translate, engine: EngineLike | undefined, approvalMode: string | null): string | null {
  const parts: string[] = [];
  if (engine) {
    parts.push(engine.available === false ? t("header.unavailable") : engine.version || t("header.ready"));
    if (engine.capabilities && engine.capabilities.tools === false) parts.push(t("header.chatOnly"));
  }
  if (approvalMode) parts.push(approvalMode);
  return parts.length ? parts.join(" · ") : null;
}

// The input keys that name what a call is about, most telling first.
const MAIN_KEYS = ["query", "q", "search", "search_query", "url", "uri", "command", "cmd", "file_path", "path", "pattern", "prompt", "text", "message", "name", "title"];
const MAX_ARGUMENT = 160;

function oneLine(value: string): string {
  const line = value.replace(/\s+/g, " ").trim();
  return line.length > MAX_ARGUMENT ? `${line.slice(0, MAX_ARGUMENT - 1)}…` : line;
}

/** The main argument of a tool call, as the row shows it: the value of its most telling input
 * field ("freight capacity November", a URL, a command). For a built-in tool without one, the
 * engine's own summary. Null when there is nothing short to show. An MCP tool's summary names
 * the server, not the call, so it is never used. */
export function toolArgument(tool: string, input: unknown, summary: string | null | undefined): string | null {
  if (input && typeof input === "object" && !Array.isArray(input)) {
    const fields = input as Record<string, unknown>;
    for (const key of MAIN_KEYS) {
      const value = fields[key];
      if (typeof value === "string" && value.trim()) return oneLine(value);
    }
    for (const value of Object.values(fields)) {
      if (typeof value === "string" && value.trim()) return oneLine(value);
    }
  } else if (typeof input === "string" && input.trim()) {
    return oneLine(input);
  }
  if (!tool.startsWith("mcp__") && summary && summary.trim()) return oneLine(summary);
  return null;
}

/** Web addresses read better without quotes around them. */
export function isAddress(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text);
}

const LIST_KEYS = ["results", "items", "data", "entries", "hits", "files", "matches", "rows"];

function listLength(value: unknown): number | null {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === "object") {
    for (const key of LIST_KEYS) {
      const list = (value as Record<string, unknown>)[key];
      if (Array.isArray(list)) return list.length;
    }
  }
  return null;
}

/** How many results a call returned, when its output says so plainly: a JSON list, or an object
 * with one ("results", "items", ...), also inside an MCP text reply. Null otherwise: the row then
 * shows no count rather than a guess. */
export function toolResultCount(output: string | null | undefined): number | null {
  const text = (output ?? "").trim();
  if (!text || (text[0] !== "[" && text[0] !== "{")) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const direct = listLength(parsed);
  if (direct !== null) return direct;
  // An MCP reply: {"content": [{"type": "text", "text": "<JSON>"}]}.
  const content = parsed && typeof parsed === "object" ? (parsed as { content?: unknown }).content : null;
  if (Array.isArray(content) && content.length === 1) {
    const part = content[0] as { type?: unknown; text?: unknown };
    if (part && part.type === "text" && typeof part.text === "string") return toolResultCount(part.text);
  }
  return null;
}

/** How long a finished call ran, in milliseconds: from when it started (or, when it waited for
 * an answer, from when that answer came) to when it finished. Null while it runs, when a time is
 * missing, or when the times disagree. */
export function toolDurationMs(
  tool: { state: string; startedAt?: string; endedAt?: string },
  approval?: { resolvedAt?: string } | null,
): number | null {
  if ((tool.state !== "done" && tool.state !== "error") || !tool.startedAt || !tool.endedAt) return null;
  const started = Date.parse(tool.startedAt);
  const ended = Date.parse(tool.endedAt);
  const answered = approval?.resolvedAt ? Date.parse(approval.resolvedAt) : Number.NaN;
  if (!Number.isFinite(started) || !Number.isFinite(ended)) return null;
  const from = Number.isFinite(answered) && answered > started && answered <= ended ? answered : started;
  const ms = ended - from;
  return ms >= 0 ? ms : null;
}

/** "0.4s", "12s", "1m 5s" in the reader's language (Intl unit names, no words of our own). */
export function formatToolDuration(ms: number, locale: string): string {
  const unit = (value: number, name: "second" | "minute", digits = 0) =>
    new Intl.NumberFormat(locale, { style: "unit", unit: name, unitDisplay: "narrow", maximumFractionDigits: digits }).format(value);
  const seconds = ms / 1000;
  if (seconds < 10) return unit(Math.max(0.1, Math.round(seconds * 10) / 10), "second", 1);
  if (seconds < 60) return unit(Math.round(seconds), "second");
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest ? `${unit(minutes, "minute")} ${unit(rest, "second")}` : unit(minutes, "minute");
}

type TurnItem = { kind: string; key: string; turnId?: number | null; text?: string };

/** Where each turn's usage line goes: under the turn's last written answer, so it shows with that
 * answer's copy and like buttons. A turn with no answer keeps it on its own line. Returns the
 * answer's key by turn id. */
export function usageHomes(items: readonly TurnItem[]): Map<number, string> {
  const homes = new Map<number, string>();
  for (const item of items) {
    if (item.kind === "assistant" && typeof item.turnId === "number" && item.text) homes.set(item.turnId, item.key);
  }
  return homes;
}

// The live computer panel beside the chat, remembered per agent on this device. Open unless it
// was closed for that agent.
export const COMPUTER_PANEL_PREFIX = "lukethomas.chat.computerPanel.";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function computerPanelOpen(storage: () => StorageLike, agentId: number): boolean {
  try {
    return storage().getItem(`${COMPUTER_PANEL_PREFIX}${agentId}`) !== "closed";
  } catch {
    return true;
  }
}

export function saveComputerPanel(storage: () => StorageLike, agentId: number, open: boolean): boolean {
  try {
    storage().setItem(`${COMPUTER_PANEL_PREFIX}${agentId}`, open ? "open" : "closed");
    return true;
  } catch {
    return false;
  }
}

/** An audio link as its chip shows it: the host and path, shortened ("example.com/ep/12.mp3"). */
export function linkLabel(url: string, max = 48): string {
  const text = url.trim();
  let shown = text;
  try {
    const parsed = new URL(text);
    shown = `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    // Not a full address yet: show what was typed.
  }
  return shown.length > max ? `${shown.slice(0, max - 1)}…` : shown;
}

type CallItem = { kind: string; key: string; name?: string; state?: string; tool?: string; status?: string };

/** Each pending approval with the call it holds: the latest running call of the same tool before
 * it that no other approval holds. Returns the call's key by the approval's key; an approval that
 * holds no call is left out. */
export function awaitingPairs(items: readonly CallItem[]): Map<string, string> {
  const pairs = new Map<string, string>();
  const held = new Set<string>();
  items.forEach((item, index) => {
    if (item.kind !== "approval" || item.status !== "pending") return;
    for (let i = index - 1; i >= 0; i--) {
      const call = items[i];
      if (call.kind === "tool" && call.name === item.tool && call.state === "running" && !held.has(call.key)) {
        held.add(call.key);
        pairs.set(item.key, call.key);
        return;
      }
    }
  });
  return pairs;
}

/** The calls that wait for the person's answer (see awaitingPairs). Their rows read "Waiting for
 * you", like the header, rather than "Running". */
export function awaitingCalls(items: readonly CallItem[]): Set<string> {
  return new Set(awaitingPairs(items).values());
}

/** The chat page with nothing open (design: Main.html): no conversation, no room, no agent chosen
 * for a new one, and New chat not pressed. It shows only the centred "Pick an agent to start"
 * with its New chat button: no header and no message box. A link that starts a new chat
 * (?agent=, ?engine=, ?model=, ?effort=, ?onboarding=) or unsent text for a new chat opens the
 * new chat straight away instead. */
export function isChatHome(state: {
  threadId: number | null;
  roomId: unknown;
  startingAgentId: number | null;
  newChatStarted: boolean;
  draft: string;
  params: { has(name: string): boolean };
}): boolean {
  if (state.threadId !== null || state.roomId !== null || state.startingAgentId !== null) return false;
  if (state.newChatStarted || state.draft.trim() !== "") return false;
  return !["agent", "engine", "model", "effort", "onboarding"].some((name) => state.params.has(name));
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** The items that open a new day in the transcript, each of which gets a date divider above it.
 * A divider marks a change of day: a conversation that started today opens with no "Today" line
 * (design: Chat.html), and one that started earlier opens with its day. `now` is for tests. */
export function dateDividerKeys(items: readonly { key: string; ts?: unknown }[], now: Date = new Date()): Set<string> {
  const today = dayKey(now);
  let last: string | null = null;
  const keys = new Set<string>();
  for (const item of items) {
    if (typeof item.ts !== "string") continue;
    const date = new Date(item.ts);
    if (Number.isNaN(date.getTime())) continue;
    const day = dayKey(date);
    if (day === last) continue;
    if (last !== null || day !== today) keys.add(item.key);
    last = day;
  }
  return keys;
}

/** The items that open a run of the agent's replies, each of which gets the agent's face and name
 * above it, so a run of answers and tool calls shows who is talking once rather than on every
 * paragraph. A run starts at the first answer or tool group after the person speaks, after a new
 * day's divider (`breaks`), after the session is reset, or after a row of system noise (a reply after
 * a keep-alive is a new turn). `openAtEnd` says whether a run is still
 * open after the last item, so a reply being typed right now knows whether it needs its own. */
export function agentRunStarts(
  items: readonly { key: string; kind: string }[],
  breaks: ReadonlySet<string> = new Set(),
): { starts: Set<string>; openAtEnd: boolean } {
  const starts = new Set<string>();
  let open = false;
  for (const item of items) {
    if (breaks.has(item.key)) open = false;
    if (item.kind === "user" || item.kind === "session_reset" || item.kind === "noise") {
      open = false;
    } else if ((item.kind === "assistant" || item.kind === "tool_group") && !open) {
      starts.add(item.key);
      open = true;
    }
  }
  return { starts, openAtEnd: open };
}

// The next step after a failed answer, by the engine's error code. Codes the app does not know
// get none rather than a guess.
const NEXT_STEP_CODES = [
  "cli_unavailable",
  "engine_signed_out",
  "engine_not_configured",
  "engine_unavailable",
  "engine_stalled",
  "session_resume_failed",
  "no_session",
  "no_model",
  "computer_unavailable",
  "engine_without_computers",
  "length",
  "runner_error",
  "engine_limited",
] as const;

/** How a failed answer reads (design: States, "Chat: agent error"): a short title saying what
 * failed, the next step when the code is known, and whether the card offers the conversation's
 * Computer panel (the agent's own computer could not be reached: it is started and fixed there).
 * Keys are i18n message keys; `{name}` is the agent. */
export function failedTurnCopy(errorCode: string): { titleKey: string; nextKey: string | null; openComputerPanel: boolean } {
  const computer = errorCode === "computer_unavailable";
  return {
    titleKey: computer ? "chatPage.end.computerTitle" : "chatPage.end.failedTitle",
    nextKey: (NEXT_STEP_CODES as readonly string[]).includes(errorCode) ? `chatPage.next.${errorCode}` : null,
    openComputerPanel: computer,
  };
}

/** What a stopped or interrupted answer says, as i18n keys read one after the other; null for an
 * answer that finished (or failed: failedTurnCopy). An interrupted answer says whether the app was
 * closed or stopped, then how far the engine had got (`replay` on turn.interrupted). */
export function endedTurnKeys(item: { status: string; reason: string; replay: string }): string[] | null {
  if (item.status === "cancelled") return ["chatPage.end.cancelled"];
  if (item.status !== "interrupted") return null;
  const when = item.reason === "shutdown" ? "chatPage.end.appClosed" : "chatPage.end.appStopped";
  const how = item.replay === "before_accept" ? "chatPage.end.beforeAccept"
    : item.replay === "after_accept" ? "chatPage.end.afterAccept"
    : item.replay === "unknown" ? "chatPage.end.unknownAccept"
    : "chatPage.end.interrupted";
  return [when, how];
}
