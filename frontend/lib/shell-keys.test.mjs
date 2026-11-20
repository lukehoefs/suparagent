import assert from "node:assert/strict";
import { test } from "node:test";
import { SHELL_PATHS, shellKeys, shellOwner } from "./shell-keys.ts";

const owner = { user_id: "u1", person_id: null };
const member = { user_id: "u1", person_id: 9 };

test("the lists belong to the signed-in member, else to the identity", () => {
  assert.equal(shellOwner(null), "");
  assert.equal(shellOwner({ user_id: null, person_id: null }), "");
  assert.equal(shellOwner({ user_id: null }), "");
  assert.equal(shellOwner(owner), "user:u1");
  assert.equal(shellOwner(member), "person:9");
  assert.equal(shellOwner({ user_id: null, person_id: 0 }), "person:0");
});

test("each list has one fixed key: workspace, owner, then the API path it caches", () => {
  const keys = shellKeys(owner, "w_1");
  assert.equal(keys.agents, "w_1|user:u1|/agents?include_archived=true");
  assert.equal(keys.threads(false), "w_1|user:u1|/threads");
  assert.equal(keys.threads(true), "w_1|user:u1|/threads?include_archived=true");
  assert.equal(keys.team, "w_1|user:u1|/team");
  assert.equal(keys.computers, "w_1|user:u1|/computers");
  assert.equal(keys.attention, "w_1|user:u1|/needs-you");
  const again = shellKeys({ ...owner }, "w_1");
  for (const name of ["agents", "team", "computers", "attention"]) assert.equal(again[name], keys[name], "the same session gives the same keys");
  assert.equal(again.threads(true), keys.threads(true));
  assert.equal(Object.keys(SHELL_PATHS).length, 6);
});

test("refreshing the conversations covers both views", () => {
  const keys = shellKeys(owner, "");
  assert.ok(keys.threads(true).startsWith(keys.threads(false)));
});

test("another person, identity or workspace never shares a key", () => {
  const mine = shellKeys(owner, "w_1");
  for (const other of [shellKeys(member, "w_1"), shellKeys({ user_id: "u2", person_id: null }, "w_1"), shellKeys(owner, "w_2"), shellKeys(null, "w_1")]) {
    for (const name of ["agents", "team", "computers", "attention"]) {
      assert.notEqual(other[name], mine[name]);
      assert.ok(!other[name].startsWith(mine[name]) && !mine[name].startsWith(other[name]), name);
    }
    assert.ok(!other.threads(false).startsWith(mine.threads(false)));
  }
});
