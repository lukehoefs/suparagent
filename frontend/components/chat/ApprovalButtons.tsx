"use client";

import type { ApprovalScope } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/use-i18n";
import { Button } from "@/components/ui/Button";

// The answers to an approval as one row of buttons, in the chat's approval card. It has the same
// props shape and visual language as Today's shared row (components/approvals/ApprovalAnswers.tsx,
// Phase 3), so the two can be swapped: Allow once is the one primary (gradient) button, the
// further-reaching allows are secondary, Deny is danger text, and "Allow all N" is a quiet ghost at
// the end. "Allow for 1 hour" and "Always in this chat" show only when the server can save them
// for this call (`answers`, from extraAnswers(parseScopes(...))).
//
// compact (a phone, design MobileChat.html): 44 px answers, Allow once and Deny side by side, the
// further allows on their own full-width row under them (two columns when both are offered), so
// "Always in this chat" is never squeezed out, and no A and D keys.
export type ApprovalAnswerHandler = (decision: "allow" | "deny", scope?: ApprovalScope) => void;

const KBD = "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-xs border border-current px-1 font-sans text-2xs font-medium opacity-75 touch:hidden";

export function ApprovalButtons({
  answers,
  onAnswer,
  compact = false,
  disabled = false,
  shortcuts = false,
  screenInput = false,
  exact = false,
  allowAll = null,
}: {
  // Which further allows the server can save for this call.
  answers: { hour: boolean; thread: boolean };
  onAnswer: ApprovalAnswerHandler;
  compact?: boolean;
  // An answer is on its way: every button waits for it.
  disabled?: boolean;
  // Shows the A and D keys (the docked card listens for them).
  shortcuts?: boolean;
  // A click or key press on the agent's computer screen: allowed for this turn only.
  screenInput?: boolean;
  // The saved allow matches this exact call (the hints say so).
  exact?: boolean;
  // "Allow all N", when more than one call waits.
  allowAll?: { count: number; onClick: () => void; hint?: string } | null;
}) {
  const t = useT();
  const allowLabel = screenInput ? t("approval.allowThisTurn") : t("approval.allowOnce");
  if (compact) {
    return (
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <Button variant="primary" onClick={() => onAnswer("allow")} disabled={disabled} className="h-touch min-w-0">
            {allowLabel}
          </Button>
          <Button variant="deny" onClick={() => onAnswer("deny")} disabled={disabled} className="h-touch min-w-0">
            {t("approval.deny")}
          </Button>
        </div>
        {/* The further allows in ink, not muted (muted read as disabled), as secondary keys. */}
        {(answers.hour || answers.thread) && (
          <div className={cn("grid gap-2", answers.hour && answers.thread && "grid-cols-2")}>
            {answers.hour && (
              <Button variant="secondary" onClick={() => onAnswer("allow", "hour")} disabled={disabled} className="h-touch min-w-0 whitespace-normal px-2 leading-tight">
                {t("approvalCard.allowHour")}
              </Button>
            )}
            {answers.thread && (
              <Button variant="secondary" onClick={() => onAnswer("allow", "thread")} disabled={disabled} className="h-touch min-w-0 whitespace-normal px-2 leading-tight">
                {t("approvalCard.allowChat")}
              </Button>
            )}
          </div>
        )}
        {allowAll && (
          <Button variant="ghost" onClick={allowAll.onClick} disabled={disabled} className="h-touch w-full text-ink">
            {t("approvalCard.allowAll", { count: allowAll.count })}
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="primary" onClick={() => onAnswer("allow")} disabled={disabled}>
        {allowLabel}
        {shortcuts && <kbd className={KBD}>A</kbd>}
      </Button>
      {answers.hour && (
        <Button variant="secondary" onClick={() => onAnswer("allow", "hour")} disabled={disabled} title={t(exact ? "approvalCard.hourHintExact" : "approvalCard.hourHint")}>
          {t("approvalCard.allowHour")}
        </Button>
      )}
      {answers.thread && (
        <Button variant="secondary" onClick={() => onAnswer("allow", "thread")} disabled={disabled} title={t(exact ? "approvalCard.chatHintExact" : "approvalCard.chatHint")}>
          {t("approvalCard.allowChat")}
        </Button>
      )}
      <Button variant="deny" onClick={() => onAnswer("deny")} disabled={disabled}>
        {t("approval.deny")}
        {shortcuts && <kbd className={KBD}>D</kbd>}
      </Button>
      {allowAll && (
        <span className="ml-auto">
          <Button variant="ghost" onClick={allowAll.onClick} disabled={disabled} title={allowAll.hint}>
            {t("approvalCard.allowAll", { count: allowAll.count })}
          </Button>
        </span>
      )}
    </div>
  );
}
