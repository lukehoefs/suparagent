import assert from "node:assert/strict";
import { test } from "node:test";
import { createSessionMemory, needsSetupCheck, sameSession, sessionMemory, showAtOnce } from "./session-memory.ts";
import { swr } from "./swr.ts";

const owner = { kind: "browser", scopes: ["admin", "chat"], label: null, session_id: 3, user_id: "u1", csrf_token: "c1", owner_configured: true };
const member = { kind: "browser", scopes: ["chat"], label: null, session_id: 4, user_id: null, csrf_token: "c2", owner_configured: true, person_id: 9, role: "member" };

test("a confirmed session is remembered until it is forgotten", () => {
  const memory = createSessionMemory();
  assert.equal(memory.current(), null);
  memory.confirm(owner);
  assert.deepEqual(memory.current(), { session: owner, setupPending: null });
  memory.forget();
  assert.equal(memory.current(), null);
});

test("what the setup check said survives a fresh confirm, and needs a session to be noted", () => {
  const memory = createSessionMemory();
  memory.noteSetup(true);
  assert.equal(memory.current(), null, "nothing to note it on yet");
  memory.confirm(owner);
  memory.noteSetup(true);
  memory.confirm({ ...owner, csrf_token: "c9" });
  assert.equal(memory.current().setupPending, true);
  assert.equal(memory.current().session.csrf_token, "c9");
  memory.noteSetup(false);
  assert.equal(memory.current().setupPending, false);
});

test("a changed identity is kept in memory too", () => {
  const memory = createSessionMemory();
  memory.setUserId("ignored");
  assert.equal(memory.current(), null);
  memory.confirm(owner);
  memory.setUserId(null);
  assert.equal(memory.current().session.user_id, null);
  assert.equal(owner.user_id, "u1", "the confirmed object itself is not changed");
});

test("signing out (the client cache is cleared) forgets the tab's session", () => {
  sessionMemory.confirm(owner);
  swr.clear();
  assert.equal(sessionMemory.current(), null);
});

test("only an owner or admin outside the setup pages is asked about setup, unless they skipped it", () => {
  assert.equal(needsSetupCheck(owner, "/today/", false), true);
  assert.equal(needsSetupCheck(owner, "/chat", false), true);
  assert.equal(needsSetupCheck(owner, "/onboarding/", false), false);
  assert.equal(needsSetupCheck(owner, "/settings/engines/", false), false);
  assert.equal(needsSetupCheck(owner, "/today/", true), false);
  assert.equal(needsSetupCheck(member, "/today/", false), false);
  assert.equal(needsSetupCheck(null, "/today/", false), false);
});

test("a page shows at once only from a remembered session that needs no wait for setup", () => {
  assert.equal(showAtOnce(null, "/today/"), false, "nothing remembered: the first page of a visit waits");
  assert.equal(showAtOnce({ session: owner, setupPending: false }, "/today/"), true);
  // Still being set up, or not known yet: a page that would move to onboarding waits for the answer.
  assert.equal(showAtOnce({ session: owner, setupPending: true }, "/today/"), false);
  assert.equal(showAtOnce({ session: owner, setupPending: null }, "/agents/"), false);
  // Pages that never move to onboarding show at once either way.
  assert.equal(showAtOnce({ session: owner, setupPending: true }, "/settings/general/"), true);
  assert.equal(showAtOnce({ session: owner, setupPending: null }, "/onboarding/"), true);
  assert.equal(showAtOnce({ session: member, setupPending: null }, "/today/"), true);
});

test("the same answer twice is the same session; any changed field is not", () => {
  assert.equal(sameSession(owner, { ...owner }), true);
  assert.equal(sameSession(owner, owner), true);
  assert.equal(sameSession(null, null), true);
  assert.equal(sameSession(owner, null), false);
  assert.equal(sameSession(null, owner), false);
  assert.equal(sameSession(owner, { ...owner, scopes: ["chat"] }), false);
  assert.equal(sameSession(owner, { ...owner, user_id: "u2" }), false);
  assert.equal(sameSession(member, { ...member, permissions: ["agents"] }), false);
});
