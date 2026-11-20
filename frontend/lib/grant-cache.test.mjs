import assert from "node:assert/strict";
import { test } from "node:test";
import { asSaved, grantsKey, hasUnsavedPicks, keepUnsavedPick, keepUnsavedPicks } from "./grant-cache.ts";

const row = (id, granted, picked = granted) => ({
  conn: { id },
  granted: granted === null ? null : new Set(granted),
  picked: new Set(picked ?? []),
});

test("each agent's server and plugin cards have their own key per workspace and person", () => {
  const owner = { user_id: "u1", person_id: null };
  assert.equal(grantsKey(owner, "servers", 3, "w_1"), "w_1|user:u1|/agents/3/tool-grants/servers");
  assert.equal(grantsKey(owner, "plugins", 3, "w_1"), "w_1|user:u1|/agents/3/tool-grants/plugins");
  assert.notEqual(grantsKey(owner, "servers", 3, "w_1"), grantsKey(owner, "servers", 4, "w_1"));
  assert.notEqual(grantsKey(owner, "servers", 3, "w_1"), grantsKey({ user_id: "u1", person_id: 2 }, "servers", 3, "w_1"));
});

test("a card has unsaved ticks only when its saved grants are known and differ", () => {
  assert.equal(hasUnsavedPicks(row("a", ["x"])), false);
  assert.equal(hasUnsavedPicks(row("a", ["x"], ["x", "y"])), true);
  assert.equal(hasUnsavedPicks(row("a", ["x", "y"], ["y", "x"])), false, "order does not matter");
  assert.equal(hasUnsavedPicks(row("a", null, ["x"])), false, "unknown grants: nothing to compare");
});

test("a fresh read replaces the cards but keeps ticks the person has not saved", () => {
  const shown = [row("a", ["x"], ["x", "y"]), row("b", ["z"]), row("gone", ["q"])];
  const fresh = [row("a", ["x", "w"]), row("b", ["z", "v"]), row("new", [])];
  const next = keepUnsavedPicks(shown, fresh);
  assert.deepEqual(next.map((r) => r.conn.id), ["a", "b", "new"], "the server's list decides which cards there are");
  assert.deepEqual([...next[0].picked].sort(), ["x", "y"], "unsaved ticks stay");
  assert.deepEqual([...next[0].granted].sort(), ["w", "x"], "the saved grants are the fresh ones");
  assert.deepEqual([...next[1].picked].sort(), ["v", "z"], "a card without unsaved ticks takes the fresh grants");
  assert.equal(keepUnsavedPick(undefined, fresh[2]), fresh[2]);
  assert.deepEqual(keepUnsavedPicks(null, fresh), fresh);
});

test("the cache keeps cards as saved, never the ticks on screen", () => {
  const kept = asSaved([row("a", ["x"], ["x", "y"]), row("b", null, ["z"])]);
  assert.deepEqual([...kept[0].picked], ["x"]);
  assert.deepEqual([...kept[1].picked], []);
});
