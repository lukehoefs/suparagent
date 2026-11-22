// When a computer's live view tries again on its own after it failed to open or dropped
// (components/computers/useRemoteViewer.ts). Pure, so node tests load it.
//
// The waits grow (2, 4, 8, 15, 30, 30 s) so a gateway that is restarting is picked up within seconds
// while one that stays down is not asked every two seconds; after AUTO_RETRIES tries in a row it stops
// and waits for the person's Reconnect. A picture shown again, or a Reconnect pressed, starts the count
// over. A hidden tab already pauses the stream (lib/hidden-pause.ts), so nothing retries unseen.

const WAITS_MS = [2_000, 4_000, 8_000, 15_000, 30_000, 30_000] as const;
export const AUTO_RETRIES = WAITS_MS.length;

/** How long to wait before automatic try number `tries` (1 is the first), or null once they are used up. */
export function retryDelay(tries: number): number | null {
  if (!Number.isInteger(tries) || tries < 1) return null;
  return WAITS_MS[tries - 1] ?? null;
}

/** Whole seconds left until `at` (never below 1 while it is still ahead), for "trying again in 8 s". */
export function secondsUntil(at: number, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((at - now) / 1000));
}
