import type { CSSProperties, ReactNode } from "react";

// Small line drawings for empty states (design brief: an illustration, one line of copy, three
// starters). Lines use currentColor, so the parent's text colour sets them (EmptyState uses
// text-faint); washes and highlights use the accent tokens, so they follow any palette and both
// themes. Decorative: always aria-hidden, the heading next to them says what the place is.
//   <EmptyState illustration={<Illustration name="tasks" />} title={…} suggestions={…} />

export type IllustrationName = "today" | "tasks" | "results" | "routines" | "activity";
export const ILLUSTRATION_NAMES: readonly IllustrationName[] = ["today", "tasks", "results", "routines", "activity"];

const ACCENT = "var(--accent)";
const ACCENT_2 = "var(--accent-2, var(--accent))";
// A light accent wash behind a shape; a stronger one for the shape that matters.
const wash = (opacity = 0.08): CSSProperties => ({ fill: ACCENT, fillOpacity: opacity });
const accentLine: CSSProperties = { stroke: ACCENT };
const secondLine: CSSProperties = { stroke: ACCENT_2 };
// Placeholder text lines are fainter than outlines.
const TEXT = 0.45;

const DRAWINGS: Record<IllustrationName, ReactNode> = {
  // The sun coming up over the day's plan.
  today: (
    <>
      <path d="M28 52a20 20 0 0 1 40 0" style={{ ...wash(0.14), ...accentLine }} />
      <path d="M12 52h72" />
      <path d="M48 17v5M27 31l-3.5-3.5M69 31l3.5-3.5M24 45.5l-5-1.3M72 45.5l5-1.3" style={secondLine} />
      <path d="M30 60h36M38 66h20" opacity={TEXT} />
    </>
  ),
  // A short checklist, two done.
  tasks: (
    <>
      <rect x="22" y="10" width="52" height="54" rx="6" style={wash()} />
      <rect x="30" y="20.5" width="7" height="7" rx="2" />
      <rect x="30" y="33.5" width="7" height="7" rx="2" />
      <rect x="30" y="46.5" width="7" height="7" rx="2" />
      <path d="M31.5 24.2l1.8 1.8 3.2-3.6M31.5 37.2l1.8 1.8 3.2-3.6" style={accentLine} />
      <path d="M43 24h22M43 37h17M43 50h22" opacity={TEXT} />
      <path d="M80 6v8M76 10h8" style={secondLine} />
    </>
  ),
  // A page with a small chart: what the work produced.
  results: (
    <>
      <path d="M28 8h28l14 14v42a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z" style={wash()} />
      <path d="M56 8v10a4 4 0 0 0 4 4h10" />
      <path d="M32 20h14M32 27h20" opacity={TEXT} />
      <rect x="32" y="46" width="6" height="12" rx="1.5" style={{ ...wash(0.2), ...accentLine }} />
      <rect x="42" y="37" width="6" height="21" rx="1.5" style={{ ...wash(0.2), ...accentLine }} />
      <rect x="52" y="41" width="6" height="17" rx="1.5" style={{ ...wash(0.2), ...accentLine }} />
    </>
  ),
  // A clock with an arrow coming round again.
  routines: (
    <>
      <circle cx="48" cy="38" r="18" style={wash()} />
      <path d="M48 28v10l7 4" />
      <path d="M22.6 28.8A27 27 0 0 1 73.4 28.8M73.4 28.8l1.1-5.9M73.4 28.8l-4.6-3.9" style={secondLine} />
      <path d="M38 66h20" opacity={TEXT} />
    </>
  ),
  // A timeline of what happened, newest first.
  activity: (
    <>
      <path d="M30 14v46" opacity={0.35} />
      <circle cx="30" cy="18" r="4" style={{ fill: ACCENT, stroke: ACCENT }} />
      <circle cx="30" cy="36" r="4" style={{ fill: ACCENT_2, fillOpacity: 0.35, stroke: ACCENT_2 }} />
      <circle cx="30" cy="54" r="4" style={{ fill: "var(--bg-raised)" }} />
      <path d="M40 16h30M40 34h26M40 52h22" />
      <path d="M40 21h20M40 39h16M40 57h14" opacity={TEXT} />
    </>
  ),
};

/** One of the empty-state drawings, `size` px wide (3:4 high). */
export function Illustration({ name, size = 96, className }: { name: IllustrationName; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 96 72"
      width={size}
      height={(size * 3) / 4}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {DRAWINGS[name]}
    </svg>
  );
}
