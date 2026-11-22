"use client";

// The answers to a tool call that waits on a person (design FINAL.md: the approval card on Today
// and in the chat): Allow once, then "Allow for 1 hour" and "Always in this chat" only when the
// server offers them for this call, then Deny. One row while it fits. In a narrow card Allow once
// and Deny come first and the further allows sit in a second row; on a phone (MobileChat.html)
// Allow once and Deny share the first row at 44 px and each further allow is a quiet full-width row
// of its own under them, "Always in this chat" last.
//
//   <ApprovalAnswers
//     answers={call.scopes}                    // what the server offers ("once" is always there)
//     screenInput={isScreenInput(call.tool)}   // a screen tool: "Allow for this turn", nothing more
//     exact={scopeIsExact(call.tool, call.kind)}
//     onAnswer={(decision, scope) => send(decision, scope)}
//     scope={sending}                          // the answer on its way, or null
//   />
//
// Keys: with `shortcuts` the A and D keys show on Allow once and Deny (the caller listens for them,
// lib/chat-state.ts approvalShortcut); "focus" shows them only while focus is inside the nearest
// element marked `group/approval` (the card), where the caller's key listener is.
import { useLayoutEffect, useRef, useState } from "react";
import type { ApprovalScope } from "@/lib/api";
import { extraAnswers, parseScopes } from "@/lib/approval-card";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/use-i18n";
import { Button } from "@/components/ui/Button";

export type ApprovalDecision = "allow" | "deny";
// One answer: an allow of a given reach, or the denial.
export type AnswerKey = ApprovalScope | "deny";

export type ApprovalAnswersProps = {
  // The reaches the server offers for this call (its `scopes`, as sent: anything unknown is
  // dropped and "once" is always there, so an older server offers Allow once only).
  answers: unknown;
  // A screen tool's allow already covers the rest of its turn: "Allow for this turn", no more.
  screenInput?: boolean;
  // A scoped allow of this call is tied to the exact command (lib/approval-card.ts scopeIsExact);
  // the hints on the further allows say so.
  exact?: boolean;
  onAnswer: (decision: ApprovalDecision, scope?: ApprovalScope) => void;
  // The answer on its way (its button spins; every button waits), or null.
  scope?: AnswerKey | null;
  // Nothing can be answered right now (another answer is being sent elsewhere on the card).
  disabled?: boolean;
  // true: the narrow layout always (a phone sheet); false: one row always; "auto" (the default):
  // one row while it fits the card, else the narrow layout.
  compact?: boolean | "auto";
  // Allow once is the page's one primary action (the first call on Today, the docked card);
  // otherwise it is the raised secondary key.
  primary?: boolean;
  shortcuts?: boolean | "focus";
  // The sentence the answers are about (each button is described by it).
  describedBy?: string;
  className?: string;
};

const KBD = "h-[18px] min-w-[18px] items-center justify-center rounded-xs border border-current px-1 font-sans text-2xs font-medium opacity-75 touch:hidden";

export function ApprovalAnswers({
  answers,
  screenInput = false,
  exact = false,
  onAnswer,
  scope = null,
  disabled = false,
  compact = "auto",
  primary = true,
  shortcuts = false,
  describedBy,
  className,
}: ApprovalAnswersProps) {
  const t = useT();
  const extra = extraAnswers(parseScopes(answers), screenInput);
  const busy = disabled || scope !== null;
  const allowLabel = t(screenInput ? "approval.allowThisTurn" : "approval.allowOnce");
  const hourHint = t(exact ? "approvalCard.hourHintExact" : "approvalCard.hourHint");
  const chatHint = t(exact ? "approvalCard.chatHintExact" : "approvalCard.chatHint");
  // What the row needs, so "auto" can tell when it no longer fits; measured again when the words
  // change (another language, another set of answers).
  const words = [allowLabel, extra.hour, extra.thread, t("approval.deny")].join("|");
  const { box, row, narrow } = useFits(words, compact === "auto");
  const stacked = compact === true || (compact === "auto" && narrow);

  const kbd = (key: string) => shortcuts ? (
    <kbd aria-hidden="true" className={cn(KBD, shortcuts === "focus" ? "hidden group-focus-within/approval:inline-flex" : "inline-flex")}>{key}</kbd>
  ) : null;
  const common = { "aria-describedby": describedBy, disabled: busy } as const;
  // On a phone Allow once and Deny split the card's width, 44 px tall. Not while the row with
  // further allows is measured: buttons that may shrink would always seem to fit.
  const alone = !extra.hour && !extra.thread;
  const pair = cn("min-w-0 max-sm:h-touch", (stacked || alone) && "max-sm:flex-1");
  const allow = (
    <Button
      {...common}
      variant={primary ? "primary" : "secondary"}
      loading={scope === "once"}
      onClick={() => onAnswer("allow")}
      className={pair}
    >
      {allowLabel}
      {kbd("A")}
    </Button>
  );
  const deny = (
    <Button {...common} variant="deny" loading={scope === "deny"} onClick={() => onAnswer("deny")} className={pair}>
      {t("approval.deny")}
      {kbd("D")}
    </Button>
  );
  // The further allows are raised secondary keys: between Allow once and Deny in the row, a second
  // row of their own in the narrow layout. On a phone each is a quiet full-width row in ink (muted
  // text reads as disabled), without the key's edge and shadow.
  const further = (key: "hour" | "thread", label: string, hint: string) => (
    <Button
      {...common}
      key={key}
      variant="secondary"
      loading={scope === key}
      title={hint}
      onClick={() => onAnswer("allow", key)}
      className={cn(stacked && "max-sm:h-touch max-sm:w-full max-sm:whitespace-normal max-sm:bg-transparent max-sm:leading-tight max-sm:shadow-none max-sm:inset-ring-0")}
    >
      {label}
    </Button>
  );
  const hour = extra.hour ? further("hour", t("approvalCard.allowHour"), hourHint) : null;
  const thread = extra.thread ? further("thread", t("approvalCard.allowChat"), chatHint) : null;

  return (
    // No group of its own: the card around it is the "Approval needed" group.
    <div ref={box} className={cn("min-w-0", className)}>
      {stacked ? (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            {allow}
            {deny}
          </div>
          {(hour || thread) && (
            <div className="flex flex-wrap gap-2 max-sm:flex-col max-sm:gap-0">
              {hour}
              {thread}
            </div>
          )}
        </div>
      ) : (
        // In "auto" the row never wraps: its natural width says whether it fits (else the narrow
        // layout takes over); a row asked for outright wraps rather than overflow.
        <div ref={row} className={cn("flex items-center gap-2", alone && "max-sm:w-full", compact === "auto" ? "flex-nowrap" : "flex-wrap")}>
          {allow}
          {hour}
          {thread}
          {deny}
        </div>
      )}
    </div>
  );
}

// Whether the one-row layout fits its box: the row's natural width (measured while it shows, in a
// layout effect, so the narrow layout replaces it before the first paint) against the box's width,
// followed with a ResizeObserver. `key` changes when the buttons' words do.
function useFits(key: string, enabled: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [need, setNeed] = useState<{ key: string; width: number } | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  const known = need?.key === key ? need.width : null;

  useLayoutEffect(() => {
    if (!enabled || known !== null || !row.current || !box.current) return;
    setNeed({ key, width: Math.ceil(row.current.scrollWidth) });
    setWidth(box.current.clientWidth);
  }, [enabled, key, known]);

  useLayoutEffect(() => {
    const node = box.current;
    if (!enabled || !node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled]);

  return { box, row, narrow: known !== null && width !== null && width < known };
}
