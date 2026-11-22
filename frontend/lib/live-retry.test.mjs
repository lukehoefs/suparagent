import assert from "node:assert/strict";
import { test } from "node:test";
import { AUTO_RETRIES, retryDelay, secondsUntil } from "./live-retry.ts";

test("the live view waits longer after each failed try, then stops for a manual Reconnect", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(retryDelay), [2000, 4000, 8000, 15000, 30000, 30000]);
  assert.equal(AUTO_RETRIES, 6);
  assert.equal(retryDelay(7), null);
  assert.equal(retryDelay(0), null);
  assert.equal(retryDelay(-1), null);
  assert.equal(retryDelay(1.5), null);
});

test("the countdown is in whole seconds and never says zero while a try is ahead", () => {
  assert.equal(secondsUntil(10_000, 2_000), 8);
  assert.equal(secondsUntil(10_000, 9_100), 1);
  assert.equal(secondsUntil(10_000, 9_999), 1);
  assert.equal(secondsUntil(10_000, 12_000), 1);
  assert.equal(secondsUntil(10_500, 2_000), 9);
});
