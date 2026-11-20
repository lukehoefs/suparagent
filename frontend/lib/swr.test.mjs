import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cacheKey, createCache, STORAGE_PREFIX } from "./swr.ts";

// A read the test settles by hand, so the order of answers is under its control.
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function memoryStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    get length() { return items.size; },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (name) => (items.has(name) ? items.get(name) : null),
    setItem: (name, value) => { items.set(name, String(value)); },
    removeItem: (name) => { items.delete(name); },
  };
}

function clock(start = 1_000_000) {
  const time = { value: start };
  return { time, now: () => time.value };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

test("keys carry the workspace, the person and the path", () => {
  assert.equal(cacheKey("u1", "/agents", "w_1"), "w_1|u1|/agents");
  assert.equal(cacheKey(null, "/agents", ""), "||/agents");
  assert.equal(cacheKey(7, "/threads", "w_1"), "w_1|7|/threads");
  assert.ok(cacheKey("u1", "/agents/5", "w_1").startsWith(cacheKey("u1", "/agents", "w_1")));
  assert.ok(!cacheKey("u2", "/agents", "w_1").startsWith(cacheKey("u1", "/agents", "w_1")));
});

test("a read lands in the cache and tells subscribers when it starts and lands", async () => {
  const { now } = clock();
  const cache = createCache({ storage: () => null, now });
  const seen = [];
  cache.subscribe("k", () => seen.push(cache.peek("k")));
  assert.equal(cache.peek("k"), undefined);
  const value = await cache.fetch("k", async () => ["a"]);
  assert.deepEqual(value, ["a"]);
  assert.equal(seen.length, 2);
  assert.ok(seen[0].inflight, "the first change says a read is in flight");
  assert.deepEqual(seen[1].data, ["a"]);
  assert.equal(seen[1].inflight, null);
  assert.equal(seen[1].at, now());
  assert.equal(cache.peek("k"), cache.peek("k"), "the snapshot is stable until it changes");
});

test("reads of one key share the one in flight, and a fresh answer is not read again", async () => {
  const { time, now } = clock();
  const cache = createCache({ storage: () => null, now });
  let calls = 0;
  const read = deferred();
  const fetcher = () => { calls += 1; return read.promise; };
  const first = cache.fetch("k", fetcher);
  const second = cache.fetch("k", fetcher);
  assert.equal(first, second);
  read.resolve(1);
  await first;
  assert.equal(calls, 1);
  time.value += 500;
  assert.equal(await cache.fetch("k", async () => { calls += 1; return 2; }, { dedupeMs: 1_000 }), 1);
  assert.equal(calls, 1, "younger than dedupeMs: no read");
  time.value += 600;
  assert.equal(await cache.fetch("k", async () => { calls += 1; return 3; }, { dedupeMs: 1_000 }), 3);
  assert.equal(calls, 2);
});

test("a failed read keeps the last answer, is not deduped, and a success clears the error", async () => {
  const cache = createCache({ storage: () => null });
  await cache.fetch("k", async () => "old");
  const boom = new Error("down");
  await assert.rejects(cache.fetch("k", async () => { throw boom; }), boom);
  assert.equal(cache.peek("k").data, "old");
  assert.equal(cache.peek("k").error, boom);
  assert.equal(await cache.fetch("k", async () => "new", { dedupeMs: 60_000 }), "new", "a failure is never fresh");
  assert.equal(cache.peek("k").error, null);
});

test("a fetcher that throws at once, or rejects with nothing, still records a failure", async () => {
  const cache = createCache({ storage: () => null });
  await assert.rejects(cache.fetch("a", () => { throw new Error("sync"); }), /sync/);
  assert.match(cache.peek("a").error.message, /sync/);
  await assert.rejects(cache.fetch("b", () => Promise.reject(undefined)));
  assert.ok(cache.peek("b").error instanceof Error);
  // Nobody awaited this one: no unhandled rejection either.
  void cache.fetch("c", async () => { throw new Error("ignored"); });
  await tick();
  assert.ok(cache.peek("c").error);
});

test("mutate wins over a read that began before it", async () => {
  const cache = createCache({ storage: () => null });
  const slow = deferred();
  const pending = cache.fetch("k", () => slow.promise);
  cache.mutate("k", ["optimistic"]);
  assert.equal(cache.peek("k").inflight, null);
  slow.resolve(["stale"]);
  assert.deepEqual(await pending, ["stale"], "the caller still gets what its read returned");
  assert.deepEqual(cache.peek("k").data, ["optimistic"], "but the cache keeps the newer value");
  // A read after the mutate is a new one, not the dropped one.
  assert.deepEqual(await cache.fetch("k", async () => ["server"]), ["server"]);
  assert.deepEqual(cache.peek("k").data, ["server"]);
});

test("mutate takes a function of the current data, and undefined forgets it", async () => {
  const cache = createCache({ storage: () => null });
  await cache.fetch("k", async () => [1, 2, 3]);
  assert.deepEqual(cache.mutate("k", (list) => list.filter((n) => n !== 2)), [1, 3]);
  assert.deepEqual(cache.peek("k").data, [1, 3]);
  assert.equal(cache.mutate("fresh", (list) => (list ?? []).concat("x")).length, 1);
  cache.mutate("k", undefined);
  assert.equal(cache.peek("k").data, undefined);
  assert.equal(cache.peek("k").at, 0);
});

test("a failure that lands after a mutate is dropped too", async () => {
  const cache = createCache({ storage: () => null });
  const slow = deferred();
  const pending = cache.fetch("k", () => slow.promise);
  cache.mutate("k", "mine");
  slow.reject(new Error("late"));
  await assert.rejects(pending, /late/);
  assert.equal(cache.peek("k").error, null);
  assert.equal(cache.peek("k").data, "mine");
});

test("invalidate reads again what is on screen and marks the rest stale", async () => {
  const cache = createCache({ storage: () => null });
  let shown = 0;
  let hidden = 0;
  await cache.fetch("w|u|/agents", async () => { shown += 1; return shown; }, { dedupeMs: 60_000 });
  await cache.fetch("w|u|/agents/5", async () => { hidden += 1; return hidden; });
  await cache.fetch("w|u|/threads", async () => "untouched");
  const unsubscribe = cache.subscribe("w|u|/agents", () => {});
  cache.invalidate("w|u|/agents");
  await tick();
  assert.equal(shown, 2, "the watched key was read again");
  assert.equal(cache.peek("w|u|/agents").data, 2);
  assert.equal(hidden, 1, "an unwatched key waits for its next use");
  assert.equal(cache.peek("w|u|/agents/5").at, 0);
  assert.equal(cache.peek("w|u|/agents/5").data, 1, "and still shows its last answer meanwhile");
  assert.equal(await cache.fetch("w|u|/agents/5", async () => { hidden += 1; return hidden; }, { dedupeMs: 60_000 }), 2, "stale is never fresh");
  assert.equal(cache.peek("w|u|/threads").data, "untouched");
  unsubscribe();
});

test("invalidate drops a read that began before it", async () => {
  const cache = createCache({ storage: () => null });
  const slow = deferred();
  void cache.fetch("k", () => slow.promise);
  cache.invalidate("k");
  slow.resolve("before the write");
  await tick();
  assert.equal(cache.peek("k").data, undefined);
});

test("clear forgets everything, drops reads in flight and tells subscribers and onClear", async () => {
  const storage = memoryStorage();
  const cache = createCache({ storage: () => storage });
  await cache.fetch("w|u1|/agents", async () => ["mine"], { persist: true });
  assert.equal(storage.items.size, 1);
  storage.setItem("suparagent:draft:1", "keep me");
  const slow = deferred();
  void cache.fetch("w|u1|/threads", () => slow.promise);
  let told = 0;
  let cleared = 0;
  cache.subscribe("w|u1|/agents", () => { told += 1; });
  const stop = cache.onClear(() => { cleared += 1; });
  cache.onClear(() => { throw new Error("a broken listener"); });
  cache.clear();
  assert.equal(cache.peek("w|u1|/agents"), undefined);
  assert.equal(cache.peek("w|u1|/agents", { persist: true }), undefined, "the stored copy is gone too");
  assert.deepEqual([...storage.items.keys()], ["suparagent:draft:1"], "only the cache's own storage is removed");
  assert.equal(told, 1);
  assert.equal(cleared, 1);
  slow.resolve(["the last person's"]);
  await tick();
  assert.equal(cache.peek("w|u1|/threads"), undefined, "a read from before sign-out never lands");
  stop();
  cache.clear();
  assert.equal(cleared, 1);
});

test("persistence is opt-in, scoped by workspace and restored on the first peek", async () => {
  const storage = memoryStorage();
  const { time, now } = clock();
  const first = createCache({ storage: () => storage, now });
  await first.fetch("w_1|u1|/agents", async () => [{ id: 1 }], { persist: true });
  await first.fetch("w_1|u1|/secret", async () => "memory only");
  assert.deepEqual([...storage.items.keys()], [`${STORAGE_PREFIX}w_1:u1|/agents`]);
  time.value += 1_000;
  const second = createCache({ storage: () => storage, now });
  assert.equal(second.peek("w_1|u1|/agents"), undefined, "without persist the key is not looked up");
  const restored = second.peek("w_1|u1|/agents", { persist: true });
  assert.deepEqual(restored.data, [{ id: 1 }]);
  assert.equal(restored.at, now() - 1_000);
  assert.equal(second.peek("w_1|u1|/agents", { persist: true }), restored);
  second.mutate("w_1|u1|/agents", [{ id: 2 }]);
  assert.deepEqual(JSON.parse(storage.getItem(`${STORAGE_PREFIX}w_1:u1|/agents`)).data, [{ id: 2 }]);
  second.mutate("w_1|u1|/agents", undefined);
  assert.equal(storage.items.size, 0);
});

test("stored copies are capped in size, count and age, and bad ones are removed", async () => {
  const storage = memoryStorage({ [`${STORAGE_PREFIX}:corrupt`]: "{not json", [`${STORAGE_PREFIX}:old`]: JSON.stringify({ v: 1, at: 1, data: 1 }) });
  const { time, now } = clock(10 * 24 * 60 * 60 * 1000);
  const cache = createCache({ storage: () => storage, now });
  assert.equal(cache.peek("corrupt", { persist: true }), undefined);
  assert.equal(cache.peek("old", { persist: true }), undefined, "older than a week");
  assert.equal(storage.items.size, 0);
  await cache.fetch("big", async () => "x".repeat(70_000), { persist: true });
  assert.equal(storage.items.size, 0, "too big to keep");
  for (let i = 0; i < 14; i += 1) {
    time.value += 1;
    await cache.fetch(`k${i}`, async () => i, { persist: true });
  }
  const kept = [...storage.items.keys()].sort();
  assert.equal(kept.length, 12);
  assert.ok(!kept.includes(`${STORAGE_PREFIX}:k0`) && !kept.includes(`${STORAGE_PREFIX}:k1`), "the oldest go first");
});

test("storage that throws never breaks a read", async () => {
  const broken = { get length() { throw new Error("blocked"); }, key() { throw new Error("blocked"); }, getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  const cache = createCache({ storage: () => broken });
  assert.equal(cache.peek("k", { persist: true }), undefined);
  assert.equal(await cache.fetch("k", async () => 1, { persist: true }), 1);
  assert.equal(cache.peek("k").data, 1);
  cache.clear();
  assert.equal(cache.peek("k"), undefined);
});

test("memory is capped, but never by dropping what is on screen or in flight", async () => {
  const cache = createCache({ storage: () => null, memoryEntries: 3 });
  await cache.fetch("watched", async () => 0);
  const stop = cache.subscribe("watched", () => {});
  const slow = deferred();
  void cache.fetch("pending", () => slow.promise);
  for (let i = 0; i < 4; i += 1) await cache.fetch(`k${i}`, async () => i);
  assert.equal(cache.peek("watched").data, 0);
  assert.ok(cache.peek("pending").inflight);
  assert.equal(cache.peek("k0"), undefined);
  assert.equal(cache.peek("k3").data, 3);
  slow.resolve("landed");
  await tick();
  assert.equal(cache.peek("pending").data, "landed");
  stop();
});

test("an entry evicted and made again is not overwritten by its old read", async () => {
  const cache = createCache({ storage: () => null, memoryEntries: 1 });
  const slow = deferred();
  void cache.fetch("k", () => slow.promise);
  cache.invalidate("k"); // drops the read and lets the entry be evicted
  await cache.fetch("other", async () => 1);
  assert.equal(cache.peek("k"), undefined);
  cache.mutate("k", "new");
  slow.resolve("old");
  await tick();
  assert.equal(cache.peek("k").data, "new");
});

test("every desktop sign-out path forgets the kept lists before it reloads", () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const read = (file) => readFileSync(path.join(root, file), "utf8");
  assert.match(read("lib/swr.ts"), /export function clearAndReload\(\): void \{\s*swr\.clear\(\);\s*window\.location\.reload\(\);/);
  for (const file of ["components/DesktopAccountSection.tsx", "components/settings/ProfileSettings.tsx"]) {
    const source = read(file);
    assert.doesNotMatch(source, /window\.location\.reload\(\)/, `${file} reloads without clearing the cache`);
    assert.match(source, /clearAndReload/, `${file} does not use clearAndReload`);
  }
});
