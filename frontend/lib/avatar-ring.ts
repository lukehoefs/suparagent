// The status ring around an avatar (components/ui/Avatar.tsx), as numbers: no React, so node
// tests can load it. Design: FINAL.md section 8 (a 2 px ring 2 px off the face, a 36% working arc,
// an error badge at the bottom right, a waiting halo breathing from 2 to 5 px).

export type RingStatus = "working" | "waiting" | "idle" | "error";

// Per face size: the face's diameter, the gap between the face and the ring and the ring's
// stroke, the error badge's diameter and the rim it cuts out of the ground, and the waiting halo's
// rest and peak spread, all in px. From 32 px up the ring is 2 px wide, 2 px off the face (the ring
// box is the face plus 4 px each side); the smallest faces get a slimmer ring that does not swamp
// them, and the badge and halo shrink with the face.
export const RING_SIZES = {
  xxs: { face: 16, gap: 1, stroke: 1.5, badge: 8, cut: 1.5, halo: [1.5, 3] },
  xs: { face: 20, gap: 1.5, stroke: 1.5, badge: 10, cut: 1.5, halo: [1.5, 3.5] },
  sm: { face: 24, gap: 1.5, stroke: 2, badge: 12, cut: 2, halo: [2, 4] },
  md: { face: 32, gap: 2, stroke: 2, badge: 14, cut: 2, halo: [2, 5] },
  row: { face: 34, gap: 2, stroke: 2, badge: 14, cut: 2, halo: [2, 5] },
  lg: { face: 44, gap: 2, stroke: 2, badge: 15, cut: 2, halo: [2, 5] },
  xl: { face: 48, gap: 2, stroke: 2, badge: 15, cut: 2, halo: [2, 5] },
} as const;

export type RingSize = keyof typeof RING_SIZES;

// The working arc's share of the circle.
export const ARC_SHARE = 0.36;
// The idle ring is thinner, with the same outer edge as the others.
export const IDLE_STROKE = 1.5;

export type RingGeometry = {
  /** How far the ring box reaches past the face on each side. */
  out: number;
  /** The ring box's side (face plus `out` on both sides): the working arc's viewBox. */
  box: number;
  /** The circle's centre and radius in that box (the radius runs to the middle of the stroke). */
  mid: number;
  r: number;
  stroke: number;
  /** stroke-dasharray for the working arc: 36% drawn, the rest a gap. */
  dash: string;
  /** The idle ring's offset past the face and its stroke. */
  idleOut: number;
  idleStroke: number;
  /** The error badge's diameter, its right and bottom offset inside the face's box (negative is
   *  outside), which puts its centre on the ring's centre line at 45 degrees, and its cut-out rim. */
  badge: number;
  badgeOffset: number;
  cut: number;
  /** The waiting halo's rest and peak spread. */
  haloRest: number;
  haloPeak: number;
};

export function ringGeometry(size: RingSize): RingGeometry {
  const { face, gap, stroke, badge, cut, halo } = RING_SIZES[size];
  const out = gap + stroke;
  const box = face + 2 * out;
  const mid = box / 2;
  const r = mid - stroke / 2;
  const length = 2 * Math.PI * r;
  return {
    out,
    box,
    mid,
    r,
    stroke,
    dash: `${(ARC_SHARE * length).toFixed(2)} ${length.toFixed(2)}`,
    idleOut: gap + IDLE_STROKE,
    idleStroke: IDLE_STROKE,
    badge,
    badgeOffset: round2(face / 2 - Math.SQRT1_2 * r - badge / 2),
    cut,
    haloRest: halo[0],
    haloPeak: halo[1],
  };
}

/** The ring an avatar shows: `status` when given (null means none), else the older `activity`
 *  alias (working or waiting), else none. */
export function shownStatus(status: RingStatus | null | undefined, activity: "working" | "waiting" | null | undefined): RingStatus | null {
  if (status !== undefined) return status;
  return activity ?? null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
