import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanPrefill, PREFILL_MAX_AGE_MS, setPrefill, takePrefill } from "./prefill.ts";

function memoryStore() {
  const items = new Map();
  return {
    items,
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: (key) => { items.delete(key); },
  };
}

const at = (time) => ({ now: () => time });

test("a prefill is taken once, by the page of its kind", () => {
  const store = memoryStore();
  assert.equal(setPrefill({ kind: "task", title: "Weekly report", description: "Every Friday", assigneeId: 3 }, { store, scope: "" }), true);
  assert.equal(takePrefill("chat", { store, scope: "" }), null, "a chat page does not take a task");
  assert.deepEqual(takePrefill("task", { store, scope: "" }), { kind: "task", title: "Weekly report", description: "Every Friday", assigneeId: 3 });
  assert.equal(takePrefill("task", { store, scope: "" }), null, "only once");
  assert.equal(store.items.size, 0);
});

test("each kind has its own slot, and a newer prefill replaces an older one", () => {
  const store = memoryStore();
  setPrefill({ kind: "chat", text: "Hello" }, { store, scope: "" });
  setPrefill({ kind: "routine", name: "Morning brief", prompt: "Summarise my inbox", schedulePhrase: "every weekday at 8am" }, { store, scope: "" });
  setPrefill({ kind: "chat", agentId: 4, text: "Newer" }, { store, scope: "" });
  assert.deepEqual(takePrefill("chat", { store, scope: "" }), { kind: "chat", agentId: 4, text: "Newer" });
  assert.deepEqual(takePrefill("routine", { store, scope: "" }), { kind: "routine", name: "Morning brief", prompt: "Summarise my inbox", schedulePhrase: "every weekday at 8am" });
});

test("a prefill stays with the workspace it was written in", () => {
  const store = memoryStore();
  setPrefill({ kind: "chat", text: "For workspace one" }, { store, scope: "w_1" });
  assert.equal(takePrefill("chat", { store, scope: "w_2" }), null);
  assert.equal(takePrefill("chat", { store, scope: "" }), null);
  assert.deepEqual(takePrefill("chat", { store, scope: "w_1" }), { kind: "chat", text: "For workspace one" });
});

test("an old prefill is dropped, not used", () => {
  const store = memoryStore();
  setPrefill({ kind: "chat", text: "Stale" }, { store, scope: "", ...at(1_000) });
  assert.equal(takePrefill("chat", { store, scope: "", ...at(1_000 + PREFILL_MAX_AGE_MS + 1) }), null);
  assert.equal(store.items.size, 0, "and removed");
  setPrefill({ kind: "chat", text: "Fresh" }, { store, scope: "", ...at(1_000) });
  assert.deepEqual(takePrefill("chat", { store, scope: "", ...at(1_000 + PREFILL_MAX_AGE_MS) }), { kind: "chat", text: "Fresh" });
  setPrefill({ kind: "chat", text: "From the future" }, { store, scope: "", ...at(5_000) });
  assert.equal(takePrefill("chat", { store, scope: "", ...at(1_000) }), null, "a clock gone backwards is not trusted");
});

test("values are trimmed, and anything malformed or over the server's limits is refused", () => {
  assert.deepEqual(cleanPrefill({ kind: "task", title: "  Plan launch  ", description: " notes " }), { kind: "task", title: "Plan launch", description: "notes" });
  assert.deepEqual(cleanPrefill({ kind: "chat", text: "Hi", agentId: null }), { kind: "chat", text: "Hi" }, "a null id is no id");
  for (const bad of [
    null,
    "chat",
    { kind: "nope", text: "x" },
    { kind: "chat", text: "   " },
    { kind: "chat", text: "x".repeat(20_001) },
    { kind: "chat", text: "Hi", agentId: 0 },
    { kind: "chat", text: "Hi", agentId: 1.5 },
    { kind: "chat", text: "Hi", agentId: "4" },
    { kind: "task", title: "" },
    { kind: "task", title: "x".repeat(241) },
    { kind: "task", title: "Ok", description: 5 },
    { kind: "task", title: "Ok", assigneeId: -2 },
    { kind: "routine", name: "x".repeat(81), prompt: "p" },
    { kind: "routine", name: "Brief" },
    { kind: "routine", name: "Brief", prompt: "p", schedulePhrase: "" },
  ]) assert.equal(cleanPrefill(bad), null, JSON.stringify(bad)?.slice(0, 60));
  const store = memoryStore();
  assert.equal(setPrefill({ kind: "task", title: " " }, { store, scope: "" }), false);
  assert.equal(store.items.size, 0);
});

test("what was stored is checked again when taken", () => {
  const store = memoryStore();
  store.setItem("lt-prefill::task", "{broken");
  assert.equal(takePrefill("task", { store, scope: "" }), null);
  assert.equal(store.items.size, 0, "a broken hand-off is removed too");
  store.setItem("lt-prefill::task", JSON.stringify({ at: Date.now(), prefill: { kind: "chat", text: "wrong slot" } }));
  assert.equal(takePrefill("task", { store, scope: "" }), null);
  store.setItem("lt-prefill::task", JSON.stringify({ at: Date.now(), prefill: { kind: "task", title: "x".repeat(500) } }));
  assert.equal(takePrefill("task", { store, scope: "" }), null);
});

test("missing or failing storage never throws", () => {
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  assert.equal(setPrefill({ kind: "chat", text: "Hi" }, { store: broken, scope: "" }), false);
  assert.equal(takePrefill("chat", { store: broken, scope: "" }), null);
  assert.equal(setPrefill({ kind: "chat", text: "Hi" }, { store: null, scope: "" }), false);
  assert.equal(takePrefill("chat", { store: null, scope: "" }), null);
  // A store that reads but cannot remove: not used, since it could not be used only once.
  const sticky = { ...memoryStore(), removeItem() { throw new Error("blocked"); } };
  setPrefill({ kind: "chat", text: "Hi" }, { store: sticky, scope: "" });
  assert.equal(takePrefill("chat", { store: sticky, scope: "" }), null);
});

test("without arguments it reads this tab's storage, where nothing was left", () => {
  assert.equal(takePrefill("chat"), null);
});
