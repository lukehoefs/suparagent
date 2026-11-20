// The session AuthGate last confirmed with the server, kept in this tab's memory (never in storage),
// so moving to another part of the app shows the page at once while the gate checks again in the
// background, instead of a full-page spinner on every move. React-free so node tests load it.
//
// It goes on sign-out with everything else: swr.clear() (lib/auth.ts logout, and AuthGate when the
// server says the session ended) also forgets it. A reload or a workspace switch (a full page load)
// starts empty, so the first page of a visit is always checked before it shows.
//
// `setupPending` is what the last setup check said (GET /onboarding): true while the workspace is
// still being set up, false once it is not, null before any check ran. Onboarding is the
// workspace's, not a person's, so it is kept when the session is confirmed again.

import type { SessionInfo } from "./session.ts";
import { isSetupPage } from "./settings-nav.ts";
import { swr } from "./swr.ts";

export type RememberedSession = {
  readonly session: SessionInfo;
  readonly setupPending: boolean | null;
};

export type SessionMemory = {
  /** The confirmed session, or null when none is known in this tab. */
  current(): RememberedSession | null;
  /** The server confirmed this session (keeps what the last setup check said). */
  confirm(session: SessionInfo): void;
  /** The person linked or cleared their identity (AuthGate's setUserId). */
  setUserId(userId: string | null): void;
  /** What a setup check said. Nothing happens while no session is remembered. */
  noteSetup(pending: boolean): void;
  /** Sign-out, or the server no longer accepts the session. */
  forget(): void;
};

export function createSessionMemory(): SessionMemory {
  let value: RememberedSession | null = null;
  return {
    current: () => value,
    confirm: (session) => {
      value = { session, setupPending: value?.setupPending ?? null };
    },
    setUserId: (userId) => {
      if (value) value = { ...value, session: { ...value.session, user_id: userId } };
    },
    noteSetup: (pending) => {
      if (value) value = { ...value, setupPending: pending };
    },
    forget: () => {
      value = null;
    },
  };
}

/** The tab's one memory, forgotten with the client cache at sign-out. */
export const sessionMemory: SessionMemory = createSessionMemory();
swr.onClear(() => sessionMemory.forget());

/**
 * Whether opening `pathname` first asks if the workspace is still being set up: only for an owner or
 * admin, never on the setup pages themselves (onboarding, settings), and not after the person chose
 * to continue without setup.
 */
export function needsSetupCheck(session: Pick<SessionInfo, "scopes"> | null, pathname: string, skipped: boolean): boolean {
  return !skipped && session !== null && session.scopes.includes("admin") && !isSetupPage(pathname);
}

/**
 * Whether a page may show at once from the remembered session: a session is remembered, and either
 * the workspace is known to be set up or this page needs no setup check. While setup is pending, or
 * no check has said otherwise yet, a page that needs the check waits for it, so it never flashes up
 * before the move to onboarding.
 */
export function showAtOnce(remembered: RememberedSession | null, pathname: string): boolean {
  if (remembered === null) return false;
  return remembered.setupPending === false || !needsSetupCheck(remembered.session, pathname, false);
}

/** Two answers for the same session, so a background check that changes nothing re-renders nothing. */
export function sameSession(a: SessionInfo | null, b: SessionInfo | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}
