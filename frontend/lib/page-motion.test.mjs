import assert from "node:assert/strict";
import { test } from "node:test";
import { pageMotionKey } from "./page-motion.ts";

test("each page has its own key, with or without the trailing slash", () => {
  assert.equal(pageMotionKey("/today/"), "/today");
  assert.equal(pageMotionKey("/today"), "/today");
  assert.notEqual(pageMotionKey("/agents/"), pageMotionKey("/agents/edit/"));
  assert.notEqual(pageMotionKey("/agents/new/"), pageMotionKey("/agents/edit/"));
  assert.equal(pageMotionKey("/"), "/");
  assert.equal(pageMotionKey(""), "/");
  assert.equal(pageMotionKey(null), "/");
});

test("the Settings pages share one key: their frame stays and only the page column eases in", () => {
  assert.equal(pageMotionKey("/settings/"), "/settings");
  assert.equal(pageMotionKey("/settings/appearance/"), "/settings");
  assert.equal(pageMotionKey("/settings/permissions/"), "/settings");
  assert.notEqual(pageMotionKey("/settingsx/"), "/settings");
});

test("pages an agent made are told apart by their id", () => {
  assert.equal(pageMotionKey("/custom/", "7"), "/custom?id=7");
  assert.notEqual(pageMotionKey("/custom/", "7"), pageMotionKey("/custom/", "8"));
  assert.equal(pageMotionKey("/custom/"), "/custom?id=");
});
