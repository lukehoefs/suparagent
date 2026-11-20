// The Tools tab's server and plugin cards, kept in the client cache (lib/swr.ts, memory only) so the
// tab draws the last known tools and grants at once while it asks every server again: those reads
// are live calls to each MCP server and can take seconds. React-free so node tests load it.
//
// A fresh read replaces a card, except for ticks the person changed and has not saved yet: those
// stay (the save itself is checked by the server against the current tools and revision).

import type { SessionInfo } from "./session.ts";
import { shellOwner } from "./shell-keys.ts";
import { cacheKey } from "./swr.ts";
import { workspaceScope } from "./workspace-scope.ts";

export type GrantRow = {
  conn: { id: string };
  // The saved grants (null while unknown) and the ticks on screen.
  granted: ReadonlySet<string> | null;
  picked: ReadonlySet<string>;
};

export type GrantSource = "servers" | "plugins";

/** The cache key for one agent's server or plugin cards. */
export function grantsKey(session: Pick<SessionInfo, "user_id" | "person_id"> | null, source: GrantSource, agentId: number, scope: string = workspaceScope()): string {
  return cacheKey(shellOwner(session), `/agents/${agentId}/tool-grants/${source}`, scope);
}

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const name of a) if (!b.has(name)) return false;
  return true;
}

/** The person ticked or cleared something on this card and has not saved it. */
export function hasUnsavedPicks(row: GrantRow): boolean {
  return row.granted !== null && !sameSet(row.picked, row.granted);
}

/** A fresh read of one card, keeping the person's unsaved ticks from the card on screen. */
export function keepUnsavedPick<T extends GrantRow>(current: T | null | undefined, fresh: T): T {
  return current && hasUnsavedPicks(current) ? { ...fresh, picked: new Set(current.picked) } : fresh;
}

/** A fresh read of every card: cards that went away go, new ones come in, unsaved ticks stay. */
export function keepUnsavedPicks<T extends GrantRow>(current: readonly T[] | null | undefined, fresh: readonly T[]): T[] {
  const shown = new Map((current ?? []).map((row) => [row.conn.id, row]));
  return fresh.map((row) => keepUnsavedPick(shown.get(row.conn.id), row));
}

/** What the cache keeps: every card as it is saved, never the ticks on screen. */
export function asSaved<T extends GrantRow>(rows: readonly T[]): T[] {
  return rows.map((row) => ({ ...row, picked: new Set(row.granted ?? []) }));
}
