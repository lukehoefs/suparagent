// An agent's accent tint: three CSS custom properties, worked out from the agent's identity colour
// (the same slot as its avatar, hashed from its id), that a subtree belonging to that agent sets on
// itself (components/ui/AgentTheme.tsx). Pure, so node tests can load it.
//
// - --agent-accent: a mark. Thin edges (2 to 3 px), a small dot or icon, the active underline. In
//   the light theme it is the identity colour itself; in the dark theme the identity colours (dark,
//   built to carry white initials) are lifted toward white by --agent-lift, so the mark holds 3:1
//   on every ground in both themes.
// - --agent-accent-soft: a faint fill (--agent-soft-mix of the mark) for a header band or a card's
//   top area. Every text colour, status words included, keeps 4.5:1 on it.
// - --agent-accent-line: a decorative hairline (--agent-line-mix of the mark), never the only cue.
//
// globals.css holds the per-theme knobs and neutral values outside any agent's subtree, and maps
// the three to the bg-agent, bg-agent-soft and border-agent-line (and text-agent) utilities.
// scripts/check-contrast.mjs checks the mark and the text on the soft fill for all ten identities.
// Identity, not status: never a button fill, never body text, and it never replaces a status colour.
import { identityIndex } from "./identity.ts";

export type AgentAccentVars = {
  "--agent-accent": string;
  "--agent-accent-soft": string;
  "--agent-accent-line": string;
};

/** The values outside any agent (a chat with no agent, the page itself): the same as globals.css. */
export const NEUTRAL_ACCENT: Readonly<AgentAccentVars> = Object.freeze({
  "--agent-accent": "var(--ink-faint)",
  "--agent-accent-soft": "transparent",
  "--agent-accent-line": "var(--line)",
});

/** The accent custom properties for an agent, keyed by its id (stable across renames, the same slot
 *  as its avatar). null or undefined (no agent) gives the neutral set, so a subtree can always use
 *  the three without checking. The soft fill and the line follow the mark set beside them. */
export function agentAccent(agentId: number | string | null | undefined): AgentAccentVars {
  if (agentId === null || agentId === undefined || agentId === "") return { ...NEUTRAL_ACCENT };
  const slot = identityIndex(agentId) + 1;
  return {
    "--agent-accent": `color-mix(in srgb, var(--identity-${slot}), #fff var(--agent-lift, 0%))`,
    "--agent-accent-soft": "color-mix(in srgb, var(--agent-accent) var(--agent-soft-mix, 5%), transparent)",
    "--agent-accent-line": "color-mix(in srgb, var(--agent-accent) var(--agent-line-mix, 32%), transparent)",
  };
}
