// Agents' pictures (GET /agents/{id}/avatar), read once and shared by every avatar on the page.
// The agent list says which agents have one (has_avatar), and the page asks only for those. An
// agent the list has not described (an older server, or an avatar shown before the list loads) is
// asked for anyway, and a 404 means none. The answers are kept (an object URL per agent) until a picture
// is changed here, or the agent is deleted or missing from a fresh agent list (ids are reused).
// GET /avatar is an admin-only route, so nothing is read until the page says the session may read
// pictures (setEnabled): a member's page never asks. Should a 403 come anyway, it stops every
// later request. No runtime imports, so node tests can load it; components/ui/AvatarPictures.ts
// wires it to the API.

// What a failed request means: "none" (404, no picture), "blocked" (403, this session may not
// read pictures) or "retry" (anything else: try again on a later mount).
export type PictureFailure = "none" | "blocked" | "retry";
export type PictureState = "unknown" | "loading" | "ready" | "none";

type Entry =
  | { state: "loading"; url: string | null }
  | { state: "ready"; url: string }
  | { state: "none" }
  | { state: "failed"; at: number };

export type PictureStoreOptions = {
  // Resolves to an object URL for the agent's picture.
  load: (agentId: number) => Promise<string>;
  classify: (error: unknown) => PictureFailure;
  revoke: (url: string) => void;
  now?: () => number;
  retryMs?: number;
  // Read nothing until the first agent list (prune) or listUnavailable(): only the list says which
  // agents have no picture, and an avatar drawn before it (Today's rows, a cached sidebar) must not
  // ask for one that 404s. The page's store sets it; without it, ensure reads as soon as enabled.
  waitForList?: boolean;
};

// An agent in a fresh list: its id, or its id, when it was created and whether it has a picture.
export type PrunedAgent = number | { id: number; created_at?: string | null; has_avatar?: boolean | null };

export function createPictureStore({ load, classify, revoke, now = Date.now, retryMs = 60_000, waitForList = false }: PictureStoreOptions) {
  const entries = new Map<number, Entry>();
  // Bumped by every request, so an answer that arrives after a newer request is dropped.
  const requests = new Map<number, number>();
  const listeners = new Set<() => void>();
  let blocked = false;
  // Whether this session may read pictures: null until the page says. While it may not, the
  // agents asked for wait here, and are read once it may.
  let enabled: boolean | null = null;
  const waiting = new Set<number>();
  // When each listed agent was created, to tell a reused id from the same agent.
  const born = new Map<number, string>();
  // Whether each listed agent has a picture, as the last fresh list said.
  const has = new Map<number, boolean>();
  // Whether a list has been seen (or is known not to come): see waitForList.
  let listed = !waitForList;

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const set = (agentId: number, entry: Entry) => {
    const old = entries.get(agentId);
    const oldUrl = old?.state === "ready" || old?.state === "loading" ? old.url : null;
    const newUrl = entry.state === "ready" || entry.state === "loading" ? entry.url : null;
    if (oldUrl && oldUrl !== newUrl) revoke(oldUrl);
    entries.set(agentId, entry);
    emit();
  };

  // Forget the agent's answer and drop any answer still on its way (listeners are not told).
  const drop = (agentId: number) => {
    const old = entries.get(agentId);
    const oldUrl = old?.state === "ready" || old?.state === "loading" ? old.url : null;
    if (oldUrl) revoke(oldUrl);
    entries.delete(agentId);
    requests.set(agentId, (requests.get(agentId) ?? 0) + 1);
  };

  const fetchPicture = (agentId: number) => {
    const request = (requests.get(agentId) ?? 0) + 1;
    requests.set(agentId, request);
    const old = entries.get(agentId);
    // While a picture is read again, the one already shown stays.
    set(agentId, { state: "loading", url: old?.state === "ready" ? old.url : null });
    load(agentId).then(
      (url) => {
        if (requests.get(agentId) !== request) {
          revoke(url);
          return;
        }
        set(agentId, { state: "ready", url });
      },
      (error: unknown) => {
        if (requests.get(agentId) !== request) return;
        const failure = classify(error);
        if (failure === "blocked") blocked = true;
        set(agentId, failure === "retry" ? { state: "failed", at: now() } : { state: "none" });
      },
    );
  };

  // Read the picture unless it is known, being read, or this session may not read pictures (yet).
  const ensure = (agentId: number) => {
    if (blocked) return;
    if (enabled !== true || !listed) {
      waiting.add(agentId);
      return;
    }
    const entry = entries.get(agentId);
    if (entry && (entry.state !== "failed" || now() - entry.at < retryMs)) return;
    // The list says there is none: initials, with no request to 404.
    if (has.get(agentId) === false) {
      set(agentId, { state: "none" });
      return;
    }
    fetchPicture(agentId);
  };

  // Read every agent asked for while reading had to wait.
  const flush = () => {
    const asked = [...waiting];
    waiting.clear();
    for (const agentId of asked) ensure(agentId);
  };

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    // The object URL to show, or null for initials.
    url(agentId: number): string | null {
      const entry = entries.get(agentId);
      return entry?.state === "ready" || entry?.state === "loading" ? entry.url : null;
    },
    state(agentId: number): PictureState {
      if (enabled === false) return "none";
      const entry = entries.get(agentId);
      if (!entry || entry.state === "failed") return blocked ? "none" : "unknown";
      return entry.state;
    },
    ensure,
    // After the picture was set here: read it again.
    refresh(agentId: number): void {
      if (blocked) return;
      if (enabled !== true || !listed) {
        waiting.add(agentId);
        return;
      }
      fetchPicture(agentId);
    },
    // After the picture was removed here: initials at once, and any answer still on its way is dropped.
    clear(agentId: number): void {
      requests.set(agentId, (requests.get(agentId) ?? 0) + 1);
      set(agentId, { state: "none" });
    },
    // Whether this session may read pictures (an admin's may; a member's is refused them). On yes
    // the agents asked for so far are read; on no every picture held is let go.
    setEnabled(on: boolean): void {
      if (enabled === on) return;
      enabled = on;
      blocked = false;
      if (on) {
        if (listed) flush();
      } else {
        for (const agentId of [...entries.keys()]) drop(agentId);
      }
      emit();
    },
    // A fresh list of every agent: forget the pictures of agents not in it, and of an id whose
    // agent was created again (a new created_at), so an id the database gives a new agent never
    // shows a deleted agent's picture, however that agent was deleted. Where the list says
    // whether an agent has a picture, that is kept: an agent without one is never asked for, and
    // one known to have none that now has one (set elsewhere) is read again.
    prune(agents: Iterable<PrunedAgent>): void {
      const first = !listed;
      listed = true;
      const keep = new Set<number>();
      const reborn: number[] = [];
      const gained: number[] = [];
      for (const agent of agents) {
        const agentId = typeof agent === "number" ? agent : agent.id;
        keep.add(agentId);
        const hasAvatar = typeof agent === "number" ? undefined : agent.has_avatar;
        if (typeof hasAvatar === "boolean") {
          has.set(agentId, hasAvatar);
          if (hasAvatar && entries.get(agentId)?.state === "none") gained.push(agentId);
        } else {
          has.delete(agentId);
        }
        const createdAt = typeof agent === "number" ? undefined : agent.created_at;
        if (createdAt === undefined || createdAt === null) continue;
        const seen = born.get(agentId);
        if (seen !== undefined && seen !== createdAt) reborn.push(agentId);
        born.set(agentId, createdAt);
      }
      for (const agentId of [...waiting]) if (!keep.has(agentId)) waiting.delete(agentId);
      for (const agentId of [...born.keys()]) if (!keep.has(agentId)) born.delete(agentId);
      for (const agentId of [...has.keys()]) if (!keep.has(agentId)) has.delete(agentId);
      const gone = [...entries.keys()].filter((agentId) => !keep.has(agentId) || reborn.includes(agentId));
      for (const agentId of gone) drop(agentId);
      if (gone.length > 0) emit();
      // A picture shown as none that the list now says exists: read it, so it appears without a reload.
      if (enabled === true && !blocked) for (const agentId of gained) if (!gone.includes(agentId)) fetchPicture(agentId);
      // The first list: read the pictures asked for while it was awaited (those it says exist).
      if (first && enabled === true) flush();
    },
    // There is no agent list to wait for (an older server without the agents API): read as asked.
    listUnavailable(): void {
      if (listed) return;
      listed = true;
      if (enabled === true) flush();
    },
    isBlocked(): boolean {
      return blocked;
    },
  };
}

export type PictureStore = ReturnType<typeof createPictureStore>;

// An uploaded picture is cut to the largest centred square and shrunk to at most this many pixels a side.
export const PICTURE_SIDE = 512;

export function squareCrop(width: number, height: number): { sx: number; sy: number; size: number; side: number } {
  const size = Math.max(0, Math.min(Math.floor(width), Math.floor(height)));
  return {
    sx: Math.floor((Math.floor(width) - size) / 2),
    sy: Math.floor((Math.floor(height) - size) / 2),
    size,
    side: Math.min(PICTURE_SIDE, size),
  };
}
