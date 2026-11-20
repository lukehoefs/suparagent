import assert from "node:assert/strict";
import { test } from "node:test";
import { COMPUTERS_EVERY_MS, computersPhase, REMOTE_COMPUTERS_PATH, remoteComputersKey } from "./computers-page.ts";
import { createCache } from "./swr.ts";

const computer = { id: 1, name: "Atlas computer", state: "online" };

test("the cloud computer list has one key per workspace and session", () => {
  assert.equal(REMOTE_COMPUTERS_PATH, "/remote-computers");
  assert.equal(remoteComputersKey({ user_id: "u1", person_id: null }, "w_1"), "w_1|user:u1|/remote-computers");
  assert.equal(remoteComputersKey({ user_id: "u1", person_id: 4 }, "w_1"), "w_1|person:4|/remote-computers");
  assert.notEqual(remoteComputersKey({ user_id: "u1", person_id: null }, "w_1"), remoteComputersKey({ user_id: "u2", person_id: null }, "w_1"));
  assert.notEqual(remoteComputersKey({ user_id: "u1", person_id: null }, "w_1"), remoteComputersKey({ user_id: "u1", person_id: null }, "w_2"));
  assert.equal(COMPUTERS_EVERY_MS, 30_000);
});

test("the page shows a skeleton only while nothing is known, and keeps a list through a failed refresh", () => {
  assert.equal(computersPhase({ data: undefined, failed: false }), "loading");
  assert.equal(computersPhase({ data: undefined, failed: true }), "failed");
  assert.equal(computersPhase({ data: [], failed: false }), "ready");
  assert.equal(computersPhase({ data: [computer], failed: true }), "ready");
  // An older backend without the routes (404) is said once, not as an error.
  assert.equal(computersPhase({ data: null, failed: false }), "unsupported");
});

test("a list kept from an earlier visit shows at once, and a change's own answer outranks a read in flight", async () => {
  const cache = createCache({ storage: () => null });
  const key = remoteComputersKey({ user_id: "u1", person_id: null }, "w_1");
  await cache.fetch(key, async () => [computer]);
  assert.deepEqual(cache.peek(key).data, [computer], "a second visit starts from the last list");

  let finish;
  const read = cache.fetch(key, () => new Promise((resolve) => { finish = resolve; }));
  const taken = { ...computer, human_control: true };
  cache.mutate(key, (list) => list.map((item) => (item.id === taken.id ? taken : item)));
  finish([computer]);
  await read;
  assert.deepEqual(cache.peek(key).data, [taken], "the older read is dropped");
});
