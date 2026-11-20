import assert from "node:assert/strict";
import { test } from "node:test";
import { agentScreen, agentStatus, chunk, clientAgentIds, clientsCovering, engineSummary, fitColumns, lastActivity, runningByAgent, splitRoster, teamStatus, waitingAgentIds } from "./roster.ts";

const agent = (id, name, extra = {}) => ({ id, name, pinned: false, archived_at: null, ...extra });

test("live agents come pinned first, then by name; archived ones apart", () => {
  const { live, archived } = splitRoster([
    agent(1, "scout"),
    agent(2, "Atlas"),
    agent(3, "Verde", { pinned: true }),
    agent(4, "Ledger", { archived_at: "2026-11-01T00:00:00Z" }),
    agent(5, "Fleet", { archived_at: "2026-11-02T00:00:00Z", pinned: true }),
  ]);
  assert.deepEqual(live.map((a) => a.id), [3, 2, 1]);
  assert.deepEqual(archived.map((a) => a.id), [5, 4]);
  assert.deepEqual(splitRoster(null), { live: [], archived: [] });
});

test("team states map onto the status language", () => {
  assert.equal(teamStatus("working"), "running");
  assert.equal(teamStatus("waiting_on_you"), "waiting");
  assert.equal(teamStatus("idle"), "idle");
  assert.equal(teamStatus("something_new"), null);
  assert.equal(teamStatus(undefined), null);
});

test("waiting comes from approvals and questions in the agent's own threads", () => {
  const threads = [{ id: 10, agent_id: 1 }, { id: 11, agent_id: 2 }, { id: 12, agent_id: null }];
  const attention = [
    { kind: "approval", title: "Atlas wants to use a tool", thread_id: 10 },
    { kind: "signed_out", title: "Claude is signed out", thread_id: 11 },
    { kind: "question", title: "Scout asks", thread_id: 99 },
    { kind: "question", title: "Plain chat asks", thread_id: 12 },
  ];
  assert.deepEqual([...waitingAgentIds(attention, threads)], [1]);
  assert.equal(waitingAgentIds(null, threads).size, 0);
});

test("a card claims a status only when something reports it", () => {
  const team = [{ id: 1, state: "working" }, { id: 2, state: "idle" }];
  assert.equal(agentStatus(1, team, new Set()), "running");
  assert.equal(agentStatus(2, team, new Set()), "idle");
  assert.equal(agentStatus(2, team, new Set([2])), "waiting");
  assert.equal(agentStatus(1, team, new Set([1])), "waiting");
  // Not on the team and nothing waiting: no pill, never a made-up "Idle".
  assert.equal(agentStatus(3, team, new Set()), null);
  assert.equal(agentStatus(3, null, new Set([3])), "waiting");
});

test("the engine line names the engine and the model really used", () => {
  const engines = [
    { id: "claude", label: "Claude", available: true, reason: null, default_model: null, models: [{ id: "opus", label: "Opus", default: false }, { id: "sonnet", label: "Sonnet", default: true }] },
    { id: "codex", label: "Codex", available: false, reason: "Not signed in", default_model: "gpt-5", models: [] },
  ];
  assert.deepEqual(engineSummary({ provider: "claude", model: "opus" }, engines), { engine: "Claude", model: "Opus", available: true, reason: null });
  assert.equal(engineSummary({ provider: "claude", model: null }, engines).model, "Sonnet");
  assert.equal(engineSummary({ provider: "claude", model: "my-custom" }, engines).model, "my-custom");
  assert.deepEqual(engineSummary({ provider: "codex", model: null }, engines), { engine: "Codex", model: "gpt-5", available: false, reason: "Not signed in" });
  // Engines not loaded: the stored id, and no "default" placeholder for a null model.
  assert.deepEqual(engineSummary({ provider: "claude", model: null }, null), { engine: "claude", model: null, available: null, reason: null });
  assert.equal(engineSummary({ provider: "claude", model: "opus" }, null).model, "opus");
});

test("client filter and the clients count use real assignments", () => {
  const clients = [{ id: "lh", agent_ids: [1, 2] }, { id: "pf", agent_ids: [3] }, { id: "empty", agent_ids: [] }];
  assert.equal(clientAgentIds(clients, ""), null);
  assert.deepEqual([...clientAgentIds(clients, "lh")], [1, 2]);
  assert.equal(clientAgentIds(clients, "gone"), null);
  assert.equal(clientsCovering(clients, new Set([1, 3])), 2);
  assert.equal(clientsCovering(clients, new Set([9])), 0);
  assert.equal(clientsCovering(null, new Set([1])), 0);
});

test("the team chart fits what the width allows, in rows", () => {
  assert.equal(fitColumns(0, 5, 160, 12), 5);
  assert.equal(fitColumns(1000, 5, 160, 12), 5);
  assert.equal(fitColumns(500, 5, 160, 12), 2);
  assert.equal(fitColumns(100, 5, 160, 12), 1);
  assert.equal(fitColumns(1000, 0, 160, 12), 1);
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([1, 2], 0), [[1], [2]]);
  assert.deepEqual(chunk([], 3), []);
});

// ---- Redesign 2.6: the agent card's status, what it is doing now, what it did last, its screen.

test("a card's status: waiting, then working, then error, then idle only when it is known", () => {
  const team = [{ id: 1, state: "idle" }, { id: 2, state: "working" }];
  const running = new Set([3]);
  const errors = new Set([1, 3, 4]);
  // A running answer says working even for an agent not on the team.
  assert.equal(agentStatus(3, team, new Set(), { running, errors }), "running");
  assert.equal(agentStatus(3, team, new Set([3]), { running, errors }), "waiting");
  // An error outranks the team's idle, not its working.
  assert.equal(agentStatus(1, team, new Set(), { errors }), "error");
  assert.equal(agentStatus(2, team, new Set(), { errors: new Set([2]) }), "running");
  assert.equal(agentStatus(4, null, new Set(), { errors }), "error");
  // Idle off the team only while what runs is known; never a guess.
  assert.equal(agentStatus(5, team, new Set(), { running, errors }), null);
  assert.equal(agentStatus(5, team, new Set(), { running, errors, known: true }), "idle");
});

test("what an agent is doing now: its newest running answer, with the step it is on", () => {
  const running = [
    { thread_id: 10, agent_id: 1, title: "Supplier price check", started_at: "2026-11-20T10:00:00Z", current_step: "Reading the pricing page", approvals: [] },
    { thread_id: 11, agent_id: 1, title: "Older run", started_at: "2026-11-20T09:00:00Z", current_step: null, approvals: [] },
    { thread_id: 12, agent_id: 2, title: "Weekly content plan · Fri 20 Nov 02:49 PST", started_at: "2026-11-20T09:30:00Z", approvals: [{ id: "a" }] },
    { thread_id: 13, agent_id: null, title: "A plain chat", started_at: "2026-11-20T11:00:00Z", approvals: [] },
  ];
  const now = runningByAgent(running);
  assert.deepEqual(now.get(1), { threadId: 10, title: "Supplier price check", step: "Reading the pricing page", since: "2026-11-20T10:00:00Z", waiting: false });
  // A routine's run is named by its routine; an answer with no tool call yet has no step.
  assert.deepEqual(now.get(2), { threadId: 12, title: "Weekly content plan", step: null, since: "2026-11-20T09:30:00Z", waiting: true });
  assert.equal(now.size, 2);
  assert.equal(runningByAgent(null).size, 0);
});

test("what an agent did last: its newest live conversation and when it moved", () => {
  const threads = [
    { id: 1, agent_id: 7, title: "Old", archived_at: null, updated_at: "2026-11-01T10:00:00Z" },
    { id: 2, agent_id: 7, title: "Production digest · Tue 17 Nov 07:35 PST", archived_at: null, updated_at: "2026-11-02T10:00:00Z", last_turn_at: "2026-11-02T09:58:00Z" },
    { id: 3, agent_id: 7, title: "Archived", archived_at: "2026-11-04T00:00:00Z", updated_at: "2026-11-03T10:00:00Z" },
  ];
  assert.deepEqual(lastActivity(threads, 7), { threadId: 2, title: "Production digest", at: "2026-11-02T09:58:00Z" });
  assert.equal(lastActivity(threads, 8), null);
  assert.equal(lastActivity(null, 7), null);
});

test("the screen a card shows: the cloud computer, else a desktop of its own", () => {
  assert.deepEqual(agentScreen({ remote_computer: { id: 4, state: "online" }, computer: { id: 9, kind: "desktop", state: "running" } }), { source: "remote", id: 4, on: true });
  assert.deepEqual(agentScreen({ remote_computer: { id: 4, state: "offline" } }), { source: "remote", id: 4, on: false });
  assert.deepEqual(agentScreen({ computer: { id: 9, kind: "desktop", state: "running" } }), { source: "local", id: 9, on: true });
  assert.deepEqual(agentScreen({ computer: { id: 9, kind: "desktop", state: "stopped" } }), { source: "local", id: 9, on: false });
  // A shell computer has no screen; one never made, or going away, is none.
  assert.equal(agentScreen({ computer: { id: 9, kind: "shell", state: "running" } }), null);
  assert.equal(agentScreen({ computer: { id: 9, kind: "desktop", state: "missing" } }), null);
  assert.equal(agentScreen({}), null);
});
