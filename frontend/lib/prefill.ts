// A one-shot hand-off from a one-click suggestion (an empty state's starters, the command palette)
// to the page it opens: the suggestion writes what to fill in, navigates, and the page takes it
// once on mount. sessionStorage keeps it to this tab and survives the static export's full-page
// loads; nothing goes in the URL, so suggestion text never lands in history or server logs.
//
//   setPrefill({ kind: "task", title: t("starters.tasks.weeklyReport") });
//   router.push("/tasks/?new=1");
//   // on /tasks:
//   const seed = takePrefill("task"); // { kind: "task", title, description?, assigneeId? } or null
//
// Storage can be missing or throw (private windows, blocked site data), so every call is guarded:
// setPrefill says false and takePrefill null, and the page opens empty as it would anyway. A hand-off
// is scoped to the hosted workspace, read at most once, and ignored after five minutes.

import { workspaceScope } from "./workspace-scope.ts";

export type ChatPrefill = { kind: "chat"; agentId?: number; text: string };
export type TaskPrefill = { kind: "task"; title: string; description?: string; assigneeId?: number };
export type RoutinePrefill = { kind: "routine"; name: string; prompt: string; schedulePhrase?: string };
export type Prefill = ChatPrefill | TaskPrefill | RoutinePrefill;
export type PrefillKind = Prefill["kind"];

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Options = { store?: Store | null; now?: () => number; scope?: string };

const PREFIX = "lt-prefill:";
export const PREFILL_MAX_AGE_MS = 5 * 60 * 1000;
// The server's own limits (schemas/work_item.py, schemas/routine.py; a chat message as lib/drafts.ts).
const LIMITS = { text: 20_000, title: 240, description: 50_000, name: 80, prompt: 20_000, schedulePhrase: 200 } as const;

function sessionStore(): Store | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

const storageKey = (kind: PrefillKind, scope: string) => `${PREFIX}${scope}:${kind}`;

// A trimmed, non-empty string within `max`; undefined otherwise.
function text(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : undefined;
}

function id(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

// Optional fields: absent stays absent, present must be valid.
function optional<T>(value: unknown, read: (value: unknown) => T | undefined): { ok: boolean; value?: T } {
  if (value === undefined || value === null) return { ok: true };
  const clean = read(value);
  return clean === undefined ? { ok: false } : { ok: true, value: clean };
}

/** The prefill as it may be stored and used: trimmed, within the server's limits; null when it is not one. */
export function cleanPrefill(value: unknown): Prefill | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.kind === "chat") {
    const body = text(raw.text, LIMITS.text);
    const agent = optional(raw.agentId, id);
    if (!body || !agent.ok) return null;
    return agent.value === undefined ? { kind: "chat", text: body } : { kind: "chat", agentId: agent.value, text: body };
  }
  if (raw.kind === "task") {
    const title = text(raw.title, LIMITS.title);
    const description = optional(raw.description, (v) => text(v, LIMITS.description));
    const assignee = optional(raw.assigneeId, id);
    if (!title || !description.ok || !assignee.ok) return null;
    return {
      kind: "task",
      title,
      ...(description.value === undefined ? {} : { description: description.value }),
      ...(assignee.value === undefined ? {} : { assigneeId: assignee.value }),
    };
  }
  if (raw.kind === "routine") {
    const name = text(raw.name, LIMITS.name);
    const prompt = text(raw.prompt, LIMITS.prompt);
    const phrase = optional(raw.schedulePhrase, (v) => text(v, LIMITS.schedulePhrase));
    if (!name || !prompt || !phrase.ok) return null;
    return { kind: "routine", name, prompt, ...(phrase.value === undefined ? {} : { schedulePhrase: phrase.value }) };
  }
  return null;
}

/** Leaves `prefill` for the next page to take. False when it is not valid or storage refused it. */
export function setPrefill(prefill: Prefill, { store = sessionStore(), now = Date.now, scope = workspaceScope() }: Options = {}): boolean {
  const clean = cleanPrefill(prefill);
  if (!clean || !store) return false;
  try {
    store.setItem(storageKey(clean.kind, scope), JSON.stringify({ at: now(), prefill: clean }));
    return true;
  } catch {
    return false;
  }
}

/** Takes the prefill of `kind` left for this page, once: it is removed whether or not it is usable. */
export function takePrefill<K extends PrefillKind>(kind: K, { store = sessionStore(), now = Date.now, scope = workspaceScope() }: Options = {}): Extract<Prefill, { kind: K }> | null {
  if (!store) return null;
  const key = storageKey(kind, scope);
  let raw: string | null;
  try {
    raw = store.getItem(key);
    if (raw === null) return null;
    store.removeItem(key);
  } catch {
    return null;
  }
  try {
    const saved = JSON.parse(raw);
    const age = now() - saved?.at;
    if (!(age >= 0 && age <= PREFILL_MAX_AGE_MS)) return null;
    const clean = cleanPrefill(saved.prefill);
    return clean?.kind === kind ? (clean as Extract<Prefill, { kind: K }>) : null;
  } catch {
    return null;
  }
}
