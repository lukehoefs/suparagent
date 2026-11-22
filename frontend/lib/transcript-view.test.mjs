import assert from "node:assert/strict";
import { test } from "node:test";
import { announcement, groupToolRuns, spokenText, toolRunSummary } from "./transcript-view.ts";

const tool = (n, state = "done") => ({ kind: "tool", key: `t${n}`, state });
const other = (kind, key, extra = {}) => ({ kind, key, ...extra });

test("three or more tool calls in a row become one group; fewer stay single", () => {
  const out = groupToolRuns([other("user", "u1"), tool(1), tool(2), tool(3), tool(4), other("assistant", "a1"), tool(5), tool(6)]);
  assert.deepEqual(out.map((x) => x.kind), ["user", "tool_run", "assistant", "tool", "tool"]);
  assert.equal(out[1].tools.length, 4);
  assert.equal(out[1].key, "run-t1");
});

test("an approval between calls ends a run", () => {
  const out = groupToolRuns([tool(1), tool(2), other("approval", "p1"), tool(3), tool(4), tool(5)]);
  assert.deepEqual(out.map((x) => x.kind), ["tool", "tool", "approval", "tool_run"]);
});

test("grouping keeps every item and its order, and handles empty input", () => {
  assert.deepEqual(groupToolRuns([]), []);
  const items = [tool(1), tool(2), tool(3), other("turn_end", "e")];
  const flat = groupToolRuns(items).flatMap((x) => (x.kind === "tool_run" ? x.tools : [x]));
  assert.deepEqual(flat, items);
});

test("the run summary counts running and failed calls", () => {
  assert.deepEqual(toolRunSummary([{ state: "done" }, { state: "running" }, { state: "error" }, { state: "stopped" }]), { total: 4, running: 1, failed: 1 });
});

test("a pending approval is announced before older news", () => {
  const a = announcement([other("assistant", "a1", { text: "Done." }), other("approval", "p1", { status: "pending" })]);
  assert.equal(a.key, "p1");
  assert.match(a.text, /approval/);
});

test("a settled answer is announced with its start; a stopped or streaming one is not", () => {
  const a = announcement([other("assistant", "a1", { text: "Here is\n  the result." })]);
  assert.deepEqual(a, { key: "a1", text: "Agent replied: Here is the result." });
  assert.equal(announcement([other("assistant", "a1", { text: "partial", incomplete: true })]), null);
  const long = announcement([other("assistant", "a2", { text: "x".repeat(500) })]);
  assert.ok(long.text.endsWith("…") && long.text.length < 270);
});

test("a resolved approval and a completed run say nothing; a failed run does", () => {
  assert.equal(announcement([other("approval", "p1", { status: "allowed" }), other("turn_end", "e1", { status: "completed" })]), null);
  assert.equal(announcement([other("turn_end", "e2", { status: "failed" })]).text, "The run failed.");
  assert.equal(announcement([]), null);
});

test("spoken text drops Markdown marks and code but keeps link words", () => {
  const nl = String.fromCharCode(10);
  assert.equal(spokenText(["## Plan", "", "A **bold** step with `code` and [a link](https://x.test).", "", "- one", "- two"].join(nl)), "Plan A bold step with code and a link. one two");
  assert.equal(spokenText(["Run:", "```bash", "rm -rf /", "```", "done"].join(nl)), "Run: code block done");
});

test("every run of tool calls is one group, and a decided approval sits on its call", async () => {
  const { groupToolCalls } = await import("./transcript-view.ts");
  const call = (n, name = "search") => ({ kind: "tool", key: `t${n}`, name, state: "done" });
  const approval = (n, tool, status = "allowed") => ({ kind: "approval", key: `p${n}`, tool, status });
  const out = groupToolCalls([
    other("user", "u1"),
    call(1), approval(1, "search"), call(2, "fetch"),
    other("assistant", "a1"),
    approval(2, "fetch"), call(3, "fetch"),
    approval(3, "other_tool"),
    other("assistant", "a2"),
  ]);
  assert.deepEqual(out.map((x) => x.kind), ["user", "tool_group", "assistant", "tool_group", "approval", "assistant"]);
  assert.deepEqual(out[1].tools.map((x) => x.key), ["t1", "t2"]);
  assert.equal(out[1].approvals.t1.key, "p1");
  assert.equal(out[3].approvals.t3.key, "p2");
  assert.equal(out[4].key, "p3");
  const single = groupToolCalls([call(9)]);
  assert.equal(single[0].kind, "tool_group");
  assert.equal(single[0].tools.length, 1);
});

const ping = (turn, at = "2026-11-20T02:00:00Z") => [
  { kind: "user", key: `u${turn}`, turnId: turn, text: "Cache keep-alive. Reply with the single word: ok", system: "cache_keep_warm", ts: at },
  { kind: "assistant", key: `a${turn}`, turnId: turn, text: "ok" },
  { kind: "turn_end", key: `e${turn}`, turnId: turn, status: "completed" },
];

test("consecutive system noise folds into one group; a person's message ends it", async () => {
  const { collapseSystemNoise } = await import("./transcript-view.ts");
  const items = [
    { kind: "user", key: "u1", turnId: 1, text: "Plan my Monday" },
    { kind: "assistant", key: "a1", turnId: 1, text: "Three things." },
    { kind: "turn_end", key: "e1", turnId: 1, status: "completed" },
    ...ping(2), ...ping(3),
    { kind: "session_reset", key: "r1" },
    ...ping(4),
    { kind: "user", key: "u5", turnId: 5, text: "Thanks" },
    { kind: "recalled", key: "m5", turnId: 5, notes: [], conversations: [] },
    { kind: "assistant", key: "a5", turnId: 5, text: "Any time." },
  ];
  const out = collapseSystemNoise(items);
  assert.deepEqual(out.map((x) => x.kind), ["user", "assistant", "turn_end", "noise", "user", "noise", "assistant"]);
  assert.equal(out[3].key, "noise-u2", "keyed by its first item, so it holds as the run grows");
  assert.equal(out[3].items.length, 10);
  assert.deepEqual(out[5].items.map((x) => x.key), ["m5"]);
  // Nothing is lost and the order holds.
  assert.deepEqual(out.flatMap((x) => (x.kind === "noise" ? x.items : [x])), items);
});

test("noise is left out of what is announced, usage and the latest answer; an approval never is noise", async () => {
  const { withoutNoise, systemTurnRunning, isNoise, systemTurnIds } = await import("./transcript-view.ts");
  const items = [
    { kind: "user", key: "u1", turnId: 1, text: "Plan my Monday" },
    { kind: "assistant", key: "a1", turnId: 1, text: "Three things." },
    ...ping(2),
    { kind: "engine_switched", key: "s1", turnId: 3 },
    { kind: "compacted", key: "c1", turnId: 3 },
  ];
  assert.deepEqual(withoutNoise(items).map((x) => x.key), ["u1", "a1"]);
  assert.equal(announcement(withoutNoise(items)).key, "a1", "the real answer, not the keep-alive's ok");
  assert.equal(isNoise({ kind: "approval", key: "p", turnId: 2, status: "pending" }, systemTurnIds(items)), false);
  assert.equal(systemTurnRunning(items, 2), true);
  assert.equal(systemTurnRunning(items, 1), false);
  assert.equal(systemTurnRunning(items, null), false);
});

test("a noise group lists one event per keep-alive turn, with its reply and how it ended", async () => {
  const { noiseEvents, noiseSummary } = await import("./transcript-view.ts");
  const running = [{ kind: "user", key: "u9", turnId: 9, text: "Cache keep-alive. Reply with the single word: ok", system: "cache_keep_warm", ts: "2026-11-20T03:00:00Z" }];
  const events = noiseEvents([...ping(2), { kind: "session_reset", key: "r1" }, ...ping(3), ...running]);
  assert.deepEqual(events.map((e) => e.kind), ["keep_alive", "session_reset", "keep_alive", "keep_alive"]);
  assert.deepEqual(events[0], { kind: "keep_alive", key: "u2", ts: "2026-11-20T02:00:00Z", reply: "ok", ended: "completed" });
  assert.equal(events[3].ended, null, "still running");
  assert.deepEqual(noiseSummary(events), { count: 4, kinds: [{ kind: "keep_alive", count: 3 }, { kind: "session_reset", count: 1 }] });
});

test("the announcer's words come from the translator when one is given", () => {
  const say = (key, params) => `${key}${params ? JSON.stringify(params) : ""}`;
  assert.equal(announcement([other("turn_end", "e", { status: "failed" })], say).text, "transcript.announce.failed");
  assert.equal(announcement([other("assistant", "a", { text: "Hi" })], say).text, 'transcript.announce.replied{"text":"Hi"}');
});

test("retry asks the last turn again: on its end when it failed or stopped, else on its last answer", async () => {
  const { retryPlan } = await import("./transcript-view.ts");
  const turn = (id, status, answer = "Here.") => [
    { kind: "user", key: `u${id}`, turnId: id, text: `ask ${id}`, attachments: [{ id: "a".repeat(32) }], skills: ["deck"] },
    ...(answer ? [{ kind: "assistant", key: `a${id}`, turnId: id, text: answer }] : []),
    ...(status ? [{ kind: "turn_end", key: `e${id}`, turnId: id, status }] : []),
  ];
  assert.deepEqual(retryPlan([...turn(1, "completed"), ...turn(2, "completed")]), {
    turnId: 2, anchor: "a2", prompt: { text: "ask 2", attachmentIds: ["a".repeat(32)], skills: ["deck"] },
  });
  assert.equal(retryPlan(turn(3, "failed")).anchor, "e3");
  assert.equal(retryPlan(turn(4, "cancelled", "partial")).anchor, "e4");
  assert.equal(retryPlan(turn(5, "interrupted", "")).anchor, "e5");
  // Still running, or a finished turn with no answer to hang it on: nothing to offer.
  assert.equal(retryPlan(turn(6, null)), null);
  assert.equal(retryPlan(turn(7, "completed", "")), null);
  assert.equal(retryPlan([]), null);
  // A steer in the same turn is not what is sent again; the opening message is.
  const steered = [...turn(8, null), { kind: "user", key: "s8", turnId: 8, text: "also this" }, { kind: "turn_end", key: "e8", turnId: 8, status: "completed" }];
  assert.equal(retryPlan(steered).prompt.text, "ask 8");
  assert.equal(retryPlan(steered).anchor, "a8");
});
