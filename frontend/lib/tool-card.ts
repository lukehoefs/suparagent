// How a tool call is headed in the chat (design: the tool cards in FINAL preview): the app it acts
// in, the call's own name, and the mark that stands for it (a vendored brand logo, else a line icon
// for the kind of work). Pure, no runtime imports beyond other pure libs, so node tests can load it.
import { brandSlug, type BrandSlug } from "./brand-icons.ts";
import { appOf } from "./tool-groups.ts";

export type ToolGlyph = "search" | "web" | "terminal" | "read" | "write" | "computer" | "mail" | "calendar" | "data" | "agent" | "tool";

export type ToolHeading = {
  // The app or server the call acts in ("Gmail", "SearXNG"), or null for the engine's own tools.
  app: string | null;
  // The call's own name ("GMAIL_FETCH_EMAILS", "searxng_web_search", "Bash").
  tool: string;
  // A vendored brand mark for it, when there is one.
  slug: BrandSlug | null;
  glyph: ToolGlyph;
};

const titleCase = (s: string) => s.replace(/[_\-.]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();

// The app appOf() recognises in a name, not its guess from the name's first word ("find_contact"
// is not an app called Find): null when it only guessed.
function knownApp(name: string): string | null {
  const app = appOf(name);
  return app === "Other" || app === titleCase(name.split(/[_\-.:]/)[0] ?? "") ? null : app;
}

// A custom server's card summary names it, its host and the tool last ("Custom MCP SearXNG
// (search.example): searxng_web_search", community_mcp_bridge.approval_summary).
function communityParts(summary: string): { server: string; tool: string } {
  const at = summary.lastIndexOf(": ");
  if (at === -1) return { server: "", tool: "" };
  const tool = summary.slice(at + 2).trim();
  const server = summary.slice(0, at).replace(/\s*\([^)]*\)\s*$/, "").replace(/^Custom MCP\s+/i, "").trim();
  return { server, tool: /\s/.test(tool) ? "" : tool };
}

// The kind of work a call does, from the words of its name (snake_case, UPPER_SNAKE or CamelCase),
// for the line icon shown when no logo fits. The first kind with a matching word wins.
const GLYPHS: readonly [ToolGlyph, readonly string[]][] = [
  ["computer", ["computer", "screenshot", "click", "mouse", "keyboard", "screen"]],
  ["mail", ["mail", "gmail", "email", "outlook", "inbox"]],
  ["calendar", ["calendar", "event", "events", "meeting"]],
  ["search", ["search", "grep", "glob", "find", "lookup", "query"]],
  ["web", ["fetch", "url", "http", "browse", "browser", "web", "scrape", "page"]],
  ["terminal", ["bash", "shell", "command", "cmd", "exec", "terminal", "run"]],
  ["write", ["write", "edit", "create", "update", "patch", "save", "send", "post", "delete", "set", "add"]],
  ["read", ["read", "get", "list", "view", "open", "load", "sheet", "doc", "file", "files"]],
  ["agent", ["task", "agent", "delegate"]],
  ["data", ["sql", "database", "table", "record", "records", "row", "rows", "crm"]],
];

function nameWords(name: string): string[] {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

export function toolGlyph(name: string): ToolGlyph {
  const words = new Set(nameWords(name));
  for (const [glyph, list] of GLYPHS) if (list.some((word) => words.has(word))) return glyph;
  return "tool";
}

/** The heading of a call: `mcp__<server>__<tool>` names its app (a known app from the tool, else
 * the server); a custom server's alias (`mcp__community__…`) takes the server and tool from the
 * card summary; anything else is the engine's own tool and has no app. A brand mark is looked up
 * only for app tools: an engine tool such as WebSearch is not SearXNG. */
export function toolHeading(name: string, summary?: string | null): ToolHeading {
  if (name.startsWith("mcp__community__")) {
    const { server, tool } = communityParts(summary ?? "");
    const shown = tool || name;
    return { app: server || null, tool: shown, slug: brandSlug({ app: server, name: shown }), glyph: toolGlyph(shown) };
  }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name);
  if (mcp) {
    const [, server, tool] = mcp;
    const known = knownApp(tool) ?? knownApp(server);
    return { app: known ?? titleCase(server), tool, slug: brandSlug({ app: known ?? server, name: tool }), glyph: toolGlyph(tool) };
  }
  return { app: null, tool: name, slug: null, glyph: toolGlyph(name) };
}

/** How long a running call has run so far, in milliseconds, from its start (or from when it was
 * first seen, for a call whose start time is not known); never negative. */
export function runningMs(startedAt: string | undefined, firstSeen: number, now: number): number {
  const started = startedAt ? Date.parse(startedAt) : Number.NaN;
  const from = Number.isFinite(started) ? started : firstSeen;
  return Math.max(0, now - from);
}

type Timed = { state: string; startedAt?: string; endedAt?: string };

/** How long a run of calls took in all: the sum of each finished call's own time (from its start,
 * or from the answer it waited for, to its end; chat-page toolDurationMs). Null while any call
 * runs, or when a time is missing, so the header never shows a wrong total. */
export function toolsTotalMs(tools: readonly (Timed & { key: string })[], approvals: Record<string, { resolvedAt?: string }> = {}): number | null {
  if (tools.length === 0) return null;
  let total = 0;
  for (const tool of tools) {
    if (tool.state !== "done" && tool.state !== "error") return null;
    const ms = durationOf(tool, approvals[tool.key]);
    if (ms === null) return null;
    total += ms;
  }
  return total;
}

// The same rule as chat-page toolDurationMs (kept here so this file needs no other import).
function durationOf(tool: Timed, approval?: { resolvedAt?: string }): number | null {
  if (!tool.startedAt || !tool.endedAt) return null;
  const started = Date.parse(tool.startedAt);
  const ended = Date.parse(tool.endedAt);
  const answered = approval?.resolvedAt ? Date.parse(approval.resolvedAt) : Number.NaN;
  if (!Number.isFinite(started) || !Number.isFinite(ended)) return null;
  const from = Number.isFinite(answered) && answered > started && answered <= ended ? answered : started;
  return ended - from >= 0 ? ended - from : null;
}
