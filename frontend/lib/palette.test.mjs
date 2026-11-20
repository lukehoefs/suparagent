import assert from "node:assert/strict";
import { test } from "node:test";
import {
  agentStatuses,
  archivedThreads,
  arrangePalette,
  askTarget,
  isApplePlatform,
  isNewChatKey,
  isPaletteShortcut,
  keysAllowedAt,
  messageHits,
  messageQuery,
  NEW_TASK_HREF,
  nextSequence,
  normalize,
  PALETTE_GROUPS,
  PALETTE_PAGES,
  palettePages,
  pressedLetter,
  recentThreads,
  scoreEntry,
  SEQUENCE_MS,
  snippetParts,
  TASK_TITLE_MAX,
  taskTitle,
  waitingBrowse,
  waitingEntries,
  wouldAskBeforeLeaving,
} from "./palette.ts";
import { waitingItems } from "./today.ts";

const entry = (id, group, label, extra = {}) => ({ id, group, label, ...extra });
const ids = (rows) => rows.map((row) => row.id);

test("the pages are the design's list, and members see only the ones open to them", () => {
  assert.deepEqual(PALETTE_PAGES.map((page) => page.id), ["today", "agents", "tasks", "results", "routines", "apps", "computers", "settings", "workflows", "clients", "mcp-servers", "docs"]);
  assert.deepEqual(Object.fromEntries(PALETTE_PAGES.map((page) => [page.id, page.href])), {
    today: "/today/",
    agents: "/agents/",
    tasks: "/tasks/",
    results: "/results/",
    routines: "/routines/",
    apps: "/apps/",
    computers: "/computers/",
    settings: "/settings/",
    workflows: "/chat/?view=workflows",
    clients: "/clients/",
    "mcp-servers": "/apps/#custom-mcp-heading",
    docs: "/docs/",
  });
  assert.equal(palettePages(true).length, PALETTE_PAGES.length);
  assert.deepEqual(palettePages(false).map((page) => page.id), ["agents", "settings"]);
});

test("before typing, Go to lists the pages with a G shortcut; a member sees both of theirs", () => {
  const listed = (admin) => palettePages(admin).filter((page) => page.browse).map((page) => page.id);
  // G T and G K (design: Today, Tasks, then Agent permissions, which the palette adds from the
  // settings pages); Settings and every other page are searched for.
  assert.deepEqual(listed(true), ["today", "tasks"]);
  assert.deepEqual(listed(false), ["agents", "settings"]);
});

test("only Today and Tasks have go-to letters, and they differ", () => {
  const letters = PALETTE_PAGES.filter((page) => page.sequence).map((page) => [page.id, page.sequence]);
  assert.deepEqual(letters, [["today", "t"], ["tasks", "k"]]);
  // A and D answer an approval in the chat: never a go-to letter.
  for (const [, letter] of letters) assert.ok(!["a", "d", "g"].includes(letter));
});

test("normalize drops case and accents", () => {
  assert.equal(normalize("Résumé ÉTÉ"), "resume ete");
});

test("a search needs every word, and a label match beats a detail match", () => {
  const plan = entry("p", "recent", "Weekly content plan", { detail: "Chat with Verde" });
  assert.equal(scoreEntry(plan, "content plan") !== null, true);
  assert.equal(scoreEntry(plan, "content zebra"), null);
  assert.equal(scoreEntry(plan, "verde") !== null, true);
  assert.ok(scoreEntry(plan, "weekly") < scoreEntry(plan, "verde"));
  // Start of the label, then start of a word, then anywhere.
  assert.ok(scoreEntry(plan, "week") < scoreEntry(plan, "cont"));
  assert.ok(scoreEntry(plan, "cont") < scoreEntry(plan, "ntent"));
  // Keywords are searched but count like the detail.
  const theme = entry("s", "goto", "Appearance", { keywords: ["theme", "dark"] });
  assert.notEqual(scoreEntry(theme, "dark"), null);
});

test("before typing, each group shows a few browsable rows in the design's group order", () => {
  const rows = [
    entry("new", "actions", "New chat"),
    entry("routine", "actions", "New routine"),
    entry("today", "goto", "Today"),
    entry("setting", "goto", "Theme", { browse: false }),
    ...Array.from({ length: 8 }, (_, i) => entry(`t${i}`, "recent", `Chat ${i}`)),
    entry("a1", "agents", "Chat with Atlas"),
    entry("w1", "waiting", "Review"),
  ];
  const shown = ids(arrangePalette(rows, "  "));
  assert.deepEqual(shown, ["w1", "t0", "t1", "a1", "today", "new", "routine"]);
});

test("the opening list stays short enough for Actions to show (design: two or three rows a group)", () => {
  const many = (group, count) => Array.from({ length: count }, (_, i) => entry(`${group}${i}`, group, `${group} ${i}`));
  const rows = ["waiting", "recent", "agents", "goto", "actions"].flatMap((group) => many(group, 10));
  const counts = {};
  for (const row of arrangePalette(rows, "")) counts[row.group] = (counts[row.group] ?? 0) + 1;
  assert.deepEqual(counts, { waiting: 3, recent: 2, agents: 2, goto: 3, actions: 3 });
  // A search still finds more than the opening list shows.
  assert.equal(arrangePalette(rows, "recent").length, 10);
});

test("a search lists the best match's group first and settings rows become findable", () => {
  const rows = [
    entry("t1", "recent", "Today's numbers"),
    entry("today", "goto", "Today"),
    entry("theme", "goto", "Appearance", { browse: false, keywords: ["theme"] }),
    entry("new", "actions", "New chat"),
  ];
  assert.deepEqual(ids(arrangePalette(rows, "today")), ["today", "t1"]);
  assert.deepEqual(ids(arrangePalette(rows, "theme")), ["theme"]);
  assert.deepEqual(ids(arrangePalette(rows, "nothing like it")), []);
  // Equal scores keep the usual group order and the given order inside a group.
  const tie = [entry("b", "goto", "Plan B"), entry("a", "recent", "Plan A"), entry("c", "recent", "Plan C")];
  assert.deepEqual(ids(arrangePalette(tie, "plan")), ["a", "c", "b"]);
});

test("Recent leaves archived conversations out and puts the newest first", () => {
  const threads = [
    { id: 1, archived_at: null, updated_at: "2026-11-01T10:00:00Z" },
    { id: 2, archived_at: "2026-11-02T00:00:00Z", updated_at: "2026-11-03T10:00:00Z" },
    { id: 3, archived_at: null, updated_at: "2026-11-05T10:00:00Z" },
  ];
  assert.deepEqual(recentThreads(threads).map((thread) => thread.id), [3, 1]);
  assert.deepEqual(recentThreads(null), []);
});

test("a search finds archived conversations once each, unless the host's list shows them unarchived", () => {
  const host = [
    { id: 1, archived_at: null, updated_at: "2026-11-01T10:00:00Z" },
    { id: 2, archived_at: "2026-11-02T00:00:00Z", updated_at: "2026-11-03T10:00:00Z" },
  ];
  const fetched = [
    { id: 1, archived_at: "2026-10-30T00:00:00Z", updated_at: "2026-10-30T10:00:00Z" },
    { id: 2, archived_at: "2026-11-02T00:00:00Z", updated_at: "2026-11-03T10:00:00Z" },
    { id: 4, archived_at: "2026-11-04T00:00:00Z", updated_at: "2026-11-06T10:00:00Z" },
    { id: 5, archived_at: null, updated_at: "2026-11-07T10:00:00Z" },
  ];
  assert.deepEqual(archivedThreads(host, fetched).map((thread) => thread.id), [4, 2]);
  assert.deepEqual(archivedThreads(null, null), []);
  assert.deepEqual(archivedThreads(host, null).map((thread) => thread.id), [2]);
});

test("waiting rows are Today's list, open the page that moves them on and never approve by themselves", () => {
  // The brief's rows, each with its agent (GET /today/brief); tasks due are Today's own card.
  const rows = [
    { kind: "approval", key: "approval:9", title: "Custom MCP Web search (search.example.com): searxng_web_search", detail: "Freight capacity", thread_id: 5, agent_id: 11, tool: "mcp__community__community_ab" },
    { kind: "question", key: "question:2", title: "Which week?", detail: null, thread_id: 6, agent_id: 4 },
    { kind: "due", key: "due:3", title: "Weekly content plan", detail: null, thread_id: null, work_item_id: 3 },
    { kind: "signed_out", key: "signed_out:claude", title: "Claude Code is signed out", detail: null, thread_id: null },
    { kind: "routine", key: "routine:1", title: "Digest failed", detail: null, thread_id: 7, agent_id: 2 },
    { kind: "repeated_failure", key: "repeated_failure:x", title: "Nowhere to go", detail: null, thread_id: null },
  ];
  const items = waitingItems(null, rows);
  assert.deepEqual(waitingEntries(items, rows), [
    { key: "signed_out:claude", kind: "signed_out", labelKey: "today.action.openSettings", line: "Claude Code is signed out", context: null, tool: null, agentId: null, href: "/settings/engines/" },
    { key: "approval:9", kind: "approval", labelKey: "palette.review", line: "Custom MCP Web search (search.example.com): searxng_web_search", context: "Freight capacity", tool: "searxng_web_search", agentId: 11, href: "/chat?thread=5" },
    { key: "question:2", kind: "question", labelKey: "palette.answer", line: "Which week?", context: null, tool: null, agentId: 4, href: "/chat?thread=6" },
    { key: "routine:1", kind: "routine", labelKey: "today.action.openRun", line: "Digest failed", context: null, tool: null, agentId: 2, href: "/chat?thread=7" },
  ]);
  assert.deepEqual(waitingEntries(null), []);
  // A call from the answers running now names its tool and its agent from the answer.
  const running = [{ thread_id: 5, turn_id: 1, kind: "chat", title: "Freight capacity", agent_id: 11, room_id: null, approvals: [
    { id: "9", tool: "mcp__community__community_ab", summary: "Custom MCP Web search (search.example.com): searxng_web_search", created_at: "2026-11-16T15:00:00Z" },
  ] }];
  const live = waitingEntries(waitingItems(running, rows), rows);
  assert.deepEqual(live.map((entry) => entry.key), ["signed_out:claude", "approval:9", "question:2", "routine:1"]);
  assert.deepEqual([live[1].tool, live[1].agentId, live[1].context], ["searxng_web_search", 11, "Freight capacity"]);
});

test("the Waiting group says how many wait in all when it cannot list them all", () => {
  // Everything fits: no "See all".
  assert.deepEqual(waitingBrowse(0, 0), { listed: 0, seeAll: false });
  assert.deepEqual(waitingBrowse(3, 3), { listed: 3, seeAll: false });
  // More than three: two of them, then "See all" with the count (the design's two rows).
  assert.deepEqual(waitingBrowse(5, 5), { listed: 2, seeAll: true });
  // One that cannot be opened from here is counted, and Today lists it.
  assert.deepEqual(waitingBrowse(2, 3), { listed: 2, seeAll: true });
  assert.deepEqual(waitingBrowse(0, 1), { listed: 0, seeAll: true });
});

test("the go-to keys stay out of fields, dialogs and menus", () => {
  const at = (tagName, inside = false, editable = false) => ({ tagName, isContentEditable: editable, closest: () => (inside ? {} : null) });
  assert.equal(keysAllowedAt(null), true);
  assert.equal(keysAllowedAt(at("BODY")), true);
  assert.equal(keysAllowedAt(at("BUTTON")), true);
  assert.equal(keysAllowedAt(at("INPUT")), false);
  assert.equal(keysAllowedAt(at("TEXTAREA")), false);
  assert.equal(keysAllowedAt(at("SELECT")), false);
  assert.equal(keysAllowedAt(at("DIV", false, true)), false);
  assert.equal(keysAllowedAt(at("BUTTON", true)), false);
});

test("a plain letter is read from the key, or from the physical key on another layout", () => {
  assert.equal(pressedLetter({ key: "g", code: "KeyG" }), "g");
  assert.equal(pressedLetter({ key: "T", code: "KeyT" }), "t");
  assert.equal(pressedLetter({ key: "п", code: "KeyG" }), "g");
  assert.equal(pressedLetter({ key: "g", code: "KeyG", ctrlKey: true }), null);
  assert.equal(pressedLetter({ key: "G", code: "KeyG", shiftKey: true }), null);
  assert.equal(pressedLetter({ key: "g", code: "KeyG", repeat: true }), null);
  assert.equal(pressedLetter({ key: "g", code: "KeyG", isComposing: true }), null);
  assert.equal(pressedLetter({ key: "Enter", code: "Enter" }), null);
});

test("Ctrl/Cmd+K is read from the letter typed; the physical K counts only on a non-Latin layout", () => {
  assert.equal(isPaletteShortcut({ key: "k", code: "KeyK", ctrlKey: true }), true);
  assert.equal(isPaletteShortcut({ key: "k", code: "KeyK", metaKey: true }), true);
  assert.equal(isPaletteShortcut({ key: "K", code: "KeyK", ctrlKey: true, shiftKey: true }), true);
  // Colemak and Dvorak: K sits on another key, and that key still opens the palette.
  assert.equal(isPaletteShortcut({ key: "k", code: "KeyN", ctrlKey: true }), true);
  assert.equal(isPaletteShortcut({ key: "k", code: "KeyV", metaKey: true }), true);
  // The physical K types E on Colemak: Ctrl+E keeps its meaning (end of line on a Mac).
  assert.equal(isPaletteShortcut({ key: "e", code: "KeyK", ctrlKey: true }), false);
  // Cyrillic: the physical K types л, so the key decides.
  assert.equal(isPaletteShortcut({ key: "л", code: "KeyK", ctrlKey: true }), true);
  assert.equal(isPaletteShortcut({ key: "k", code: "KeyK" }), false);
  assert.equal(isPaletteShortcut({ key: "k", code: "KeyK", ctrlKey: true, altKey: true }), false);
});

test("a page that would ask before unloading is found without unloading it", () => {
  const page = new EventTarget();
  assert.equal(wouldAskBeforeLeaving(page), false);
  // A guard that lets the page go (AppShell after the leave dialog) does not count.
  let leaving = true;
  const guard = (event) => {
    if (leaving) return;
    event.preventDefault();
    event.returnValue = "";
  };
  page.addEventListener("beforeunload", guard);
  assert.equal(wouldAskBeforeLeaving(page), false);
  leaving = false;
  assert.equal(wouldAskBeforeLeaving(page), true);
  page.removeEventListener("beforeunload", guard);
  assert.equal(wouldAskBeforeLeaving(page), false);
});

test("G then a target letter fires it in time; anything else disarms", () => {
  const targets = new Set(["t", "k"]);
  let step = nextSequence(null, "g", 1000, targets);
  assert.deepEqual(step, { pending: 1000, fire: null });
  assert.deepEqual(nextSequence(step.pending, "t", 1000 + SEQUENCE_MS, targets), { pending: null, fire: "t" });
  assert.deepEqual(nextSequence(step.pending, "t", 1001 + SEQUENCE_MS, targets), { pending: null, fire: null });
  assert.deepEqual(nextSequence(step.pending, "x", 1200, targets), { pending: null, fire: null });
  assert.deepEqual(nextSequence(step.pending, null, 1200, targets), { pending: null, fire: null });
  // A letter alone does nothing; G again re-arms.
  assert.deepEqual(nextSequence(null, "t", 1200, targets), { pending: null, fire: null });
  assert.deepEqual(nextSequence(step.pending, "g", 1200, targets), { pending: 1200, fire: null });
  // With no targets (a member), G arms but nothing fires.
  step = nextSequence(null, "g", 1000, new Set());
  assert.deepEqual(nextSequence(step.pending, "t", 1100, new Set()), { pending: null, fire: null });
});

test("Apple platforms are told apart for the key labels", () => {
  assert.equal(isApplePlatform("MacIntel"), true);
  assert.equal(isApplePlatform("iPhone"), true);
  assert.equal(isApplePlatform("Win32"), false);
  assert.equal(isApplePlatform("Linux x86_64"), false);
});

test("G then C starts a new chat; C alone never does (no single-letter shortcut)", () => {
  assert.equal(isNewChatKey(null, "c", 5000), false);
  assert.equal(isNewChatKey(4000, "c", 4000 + SEQUENCE_MS), true);
  assert.equal(isNewChatKey(4000, "x", 4100), false);
  assert.equal(isNewChatKey(4000, null, 4100), false);
  // A G pressed long ago no longer counts.
  assert.equal(isNewChatKey(1000, "c", 1001 + SEQUENCE_MS), false);
  // No go-to page takes C, so the two never compete.
  assert.equal(palettePages(true).some((page) => page.sequence === "c"), false);
});

// --- Redesign 6.2: messages, asking, starting -------------------------------------------------

test("message hits are search-only rows: none before typing, one group when a search finds them", () => {
  const rows = [
    entry("m1", "messages", "Freight capacity", { browse: false, keywords: ["freight", "trucks booked for November"] }),
    entry("t1", "recent", "Weekly plan"),
    entry("new", "actions", "New chat"),
  ];
  assert.deepEqual(ids(arrangePalette(rows, "")), ["t1", "new"]);
  assert.deepEqual(ids(arrangePalette(rows, "trucks")), ["m1"]);
  // Messages sit after Recent when both match as well (the usual group order breaks ties).
  const tie = [entry("m1", "messages", "Plan", { browse: false }), entry("t1", "recent", "Plan")];
  assert.deepEqual(ids(arrangePalette(tie, "plan")), ["t1", "m1"]);
});

test("the start rows match any search and close the list; they are never in the opening list", () => {
  const rows = [
    entry("ask", "start", "Ask Atlas: “quarterly numbers”", { fallback: true }),
    entry("task", "start", "New task “quarterly numbers”", { fallback: true }),
    entry("routine", "actions", "New routine"),
    entry("today", "goto", "Today"),
    entry("t1", "recent", "Quarterly review"),
    entry("w1", "waiting", "Answer", { keywords: ["quarterly"] }),
  ];
  assert.deepEqual(ids(arrangePalette(rows, "")), ["w1", "t1", "today", "routine"]);
  // Nothing else matches: the start rows alone, in the order given.
  assert.deepEqual(ids(arrangePalette(rows, "zzz")), ["ask", "task"]);
  // Every group that matched comes first, a weak match included; the start rows close the list.
  assert.deepEqual(ids(arrangePalette(rows, "quarterly")), ["t1", "w1", "ask", "task"]);
  assert.deepEqual(ids(arrangePalette(rows, "new routine")), ["routine", "ask", "task"]);
  assert.equal(scoreEntry(rows[0], ""), 0);
  // The start group is the last group.
  assert.equal(PALETTE_GROUPS.at(-1), "start");
});

test("the message search waits for two characters and sends at most 200", () => {
  assert.equal(messageQuery(""), null);
  assert.equal(messageQuery(" a "), null);
  assert.equal(messageQuery("ab"), "ab");
  assert.equal(messageQuery("  freight   capacity "), "freight capacity");
  assert.equal(messageQuery("x".repeat(250)).length, 200);
  // Characters as the server counts them (code points), so an emoji is one.
  assert.equal([...messageQuery("😀".repeat(250))].length, 200);
});

test("message hits: one row per conversation, none for a conversation the palette already lists", () => {
  const hit = (thread_id, kind, snippet) => ({ thread_id, thread_title: `Chat ${thread_id}`, agent_id: 1, archived: false, kind, at: "2026-11-19T10:00:00Z", snippet, highlights: [] });
  const hits = [hit(5, "assistant", "first"), hit(5, "user", "second"), hit(6, "title", "Chat 6"), hit(7, "title", "Chat 7"), hit(8, "user", "x"), hit(9, "user", "y")];
  assert.deepEqual(messageHits(hits, new Set([6, 9])).map((row) => [row.thread_id, row.snippet]), [[5, "first"], [7, "Chat 7"], [8, "x"]]);
  assert.deepEqual(messageHits(null, new Set()), []);
});

test("a snippet splits into plain and marked parts that join back into it", () => {
  const text = "Booked 12 trucks for freight in November";
  const parts = snippetParts(text, [[21, 7], [10, 6]]);
  assert.deepEqual(parts, [
    { text: "Booked 12 ", mark: false },
    { text: "trucks", mark: true },
    { text: " for ", mark: false },
    { text: "freight", mark: true },
    { text: " in November", mark: false },
  ]);
  // Overlapping, out of range and empty pairs are clipped or dropped.
  const odd = snippetParts("abcdef", [[1, 3], [2, 3], [-2, 3], [4, 99], [3, 0], [9, 2]]);
  assert.equal(odd.map((part) => part.text).join(""), "abcdef");
  assert.deepEqual(odd.filter((part) => part.mark).map((part) => part.text), ["abcdef"]);
  assert.deepEqual(snippetParts("plain", null), [{ text: "plain", mark: false }]);
  assert.deepEqual(snippetParts("", [[0, 2]]), []);
});

test("an agent waiting on the person outranks the same agent working; others say nothing", () => {
  const statuses = agentStatuses(
    [{ agentId: 2 }, { agentId: null }],
    [{ agent_id: 1 }, { agent_id: 2 }, { agent_id: null }],
  );
  assert.deepEqual([...statuses.entries()].sort(), [[1, "working"], [2, "waiting"]]);
  assert.equal(agentStatuses(null, null).size, 0);
});

test("Ask goes to the agent named first, else the most recent conversation's agent, else the first", () => {
  const agents = [{ id: 1, name: "Atlas" }, { id: 2, name: "Nova" }, { id: 3, name: "Atlas Prime" }];
  assert.deepEqual(askTarget("nova: draft the weekly digest", agents), { agent: agents[1], text: "draft the weekly digest" });
  assert.deepEqual(askTarget("Atlas Prime, check  invoices", agents), { agent: agents[2], text: "check invoices" });
  assert.deepEqual(askTarget("atlas check invoices", agents), { agent: agents[0], text: "check invoices" });
  // The name alone finds the agent; there is nothing to ask.
  assert.equal(askTarget("atlas", agents), null);
  assert.equal(askTarget("atlas: x", agents), null);
  // A name that only starts a longer word is not a name.
  assert.deepEqual(askTarget("novas are bright", agents, [1]), { agent: agents[0], text: "novas are bright" });
  // No agent named: the newest conversation's agent (skipping chats without one or a removed one).
  assert.deepEqual(askTarget("summarize signups", agents, [null, 9, 2, 1]), { agent: agents[1], text: "summarize signups" });
  assert.deepEqual(askTarget("summarize signups", agents), { agent: agents[0], text: "summarize signups" });
  // Too short to be a request, or no one to ask.
  assert.equal(askTarget("s", agents), null);
  assert.equal(askTarget("summarize", []), null);
  // The typed case and accents are kept.
  assert.deepEqual(askTarget("ATLAS: Résumé for Q4", agents), { agent: agents[0], text: "Résumé for Q4" });
});

test("a new task's title is what was typed, on one line and within the server's limit", () => {
  assert.equal(taskTitle(" Draft  the PFNZ quote "), "Draft the PFNZ quote");
  assert.equal(taskTitle("a"), null);
  assert.equal(taskTitle("y".repeat(300)).length, TASK_TITLE_MAX);
  assert.equal(NEW_TASK_HREF, "/tasks/?new=1");
});
