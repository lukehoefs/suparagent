"use client";

import type { CSSProperties } from "react";
import { MessageSquare, Monitor, MonitorOff } from "lucide-react";
import { ringGeometry, shownStatus, type RingStatus } from "@/lib/avatar-ring";
import { cn } from "@/lib/cn";
import { identityGradient, identityIndex, identityVar, initialOf, initialsOf } from "@/lib/identity";
import { useAgentPicture } from "./AvatarPictures";

// The face sizes (their pixels are in lib/avatar-ring.ts RING_SIZES). xxs is the 16 px face on a
// meta line (Results); xl the 48 px faces in the pinned grid and trays; md (32 px) is also the face
// on the collapsed sidebar rail.
const SIZES = { xxs: "size-4", xs: "size-5", sm: "size-6", md: "size-8", row: "size-[34px]", lg: "size-11", xl: "size-12" } as const;
const ICONS = { xxs: 9, xs: 10, sm: 12, md: 16, row: 16, lg: 22, xl: 22 } as const;
// The computer badge (design: Main.html): 18 px on the grid's large faces, 16 px on smaller ones.
const BADGE = { xxs: "size-4", xs: "size-4", sm: "size-4", md: "size-4", row: "size-4", lg: "size-[18px]", xl: "size-[18px]" } as const;
const BADGE_ICON = { xxs: 10, xs: 10, sm: 10, md: 10, row: 10, lg: 12, xl: 12 } as const;

export type AvatarSize = keyof typeof SIZES;

// The disc every face shares: round, centred, the display face for its letters, never selected. It
// is a size container, so the letters below scale with the disc whatever size a caller gives it.
const DISC = "@container inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-semibold leading-none tracking-[-0.01em]";
// A soft top highlight and bottom shade, so the gradient face reads as a lit disc, not a flat dot.
const LIT = "shadow-[inset_0_1px_0_rgb(255_255_255/0.18),inset_0_-1px_1px_rgb(0_0_0/0.12)]";
// In dark the deep identity colours (petrol, graphite, slate: 1.5 to 1.9:1 on a dark card) would
// lose the face's edge, so a faint light rim draws it; the identity hexes stay as they are.
const EDGE_RING = "dark:ring-1 dark:ring-inset dark:ring-white/10";
// The letters: one initial at about 0.43 of the disc (14 px on 32, 21 on 48), a touch more on the
// smallest faces so it stays legible (8 px on 16); two letters (a two-word name) a step smaller.
const ONE_LETTER = "text-[length:calc(2px+37cqw)]";
const TWO_LETTERS = "text-[length:calc(1.5px+31cqw)]";

// Geist's capitals sit a little above the middle of a one-line box, so they drop by a hair to look
// centred on the disc.
function Letters({ letters }: { letters: string }) {
  return <span className={cn("relative top-[0.06em]", [...letters].length > 1 ? TWO_LETTERS : ONE_LETTER)}>{letters}</span>;
}

// What an agent is doing, as a ring around its face (design FINAL.md section 8):
// - working: a running-blue arc of 36% turning once every 1.2 s on a faint running track; under
//   reduced motion it holds still as an arc, never a full ring;
// - waiting (on you): a full amber (warning-line) ring with a halo that breathes from 2 to 5 px;
//   under reduced motion the halo rests at 2 px;
// - idle: a quiet 1.5 px ring in the field-edge grey;
// - error: a full danger ring and a small "!" badge at the bottom right, cut out of the ground;
// - null: no ring.
// The ring and arc colours hold 3:1 on every ground an avatar sits on (scripts/check-contrast.mjs).
// Colour is never the only cue: the avatar is decorative, so every caller says the status in words.
export type AvatarStatus = RingStatus | null;
// The older name for the two states the first sidebar showed; `activity` still works as an alias.
export type AvatarActivity = "working" | "waiting" | null;
// Its computer, as the bottom-left badge: a monitor, green while on, grey and slashed while off.
// null: it has none.
export type AvatarComputer = "on" | "off" | null;

// The ground an avatar sits on (see Avatar's `edge`), as the colour token and the fill utility.
type Edge = "app" | "hover" | "surface" | "raised" | "selected";
const EDGE_VAR = { app: "--bg-app", hover: "--bg-hover", surface: "--bg-surface", raised: "--bg-raised", selected: "--accent-bg" } as const;
const EDGE_FILL = { app: "bg-app", hover: "bg-hover", surface: "bg-surface", raised: "bg-raised", selected: "bg-accent-bg" } as const;

// The ring drawn around a face of `size` (absolutely placed in the face's box, so it takes no
// layout space; leave the ring's 3 to 4 px clear around an avatar that carries a status). Its
// numbers per size (gap, stroke, badge, halo) are in lib/avatar-ring.ts.
function StatusRing({ status, size, edge }: { status: RingStatus; size: AvatarSize; edge: Edge }) {
  const { out, box, mid, r, stroke, dash, idleOut, idleStroke, badge, badgeOffset, cut, haloRest, haloPeak } = ringGeometry(size);
  if (status === "working") {
    // Drawn in the ring box's own pixels; it stretches with the face if a caller resizes it.
    return (
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${box} ${box}`}
        fill="none"
        style={{ top: -out, left: -out, width: `calc(100% + ${2 * out}px)`, height: `calc(100% + ${2 * out}px)` }}
        className="pointer-events-none absolute origin-center motion-safe:animate-ring-spin"
      >
        <circle cx={mid} cy={mid} r={r} strokeWidth={stroke} className="stroke-running/26" />
        <circle
          cx={mid}
          cy={mid}
          r={r}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={dash}
          transform={`rotate(-90 ${mid} ${mid})`}
          className="stroke-running"
        />
      </svg>
    );
  }
  const idle = status === "idle";
  const ring = (
    <span
      aria-hidden="true"
      style={{ inset: -(idle ? idleOut : out), borderWidth: idle ? idleStroke : stroke }}
      className={cn(
        "pointer-events-none absolute rounded-full border-solid",
        idle ? "border-line-field opacity-85" : status === "waiting" ? "border-warning-line" : "border-danger",
      )}
    />
  );
  if (status === "waiting") {
    return (
      <>
        <span
          aria-hidden="true"
          style={{ inset: -out, "--ring-halo-rest": `${haloRest}px`, "--ring-halo-peak": `${haloPeak}px` } as CSSProperties}
          className="pointer-events-none absolute rounded-full avatar-halo motion-safe:animate-ring-halo"
        />
        {ring}
      </>
    );
  }
  if (status === "error") {
    // Its centre on the ring's centre line at 45 degrees, below and right of the face's middle.
    return (
      <>
        {ring}
        <span
          aria-hidden="true"
          style={{ right: badgeOffset, bottom: badgeOffset, width: badge, height: badge, boxShadow: `0 0 0 ${cut}px var(${EDGE_VAR[edge]})` }}
          className="pointer-events-none absolute inline-flex items-center justify-center rounded-full bg-danger-fill text-white"
        >
          <svg viewBox="0 0 16 16" fill="none" className="size-full" aria-hidden="true">
            <path d="M8 4.2v4.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="8" cy="11.7" r="1.25" fill="currentColor" />
          </svg>
        </span>
      </>
    );
  }
  return ring;
}

// An agent's picture: the picture an admin uploaded or generated for it when it has one (see
// AvatarPictures.ts), else its initials (one letter, two for a two-word name) in white on its
// identity gradient: a 135 degree blend from its colour into that colour's end stop, picked by a
// hash of its id (lib/identity.ts), so it survives renames and matches the phone app. White holds
// 4.5:1 on both stops. With no agent (a plain chat) it shows a neutral chat glyph. Decorative: the
// name is always printed beside it, and the status ring and badges are restated in words (labels
// and status lines) wherever they appear. With `computerLabel` ("Computer on") the computer badge
// is an image with that name and hint.
// `status` draws the ring (AvatarStatus above). `activity` is its older alias for working and
// waiting, kept so earlier callers compile; a `status` that is given (null included) wins.
// `edge` is the colour the avatar sits on, which the computer badge's disc and the error badge's
// rim take so they look cut out of it: the sidebar ("app"), a hovered row or open group tray
// ("hover"), a page ("surface"), the phone menu sheet ("raised": its frosted glass is closest to
// bg-raised, which is also its solid fallback), or a selected row or tile ("selected": accent-bg).
export function Avatar({
  agentId,
  name,
  size = "md",
  status,
  activity = null,
  computer = null,
  computerLabel,
  edge = "app",
  className,
}: {
  agentId: number | null;
  name?: string | null;
  size?: AvatarSize;
  status?: AvatarStatus;
  /** The older alias of `status` (working and waiting only); new callers use `status`. */
  activity?: AvatarActivity;
  computer?: AvatarComputer;
  computerLabel?: string;
  edge?: Edge;
  className?: string;
}) {
  const picture = useAgentPicture(agentId);
  const shown = shownStatus(status, activity);
  // With a ring or a badge the face sits in a box that takes the size and the caller's classes (a
  // size override like size-10 included), and the face fills it, so the ring follows the face.
  const wrapped = Boolean(shown || computer);
  const own = wrapped ? undefined : className;
  const faceSize = wrapped ? "size-full" : SIZES[size];
  let face;
  if (agentId === null) {
    face = (
      <span aria-hidden="true" className={cn(DISC, "bg-inset text-muted ring-1 ring-inset ring-line", faceSize, own)}>
        <MessageSquare size={ICONS[size]} />
      </span>
    );
  } else if (picture) {
    // A local object URL (the bytes sit behind the session), so next/image has nothing to optimise.
    // eslint-disable-next-line @next/next/no-img-element
    face = <img src={picture} alt="" aria-hidden="true" draggable={false} className={cn("shrink-0 select-none rounded-full bg-inset object-cover", faceSize, own)} />;
  } else {
    face = (
      <span
        aria-hidden="true"
        style={{ backgroundColor: identityVar(agentId), backgroundImage: identityGradient(identityIndex(agentId)) }}
        className={cn(DISC, LIT, EDGE_RING, "text-white", faceSize, own)}
      >
        <Letters letters={initialsOf(name)} />
      </span>
    );
  }
  if (!wrapped) return face;
  const labelled = Boolean(computer && computerLabel);
  return (
    <span aria-hidden={labelled ? undefined : "true"} className={cn("relative inline-flex shrink-0", SIZES[size], className)}>
      {face}
      {shown && <StatusRing status={shown} size={size} edge={edge} />}
      {computer && (
        <span
          {...(labelled ? { role: "img", "aria-label": computerLabel, title: computerLabel } : {})}
          className={cn(
            "absolute -bottom-1 -left-1 inline-flex items-center justify-center rounded-full",
            EDGE_FILL[edge],
            BADGE[size],
            computer === "on" ? "text-success" : "text-faint",
          )}
        >
          {computer === "on"
            ? <Monitor size={BADGE_ICON[size]} strokeWidth={1.9} aria-hidden="true" />
            : <MonitorOff size={BADGE_ICON[size]} strokeWidth={1.9} aria-hidden="true" />}
        </span>
      )}
    </span>
  );
}

// The same face before an agent exists (the new-agent preview): it has no id yet, so no identity
// colour, only its typed initials on a neutral disc, or a dashed outline and "?" while it has no
// name. Decorative, like Avatar.
export function AvatarPlaceholder({ name, size = "md", className }: { name?: string | null; size?: AvatarSize; className?: string }) {
  const letters = initialsOf(name);
  const named = Boolean((name ?? "").trim());
  return (
    <span
      aria-hidden="true"
      className={cn(
        DISC,
        SIZES[size],
        named ? cn("bg-hover text-ink", LIT) : "border border-dashed border-line-strong text-muted",
        className,
      )}
    >
      <Letters letters={letters} />
    </span>
  );
}

// A person's face (you in the sidebar footer, on Profile, a member on Members): the same lit disc
// as an agent's, one initial in the display face on an identity gradient picked from their name, or
// the picture they uploaded. One recipe, so the same person looks the same on every screen, and
// never in the brand's accent (that reads as the brand, not a person). Decorative: the name is
// always printed beside it. Size it with a size-* class.
export function PersonAvatar({ name, picture, className }: { name?: string | null; picture?: string | null; className?: string }) {
  if (picture) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={picture} alt="" aria-hidden="true" draggable={false} className={cn("size-8 shrink-0 select-none rounded-full bg-inset object-cover", className)} />;
  }
  const index = identityIndex((name ?? "").trim().toLowerCase() || "?");
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: `var(--identity-${index + 1})`, backgroundImage: identityGradient(index) }}
      className={cn(DISC, LIT, EDGE_RING, "size-8 text-white", className)}
    >
      <Letters letters={initialOf(name)} />
    </span>
  );
}
