// The Computers page's list read through the client cache (lib/swr.ts), kept React-free so node tests
// load it: the cache key and what the page shows for a read's state. The page reads under this key
// with useSwr, so coming back to it shows the last list at once and reads again in the background.

import type { RemoteComputer } from "./remote-computers.ts";
import type { SessionInfo } from "./session.ts";
import { shellOwner } from "./shell-keys.ts";
import { cacheKey } from "./swr.ts";
import { workspaceScope } from "./workspace-scope.ts";

export const REMOTE_COMPUTERS_PATH = "/remote-computers";
// The backend caches each gateway's health for about 30 s; reading more often shows nothing new.
export const COMPUTERS_EVERY_MS = 30_000;

/** The cache key of the cloud computer list: the workspace, whose session it is, the path. */
export function remoteComputersKey(session: Pick<SessionInfo, "user_id" | "person_id"> | null, scope: string = workspaceScope()): string {
  return cacheKey(shellOwner(session), REMOTE_COMPUTERS_PATH, scope);
}

export type ComputersPhase = "loading" | "ready" | "unsupported" | "failed";

/**
 * What the page shows for its list read. `data` is null when the backend has no computers routes
 * (an older one answers 404), undefined while nothing is known; a failure with a list on screen
 * keeps the list (the banner says the refresh failed).
 */
export function computersPhase(read: { data: readonly RemoteComputer[] | null | undefined; failed: boolean }): ComputersPhase {
  if (read.data === null) return "unsupported";
  if (read.data !== undefined) return "ready";
  return read.failed ? "failed" : "loading";
}
