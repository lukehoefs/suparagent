import assert from "node:assert/strict";
import { test } from "node:test";
import { canRecord, dictationProblem, micProblem } from "./dictation.ts";
import { en } from "./i18n.ts";

const domError = (name) => Object.assign(new Error(name), { name });

test("a refused, missing or busy microphone says so in words", () => {
  assert.equal(micProblem(domError("NotAllowedError")), "composer.mic.blocked");
  assert.equal(micProblem(domError("SecurityError")), "composer.mic.blocked");
  assert.equal(micProblem(domError("NotFoundError")), "composer.mic.missing");
  assert.equal(micProblem(domError("OverconstrainedError")), "composer.mic.missing");
  assert.equal(micProblem(domError("NotReadableError")), "composer.mic.busy");
  assert.equal(micProblem(domError("TypeError")), "chatPage.dictationFailed");
  assert.equal(micProblem(null), "chatPage.dictationFailed");
});

test("a server without local Whisper is told apart from a failed recording", () => {
  assert.equal(dictationProblem({ status: 503, code: "dictation_unavailable" }), "composer.mic.unavailable");
  assert.equal(dictationProblem({ status: 503, code: null }), "composer.mic.unavailable");
  assert.equal(dictationProblem({ status: 500, code: "dictation_failed" }), "chatPage.dictationFailed");
  assert.equal(dictationProblem(new Error("network")), "chatPage.dictationFailed");
});

test("recording needs the microphone API and MediaRecorder", () => {
  assert.equal(canRecord({ navigator: { mediaDevices: { getUserMedia() {} } }, MediaRecorder: class {} }), true);
  assert.equal(canRecord({ navigator: { mediaDevices: { getUserMedia() {} } } }), false);
  assert.equal(canRecord({ navigator: {}, MediaRecorder: class {} }), false);
  assert.equal(canRecord({}), false);
});

test("every message has English copy", () => {
  for (const key of ["composer.mic.blocked", "composer.mic.missing", "composer.mic.busy", "composer.mic.unavailable", "composer.mic.insecure", "chatPage.dictationFailed"]) {
    assert.ok(key in en, key);
  }
});
