import type { CSSProperties, ReactNode } from "react";
import { agentAccent } from "@/lib/agent-accent";
import { cn } from "@/lib/cn";

// An agent's accent tint on a part of the page (lib/agent-accent.ts): sets --agent-accent,
// --agent-accent-soft and --agent-accent-line from the agent's identity colour, so everything
// inside can use bg-agent-soft, border-agent-line and bg-agent / text-agent (or the variables).
// With no agent (agentId null) the three are neutral, so the same markup works for a plain chat.
//
// Two ways in:
// - AgentTheme wraps a subtree in a display: contents element, so it adds no box and does not
//   break a flex or grid parent (pass className to make it a real box instead);
// - agentThemeStyle(agentId) is the same as a style object, for a component that already has a
//   root element (spread its own style after: agentThemeStyle(id, { ...style })).
//
// Where tracks use it, and how much (tints, never floods):
// - Chat header (components/chat/ChatHeader.tsx): agentThemeStyle on the header; a 2 px top edge
//   in the mark (shadow-[inset_0_2px_0_var(--agent-accent)]) or a bg-agent-soft band behind the
//   avatar and title. The title stays ink.
// - Chat log (components/chat/Conversation.tsx, items.tsx): AgentTheme around the transcript;
//   the agent's turns may carry a border-agent-line rule or a small bg-agent dot by the name.
//   Tool cards, approval cards, errors and status pills keep their status colours, untinted.
// - Agent cards (components/agents/roster/AgentCard.tsx, Today's "Working now" cards): a
//   bg-agent-soft top area or a 2 px top edge in the mark; status pills stay status colours.
// Never: a button or switch fill (the brand accent stays the brand), body or link text in the
// mark, a tint behind a status pill, or a whole page or panel flooded with the soft fill.
export function agentThemeStyle(agentId: number | null | undefined, style?: CSSProperties): CSSProperties {
  return { ...agentAccent(agentId), ...style } as CSSProperties;
}

export function AgentTheme({ agentId, className, children }: { agentId: number | null | undefined; className?: string; children: ReactNode }) {
  return (
    <div style={agentThemeStyle(agentId)} className={cn("contents", className)}>
      {children}
    </div>
  );
}
