import assert from "node:assert/strict";
import { test } from "node:test";
import {
  agentVersion,
  anyDirty,
  approvalChoices,
  clientIdsOf,
  INSTRUCTIONS_MAX_BYTES,
  memorySwitches,
  openTab,
  sameIds,
  teamChanges,
  utf8Bytes,
  visibleTabs,
  withAgentClients,
} from "./agent-settings.ts";
import { AGENT_TABS } from "./agent-pages.ts";
import { en } from "./i18n.ts";

test("sizes are counted in UTF-8 bytes, like the backend", () => {
  assert.equal(utf8Bytes(""), 0);
  assert.equal(utf8Bytes("abc"), 3);
  assert.equal(utf8Bytes("é"), 2);
  assert.equal(utf8Bytes("日本"), 6);
  assert.equal(INSTRUCTIONS_MAX_BYTES, 24000);
});

test("client membership is read and changed for one agent only", () => {
  const clients = [
    { id: "a", name: "A", agent_ids: [1, 2] },
    { id: "b", name: "B", agent_ids: [2] },
    { id: "c", name: "C", agent_ids: [] },
  ];
  assert.deepEqual(clientIdsOf(clients, 2), ["a", "b"]);
  assert.deepEqual(clientIdsOf(clients, 9), []);
  assert.deepEqual(clientIdsOf(null, 1), []);

  const next = withAgentClients(clients, 2, ["b", "c"]);
  assert.deepEqual(next.map((c) => c.agent_ids), [[1], [2], [2]]);
  // Unchanged clients keep their object; other agents' ids stay.
  assert.equal(next[1], clients[1]);
  assert.deepEqual(clients[0].agent_ids, [1, 2]);
  assert.deepEqual(withAgentClients(clients, 1, []).map((c) => c.agent_ids), [[2], [2], []]);
});

test("id lists compare without order", () => {
  assert.ok(sameIds(["a", "b"], ["b", "a"]));
  assert.ok(!sameIds(["a"], ["a", "b"]));
  assert.ok(sameIds([], []));
});

test("team changes add the ticked, remove the unticked, skip the lead", () => {
  assert.deepEqual(teamChanges({ 2: true, 3: false, 4: true, 5: false, 1: true }, [3, 4], 1), { add: [2], remove: [3] });
  assert.deepEqual(teamChanges({}, [3], 1), { add: [], remove: [] });
});

test("only the owner may move an agent to accept edits", () => {
  const modes = [{ value: "ask" }, { value: "accept_edits" }, { value: "plan" }];
  assert.deepEqual(approvalChoices(modes, "ask", true).map((m) => m.value), ["ask", "accept_edits", "plan"]);
  assert.deepEqual(approvalChoices(modes, "ask", false).map((m) => m.value), ["ask", "plan"]);
  assert.deepEqual(approvalChoices(modes, "accept_edits", false).map((m) => m.value), ["ask", "accept_edits", "plan"]);
});

test("only the owner may move an agent to full access; a device keeps it if the agent has it", () => {
  const modes = [{ value: "ask" }, { value: "accept_edits" }, { value: "plan" }, { value: "full_access" }];
  assert.deepEqual(approvalChoices(modes, "ask", true).map((m) => m.value), ["ask", "accept_edits", "plan", "full_access"]);
  assert.deepEqual(approvalChoices(modes, "ask", false).map((m) => m.value), ["ask", "plan"]);
  assert.deepEqual(approvalChoices(modes, "full_access", false).map((m) => m.value), ["ask", "plan", "full_access"]);
  // Keeping accept edits never offers full access to a device.
  assert.deepEqual(approvalChoices(modes, "accept_edits", false).map((m) => m.value), ["ask", "accept_edits", "plan"]);
});

test("recall and upkeep depend on the notes switch", () => {
  assert.deepEqual(memorySwitches({}), { notes: true, recall: true, upkeep: true, dependentsDisabled: false });
  assert.deepEqual(
    memorySwitches({ memory_enabled: false, recall_enabled: true, memory_upkeep: false }),
    { notes: false, recall: true, upkeep: false, dependentsDisabled: true },
  );
});

test("any dirty tab counts", () => {
  assert.equal(anyDirty({}), false);
  assert.equal(anyDirty({ soul: false, profile: false }), false);
  assert.equal(anyDirty({ soul: false, profile: true }), true);
});

test("a member without admin sees only the tabs their device may use", () => {
  assert.deepEqual(visibleTabs(AGENT_TABS, true), [...AGENT_TABS]);
  assert.deepEqual(visibleTabs(AGENT_TABS, false), ["profile", "memory"]);
  assert.equal(openTab("soul", visibleTabs(AGENT_TABS, true)), "soul");
  assert.equal(openTab("soul", visibleTabs(AGENT_TABS, false)), "profile");
  assert.equal(openTab("memory", visibleTabs(AGENT_TABS, false)), "memory");
  assert.equal(openTab("profile", []), "profile");
});

test("the Routines tab sits after Memory and is the owner's only", () => {
  assert.deepEqual(visibleTabs(AGENT_TABS, true), ["profile", "soul", "skills", "tools", "memory", "routines", "computer"]);
  assert.ok(!visibleTabs(AGENT_TABS, false).includes("routines"));
  assert.equal(openTab("routines", visibleTabs(AGENT_TABS, true)), "routines");
  assert.equal(openTab("routines", visibleTabs(AGENT_TABS, false)), "profile");
});

test("a fresh read is a new edit only when the agent itself changed", () => {
  const agent = { id: 1, name: "Atlas", updated_at: "2026-11-20T10:00:00Z", computer: { state: "running" } };
  assert.equal(agentVersion(agent), agentVersion({ ...agent, computer: { state: "stopped" } }), "a computer's state is not an edit");
  assert.notEqual(agentVersion(agent), agentVersion({ ...agent, updated_at: "2026-11-20T10:05:00Z" }));
  // An older backend without updated_at: the fields say it.
  const old = { id: 1, name: "Atlas", remote_computer: { state: "online" } };
  assert.equal(agentVersion(old), agentVersion({ ...old, remote_computer: { state: "offline" } }));
  assert.notEqual(agentVersion(old), agentVersion({ ...old, name: "Atlas 2" }));
});

test("every tab label the page builds exists in the English table", () => {
  for (const tab of AGENT_TABS) assert.ok(`agentSettings.tab.${tab}` in en, tab);
});
