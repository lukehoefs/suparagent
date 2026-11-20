// The cache keys of the lists the app frame shares (lib/shell-data.ts reads them), kept React-free
// so node tests load them. Every frame and page that shows one of these lists reads it under the
// same key, so they share one answer and one read: the sidebar, the chat and the pages never ask
// twice, and a page opened later starts from what the last one saw.
//
// A key is cacheKey(owner, path): the hosted workspace, then whose session it is, then the API path
// it caches. The owner is the signed-in member when there is one (a person), else the browser's
// identity, so two people who use one browser never share a list even before sign-out clears it.

import type { SessionInfo } from "./session.ts";
import { cacheKey } from "./swr.ts";
import { workspaceScope } from "./workspace-scope.ts";

// The API path each list caches: the key says exactly what it holds.
export const SHELL_PATHS = {
  agents: "/agents?include_archived=true",
  threads: "/threads",
  archivedThreads: "/threads?include_archived=true",
  team: "/team",
  computers: "/computers",
  attention: "/needs-you",
} as const;

// The conversation list is read again this often while the tab shows (the sidebar's recent chats).
export const THREADS_EVERY_MS = 15_000;
// What needs you and the computers' states (owner and admin only) are read again this often.
export const ATTENTION_EVERY_MS = 60_000;

export type ShellKeys = {
  agents: string;
  // The conversations without (false) or with (true) the archived ones. threads(false) is also the
  // prefix of both, so invalidating it refreshes either list.
  threads: (archived: boolean) => string;
  team: string;
  computers: string;
  attention: string;
};

/** Whose lists these are: "person:<id>" for a signed-in member, "user:<id>" for an identity, else "". */
export function shellOwner(session: Pick<SessionInfo, "user_id" | "person_id"> | null): string {
  if (session === null) return "";
  if (session.person_id != null) return `person:${session.person_id}`;
  return session.user_id ? `user:${session.user_id}` : "";
}

export function shellKeys(session: Pick<SessionInfo, "user_id" | "person_id"> | null, scope: string = workspaceScope()): ShellKeys {
  const owner = shellOwner(session);
  const key = (path: string) => cacheKey(owner, path, scope);
  return {
    agents: key(SHELL_PATHS.agents),
    threads: (archived) => key(archived ? SHELL_PATHS.archivedThreads : SHELL_PATHS.threads),
    team: key(SHELL_PATHS.team),
    computers: key(SHELL_PATHS.computers),
    attention: key(SHELL_PATHS.attention),
  };
}
