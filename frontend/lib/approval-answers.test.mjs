import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { extraAnswers, parseScopes } from "./approval-card.ts";

// components/approvals/ApprovalAnswers.tsx, the answer row Today's "Needs you" cards use (and the
// chat's approval card will): what it offers comes from the server's scopes, and its two layouts
// keep their order. Read from the source, as the other component checks do (no DOM in node tests).
const answers = readFileSync(new URL("../components/approvals/ApprovalAnswers.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const waiting = readFileSync(new URL("../components/today/WaitingSection.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the further allows are only those the server offers, and none for a screen tool", () => {
  assert.match(answers, /extraAnswers\(parseScopes\(answers\), screenInput\)/);
  // A routine's or a room's call is offered "once" only (GET /today/running narrows it).
  assert.deepEqual(extraAnswers(parseScopes(["once"]), false), { hour: false, thread: false });
  assert.deepEqual(extraAnswers(parseScopes(["once", "hour", "thread"]), false), { hour: true, thread: true });
  assert.deepEqual(extraAnswers(parseScopes(["once", "hour", "thread"]), true), { hour: false, thread: false });
  // An older server sends no list: Allow once only.
  assert.deepEqual(extraAnswers(parseScopes(undefined), false), { hour: false, thread: false });
});

test("one row reads Allow once, the further allows, then Deny; the narrow layout puts Deny beside Allow once", () => {
  const row = answers.slice(answers.indexOf("flex items-center gap-2"));
  assert.ok(row.indexOf("{allow}") < row.indexOf("{hour}") && row.indexOf("{hour}") < row.indexOf("{thread}") && row.indexOf("{thread}") < row.indexOf("{deny}"));
  const stacked = answers.slice(answers.indexOf("{stacked ? ("), answers.indexOf(") : ("));
  assert.ok(stacked.indexOf("{allow}") < stacked.indexOf("{deny}") && stacked.indexOf("{deny}") < stacked.indexOf("{hour}") && stacked.indexOf("{hour}") < stacked.indexOf("{thread}"));
  // On a phone "Allow for 1 hour" and "Always in this chat" each take a full-width row of their own.
  assert.match(answers, /stacked && "max-sm:h-touch max-sm:w-full/);
});

test("Today sends the chosen reach and says when the server allowed it once only", () => {
  assert.match(waiting, /api\.answerThreadApproval\(item\.threadId, call\.id, decision, false, scope\)/);
  assert.match(waiting, /result\?\.scope_error/);
  assert.match(waiting, /today\.needs\.onceOnly/);
  // A and D answer the focused card, through the chat's own rule (never while typing).
  assert.match(waiting, /approvalShortcut\(/);
});
