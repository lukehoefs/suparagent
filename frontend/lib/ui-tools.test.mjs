import assert from "node:assert/strict";
import { test } from "node:test";
import { changesLook, lookChangedLive, newLookWatch } from "./ui-tools.ts";

const tool = (key, name, state, endedAt) => ({ kind: "tool", key, name, state, ...(endedAt ? { endedAt } : {}) });
const OPENED = Date.parse("2026-11-20T10:00:00Z");

test("only the calls that change the look count, under any server prefix", () => {
  for (const name of ["mcp__ui__ui_set_theme", "ui_set_nav", "mcp__ui__ui_save_page", "ui.ui_delete_page", "mcp__ui__ui_undo"]) assert.equal(changesLook(name), true, name);
  for (const name of ["mcp__ui__ui_get", "ui_history", "searxng_web_search", "mcp__other__set_theme", ""]) assert.equal(changesLook(name), false, name);
});

test("a look call that finishes while the chat watches asks for the look once", () => {
  const watch = newLookWatch();
  assert.equal(lookChangedLive([tool("t1", "mcp__ui__ui_set_theme", "running")], watch, OPENED), false);
  const done = [tool("t1", "mcp__ui__ui_set_theme", "done")];
  assert.equal(lookChangedLive(done, watch, OPENED), true);
  assert.equal(lookChangedLive(done, watch, OPENED), false);
});

test("a call finished after the stream opened counts even if its start was not seen", () => {
  const watch = newLookWatch();
  assert.equal(lookChangedLive([tool("t2", "ui_save_page", "done", "2026-11-20T10:00:05Z")], watch, OPENED), true);
});

test("history replayed on opening the chat does not count, nor do reads, failures or other tools", () => {
  const watch = newLookWatch();
  const items = [
    tool("old", "mcp__ui__ui_set_theme", "done", "2026-11-20T09:00:00Z"),
    tool("read", "mcp__ui__ui_get", "done", "2026-11-20T10:00:05Z"),
    tool("bad", "mcp__ui__ui_set_nav", "error", "2026-11-20T10:00:05Z"),
    tool("web", "searxng_web_search", "done", "2026-11-20T10:00:05Z"),
    { kind: "assistant", key: "a1" },
  ];
  assert.equal(lookChangedLive(items, watch, OPENED), false);
  assert.equal(lookChangedLive(items, watch, null), false);
});
