import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activityDays, activityHref, activityKind, activityRowCount, allowAllGroups, calendarEvents, collapseActivity, calendarNote, calendarRows, conversationHref, dayKey, doneToday, dueTasks, elapsedSince, firstDayOfWeek, firstName, greeting,
  greetingPart, homeHref, monthCells, namesLine, requestLine, routineLabel, routineResults, runStatus, runThreadName, runningItems, runsCoverToday, safeZone, startOfDay, todayMood, waitingActionKey, waitingCount, waitingItems,
  stepLine, weekdayOrder, workingCards, zonedParts,
} from "./today.ts";

const TZ = "America/Tijuana";

// --- time --------------------------------------------------------------------------------------

test("the wall clock and the local day follow the time zone, not the browser", () => {
  // 07:35 in Tijuana (UTC-8 in November) is 15:35 UTC.
  const at = "2026-11-16T15:35:00Z";
  assert.deepEqual(zonedParts(at, TZ), { year: 2026, month: 11, day: 16, hour: 7, minute: 35 });
  assert.equal(dayKey(at, TZ), "2026-11-16");
  // Late evening in Tijuana is already tomorrow in UTC.
  assert.equal(dayKey("2026-11-17T06:30:00Z", TZ), "2026-11-16");
  assert.equal(dayKey("2026-11-17T06:30:00Z", "UTC"), "2026-11-17");
  assert.equal(dayKey("not a date", TZ), null);
  assert.equal(zonedParts("2026-11-16T08:00:00Z", "UTC").hour, 8);
});

test("an unknown time zone falls back to UTC", () => {
  assert.equal(safeZone("Nowhere/Atlantis"), "UTC");
  assert.equal(safeZone(""), "UTC");
  assert.equal(safeZone(null), "UTC");
  assert.equal(safeZone(TZ), TZ);
  assert.equal(dayKey("2026-11-17T06:30:00Z", "Nowhere/Atlantis"), "2026-11-17");
});

test("the greeting follows the hour, with the first name when there is one", () => {
  assert.equal(greetingPart(5), "morning");
  assert.equal(greetingPart(11), "morning");
  assert.equal(greetingPart(12), "afternoon");
  assert.equal(greetingPart(17), "afternoon");
  assert.equal(greetingPart(18), "evening");
  assert.equal(greetingPart(0), "evening");
  assert.equal(greetingPart(4), "evening");
  assert.deepEqual(greeting(8, "Luke"), { key: "today.greeting.morning", params: { name: "Luke" } });
  assert.deepEqual(greeting(20, null), { key: "today.greeting.eveningPlain" });
  assert.equal(firstName("  Luke Hoefs "), "Luke");
  assert.equal(firstName("Luke"), "Luke");
  assert.equal(firstName("   "), null);
  assert.equal(firstName(null), null);
});

// --- the month ---------------------------------------------------------------------------------

test("a month starts on its weekday after the blanks, and has all its days", () => {
  // 1 November 2026 is a Sunday.
  const sunday = monthCells(2026, 11, 0);
  assert.equal(sunday[0], 1);
  assert.equal(sunday.length, 30);
  const monday = monthCells(2026, 11, 1);
  assert.deepEqual(monday.slice(0, 7), [null, null, null, null, null, null, 1]);
  assert.equal(monday.filter((cell) => cell !== null).length, 30);
  // February in a leap year.
  assert.equal(monthCells(2028, 2, 0).filter(Boolean).length, 29);
  assert.deepEqual(weekdayOrder(1), [1, 2, 3, 4, 5, 6, 0]);
  assert.deepEqual(weekdayOrder(0), [0, 1, 2, 3, 4, 5, 6]);
});

test("the week starts where the language usually starts it", () => {
  for (const tag of ["en", "pt-BR", "ja", "ko"]) assert.equal(firstDayOfWeek(tag), 0, tag);
  for (const tag of ["de", "fr", "es", "it", "nl", "pl", "ru", "tr"]) assert.equal(firstDayOfWeek(tag), 1, tag);
  const day = firstDayOfWeek("zz-unknown");
  assert.ok(day >= 0 && day <= 6);
});

// --- links -------------------------------------------------------------------------------------

test("every row opens where it lives", () => {
  assert.equal(conversationHref({ thread_id: 7, kind: "chat", room_id: null }), "/chat?thread=7");
  assert.equal(conversationHref({ thread_id: 7, kind: "room_member", room_id: 3 }), "/chat?room=3");
  assert.equal(conversationHref({ thread_id: 7, kind: "job", room_id: null }), "/chat?thread=7");
  assert.equal(activityHref({ thread_id: 4, routine_id: 9 }), "/chat?thread=4");
  assert.equal(activityHref({ thread_id: null, routine_id: 9 }), "/routines/?id=9&tab=runs");
  assert.equal(activityHref({ thread_id: null, routine_id: null }), null);
});

test("the app opens on Today for owners and admins, else on the chat", () => {
  assert.equal(homeHref(["admin", "chat"]), "/today/");
  assert.equal(homeHref(["chat"]), "/chat/");
  assert.equal(homeHref([]), "/chat/");
  // Signed out, or the server could not say: the chat, which signs in.
  assert.equal(homeHref(null), "/chat/");
});

// --- waiting for you ---------------------------------------------------------------------------

const call = (id, at, extra = {}) => ({ id, turn_id: 1, tool: "Bash", input: { command: "ls" }, summary: "ls", kind: "command", status: "pending", created_at: at, ...extra });
const turn = (thread, approvals = [], extra = {}) => ({ thread_id: thread, turn_id: thread * 10, kind: "chat", title: `T${thread}`, agent_id: thread, room_id: null, job_id: null, started_at: "2026-11-16T15:00:00Z", origin: "person", approvals, ...extra });
const row = (kind, key, extra = {}) => ({ kind, key, title: key, detail: null, thread_id: null, agent_id: null, ...extra });

test("waiting lists engines first, then the calls oldest first, then questions and fixes", () => {
  const running = [
    turn(1, [call("b", "2026-11-16T15:10:00Z")]),
    turn(2, [call("a", "2026-11-16T15:05:00Z", { tool: "WebSearch", summary: null })]),
    turn(3),
  ];
  const brief = [
    row("signed_out", "signed_out:claude"),
    row("approval", "approval:b", { thread_id: 1 }),
    row("question", "question:5", { thread_id: 8, agent_id: 4 }),
    row("routine", "routine:2", { routine_id: 2 }),
    row("repeated_failure", "repeated_failure:x"),
    row("due", "due:1", { work_item_id: 1 }),
    row("routine_completed", "completed:2:2026-11-16", { routine_id: 2 }),
    row("calendar_event", "calendar:e1"),
    row("gmail_message", "gmail:m1"),
  ];
  const items = waitingItems(running, brief);
  assert.deepEqual(items.map((item) => item.key), [
    "signed_out:claude", "approval:a", "approval:b", "question:5", "routine:2", "repeated_failure:x",
  ]);
  const first = items[1];
  assert.equal(first.type, "approval");
  assert.equal(first.threadId, 2);
  assert.equal(first.agentId, 2);
  assert.equal(first.title, "T2");
  assert.equal(first.href, "/chat?thread=2");
  assert.equal(first.summary, "WebSearch");
  assert.ok(first.call);
  const question = items[3];
  assert.deepEqual([question.type, question.agentId, question.href, question.actionKey], ["question", 4, "/chat?thread=8", "today.waiting.answer"]);
  assert.equal(items[0].href, "/settings/engines/");
  assert.equal(items[0].actionKey, "today.action.openSettings");
  assert.equal(items[4].href, "/routines/?id=2&tab=runs");
  assert.equal(items[4].actionKey, "today.action.openRoutine");
  // A repeated failure outside any conversation has nowhere to open: no link, so no button.
  assert.equal(items[5].href, null);
});

test("a waiting row's link says where it goes, not only what kind of row it is", () => {
  const items = waitingItems([], [
    // A recorded engine failure opens its conversation, not the settings.
    row("signed_out", "engine_failure:claude:7", { thread_id: 9 }),
    row("usage_limit", "engine_failure:codex:8", { thread_id: 10 }),
    row("usage_limit", "limit:codex"),
    // A failed run opens its conversation; a paused routine (no run) the routine.
    row("routine", "routine:2", { routine_id: 2, thread_id: 11 }),
    row("routine", "routine_paused:3", { routine_id: 3 }),
  ]);
  assert.deepEqual(items.map((item) => [item.key, item.href, item.actionKey]), [
    ["engine_failure:claude:7", "/chat?thread=9", "today.waiting.openChat"],
    ["engine_failure:codex:8", "/chat?thread=10", "today.waiting.openChat"],
    ["limit:codex", "/chat?panel=usage", "today.action.seeUsage"],
    ["routine:2", "/chat?thread=11", "today.action.openRun"],
    ["routine_paused:3", "/routines/?id=3&tab=runs", "today.action.openRoutine"],
  ]);
  assert.equal(waitingActionKey("question", "/chat?thread=4"), "today.waiting.answer");
  assert.equal(waitingActionKey("repeated_failure", "/chat?room=2"), "today.action.lookIntoIt");
  assert.equal(waitingActionKey("signed_out", "/settings/engines/"), "today.action.openSettings");
  assert.equal(waitingActionKey("repeated_failure", null), "today.action.open");
});

test("calls in a room open the room", () => {
  const items = waitingItems([turn(1, [call("a", "2026-11-16T15:05:00Z")], { kind: "room_member", room_id: 6 })], []);
  assert.equal(items[0].href, "/chat?room=6");
});

test("without what is running, the brief's calls are links that cannot be answered here", () => {
  const items = waitingItems(null, [row("approval", "approval:z", { thread_id: 3, detail: "Freight", title: "Run ls", agent_id: 2 })]);
  assert.equal(items.length, 1);
  assert.deepEqual(
    [items[0].type, items[0].approvalId, items[0].call, items[0].href, items[0].title, items[0].summary, items[0].agentId],
    ["approval", "z", null, "/chat?thread=3", "Freight", "Run ls", 2],
  );
  assert.deepEqual(waitingItems(null, null), []);
  assert.deepEqual(waitingItems([], []), []);
});

test("the brief's calls are not listed twice when what is running is known", () => {
  const items = waitingItems([turn(1)], [row("approval", "approval:gone", { thread_id: 1 })]);
  assert.deepEqual(items, []);
});

test("the phone bar counts what Today lists as waiting, not the chat card's six rows", () => {
  // Eight calls wait (the card would list six); due tasks and today's events are not waiting.
  const calls = Array.from({ length: 8 }, (_, n) => call(`c${n}`, `2026-11-16T15:0${n}:00Z`));
  const running = [turn(1, calls.slice(0, 4)), turn(2, calls.slice(4))];
  const brief = [
    row("usage_limit", "limit:codex"),
    row("routine", "routine:2", { routine_id: 2 }),
    row("repeated_failure", "repeated_failure:x"),
    row("due", "due:1", { work_item_id: 1 }),
    row("due", "due:2", { work_item_id: 2 }),
    row("calendar_event", "calendar:e1"),
  ];
  assert.equal(waitingCount(running, brief), 11);
  assert.equal(waitingCount(running, brief), waitingItems(running, brief).length);
  // Overdue tasks alone are nothing waiting.
  assert.equal(waitingCount([], [row("due", "due:1"), row("due", "due:2"), row("due", "due:3")]), 0);
  // One read is enough to count from, as on the page; with neither, the number is unknown.
  assert.equal(waitingCount(null, [row("approval", "approval:z", { thread_id: 3 })]), 1);
  assert.equal(waitingCount(running, null), 8);
  assert.equal(waitingCount(null, null), null);
});

// --- running now -------------------------------------------------------------------------------

test("running now leaves out answers waiting for you and names a routine's run after it", () => {
  const running = [turn(1), turn(2, [call("a", "2026-11-16T15:05:00Z")]), turn(3, [], { kind: "room_member", room_id: 5 })];
  const runs = [{ routine_id: 9, state: "running", thread_id: 1 }, { routine_id: 9, state: "completed", thread_id: 3 }];
  const items = runningItems(running, runs, [{ id: 9, name: "Production digest" }]);
  assert.deepEqual(items.map((item) => [item.threadId, item.routineName, item.href]), [
    [1, "Production digest", "/chat?thread=1"],
    [3, null, "/chat?room=5"],
  ]);
  assert.deepEqual(runningItems(null, null, null), []);
});

test("a run's conversation title loses the due time the scheduler adds", () => {
  assert.equal(runThreadName("Production digest · Tue 17 Nov 07:35 PST"), "Production digest");
  assert.equal(runThreadName("Task #3: Supplier price check · Tue 17 Nov 22:45 +0530"), "Task #3: Supplier price check");
  assert.equal(runThreadName("Weekly plan · now"), "Weekly plan");
  assert.equal(runThreadName("Freight capacity, November"), null);
  assert.equal(runThreadName("Notes · from Monday"), null);
  assert.equal(runThreadName(" · Tue 17 Nov 07:35 PST"), null);
  assert.equal(runThreadName(null), null);
});

test("a task's own routine is named after its task", () => {
  assert.equal(routineLabel("Task #3: Supplier price check"), "Supplier price check");
  assert.equal(routineLabel("Task #3: Supplier price…", new Map([[3, "Supplier price check for November"]])), "Supplier price check for November");
  assert.equal(routineLabel("Production digest"), "Production digest");
});

test("running now names a run by its routine or task, never by the run's due time", () => {
  const running = [
    turn(1, [], { title: "Task #3: Supplier price check · Tue 17 Nov 22:45 PST", origin: "routine" }),
    turn(2, [], { title: "Production digest · Tue 17 Nov 07:35 PST", origin: null }),
    turn(4, [], { title: "Task #8: Old name · Tue 17 Nov 08:00 PST", origin: "routine" }),
    // A person's own conversation keeps its title, even one that looks like a run's.
    turn(5, [], { title: "Standup · Tue 17 Nov 09:00 PST", origin: "person" }),
  ];
  const tasks = [
    { id: 8, title: "Renamed task", execution_thread_id: null },
    { id: 9, title: "Quote follow-up", execution_thread_id: 2 },
  ];
  const items = runningItems(running, [], [], tasks);
  assert.deepEqual(items.map((item) => [item.threadId, item.routineName]), [
    [1, "Supplier price check"],
    [2, "Quote follow-up"],
    [4, "Renamed task"],
    [5, null],
  ]);
});

test("running now names a run whose title has no due time by the whole title", () => {
  const running = [
    turn(1, [], { title: "Task #3: Supplier price check", origin: "routine" }),
    turn(4, [], { title: "Task #8: Old name", origin: "routine" }),
    turn(6, [], { title: "Production digest", origin: "outside" }),
    // A person's own conversation, and one of unknown origin, keep their titles as they are.
    turn(5, [], { title: "Task #2: Notes", origin: "person" }),
    turn(7, [], { title: "Task #2: Notes", origin: null }),
  ];
  const tasks = [{ id: 8, title: "Renamed task", execution_thread_id: null }];
  const items = runningItems(running, [], [], tasks);
  assert.deepEqual(items.map((item) => [item.threadId, item.routineName]), [
    [1, "Supplier price check"],
    [4, "Renamed task"],
    [6, "Production digest"],
    [5, null],
    [7, null],
  ]);
});

// --- the request line under a waiting call -----------------------------------------------------

test("a waiting call's second line quotes what it asks for, not the tool again", () => {
  assert.deepEqual(
    requestLine("mcp__community__s1__searxng_web_search", { query: "Tijuana Los Angeles truckload rates November", pageno: 1 },
      "Custom MCP Web search (search.example.com): searxng_web_search", "searxng_web_search"),
    { text: "Tijuana Los Angeles truckload rates November", quoted: true },
  );
  assert.deepEqual(requestLine("WebFetch", { url: "https://example.com/rates" }, null, "WebFetch"), { text: "https://example.com/rates", quoted: false });
  assert.deepEqual(requestLine("Bash", { command: "ls  -la\n /tmp" }, "ls", "Bash"), { text: "ls -la /tmp", quoted: true });
  // No argument: the server the call goes to, without the tool's name the summary ends with.
  assert.deepEqual(
    requestLine("mcp__community__s1__list_sources", {}, "Custom MCP Web search (search.example.com): list_sources", "list_sources"),
    { text: "Custom MCP Web search (search.example.com)", quoted: false },
  );
  assert.equal(requestLine("mcp__community__s1__ping", {}, "ping", "ping"), null);
  assert.equal(requestLine("mcp__x__y", {}, null, "mcp__x__y"), null);
});

test("allow all answers each conversation's calls together, never a call only the brief knows of", () => {
  const items = waitingItems(
    [turn(1, [call("a", "2026-11-16T15:01:00Z"), call("b", "2026-11-16T15:03:00Z")]), turn(2, [call("c", "2026-11-16T15:02:00Z")])],
    [row("question", "question:1", { thread_id: 7 })],
  );
  assert.deepEqual(allowAllGroups(items), [
    { threadId: 1, ids: ["a", "b"], keys: ["approval:a", "approval:b"] },
    { threadId: 2, ids: ["c"], keys: ["approval:c"] },
  ]);
  const briefOnly = waitingItems(null, [row("approval", "approval:z", { thread_id: 3 })]);
  assert.deepEqual(allowAllGroups(briefOnly), []);
});

// --- routine results ---------------------------------------------------------------------------

const run = (id, routine, state, finished, extra = {}) => ({
  id, routine_id: routine, state, thread_id: id * 100, finished_at: finished, started_at: null, scheduled_for: null,
  created_at: finished ?? "2026-11-16T15:00:00Z", ...extra,
});
const routines = [{ id: 1, name: "Production digest", agent_id: 11 }, { id: 2, name: "Weekly content plan", agent_id: 12 }, { id: 3, name: "Quiet", agent_id: 13 }];

test("routine results show each routine's latest result today, with how many it had", () => {
  const runs = [
    run(1, 1, "completed", "2026-11-16T15:35:00Z"),
    run(2, 1, "failed", "2026-11-16T16:00:00Z"),
    run(3, 1, "completed", "2026-11-15T15:35:00Z"), // yesterday in Tijuana
    run(4, 2, "needs_input", null, { started_at: "2026-11-16T17:00:00Z", thread_id: null }),
    run(5, 3, "running", null, { started_at: "2026-11-16T17:30:00Z" }),
    run(6, 3, "skipped", "2026-11-16T17:31:00Z"),
    run(7, 99, "completed", "2026-11-16T15:00:00Z"), // a task's own routine: not listed
  ];
  const results = routineResults(runs, routines, "2026-11-16", TZ);
  assert.deepEqual(results.map((r) => [r.routineId, r.run.id, r.count, r.status, r.labelKey]), [
    [2, 4, 1, "waiting", "results.status.review"],
    [1, 2, 2, "denied", "today.run.failed"],
  ]);
  assert.equal(results[1].href, "/chat?thread=200");
  assert.equal(results[0].href, "/routines/?id=2&tab=runs");
  assert.equal(results[1].agentId, 11);
  assert.deepEqual(routineResults(null, routines, "2026-11-16", TZ), []);
});

test("run states map onto the status language", () => {
  assert.deepEqual(runStatus("completed"), { status: "done", key: "today.run.done" });
  assert.deepEqual(runStatus("missed"), { status: "denied", key: "today.run.missed" });
  assert.deepEqual(runStatus("interrupted"), { status: "denied", key: "today.run.interrupted" });
  assert.equal(runStatus("queued"), null);
  assert.equal(runStatus("skipped"), null);
});

test("a full list of runs that is still from today may miss some", () => {
  const today = [run(1, 1, "completed", "2026-11-16T16:00:00Z"), run(2, 1, "completed", "2026-11-16T15:00:00Z")];
  assert.equal(runsCoverToday(today, 5, "2026-11-16", TZ), true);
  assert.equal(runsCoverToday(today, 2, "2026-11-16", TZ), false);
  const reaching = [...today.slice(0, 1), run(3, 1, "completed", "2026-11-15T12:00:00Z")];
  assert.equal(runsCoverToday(reaching, 2, "2026-11-16", TZ), true);
});

// --- due tasks ---------------------------------------------------------------------------------

const task = (id, extra = {}) => ({ id, column_id: 1, title: `Task ${id}`, archived: false, due_at: null, due_date: null, timezone: TZ, ...extra });
const NOW = new Date("2026-11-16T18:00:00Z"); // 10:00 in Tijuana

test("due tasks: overdue first, then today's by time; not later ones, done or archived", () => {
  const items = [
    task(1, { due_at: "2026-11-16T22:00:00Z" }), // 14:00 today
    task(2, { due_at: "2026-11-16T16:00:00Z" }), // 08:00 today: overdue
    task(3, { due_date: "2026-11-16" }),
    task(4, { due_date: "2026-11-14" }),
    task(5, { due_date: "2026-11-17" }),
    task(6, { due_at: "2026-11-17T18:00:00Z" }),
    task(7, { due_date: "2026-11-16", column_id: 4 }),
    task(8, { due_date: "2026-11-16", archived: true }),
    task(9),
    task(10, { due_at: "2026-11-14T18:00:00Z" }),
  ];
  const due = dueTasks(items, 4, NOW, TZ);
  assert.deepEqual(due.map((d) => d.item.id), [4, 10, 2, 3, 1]);
  const by = Object.fromEntries(due.map((d) => [d.item.id, d]));
  assert.deepEqual([by[4].overdue, by[4].when], [true, { kind: "date", day: "2026-11-14" }]);
  assert.deepEqual([by[10].overdue, by[10].when], [true, { kind: "date", day: "2026-11-14" }]);
  assert.deepEqual([by[2].overdue, by[2].when], [true, { kind: "time", at: "2026-11-16T16:00:00Z" }]);
  assert.deepEqual([by[3].overdue, by[3].when], [false, { kind: "today" }]);
  assert.deepEqual([by[1].overdue, by[1].when], [false, { kind: "time", at: "2026-11-16T22:00:00Z" }]);
});

test("a task ticked off here stays listed in its place, shown done", () => {
  const before = [task(1, { due_date: "2026-11-14" }), task(3, { due_date: "2026-11-15" }), task(2, { due_date: "2026-11-16" })];
  assert.deepEqual(dueTasks(before, 4, NOW, TZ).map((d) => [d.item.id, d.overdue]), [[1, true], [3, true], [2, false]]);
  const items = before.map((item) => (item.id === 1 ? { ...item, column_id: 4 } : item));
  assert.deepEqual(dueTasks(items, 4, NOW, TZ).map((d) => d.item.id), [3, 2]);
  const kept = dueTasks(items, 4, NOW, TZ, new Set([1]));
  assert.deepEqual(kept.map((d) => [d.item.id, d.done, d.overdue]), [[1, true, false], [3, false, true], [2, false, false]]);
  // Without a Done column nothing counts as done.
  assert.equal(dueTasks(items, null, NOW, TZ).length, 3);
});

test("a due day is read in the task's own time zone", () => {
  // 10:00 in Tijuana is already 17 November in Tokyo.
  const items = [task(1, { due_date: "2026-11-17", timezone: "Asia/Tokyo" })];
  assert.deepEqual(dueTasks(items, null, NOW, TZ).map((d) => [d.item.id, d.when.kind]), [[1, "today"]]);
});

// --- the calendar card -------------------------------------------------------------------------

test("the calendar card lists today's events and says when the calendar could not be read", () => {
  assert.deepEqual(calendarRows([row("calendar_event", "calendar:1"), row("approval", "approval:a")]).map((r) => r.key), ["calendar:1"]);
  assert.equal(calendarRows(null).length, 0);
  assert.equal(calendarNote("unavailable", 0), null);
  assert.equal(calendarNote(undefined, 0), null);
  assert.equal(calendarNote("quiet", 0), "none");
  assert.equal(calendarNote("available", 2), null);
  assert.equal(calendarNote("failed", 0), "failed");
  assert.equal(calendarNote("partial", 3), "partial");
});

const event = (key, record, extra = {}) => row("calendar_event", key, { source_record: { id: key, status: "confirmed", ...record }, ...extra });

test("today's events are in the order of the day, not of their last edit", () => {
  // The brief lists the most recently edited first: lunch was edited this morning.
  const brief = [
    event("googlecalendar:lunch", { start_dateTime: "2026-11-16T20:00:00Z", end_dateTime: "2026-11-16T21:00:00Z", updated: "2026-11-16T15:00:00Z" }),
    event("googlecalendar:none", {}),
    event("googlecalendar:standup", { start_dateTime: "2026-11-16T17:00:00Z", end_dateTime: "2026-11-16T17:15:00Z", updated: "2026-11-15T15:00:00Z" }),
    event("googlecalendar:b-holiday", { start_date: "2026-11-16", end_date: "2026-11-17" }),
    event("googlecalendar:a-holiday", { start_date: "2026-11-16", end_date: "2026-11-17" }),
  ];
  assert.deepEqual(calendarRows(brief).map((r) => r.key), [
    "googlecalendar:a-holiday", "googlecalendar:b-holiday", "googlecalendar:standup", "googlecalendar:lunch", "googlecalendar:none",
  ]);
});

test("an event's line is built from the calendar's own fields, with conflicts and cancellations", () => {
  const rows = [
    event("e1", { start_dateTime: "2026-11-16T17:00:00Z", end_dateTime: "2026-11-16T18:00:00Z" }, { title: "Standup", detail: "09:00–10:00 (America/Tijuana)" }),
    event("e2", { start_dateTime: "2026-11-16T17:30:00Z", end_dateTime: "2026-11-16T19:00:00Z" }, { title: "Review" }),
    // A cancelled event overlaps too, but is no conflict; its server title says "Cancelled: ".
    event("e3", { status: "cancelled", start_dateTime: "2026-11-16T17:00:00Z", end_dateTime: "2026-11-16T18:00:00Z" }, { title: "Cancelled: Sync" }),
    event("e4", { start_dateTime: "2026-11-16T22:00:00Z", end_dateTime: "2026-11-16T23:00:00Z" }, { title: "Late" }),
    event("e5", { start_date: "2026-11-16" }, { title: "Holiday", detail: "All day: 2026-11-16" }),
    event("e6", {}, { title: "Mystery", detail: "Time unavailable" }),
    event("e7", { start_dateTime: "2026-11-16T22:00:00Z", end_dateTime: null }, { title: "Open-ended" }),
    row("calendar_event", "e8", { title: "Old", detail: "All day: 2026-11-16", source_record: null }),
  ];
  const by = Object.fromEntries(calendarEvents(rows).map((e) => [e.key, e]));
  assert.deepEqual([by.e1.title, by.e1.when, by.e1.conflict], ["Standup", { kind: "time", start: "2026-11-16T17:00:00Z", end: "2026-11-16T18:00:00Z" }, true]);
  assert.equal(by.e2.conflict, true);
  assert.deepEqual([by.e3.title, by.e3.cancelled, by.e3.conflict], ["Sync", true, false]);
  assert.equal(by.e4.conflict, false);
  assert.deepEqual([by.e5.when, by.e5.conflict], [{ kind: "allDay" }, false]);
  assert.deepEqual(by.e6.when, { kind: "none" });
  assert.deepEqual(by.e7.when, { kind: "time", start: "2026-11-16T22:00:00Z", end: null });
  // Only a row without the calendar's fields keeps the server's line.
  assert.deepEqual(by.e8.when, { kind: "detail", text: "All day: 2026-11-16" });
  assert.equal(by.e8.cancelled, false);
});

test("repeated activity folds into one row with a count, newest first", () => {
  const note = (id, title, over = {}) => ({ id, kind: "routine_failed", title, thread_id: null, routine_id: 5, ...over });
  const feed = [note(9, "Backup failed"), note(8, "Report ready", { kind: "routine_done" }), note(7, "Backup failed"), note(6, "Backup failed "), note(5, "Backup failed", { routine_id: 6 })];
  const groups = collapseActivity(feed, 3);
  assert.deepEqual(groups.map((group) => [group.item.id, group.count, group.ids]), [[9, 3, [9, 7, 6]], [8, 1, [8]], [5, 1, [5]]]);
  assert.equal(collapseActivity(feed, 1).length, 1);
  assert.deepEqual(collapseActivity([], 3), []);
});

// --- the hero strip ----------------------------------------------------------------------------

test("today starts at local midnight in the person's time zone, daylight saving included", () => {
  assert.equal(startOfDay("2026-11-20T15:30:00Z", TZ).toISOString(), "2026-11-20T08:00:00.000Z");
  // Late evening in Tijuana is already tomorrow in UTC: still Tijuana's day.
  assert.equal(startOfDay("2026-11-21T05:00:00Z", TZ).toISOString(), "2026-11-20T08:00:00.000Z");
  // The day the clocks went back (1 November 2026): midnight was still daylight time.
  assert.equal(startOfDay("2026-11-01T20:00:00Z", TZ).toISOString(), "2026-11-01T07:00:00.000Z");
  assert.equal(startOfDay("2026-03-08T20:00:00Z", TZ).toISOString(), "2026-03-08T08:00:00.000Z");
  assert.equal(startOfDay("2026-11-20T15:30:00Z", "Asia/Kolkata").toISOString(), "2026-11-19T18:30:00.000Z");
  assert.equal(startOfDay("2026-11-20T15:30:00Z", "UTC").toISOString(), "2026-11-20T00:00:00.000Z");
});

test("a count's line names each agent once, then how many more", () => {
  assert.deepEqual(namesLine(["Atlas", "Mercer", "Atlas", null, " ", "Verde"]), { shown: ["Atlas", "Mercer"], more: 1 });
  assert.deepEqual(namesLine(["Atlas"], 3), { shown: ["Atlas"], more: 0 });
  assert.deepEqual(namesLine([]), { shown: [], more: 0 });
});

test("done today is the server's answers and tasks, else the page's own routine runs and tasks", () => {
  const today = "2026-11-20";
  const summary = { done_today: { turns: 9, routine_runs: 2, tasks: 3 }, since: "2026-11-20T08:00:00Z" };
  // A routine run's answer is already an answer: never answers plus runs.
  assert.deepEqual(doneToday(summary, [], [], 4, today, TZ), { total: 12, answers: 9, routineRuns: null, tasks: 3, source: "server" });
  const run = (id, state, finished) => ({ id, routine_id: 1, state, finished_at: finished, started_at: null, scheduled_for: null, created_at: finished });
  const runs = [run(1, "completed", "2026-11-20T16:00:00Z"), run(2, "failed", "2026-11-20T17:00:00Z"), run(3, "completed", "2026-11-20T07:00:00Z")];
  const item = (column_id, completed_at, archived = false) => ({ column_id, completed_at, archived });
  const items = [item(4, "2026-11-20T18:00:00Z"), item(4, "2026-11-19T18:00:00Z"), item(2, "2026-11-20T18:00:00Z"), item(4, "2026-11-20T19:00:00Z", true), item(4, null)];
  assert.deepEqual(doneToday(null, runs, items, 4, today, TZ), { total: 2, answers: null, routineRuns: 1, tasks: 1, source: "page" });
  // Without a Done column no task counts; with neither read nothing is known.
  assert.equal(doneToday(null, null, items, null, today, TZ)?.tasks, 0);
  assert.equal(doneToday(null, null, null, 4, today, TZ), null);
});

test("the line under the greeting says what waits first, then what works", () => {
  assert.equal(todayMood(2, 1), "waiting");
  assert.equal(todayMood(null, 1), "waiting");
  assert.equal(todayMood(2, 0), "working");
  assert.equal(todayMood(2, null), "working");
  assert.equal(todayMood(0, 0), "quiet");
  assert.equal(todayMood(0, null), null);
  assert.equal(todayMood(null, null), null);
});

// --- working now -------------------------------------------------------------------------------

test("working now is one card per agent, newest first, with how long it has been at it", () => {
  const item = (key, agentId, startedAt, step = null) => ({ key, threadId: 1, agentId, title: null, routineName: null, startedAt, href: "/chat?thread=1", step });
  const cards = workingCards([
    item("turn:5", 7, "2026-11-20T10:30:00Z", "Searching the web"),
    item("turn:4", 3, "2026-11-20T10:20:00Z"),
    item("turn:3", 7, "2026-11-20T09:00:00Z"),
    item("turn:2", null, "2026-11-20T08:00:00Z"),
    item("turn:1", null, "2026-11-20T07:00:00Z"),
  ]);
  assert.deepEqual(cards.map((card) => [card.key, card.turns.map((turn) => turn.key), card.since]), [
    ["agent:7", ["turn:5", "turn:3"], "2026-11-20T09:00:00Z"],
    ["agent:3", ["turn:4"], "2026-11-20T10:20:00Z"],
    ["turn:2", ["turn:2"], "2026-11-20T08:00:00Z"],
    ["turn:1", ["turn:1"], "2026-11-20T07:00:00Z"],
  ]);
  assert.deepEqual(workingCards([]), []);
});

test("a running answer carries its current step, and the card says it plainly", () => {
  const items = runningItems([turn(1, [], { current_step: "  Searching the web  " }), turn(2)], [], []);
  assert.deepEqual(items.map((item) => item.step), ["Searching the web", null]);
  assert.deepEqual(stepLine("Reading the pricing page"), { text: "Reading the pricing page" });
  assert.deepEqual(stepLine("mcp__composio__GMAIL_FETCH_EMAILS"), { name: "Gmail" });
  assert.deepEqual(stepLine("mcp__searxng__searxng_web_search"), { name: "Web search" });
  assert.deepEqual(stepLine("Bash"), { name: "Bash" });
  assert.equal(stepLine("  "), null);
  assert.equal(stepLine(null), null);
});

test("how long an agent has been working reads in minutes, then hours and minutes", () => {
  const now = new Date("2026-11-20T12:00:00Z");
  assert.equal(elapsedSince("2026-11-20T11:59:30Z", now), null);
  assert.deepEqual(elapsedSince("2026-11-20T11:48:00Z", now), { hours: 0, minutes: 12 });
  assert.deepEqual(elapsedSince("2026-11-20T09:55:00Z", now), { hours: 2, minutes: 5 });
  assert.equal(elapsedSince("not a date", now), null);
});

// --- the activity timeline ---------------------------------------------------------------------

test("activity kinds give each entry its icon; anything new is plain", () => {
  assert.deepEqual(["routine_completed", "routine_failed", "routine_missed", "routine_interrupted", "routine_needs_input", "task_due", "needs_you", "incident", "escalation", "something_new"].map(activityKind),
    ["done", "failed", "failed", "failed", "needs", "due", "needs", "alert", "alert", "other"]);
});

test("the activity timeline folds repeats and groups the rows by day, newest first", () => {
  const now = new Date("2026-11-20T18:00:00Z"); // 10:00 in Tijuana
  const note = (id, title, created_at, over = {}) => ({ id, kind: "routine_failed", title, thread_id: null, routine_id: 5, created_at, ...over });
  const feed = [
    note(9, "Backup failed", "2026-11-20T17:00:00Z"),
    note(8, "Report ready", "2026-11-20T09:00:00Z", { kind: "routine_completed" }), // 01:00 today in Tijuana
    note(7, "Backup failed", "2026-11-20T07:00:00Z"), // still yesterday in Tijuana: folds into today's row
    note(6, "Task due: quote", "2026-11-20T06:00:00Z", { kind: "task_due", routine_id: null }),
    note(5, "Old one", "2026-11-17T12:00:00Z", { routine_id: 6 }),
  ];
  const days = activityDays(feed, 10, now, TZ);
  assert.deepEqual(days.map((day) => [day.day, day.when, day.groups.map((group) => [group.item.id, group.count])]), [
    ["2026-11-20", "today", [[9, 2], [8, 1]]],
    ["2026-11-19", "yesterday", [[6, 1]]],
    ["2026-11-17", "earlier", [[5, 1]]],
  ]);
  assert.deepEqual(activityDays(feed, 2, now, TZ).map((day) => day.groups.length), [2]);
  assert.equal(activityRowCount(feed), 4);
  assert.deepEqual(activityDays([], 5, now, TZ), []);
});
