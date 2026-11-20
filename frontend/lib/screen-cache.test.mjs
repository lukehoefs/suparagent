import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  captureScreen,
  clearScreens,
  createStagger,
  firstReadDelay,
  keepScreen,
  nextReadDelay,
  peekScreen,
  readOutcome,
  screenKey,
  settleScreen,
  STAGGER_MS,
  subscribeScreen,
} from "./screen-cache.ts";
import { swr } from "./swr.ts";

afterEach(() => clearScreens());

const picture = (text = "png", size) => new Blob([size ? "x".repeat(size) : text], { type: "image/png" });

// A reader the test settles by hand; it records whether it was asked to stop.
function controlledReader() {
  const reader = { calls: 0, signal: null };
  reader.read = (signal) => {
    reader.calls += 1;
    reader.signal = signal;
    return new Promise((resolve, reject) => {
      reader.resolve = resolve;
      reader.reject = reject;
      signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
    });
  };
  return reader;
}

class FakeApiError extends Error {
  constructor(status, code = null) {
    super(`status ${status}`);
    this.status = status;
    this.code = code;
  }
}

test("keys name the kind of computer and its id", () => {
  assert.equal(screenKey("remote", 4), "remote:4");
  assert.equal(screenKey("local", 4), "local:4");
  assert.notEqual(screenKey("remote", 4), screenKey("local", 4));
});

test("a kept picture is shared with everything watching that computer", () => {
  const key = screenKey("remote", 1);
  let told = 0;
  const stop = subscribeScreen(key, () => { told += 1; });
  const blob = picture();
  keepScreen(key, blob, 1234);
  assert.equal(told, 1);
  const state = peekScreen(key);
  assert.deepEqual(state, { blob, capturedAt: 1234, failed: false });
  assert.equal(peekScreen(key), state, "the snapshot is stable until it changes");
  assert.equal(peekScreen(screenKey("local", 1)), undefined);
  stop();
});

test("a read keeps its picture with the time it was taken", async () => {
  const key = screenKey("local", 2);
  const blob = picture();
  const ticket = captureScreen(key, async () => blob, () => 5_000);
  assert.equal(await ticket.promise, "ok");
  assert.deepEqual(peekScreen(key), { blob, capturedAt: 5_000, failed: false });
  ticket.release();
});

test("callers share the read in flight, and it is aborted only when none waits", async () => {
  const key = screenKey("remote", 3);
  const reader = controlledReader();
  const first = captureScreen(key, reader.read);
  const second = captureScreen(key, reader.read);
  assert.equal(reader.calls, 1);
  assert.equal(first.promise, second.promise);
  first.release();
  first.release(); // twice is once
  assert.equal(reader.signal.aborted, false, "one caller still waits");
  second.release();
  assert.equal(reader.signal.aborted, true);
  assert.equal(await first.promise, "aborted");
  assert.equal(peekScreen(key), undefined, "an aborted read changes nothing");
  // The next caller starts a new read.
  const third = captureScreen(key, reader.read);
  assert.equal(reader.calls, 2);
  reader.resolve(picture("new"));
  assert.equal(await third.promise, "ok");
  third.release();
});

test("a failed read keeps the last picture but marks it, and a good read clears the mark", async () => {
  const key = screenKey("remote", 4);
  const blob = picture("last good");
  keepScreen(key, blob, 10);
  assert.equal(await captureScreen(key, async () => { throw new FakeApiError(409, "computer_offline"); }).promise, "failed");
  assert.deepEqual(peekScreen(key), { blob, capturedAt: 10, failed: true });
  let told = 0;
  const stop = subscribeScreen(key, () => { told += 1; });
  assert.equal(await captureScreen(key, async () => { throw new FakeApiError(502, "screenshot_failed"); }).promise, "failed");
  assert.equal(told, 0, "a second failure changes nothing on screen");
  const fresh = picture("fresh");
  assert.equal(await captureScreen(key, async () => fresh, () => 20).promise, "ok");
  assert.deepEqual(peekScreen(key), { blob: fresh, capturedAt: 20, failed: false });
  stop();
});

test("a busy server keeps the last picture as it is", async () => {
  const key = screenKey("local", 5);
  const blob = picture();
  keepScreen(key, blob, 10);
  const before = peekScreen(key);
  assert.equal(await captureScreen(key, async () => { throw new FakeApiError(429, "capture_busy"); }).promise, "busy");
  assert.equal(peekScreen(key), before);
});

test("a computer that is gone loses its picture", async () => {
  const key = screenKey("local", 6);
  keepScreen(key, picture(), 10);
  assert.equal(await captureScreen(key, async () => { throw new FakeApiError(404); }).promise, "gone");
  assert.deepEqual(peekScreen(key), { blob: null, capturedAt: null, failed: true });
});

test("a first read that fails records the failure with no picture", async () => {
  const key = screenKey("remote", 7);
  assert.equal(await captureScreen(key, () => { throw new Error("network"); }).promise, "failed");
  assert.deepEqual(peekScreen(key), { blob: null, capturedAt: null, failed: true });
});

test("errors are sorted into what they mean for the picture", () => {
  assert.equal(readOutcome(new FakeApiError(429, "capture_busy")), "busy");
  assert.equal(readOutcome(new FakeApiError(404)), "gone");
  assert.equal(readOutcome(new FakeApiError(409, "computer_offline")), "failed");
  assert.equal(readOutcome(new FakeApiError(503)), "failed");
  assert.equal(readOutcome(new DOMException("stop", "AbortError")), "aborted");
  assert.equal(readOutcome(new TypeError("Failed to fetch")), "failed");
  assert.equal(readOutcome(undefined), "failed");
  settleScreen(screenKey("local", 99), "busy");
  settleScreen(screenKey("local", 99), "aborted");
  assert.equal(peekScreen(screenKey("local", 99)), undefined);
});

test("signing out forgets every picture and stops every read", async () => {
  const kept = screenKey("remote", 8);
  keepScreen(kept, picture());
  let told = 0;
  const stop = subscribeScreen(kept, () => { told += 1; });
  const reader = controlledReader();
  const pending = captureScreen(screenKey("local", 8), reader.read);
  swr.clear();
  assert.equal(peekScreen(kept), undefined);
  assert.equal(told, 1);
  assert.equal(reader.signal.aborted, true);
  assert.equal(await pending.promise, "aborted");
  assert.equal(peekScreen(screenKey("local", 8)), undefined, "a read from before sign-out never lands");
  stop();
});

test("a read that ignores the abort still never lands after sign-out", async () => {
  const key = screenKey("remote", 9);
  let finish;
  const ticket = captureScreen(key, () => new Promise((resolve) => { finish = resolve; }));
  clearScreens();
  finish(picture());
  assert.equal(await ticket.promise, "aborted");
  assert.equal(peekScreen(key), undefined);
});

test("pictures are capped by count and size, but never one on screen", async () => {
  const watched = screenKey("remote", 100);
  keepScreen(watched, picture("watched"), 1);
  const stop = subscribeScreen(watched, () => {});
  for (let i = 0; i < 30; i += 1) keepScreen(screenKey("remote", 200 + i), picture(`p${i}`), 2 + i);
  assert.ok(peekScreen(watched), "the watched picture stays");
  assert.equal(peekScreen(screenKey("remote", 200)), undefined, "the oldest unwatched one went");
  assert.ok(peekScreen(screenKey("remote", 229)));
  // 48 MB at most: three 20 MB pictures keep two.
  clearScreens();
  for (let i = 0; i < 3; i += 1) keepScreen(screenKey("local", 300 + i), picture(null, 20 * 1024 * 1024), i);
  assert.equal(peekScreen(screenKey("local", 300)), undefined);
  assert.ok(peekScreen(screenKey("local", 301)) && peekScreen(screenKey("local", 302)));
  stop();
});

test("a fresh picture waits for its period; otherwise first reads are staggered", () => {
  const slot = createStagger(STAGGER_MS);
  const fresh = { blob: picture(), capturedAt: 1_000, failed: false };
  assert.equal(firstReadDelay(fresh, 10_000, 4_000, slot), 7_000);
  assert.equal(firstReadDelay({ ...fresh, failed: true }, 10_000, 4_000, slot), 0, "a failed read is never fresh");
  assert.equal(firstReadDelay(undefined, 10_000, 4_000, slot), STAGGER_MS);
  assert.equal(firstReadDelay({ ...fresh, capturedAt: -20_000 }, 10_000, 4_000, slot), 2 * STAGGER_MS, "too old: next slot");
  assert.equal(firstReadDelay(undefined, 10_000, 60_000, slot), 0, "slots do not pile up over idle time");
  assert.equal(firstReadDelay({ ...fresh, capturedAt: 90_000 }, 10_000, 60_000, slot), STAGGER_MS, "a clock gone backwards is not fresh");
});

test("reads come every period, sooner when the server is busy, later after failures", () => {
  assert.equal(nextReadDelay(10_000, "ok", 0), 10_000);
  assert.equal(nextReadDelay(10_000, "busy", 0, () => 0), 1_000);
  assert.equal(nextReadDelay(10_000, "busy", 0, () => 1), 3_000);
  assert.equal(nextReadDelay(2_000, "busy", 0, () => 1), 2_000, "never later than the period");
  assert.deepEqual([1, 2, 3, 4, 9].map((n) => nextReadDelay(10_000, "failed", n)), [10_000, 20_000, 40_000, 60_000, 60_000]);
  assert.equal(nextReadDelay(10_000, "gone", 2), 20_000);
  assert.equal(nextReadDelay(90_000, "failed", 3), 90_000, "a long period is never cut short");
});

test("once a read has landed, the next capture reads again", async () => {
  const key = screenKey("remote", 11);
  const reader = controlledReader();
  const first = captureScreen(key, reader.read);
  reader.resolve(picture("one"));
  assert.equal(await first.promise, "ok");
  first.release();
  const second = captureScreen(key, reader.read);
  assert.equal(reader.calls, 2);
  reader.resolve(picture("two"));
  assert.equal(await second.promise, "ok");
  assert.equal(await peekScreen(key).blob.text(), "two");
  second.release();
});
