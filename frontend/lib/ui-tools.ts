// The agent's own tools for the app's look (backend app/ui/bridge.py: the "ui" server, names such as
// mcp__ui__ui_set_theme): when one that changes the look finishes in the open conversation, the chat
// reads the look again (lib/use-ui-config.ts refreshUiConfig), so a new theme or page shows at once
// instead of at the next visit. Pure, so node tests load it.

// The calls that change the look; ui_get and ui_history only read it.
const WRITES = new Set(["ui_set_theme", "ui_set_nav", "ui_save_page", "ui_delete_page", "ui_undo"]);

/** Whether a tool call by this name changes the app's look ("mcp__ui__ui_set_theme", or a bare name). */
export function changesLook(name: string): boolean {
  const bare = name.split(/__|[./]/).pop() ?? "";
  return WRITES.has(bare);
}

type ToolLike = { kind: string; key: string; name?: string; state?: string; endedAt?: string };

// What the chat has seen of the open conversation's look calls: running ones (so a finish seen live
// counts even when the clocks disagree) and the ones already handled.
export type LookWatch = { running: Set<string>; handled: Set<string> };

export function newLookWatch(): LookWatch {
  return { running: new Set(), handled: new Set() };
}

/**
 * Whether a look-changing call finished live since the last look at `items` (and so the look should be
 * read again). A call counts once: seen running in this page, or finished after the stream opened
 * (`openedAt`, ms); calls replayed from history are noted and skipped.
 */
export function lookChangedLive(items: readonly ToolLike[], watch: LookWatch, openedAt: number | null): boolean {
  let changed = false;
  for (const item of items) {
    if (item.kind !== "tool" || !item.name || !changesLook(item.name)) continue;
    if (item.state === "running") {
      watch.running.add(item.key);
      continue;
    }
    if (item.state !== "done" || watch.handled.has(item.key)) continue;
    watch.handled.add(item.key);
    const ended = item.endedAt ? Date.parse(item.endedAt) : Number.NaN;
    if (watch.running.has(item.key) || (openedAt !== null && Number.isFinite(ended) && ended >= openedAt)) changed = true;
  }
  return changed;
}
