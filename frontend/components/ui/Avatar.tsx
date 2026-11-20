"use client";

import { MessageSquare, Monitor, MonitorOff } from "lucide-react";
import { cn } from "@/lib/cn";
import { identityGradient, identityIndex, identityVar, initialsOf } from "@/lib/identity";
import { useAgentPicture } from "./AvatarPictures";

// The face sizes. xxs is the 16 px face on a meta line (Results); xl the 48 px faces in the pinned
// grid and trays; md (32 px) is also the face on the collapsed sidebar rail.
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
// The letters: one initial at about 0.43 of the disc (14 px on 32, 21 on 48), a touch more on the
// smallest faces so it stays legible (8 px on 16); two letters (a two-word name) a step smaller.
const ONE_LETTER = "text-[length:calc(2px+37cqw)]";
const TWO_LETTERS = "text-[length:calc(1.5px+31cqw)]";

function Letters({ letters }: { letters: string }) {
  return <span className={[...letters].length > 1 ? TWO_LETTERS : ONE_LETTER}>{letters}</span>;
}

// What an agent is doing, as the bottom-right dot: blue working, amber (the amber line colour) waiting for you.
export type AvatarActivity = "working" | "waiting" | null;
// Its computer, as the bottom-left badge: a monitor, green while on, grey and slashed while off.
// null: it has none.
export type AvatarComputer = "on" | "off" | null;

// An agent's picture: the picture an admin uploaded or generated for it when it has one (see
// AvatarPictures.ts), else its initials (one letter, two for a two-word name) in white on its
// identity gradient: a 135 degree blend from its colour into that colour's end stop, picked by a
// hash of its id (lib/identity.ts), so it survives renames and matches the phone app. White holds
// 4.5:1 on both stops. With no agent (a plain chat) it shows a neutral chat glyph. Decorative: the
// name is always printed beside it, and the badges are restated in words (labels and status lines)
// wherever they appear. With `computerLabel` ("Computer on") the computer badge is an image with
// that name and hint.
// `edge` is the colour the avatar sits on, which the badge's disc and the dot's ring take so they
// look cut out of it: the sidebar ("app"), a selected row or open group tray ("hover"), a page
// ("surface"), or the phone menu sheet ("raised": its frosted glass is closest to bg-raised, which is
// also its solid fallback).
export function Avatar({
  agentId,
  name,
  size = "md",
  activity = null,
  computer = null,
  computerLabel,
  edge = "app",
  className,
}: {
  agentId: number | null;
  name?: string | null;
  size?: AvatarSize;
  activity?: AvatarActivity;
  computer?: AvatarComputer;
  computerLabel?: string;
  edge?: "app" | "hover" | "surface" | "raised";
  className?: string;
}) {
  const picture = useAgentPicture(agentId);
  if (agentId === null) {
    return (
      <span aria-hidden="true" className={cn(DISC, "bg-inset text-muted ring-1 ring-inset ring-line", SIZES[size], className)}>
        <MessageSquare size={ICONS[size]} />
      </span>
    );
  }
  const own = !activity && !computer ? className : undefined;
  const letters = initialsOf(name);
  const face = picture ? (
    // A local object URL (the bytes sit behind the session), so next/image has nothing to optimise.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={picture} alt="" aria-hidden="true" draggable={false} className={cn("shrink-0 select-none rounded-full bg-inset object-cover", SIZES[size], own)} />
  ) : (
    <span
      aria-hidden="true"
      style={{ backgroundColor: identityVar(agentId), backgroundImage: identityGradient(identityIndex(agentId)) }}
      className={cn(DISC, LIT, "text-white", SIZES[size], own)}
    >
      <Letters letters={letters} />
    </span>
  );
  if (!activity && !computer) return face;
  const labelled = Boolean(computer && computerLabel);
  // The dot is 12 px in all: an 8 px fill inside a 2 px border in the edge colour (design: Main.html).
  const edgeBorder = { app: "border-app", hover: "border-hover", surface: "border-surface", raised: "border-raised" }[edge];
  const edgeFill = { app: "bg-app", hover: "bg-hover", surface: "bg-surface", raised: "bg-raised" }[edge];
  return (
    <span aria-hidden={labelled ? undefined : "true"} className={cn("relative inline-flex shrink-0", className)}>
      {face}
      {activity && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute bottom-0 right-0 box-border size-3 rounded-full border-2",
            edgeBorder,
            activity === "working" ? "animate-pulse bg-running" : "bg-warning-line",
          )}
        />
      )}
      {computer && (
        <span
          {...(labelled ? { role: "img", "aria-label": computerLabel, title: computerLabel } : {})}
          className={cn(
            "absolute -bottom-1 -left-1 inline-flex items-center justify-center rounded-full",
            edgeFill,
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
