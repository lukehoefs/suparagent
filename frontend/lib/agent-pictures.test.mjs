import assert from "node:assert/strict";
import { test } from "node:test";
import { createPictureStore, PICTURE_SIDE, squareCrop } from "./agent-pictures.ts";

// A store whose requests are answered by hand. `enabled` is what the page has said about the
// session (an admin's by default); null: nothing said yet.
function harness({ enabled = true, waitForList = false } = {}) {
  const pending = [];
  const revoked = [];
  let clock = 1_000;
  let n = 0;
  const store = createPictureStore({
    load: (agentId) => new Promise((resolve, reject) => pending.push({ agentId, resolve, reject })),
    classify: (error) => error.kind,
    revoke: (url) => revoked.push(url),
    now: () => clock,
    retryMs: 100,
    waitForList,
  });
  if (enabled !== null) store.setEnabled(enabled);
  let changes = 0;
  store.subscribe(() => { changes += 1; });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    store,
    pending,
    revoked,
    settle,
    changes: () => changes,
    tick: (ms) => { clock += ms; },
    answer: async (index, url = `blob:${++n}`) => { pending[index].resolve(url); await settle(); return url; },
    fail: async (index, kind) => { pending[index].reject({ kind }); await settle(); },
  };
}

test("a picture is read once and shared", async () => {
  const h = harness();
  assert.equal(h.store.state(1), "unknown");
  h.store.ensure(1);
  h.store.ensure(1);
  assert.equal(h.pending.length, 1);
  assert.equal(h.store.state(1), "loading");
  assert.equal(h.store.url(1), null);
  const url = await h.answer(0);
  assert.equal(h.store.url(1), url);
  assert.equal(h.store.state(1), "ready");
  h.store.ensure(1);
  assert.equal(h.pending.length, 1);
  assert.ok(h.changes() >= 2);
});

test("a 404 means no picture, and is not asked again", async () => {
  const h = harness();
  h.store.ensure(2);
  await h.fail(0, "none");
  assert.equal(h.store.state(2), "none");
  assert.equal(h.store.url(2), null);
  h.tick(10_000);
  h.store.ensure(2);
  assert.equal(h.pending.length, 1);
});

test("a 403 stops every later request", async () => {
  const h = harness();
  h.store.ensure(1);
  await h.fail(0, "blocked");
  h.store.ensure(2);
  h.store.refresh(3);
  assert.equal(h.pending.length, 1);
  assert.equal(h.store.state(2), "none");
  assert.equal(h.store.isBlocked(), true);
});

test("another failure is tried again only after a while", async () => {
  const h = harness();
  h.store.ensure(1);
  await h.fail(0, "retry");
  assert.equal(h.store.state(1), "unknown");
  h.store.ensure(1);
  assert.equal(h.pending.length, 1);
  h.tick(150);
  h.store.ensure(1);
  assert.equal(h.pending.length, 2);
});

test("refresh keeps the old picture until the new one arrives, then frees it", async () => {
  const h = harness();
  h.store.ensure(1);
  const first = await h.answer(0);
  h.store.refresh(1);
  assert.equal(h.store.url(1), first);
  assert.equal(h.store.state(1), "loading");
  const second = await h.answer(1);
  assert.equal(h.store.url(1), second);
  assert.deepEqual(h.revoked, [first]);
});

test("clear shows initials at once and drops a late answer", async () => {
  const h = harness();
  h.store.ensure(1);
  const first = await h.answer(0);
  h.store.refresh(1);
  h.store.clear(1);
  assert.equal(h.store.url(1), null);
  assert.equal(h.store.state(1), "none");
  const late = await h.answer(1);
  assert.equal(h.store.url(1), null);
  assert.deepEqual(h.revoked, [first, late]);
});

test("an answer to an older request is dropped", async () => {
  const h = harness();
  h.store.ensure(1);
  h.store.refresh(1);
  const old = await h.answer(0);
  assert.equal(h.store.url(1), null);
  assert.deepEqual(h.revoked, [old]);
  const fresh = await h.answer(1);
  assert.equal(h.store.url(1), fresh);
});

test("nothing is read until the page says the session may, then each agent asked for is read once", async () => {
  const h = harness({ enabled: null });
  h.store.ensure(1);
  h.store.ensure(1);
  h.store.ensure(2);
  assert.equal(h.pending.length, 0);
  assert.equal(h.store.state(1), "unknown");
  h.store.setEnabled(true);
  assert.deepEqual(h.pending.map((p) => p.agentId), [1, 2]);
  h.store.setEnabled(true);
  h.store.ensure(1);
  assert.equal(h.pending.length, 2);
  const url = await h.answer(0);
  assert.equal(h.store.url(1), url);
});

test("a member's page never asks for a picture", () => {
  const h = harness({ enabled: false });
  h.store.ensure(1);
  h.store.ensure(2);
  h.store.refresh(3);
  assert.equal(h.pending.length, 0);
  assert.equal(h.store.state(1), "none");
  assert.equal(h.store.url(1), null);
  // Signed in again as an admin: the agents on screen are read then.
  h.store.setEnabled(true);
  assert.deepEqual(h.pending.map((p) => p.agentId), [1, 2, 3]);
});

test("when pictures are turned off every held picture is let go, and late answers are dropped", async () => {
  const h = harness();
  h.store.ensure(1);
  const first = await h.answer(0);
  h.store.ensure(2);
  h.store.setEnabled(false);
  assert.equal(h.store.url(1), null);
  assert.equal(h.store.state(1), "none");
  const late = await h.answer(1);
  assert.equal(h.store.url(2), null);
  assert.deepEqual(h.revoked, [first, late]);
});

test("a fresh agent list forgets agents not in it, so a reused id is read again", async () => {
  const h = harness();
  h.store.ensure(1);
  h.store.ensure(2);
  const one = await h.answer(0);
  const two = await h.answer(1);
  const before = h.changes();
  h.store.prune([2, 3]);
  assert.equal(h.store.url(1), null);
  assert.equal(h.store.state(1), "unknown");
  assert.equal(h.store.url(2), two);
  assert.deepEqual(h.revoked, [one]);
  assert.equal(h.changes(), before + 1);
  // Nothing to forget: nobody is told.
  h.store.prune([2]);
  assert.equal(h.changes(), before + 1);
  // A new agent given id 1 asks for its own picture.
  h.store.ensure(1);
  assert.equal(h.pending.length, 3);
  assert.equal(h.pending[2].agentId, 1);
});

test("a deleted agent shows initials at once, and its id is read again once the list drops it", async () => {
  const h = harness();
  h.store.ensure(4);
  const old = await h.answer(0);
  h.store.clear(4);
  assert.equal(h.store.url(4), null);
  h.store.ensure(4);
  assert.equal(h.pending.length, 1);
  h.store.prune([]);
  h.store.ensure(4);
  assert.equal(h.pending.length, 2);
  assert.deepEqual(h.revoked, [old]);
});

test("a fresh agent list drops an answer still on its way for an agent not in it", async () => {
  const h = harness();
  h.store.ensure(5);
  h.store.prune([]);
  const late = await h.answer(0);
  assert.equal(h.store.url(5), null);
  assert.equal(h.store.state(5), "unknown");
  assert.deepEqual(h.revoked, [late]);
});

test("an uploaded picture is cut to the centred square, at most PICTURE_SIDE wide", () => {
  assert.deepEqual(squareCrop(2000, 1000), { sx: 500, sy: 0, size: 1000, side: PICTURE_SIDE });
  assert.deepEqual(squareCrop(300, 401), { sx: 0, sy: 50, size: 300, side: 300 });
  assert.deepEqual(squareCrop(512, 512), { sx: 0, sy: 0, size: 512, side: 512 });
  assert.deepEqual(squareCrop(0, 10), { sx: 0, sy: 5, size: 0, side: 0 });
});

test("an id that now belongs to a newly created agent is read again, however the old one was deleted", async () => {
  const h = harness();
  h.store.prune([{ id: 7, created_at: "2026-11-01T10:00:00Z" }]);
  h.store.ensure(7);
  const old = await h.answer(0);
  assert.equal(h.store.url(7), old);
  // The same agent in a later list: nothing is forgotten.
  h.store.prune([{ id: 7, created_at: "2026-11-01T10:00:00Z" }]);
  assert.equal(h.store.url(7), old);
  // Deleted elsewhere (an undo card, the team lead) and the id given to a new agent: the list
  // still has id 7, but with another created_at, so its picture is forgotten and read again.
  h.store.prune([{ id: 7, created_at: "2026-11-17T09:00:00Z" }]);
  assert.equal(h.store.url(7), null);
  assert.deepEqual(h.revoked, [old]);
  h.store.ensure(7);
  assert.equal(h.pending.length, 2);
  assert.equal(h.pending[1].agentId, 7);
});

test("an agent the list says has no picture shows initials without a request", async () => {
  const h = harness();
  h.store.prune([{ id: 4, created_at: "a", has_avatar: false }, { id: 5, created_at: "b", has_avatar: true }]);
  h.store.ensure(4);
  h.store.ensure(5);
  assert.deepEqual(h.pending.map((p) => p.agentId), [5]);
  assert.equal(h.store.state(4), "none");
  assert.equal(h.store.url(4), null);
});

test("an agent the list does not describe is still asked for", async () => {
  const h = harness();
  h.store.prune([{ id: 6, created_at: "a" }, { id: 7, created_at: "b", has_avatar: null }]);
  h.store.ensure(6);
  h.store.ensure(7);
  assert.deepEqual(h.pending.map((p) => p.agentId), [6, 7]);
});

test("a picture set elsewhere is read when the next list says it exists", async () => {
  const h = harness();
  h.store.prune([{ id: 8, created_at: "a", has_avatar: false }]);
  h.store.ensure(8);
  assert.equal(h.pending.length, 0);
  h.store.prune([{ id: 8, created_at: "a", has_avatar: true }]);
  assert.deepEqual(h.pending.map((p) => p.agentId), [8]);
  const url = await h.answer(0);
  assert.equal(h.store.url(8), url);
  // A later list that still says so asks nothing more.
  h.store.prune([{ id: 8, created_at: "a", has_avatar: true }]);
  assert.equal(h.pending.length, 1);
});

// The page's store waits for the first agent list: an avatar drawn before it (a cached sidebar,
// Today's rows) must not ask for a picture the list would say does not exist (a 404 each).
test("waiting for the list: nothing is read before it, then only the pictures it says exist", () => {
  const h = harness({ enabled: null, waitForList: true });
  h.store.ensure(1);
  h.store.ensure(2);
  h.store.setEnabled(true);
  assert.equal(h.pending.length, 0, "read before the list");
  h.store.prune([{ id: 1, has_avatar: false }, { id: 2, has_avatar: true }]);
  assert.deepEqual(h.pending.map((p) => p.agentId), [2]);
  assert.equal(h.store.state(1), "none");
  h.store.ensure(1);
  assert.equal(h.pending.length, 1);
});

test("waiting for the list: the list may come before the page turns pictures on", () => {
  const h = harness({ enabled: null, waitForList: true });
  h.store.ensure(3);
  h.store.prune([{ id: 3, has_avatar: false }, { id: 4, has_avatar: true }]);
  assert.equal(h.pending.length, 0);
  h.store.ensure(4);
  h.store.setEnabled(true);
  assert.deepEqual(h.pending.map((p) => p.agentId), [4]);
});

test("waiting for the list: a server without one reads as asked", () => {
  const h = harness({ waitForList: true });
  h.store.ensure(5);
  assert.equal(h.pending.length, 0);
  h.store.listUnavailable();
  assert.deepEqual(h.pending.map((p) => p.agentId), [5]);
});
