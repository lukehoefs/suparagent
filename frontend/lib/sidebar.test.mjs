import assert from "node:assert/strict";
import { test } from "node:test";
import { agentActivities, agentComputerBadge, agentRows, agentTarget, compactTime, errorAgentIds, formatCompactTime, hasMoreBelow, newestThreads, recentVisible, rowStatus, showsUnreadDot, sidebarAgents, signedInPerson, threadFailed, threadName, wantsProfileName } from "./sidebar.ts";

test("a routine's run is listed by its routine's name, with the whole title kept", () => {
  assert.deepEqual(threadName("Production digest · Tue 17 Nov 07:35 PST"), { name: "Production digest", full: "Production digest · Tue 17 Nov 07:35 PST" });
  assert.deepEqual(threadName("Weekly content plan · now"), { name: "Weekly content plan", full: "Weekly content plan · now" });
  // A task's own routine is named after its task.
  assert.deepEqual(threadName("Task #3: Supplier price check · Wed 18 Nov 07:00 PST"), { name: "Supplier price check", full: "Task #3: Supplier price check · Wed 18 Nov 07:00 PST" });
  // Any other title is listed as it is.
  assert.deepEqual(threadName("Freight capacity, November"), { name: "Freight capacity, November", full: null });
  assert.deepEqual(threadName("Notes · from Monday"), { name: "Notes · from Monday", full: null });
  assert.deepEqual(threadName(null), { name: null, full: null });
  assert.deepEqual(threadName("  "), { name: null, full: null });
});

const thread = (id, agent_id, updated_at, archived_at = null) => ({ id, agent_id, updated_at, archived_at });

test("an agent leads to its newest conversation that is not archived", () => {
  const threads = [
    thread(1, 7, "2026-10-01T10:00:00Z"),
    thread(2, 7, "2026-10-03T10:00:00Z"),
    thread(3, 7, "2026-10-09T10:00:00Z", "2026-10-10T00:00:00Z"),
    thread(4, 8, "2026-10-20T10:00:00Z"),
  ];
  assert.deepEqual(agentTarget(threads, 7), { kind: "thread", id: 2 });
  assert.deepEqual(agentTarget(threads, 8), { kind: "thread", id: 4 });
});

test("an agent with no conversation, or only archived ones, starts a new chat", () => {
  assert.deepEqual(agentTarget([], 7), { kind: "new" });
  assert.deepEqual(agentTarget(null, 7), { kind: "new" });
  assert.deepEqual(agentTarget([thread(1, 7, "2026-10-01T10:00:00Z", "2026-10-02T00:00:00Z")], 7), { kind: "new" });
  assert.deepEqual(agentTarget([thread(1, null, "2026-10-01T10:00:00Z")], 7), { kind: "new" });
});

test("the list skips archived agents, puts pinned first, then sorts by name", () => {
  const agents = [
    { id: 1, name: "zed", archived_at: null },
    { id: 2, name: "Atlas", archived_at: null },
    { id: 3, name: "old", archived_at: "2026-10-01T00:00:00Z" },
    { id: 4, name: "mira", pinned: true, archived_at: null },
    { id: 5, name: "Bea", archived_at: null },
  ];
  assert.deepEqual(sidebarAgents(agents).map((a) => a.id), [4, 2, 5, 1]);
  assert.deepEqual(sidebarAgents(null), []);
});

test("sorting does not change the array it was given", () => {
  const agents = [{ id: 1, name: "b", archived_at: null }, { id: 2, name: "a", archived_at: null }];
  sidebarAgents(agents);
  assert.deepEqual(agents.map((a) => a.id), [1, 2]);
});

test("status precedence: waiting, then working, then needs a new session", () => {
  assert.equal(rowStatus({ waiting: true, working: true, brokenSession: true }), "waiting");
  assert.equal(rowStatus({ working: true, brokenSession: true }), "working");
  assert.equal(rowStatus({ brokenSession: true }), "reset");
  assert.equal(rowStatus({}), null);
});

test("unread is the quietest status and gets a second dot beside a louder one", () => {
  assert.equal(rowStatus({ unread: true }), "unread");
  assert.equal(rowStatus({ unread: true, working: true }), "working");
  assert.equal(showsUnreadDot("working", true), true);
  assert.equal(showsUnreadDot("unread", true), false);
  assert.equal(showsUnreadDot(null, true), false);
  assert.equal(showsUnreadDot("working", false), false);
});

test("the short list keeps anything needing attention beyond the limit", () => {
  const threads = [1, 2, 3, 4, 5, 6].map((id) => ({ id }));
  assert.deepEqual(recentVisible(threads, 2, () => false, false).map((x) => x.id), [1, 2]);
  assert.deepEqual(recentVisible(threads, 2, (x) => x.id === 5, false).map((x) => x.id), [1, 2, 5]);
  assert.equal(recentVisible(threads, 2, () => false, true).length, 6);
  assert.equal(recentVisible(threads, 10, () => false, false).length, 6);
});

test("an agent's cloud computer badge is on only while its gateway answers", () => {
  assert.equal(agentComputerBadge({ state: "online" }, null), "on");
  assert.equal(agentComputerBadge({ state: "offline" }, null), "off");
  assert.equal(agentComputerBadge({ state: "needs_key" }, "running"), "off");
  assert.equal(agentComputerBadge({ state: "disabled" }, null), "off");
});

test("without a cloud computer the agent's own computer decides, and no computer shows no badge", () => {
  assert.equal(agentComputerBadge(null, "running"), "on");
  assert.equal(agentComputerBadge(undefined, "stopped"), "off");
  assert.equal(agentComputerBadge(null, "missing"), null);
  assert.equal(agentComputerBadge(null, null), null);
});

test("an agent with an answer running shows working, unless it waits for the person", () => {
  const threads = [{ id: 1, agent_id: 7 }, { id: 2, agent_id: 8 }, { id: 3, agent_id: 8 }];
  const none = { agentId: null, working: false, waiting: false };
  const map = agentActivities({ live: none, threads, waitingThreadIds: [3], workingThreadIds: [1, 2] });
  assert.equal(map.get(7), "working");
  assert.equal(map.get(8), "waiting");
  // Without the running answers only the open conversation and the waiting ones are known.
  assert.equal(agentActivities({ live: none, threads, waitingThreadIds: [] }).size, 0);
});

test("a list shows more below only while its end is out of view", () => {
  assert.equal(hasMoreBelow({ scrollTop: 0, scrollHeight: 900, clientHeight: 500 }), true);
  assert.equal(hasMoreBelow({ scrollTop: 400, scrollHeight: 900, clientHeight: 500 }), false);
  // Fractional scrolling stops a pixel short of the end on some screens.
  assert.equal(hasMoreBelow({ scrollTop: 399.5, scrollHeight: 900, clientHeight: 500 }), false);
  assert.equal(hasMoreBelow({ scrollTop: 0, scrollHeight: 500, clientHeight: 500 }), false);
});

test("the footer names the person: their own name, else the owner's profile name, else the label", () => {
  const session = (extra) => ({ kind: "browser", scopes: ["chat"], label: "Chrome on Windows", ...extra });
  // The owner on this computer has no session: the profile names them.
  assert.equal(wantsProfileName(null), true);
  assert.deepEqual(signedInPerson(null, " Luke "), { name: "Luke", role: "owner" });
  assert.deepEqual(signedInPerson(null, null), { name: null, role: "owner" });
  // This machine trusted with admin rights, no person behind it.
  const loopback = { kind: "loopback", scopes: ["admin"], label: null };
  assert.equal(wantsProfileName(loopback), true);
  assert.deepEqual(signedInPerson(loopback, "Luke"), { name: "Luke", role: "owner" });
  // A signed-in member has a name and a role of their own; the profile is not theirs to read.
  const member = session({ display_name: "Mira", role: "member" });
  assert.equal(wantsProfileName(member), false);
  assert.deepEqual(signedInPerson(member, "Luke"), { name: "Mira", role: "member" });
  // A paired device without admin rights: its label, never the owner's name.
  assert.equal(wantsProfileName(session()), false);
  assert.deepEqual(signedInPerson(session(), "Luke"), { name: "Chrome on Windows", role: null });
  // An admin browser session with no name: the profile first, then the label.
  const admin = session({ scopes: ["admin"] });
  assert.deepEqual(signedInPerson(admin, "Luke"), { name: "Luke", role: null });
  assert.deepEqual(signedInPerson(admin, ""), { name: "Chrome on Windows", role: null });
});

// ---- Redesign 2.4: one status for every agent, and the agent rows.

const full = (id, agent_id, updated_at, extra = {}) => ({ id, agent_id, title: `T${id}`, updated_at, archived_at: null, session_state: "active", ...extra });
const none = { agentId: null, working: false, waiting: false };

test("an agent whose newest conversation failed or needs a new session is in error", () => {
  const threads = [
    full(1, 7, "2026-11-01T10:00:00Z", { last_turn_status: "failed" }),
    // Agent 8 failed before, but its newest conversation went fine.
    full(2, 8, "2026-11-01T10:00:00Z", { last_turn_status: "failed" }),
    full(3, 8, "2026-11-02T10:00:00Z", { last_turn_status: "succeeded" }),
    full(4, 9, "2026-11-02T10:00:00Z", { session_state: "broken" }),
    // An archived failure says nothing about the agent now.
    full(5, 10, "2026-11-03T10:00:00Z", { last_turn_status: "failed", archived_at: "2026-11-03T11:00:00Z" }),
  ];
  const map = agentActivities({ live: none, threads, waitingThreadIds: [] });
  assert.equal(map.get(7), "error");
  assert.equal(map.has(8), false);
  assert.equal(map.get(9), "error");
  assert.equal(map.has(10), false);
});

test("waiting beats working, working beats error, error beats idle", () => {
  const threads = [
    full(1, 7, "2026-11-01T10:00:00Z", { last_turn_status: "failed" }),
    full(2, 7, "2026-10-01T10:00:00Z"),
    full(3, 8, "2026-11-01T10:00:00Z", { last_turn_status: "failed" }),
    full(4, 9, "2026-11-01T10:00:00Z", { last_turn_status: "failed" }),
  ];
  const map = agentActivities({ live: none, threads, waitingThreadIds: [2], workingThreadIds: [3], idleAgentIds: [7, 8, 9, 11] });
  assert.equal(map.get(7), "waiting");
  assert.equal(map.get(8), "working");
  assert.equal(map.get(9), "error");
  assert.equal(map.get(11), "idle");
  // The open conversation running again is newer than its failed last answer in the list.
  assert.equal(agentActivities({ live: { agentId: 9, working: true, waiting: false }, threads, waitingThreadIds: [] }).get(9), "working");
});

test("an engine row names the agent in error; idle is claimed only when what runs is known", () => {
  const threads = [full(1, 7, "2026-11-01T10:00:00Z"), full(2, 8, "2026-11-01T10:00:00Z")];
  const rows = [
    { kind: "signed_out", thread_id: 1 },
    { kind: "usage_limit", thread_id: null, agent_id: 8 },
    { kind: "approval", thread_id: 2 },
    { kind: "out_of_credit", thread_id: null },
  ];
  assert.deepEqual([...errorAgentIds(rows, threads)].sort(), [7, 8]);
  assert.equal(errorAgentIds(null, threads).size, 0);
  const map = agentActivities({ live: none, threads, waitingThreadIds: [], errorAgentIds: [7] });
  assert.equal(map.get(7), "error");
  // Without idleAgentIds (the running answers are not known) nobody is called idle.
  assert.equal(map.has(8), false);
});

test("each agent's newest live conversation, and what counts as failed", () => {
  const threads = [full(1, 7, "2026-11-01T10:00:00Z"), full(2, 7, "2026-11-02T10:00:00Z"), full(3, null, "2026-11-03T10:00:00Z"), full(4, 7, "2026-11-04T10:00:00Z", { archived_at: "2026-11-05T00:00:00Z" })];
  assert.deepEqual([...newestThreads(threads)].map(([id, thread]) => [id, thread.id]), [[7, 2]]);
  assert.equal(newestThreads(null).size, 0);
  assert.equal(threadFailed({ last_turn_status: "failed" }), true);
  assert.equal(threadFailed({ session_state: "broken" }), true);
  assert.equal(threadFailed({ last_turn_status: "cancelled", session_state: "active" }), false);
  assert.equal(threadFailed({}), false);
});

test("an agent's row: the conversation it opens, its line, its time and its unread count", () => {
  const agents = [{ id: 7, name: "Atlas" }, { id: 8, name: "Scout" }, { id: 9, name: "Verde" }, { id: 10, name: "New" }];
  const threads = [
    full(1, 7, "2026-11-02T10:00:00Z", { last_preview: "Drafted the brief.", last_turn_at: "2026-11-02T09:59:00Z" }),
    // Atlas waits on you in an older conversation: the row opens that one and says so.
    full(2, 7, "2026-11-01T10:00:00Z", { title: "Freight" }),
    full(3, 8, "2026-11-02T08:00:00Z", { title: "Supplier price check · Wed 18 Nov 07:00 PST", last_preview: "  " }),
    full(4, 8, "2026-11-01T08:00:00Z"),
    full(5, 9, "2026-11-01T08:00:00Z", { title: null }),
  ];
  const rows = agentRows(agents, threads, {
    statuses: new Map([[7, "waiting"], [8, "idle"]]),
    waiting: new Map([[2, { title: "Atlas wants to use fetch", tool: "fetch" }]]),
    unread: new Set([1, 3, 4]),
  });
  assert.deepEqual(rows.map((row) => row.thread?.id ?? null), [2, 3, 5, null]);
  assert.deepEqual(rows[0].line, { kind: "waiting", title: "Atlas wants to use fetch", tool: "fetch" });
  assert.equal(rows[0].status, "waiting");
  assert.equal(rows[0].unread, 1);
  // A blank preview falls back to the conversation's name (a routine run by its routine's name).
  assert.deepEqual(rows[1].line, { kind: "title", text: "Supplier price check" });
  assert.equal(rows[1].unread, 2);
  assert.equal(rows[1].at, "2026-11-02T08:00:00Z");
  assert.equal(rows[2].line, null);
  assert.equal(rows[2].status, null);
  assert.deepEqual(rows[3], { agent: agents[3], thread: null, line: null, at: null, unread: 0, status: null });
  // The last answer is the line, and its time the row's time.
  const plain = agentRows([agents[0]], [threads[0]], { statuses: new Map(), waiting: new Map(), unread: new Set() });
  assert.deepEqual(plain[0].line, { kind: "preview", text: "Drafted the brief." });
  assert.equal(plain[0].at, "2026-11-02T09:59:00Z");
});

test("a row's time is short: now, minutes, hours, yesterday, a weekday, then a date", () => {
  const now = new Date(2026, 10, 20, 15, 0, 0).getTime();
  const at = (ms) => new Date(ms).toISOString();
  assert.deepEqual(compactTime(at(now - 20_000), now), { kind: "now" });
  assert.deepEqual(compactTime(at(now + 5_000), now), { kind: "now" });
  assert.deepEqual(compactTime(at(now - 4 * 60_000), now), { kind: "minutes", n: 4 });
  assert.deepEqual(compactTime(at(now - 2 * 3_600_000), now), { kind: "hours", n: 2 });
  assert.deepEqual(compactTime(at(new Date(2026, 10, 19, 23, 0).getTime()), now), { kind: "yesterday" });
  assert.equal(compactTime(at(new Date(2026, 10, 17, 9, 0).getTime()), now).kind, "weekday");
  assert.equal(compactTime(at(new Date(2026, 9, 1, 9, 0).getTime()), now).kind, "date");
  assert.equal(compactTime(at(new Date(2025, 9, 1, 9, 0).getTime()), now).kind, "year");
  assert.equal(compactTime(null, now), null);
  assert.equal(compactTime("not a date", now), null);
  const words = { now: "now", yesterday: "Yesterday" };
  assert.equal(formatCompactTime({ kind: "now" }, "en", words), "now");
  assert.equal(formatCompactTime({ kind: "minutes", n: 4 }, "en", words), "4m");
  assert.equal(formatCompactTime({ kind: "hours", n: 2 }, "en", words), "2h");
  assert.equal(formatCompactTime({ kind: "yesterday" }, "en", words), "Yesterday");
  assert.equal(formatCompactTime({ kind: "weekday", at: new Date(2026, 10, 17).getTime() }, "en", words), "Tue");
});
