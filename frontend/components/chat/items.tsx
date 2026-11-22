"use client";

import { Check, ChevronRight, Copy, GitBranch, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import type { ReactionKind } from "@/lib/reactions";
import { Fragment, useState } from "react";
import { isScreenInput } from "@/lib/approvals";
import type { ApprovalScope } from "@/lib/api";
import { aboutSentence, extraAnswers, reachNoteKey, riskTag, scopeIsExact, showAllowAll, toolDisplayName } from "@/lib/approval-card";
import { can } from "@/lib/permissions";
import { isComputerTool, toolLabel } from "@/lib/computers";
import { cn } from "@/lib/cn";
import { turnUsageText } from "@/lib/everyday";
import type { TranscriptItem } from "@/lib/transcript";
import { useT } from "@/lib/use-i18n";
import { noiseEvents, noiseSummary, type KeepAliveEvent, type NoiseEvent } from "@/lib/transcript-view";
import { endedTurnKeys, failedTurnCopy } from "@/lib/chat-page";
import { toolHeading } from "@/lib/tool-card";
import { useMediaQuery } from "@/lib/use-media-query";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { WAITING_WASH } from "@/components/ui/control-styles";
import { LinkButton } from "@/components/ui/LinkButton";
import { StatusPill, StatusText } from "@/components/ui/StatusPill";
import { decidedPill } from "@/lib/chat-state";
import { useSession } from "../AuthGate";
import { Markdown } from "./Markdown";
import { copyToClipboard } from "@/lib/clipboard";
import { MessageAttachments } from "./Attachments";
import { ApprovalButtons } from "./ApprovalButtons";
import { ComputerBadge, formatValue, LongText, ToolIcon } from "./ToolCards";
export { ApprovalStub, ToolGroup } from "./ToolCards";
import { Avatar } from "@/components/ui/Avatar";
import { canBranchFrom } from "@/lib/branch-link";
import { formatDateDivider, formatMessageTime } from "@/lib/relative-time";
export { formatDateDivider, formatMessageTime };

type Item<K extends TranscriptItem["kind"]> = Extract<TranscriptItem, { kind: K }>;

// A change of day (design: "——— Today ———"): the day in small type between two hairlines.
export function DateDivider({ ts }: { ts: string }) {
  const t = useT();
  const label = formatDateDivider(ts, t);
  if (!label) return null;
  return (
    <div className="my-2 flex select-none items-center gap-3" role="separator" aria-label={label}>
      <span aria-hidden="true" className="h-px min-w-6 flex-1 bg-line-strong/70" />
      <span aria-hidden="true" className="shrink-0 text-2xs font-medium tracking-[0.01em] text-faint">{label}</span>
      <span aria-hidden="true" className="h-px min-w-6 flex-1 bg-line-strong/70" />
    </div>
  );
}

// Who is answering, once at the top of each run of the agent's replies: its face and its name. The
// replies themselves stay full width (no gutter), so tool cards and tables keep the column's room
// on a phone. The face is decorative; the name beside it is what a screen reader hears.
export function AgentByline({ agent }: { agent: { id: number; name: string } }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Avatar agentId={agent.id} name={agent.name} size="sm" edge="surface" />
      <span className="min-w-0 truncate text-label font-medium text-ink">{agent.name}</span>
    </div>
  );
}

// The actions under or beside a message (copy, like, retry, the time, the turn's usage): shown while
// the message is hovered or has focus, and always on touch screens, which have no hover.
const REVEAL = "opacity-0 transition-opacity duration-(--dur-fast) group-hover/msg:opacity-100 group-focus-within/msg:opacity-100 touch:opacity-100";

// One quiet icon action in that row: 28 px (44 on touch), faint until pointed at.
const ACTION = "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-field text-faint transition-colors duration-(--dur-fast) not-disabled:hover:bg-hover not-disabled:hover:text-ink disabled:cursor-not-allowed touch:size-11";

// A message's time, small and in tabular figures, with the full date and time on hover.
function MessageTime({ ts, label }: { ts: string | null | undefined; label: string }) {
  return (
    <time dateTime={ts ?? undefined} title={ts ? new Date(ts).toLocaleString() : undefined} className="shrink-0 select-none whitespace-nowrap px-1 text-2xs tabular-nums text-faint">
      {label}
    </time>
  );
}

// Below Tailwind's sm: the phone layout of the approval card (design: MobileChat.html).
const PHONE = "(max-width: 639px)";

function CopyButton({ text, className }: { text: string; className?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const label = copied ? t("chat.copied") : t("chat.copy");
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      title={label}
      className={cn(ACTION, copied && "text-success", className)}
    >
      {copied ? <Check size={14} strokeWidth={2.2} aria-hidden="true" /> : <Copy size={14} strokeWidth={1.75} aria-hidden="true" />}
    </button>
  );
}

export function UserMessage({
  item,
  threadId = null,
  onBranch,
}: {
  item: Item<"user">;
  threadId?: number | null;
  // Edit this message and resend it in a new branch; resolves false on failure.
  onBranch?: (turnId: number, text: string) => Promise<boolean>;
}) {
  const t = useT();
  const timeStr = formatMessageTime(item.ts, t);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const [busy, setBusy] = useState(false);
  const canBranch = onBranch !== undefined && canBranchFrom(item);
  if (editing && canBranch) {
    const submit = async () => {
      if (!draft.trim() || busy) return;
      setBusy(true);
      const ok = await onBranch(item.turnId as number, draft);
      setBusy(false);
      if (ok) setEditing(false);
    };
    return (
      <div className="flex flex-col items-end gap-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={Math.min(8, Math.max(2, draft.split("\n").length))}
          aria-label={t("branch.edit")}
          className="w-full max-w-[88%] rounded-card border border-line bg-surface px-4 py-2.5 text-chat text-ink sm:max-w-[80%]"
        />
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => { setEditing(false); setDraft(item.text); }} disabled={busy}>
            {t("branch.cancel")}
          </Button>
          <Button onClick={submit} disabled={busy || !draft.trim()}>
            {t("branch.send")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="group/msg flex flex-col items-end gap-1">
      <MessageAttachments threadId={threadId} items={item.attachments ?? []} />
      {/* The bubble is up to 78% of the column plus its padding (design: Chat.html). The actions sit
          to its left, out of the flow, so they never narrow it; on touch screens they go on a line of
          their own under the bubble, right-aligned, so the bubble keeps its whole width. */}
      <div className="relative flex max-w-[calc(84%+2rem)] items-end gap-1 touch:flex-col touch:items-end sm:max-w-[calc(78%+2rem)]">
        <div className={cn("absolute bottom-1 right-full mr-1 flex shrink-0 items-center gap-0.5 touch:static touch:order-last touch:mb-0 touch:mr-0 touch:gap-2", REVEAL)}>
          {timeStr && <MessageTime ts={item.ts} label={timeStr} />}
          {item.text && <CopyButton text={item.text} />}
          {canBranch && (
            <button
              type="button"
              onClick={() => { setDraft(item.text); setEditing(true); }}
              aria-label={t("branch.edit")}
              title={t("branch.edit")}
              className={ACTION}
            >
              <GitBranch size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
        {/* A hairline edge so the bubble holds its shape on the white page, not only its fill. */}
        <p className="min-w-0 max-w-measure whitespace-pre-wrap break-words rounded-panel border border-bubble-line bg-bubble px-4 py-2.5 text-chat text-ink">
          {item.text}
        </p>
      </div>
      {item.person && <p className="select-none px-1 text-small text-muted">{item.person}</p>}
      {item.skills && item.skills.length > 0 && (
        <p className="max-w-[88%] break-words text-xs text-muted sm:max-w-[80%]">
          {t("chatPage.skillUsed")} <span className="font-mono">{item.skills.map((name) => `/${name}`).join(" ")}</span>
        </p>
      )}
    </div>
  );
}

export function AssistantMessage({
  text,
  incomplete = false,
  live = false,
  ts = null,
  reaction = null,
  onReact,
  disabled = false,
  threadId = null,
  workspacePath = null,
  usage = null,
  onRetry,
}: {
  text: string;
  incomplete?: boolean;
  // Still being typed: a caret sits at the end of the last line and no actions show yet.
  live?: boolean;
  ts?: string | null;
  reaction?: ReactionKind | null;
  onReact?: (reaction: ReactionKind) => void;
  disabled?: boolean;
  threadId?: number | null;
  workspacePath?: string | null;
  // What the engine reported this turn used ("1.2k in · 300 out · $0.01"), shown with the actions.
  usage?: string | null;
  // The last answer: send the person's message again as a new turn (RetryButton).
  onRetry?: RetryAction;
}) {
  const t = useT();
  const timeStr = formatMessageTime(ts, t);
  return (
    <div className="group/msg relative max-w-full text-chat">
      <Markdown text={text} threadId={live ? null : threadId} workspacePath={live ? null : workspacePath} live={live} />
      {!live && text && (
        // Laid over the gap below the answer, so the hidden row takes no room; in the flow on touch.
        <div className={cn("absolute left-0 right-0 top-full -mt-1.5 -ml-1 flex h-7 min-w-0 items-center gap-0.5 touch:gap-2 touch:static touch:mt-1 touch:ml-0 touch:h-auto touch:flex-wrap", REVEAL)}>
          <CopyButton text={text} />
          {onRetry && <RetryButton action={onRetry} />}
          {onReact && (
            <div className="flex items-center gap-0.5 touch:gap-2">
              <button
                type="button"
                onClick={() => onReact("thumbs_up")}
                disabled={disabled}
                aria-label={t("chat.reaction.replyThumbsUp")}
                aria-pressed={reaction === "thumbs_up"}
                title={t("chat.reaction.replyThumbsUp")}
                className={cn(ACTION, reaction === "thumbs_up" && "bg-success-bg text-success")}
              >
                <ThumbsUp size={14} strokeWidth={1.75} aria-hidden="true" className={reaction === "thumbs_up" ? "fill-current" : undefined} />
              </button>
              <button
                type="button"
                onClick={() => onReact("thumbs_down")}
                disabled={disabled}
                aria-label={t("chat.reaction.replyThumbsDown")}
                aria-pressed={reaction === "thumbs_down"}
                title={t("chat.reaction.replyThumbsDown")}
                className={cn(ACTION, reaction === "thumbs_down" && "bg-danger-bg text-danger")}
              >
                <ThumbsDown size={14} strokeWidth={1.75} aria-hidden="true" className={reaction === "thumbs_down" ? "fill-current" : undefined} />
              </button>
            </div>
          )}
          {timeStr && <MessageTime ts={ts} label={timeStr} />}
          {usage && (
            <span className="min-w-0 truncate text-2xs tabular-nums text-faint" title={t("chatPage.usageHint")}>
              {usage}
            </span>
          )}
        </div>
      )}
      {incomplete && <p className="mt-1 text-xs text-muted">{t("chatPage.incomplete")}</p>}
    </div>
  );
}

// The question itself, as an in-chat card (design: the approval card in the FINAL preview): the
// tool's mark on amber, who wants which tool and the "Waiting for you" pill, exactly what it will be
// called with, what the tool does and how risky it is, then the answers (ApprovalButtons). Allow
// once is the one primary action; "Allow for 1 hour" and "Always in this chat" show only when the
// server can save them for this call, and "Allow all N" only when more than one call waits.
// A full waiting-line border, the amber wash and a float shadow; never a side stripe.
export function ApprovalRequest({
  item,
  agentName,
  answering,
  error,
  onAnswer,
  position,
  shortcuts = false,
  onAllowAll,
  note = null,
}: {
  item: Item<"approval">;
  agentName?: string | null;
  // An answer is on its way: every button waits for it.
  answering: boolean;
  error: string | null;
  onAnswer: (decision: "allow" | "deny", scope?: ApprovalScope) => void;
  // "1 of 2" when more than one call waits.
  position?: { n: number; total: number };
  // Shows the A and D keys (the docked card listens for them).
  shortcuts?: boolean;
  // "Allow all N", for the docked card when more than one call waits.
  onAllowAll?: () => void;
  // A line about the last "Allow all" (what it left for its own answer).
  note?: string | null;
}) {
  const t = useT();
  const { session } = useSession();
  // A member may be limited to some answers; a device or the desktop app is not.
  const mayAnswer = can(session?.permissions, "approve");
  const screenInput = isScreenInput(item.tool);
  const answers = extraAnswers(item.scopes ?? ["once"], screenInput);
  const exact = scopeIsExact(item.tool, item.approvalKind);
  const tag = riskTag(item.risk);
  const about = aboutSentence(item.tool, item.toolSummary, item.approvalKind);
  const total = position?.total ?? 1;
  const entries = Object.entries(item.input);
  const heading = toolHeading(item.tool, item.summary);
  const toolName = isComputerTool(item.tool) ? toolLabel(item.tool) : toolDisplayName(item.tool, item.summary);
  // On a phone (design: MobileChat.html) the card is the question, the input and the answers, at
  // most 240 px tall so the conversation stays in view: no pill (the header says Waiting for you),
  // the input on one line until tapped, what the tool does on one line after its risk, Allow once
  // and Deny side by side and the further allows under them, and no A and D keys.
  const compact = useMediaQuery(PHONE, false);
  // On a phone the quoted value shows one line until tapped.
  const [quoteWhole, setQuoteWhole] = useState(false);
  // A one-line text value reads in quotes, as the tool row shows it; the quotes are not part of
  // what runs, so a screen reader is not given them.
  const [quoteOpen = "", quoteClose = ""] = t("chatPage.tool.quoted", { text: "\u0000" }).split("\u0000");
  const quoted = (text: string) => (
    <>
      {quoteOpen && <span aria-hidden="true">{quoteOpen}</span>}
      {text}
      {quoteClose && <span aria-hidden="true">{quoteClose}</span>}
    </>
  );
  const single = entries.length === 1 && typeof entries[0][1] === "string" ? (entries[0][1] as string) : null;
  const valueOnly = compact && single !== null && single.length <= 160 && !single.includes("\n");
  const aboutText = about ? ("key" in about ? t(about.key) : about.text) : null;
  return (
    <div
      role="group"
      aria-label={t("approvalCard.needed")}
      aria-describedby={shortcuts && !compact ? `${item.key}-keys` : undefined}
      className={cn("flex flex-col rounded-card border border-warning-line bg-raised text-body shadow-float", WAITING_WASH, compact ? "gap-2 p-3" : "gap-3 px-4 py-3.5")}
    >
      <div className="flex items-start gap-2.5">
        <ToolIcon heading={heading} tone="waiting" size={compact ? 24 : 28} className={compact ? undefined : "-my-0.5"} />
        <p className="min-w-0 flex-1 break-words font-medium leading-6 text-ink">
          {isComputerTool(item.tool) && <ComputerBadge />}
          {isComputerTool(item.tool) && " "}
          {t("approval.wantsToUse", { name: agentName || t("approval.yourAgent"), tool: "\u0000" }).split("\u0000").map((part, index, parts) => (
            <Fragment key={index}>
              {part}
              {index < parts.length - 1 && <span className="font-mono text-[0.9em]">{toolName}</span>}
            </Fragment>
          ))}
        </p>
        {position && position.total > 1 && (
          <span className="shrink-0 pt-0.5 text-small tabular-nums text-muted">{t("approval.counter", { n: position.n, total: position.total })}</span>
        )}
        {/* The same word as the header's pill and the status line. */}
        {!compact && <StatusPill status="waiting" className="shrink-0">{t("status.waiting")}</StatusPill>}
      </div>
      {entries.length > 0 && (
        // What it will be called with, in one colour (design: query: “…”), at the mono face's own
        // line height, so a one-line value makes a 30 px box.
        <div className="flex flex-col gap-1.5 rounded-field bg-inset px-2.5 py-2 font-mono text-small leading-[1.2] text-ink">
          {valueOnly && single !== null ? (
            <button
              type="button"
              aria-expanded={quoteWhole}
              onClick={() => setQuoteWhole((whole) => !whole)}
              className={cn("cursor-pointer break-words text-left", !quoteWhole && "line-clamp-1")}
            >
              {quoted(single)}
            </button>
          ) : entries.map(([key, value]) => {
            const text = formatValue(value);
            return text.length > 160 || text.includes("\n") ? (
              <div key={key}>
                <span>{key}:</span>
                <LongText value={text} />
              </div>
            ) : (
              <div key={key} className="break-words">
                <span className="text-muted">{key}:</span> {typeof value === "string" ? quoted(text) : text}
              </div>
            );
          })}
        </div>
      )}
      {(tag || aboutText) && (compact ? (
        // One quiet line on a phone: the risk as a word and its icon first, then what the tool does.
        <p className="flex min-w-0 items-center gap-2 text-small text-muted">
          {tag && <StatusText status={tag.tone} className="shrink-0">{t(tag.key)}</StatusText>}
          {aboutText && <span className="min-w-0 truncate" title={aboutText}>{aboutText}</span>}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-small text-muted">
          {tag && <StatusPill status={tag.tone}>{t(tag.key)}</StatusPill>}
          {aboutText && <span>{aboutText}</span>}
        </div>
      ))}
      {!mayAnswer ? (
        <p className="text-small text-muted">{t("approvalCard.noPermission")}</p>
      ) : (
        <ApprovalButtons
          answers={answers}
          onAnswer={onAnswer}
          compact={compact}
          disabled={answering}
          shortcuts={shortcuts && !compact}
          screenInput={screenInput}
          exact={exact}
          allowAll={onAllowAll && showAllowAll(total) ? { count: total, onClick: onAllowAll, hint: t("approvalCard.allowAllHint") } : null}
        />
      )}
      {note && <p role="status" className="text-small text-muted">{note}</p>}
      {shortcuts && !compact && <span id={`${item.key}-keys`} className="sr-only">{t("approval.keys")}</span>}
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
    </div>
  );
}

// What became of a further-reaching allow on this card: the saved rule (null after Undo), or why it
// could not be saved (the call was then allowed this once only). `scope` says which: "hour" or
// "thread" for an allow in this conversation, "always" (or left out) for an "always allow" command.
export type Remembered = { ruleId: number | null; error: string | null; scope?: ApprovalScope | "always" };

// An approval in the transcript. A waiting one is the full request (rooms show it here; a chat docks
// it above the composer instead). A decided one is a single row with its pill, behind which the input
// it was asked about can be opened, plus the saved-rule Undo when there is one.
export function ApprovalCard({
  item,
  answering,
  error,
  onAnswer,
  remembered,
  undoneRules = [],
  onUndo,
  agentName,
}: {
  item: Item<"approval">;
  answering: boolean;
  error: string | null;
  onAnswer: (decision: "allow" | "deny", scope?: ApprovalScope) => void;
  remembered?: Remembered;
  // Rules removed since the page opened: their cards stop offering Undo.
  undoneRules?: number[];
  // Stop always allowing: removes the saved rule (or the allow for this chat); the next such call asks.
  onUndo?: (ruleId: number) => void;
  agentName?: string | null;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (item.status === "pending") {
    return <ApprovalRequest item={item} agentName={agentName} answering={answering} error={error} onAnswer={onAnswer} />;
  }
  const byRule = item.resolvedBy === "saved_rule";
  // Allowed by the person's allow for this chat, or answered here with one.
  const byChatAllow = item.resolvedBy === "scoped_rule";
  const reachKey = reachNoteKey(remembered?.scope);
  const chatAllow = byChatAllow || reachKey !== null;
  const savedRuleId = remembered?.ruleId ?? (byRule || byChatAllow ? item.ruleId : null);
  const undone = savedRuleId != null && undoneRules.includes(savedRuleId);
  const pill = decidedPill(item.status, item.resolvedBy, item.reach ?? null);
  const ruleNote = reachKey ?? (byChatAllow ? "approvalCard.byChatAllow"
    : remembered?.ruleId != null ? "approval.alwaysAllowedHere" : "approval.savedRuleAllows");
  const undoLabel = remembered?.ruleId != null ? "common.undo" : byChatAllow ? "approvalCard.stopAllowing" : "approval.stopAlwaysAllowing";
  return (
    <div className="rounded-card border border-line text-small">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={open ? t("chat.approval.hide") : t("chat.approval.show")}
        className="group/row flex min-h-[46px] w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-muted"
      >
        {isComputerTool(item.tool) && <ComputerBadge />}
        <span className="shrink-0 font-mono text-ink">{toolDisplayName(item.tool, item.summary)}</span>
        <StatusPill status={pill.tone} className="h-5 px-2">{t(pill.key)}</StatusPill>
        <span className="min-w-0 flex-1 truncate">
          {item.summary}
          {item.resolvedPerson && <span className="text-faint"> · {t("chatPage.byPerson", { name: item.resolvedPerson })}</span>}
        </span>
        <ChevronRight size={14} strokeWidth={1.7} aria-hidden="true" className={cn("shrink-0 text-faint opacity-0 transition duration-(--dur-fast) group-hover/row:opacity-100 group-focus-within/row:opacity-100 touch:opacity-100", open && "rotate-90 opacity-100")} />
      </button>
      {open && (
        <dl className="space-y-1.5 border-t border-line px-3 py-2.5">
          {item.status === "expired" && <p className="text-muted">{t("approval.expired")}</p>}
          {item.status === "cancelled" && <p className="text-muted">{t("approval.cancelled")}</p>}
          {Object.entries(item.input).map(([key, value]) => (
            <div key={key}>
              <dt className="text-muted">{key}</dt>
              <dd>
                <LongText value={formatValue(value)} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {(remembered?.error || undone || (savedRuleId != null && !undone && onUndo) || error) && (
        <div className="space-y-1 border-t border-line px-3 py-2">
          {remembered?.error && <p className="text-muted">{t("approval.allowedOnce", { error: remembered.error })}</p>}
          {undone && <p className="text-muted">{t(chatAllow ? "approvalCard.allowUndone" : "approval.noLongerAlwaysAllowed")}</p>}
          {savedRuleId != null && !undone && onUndo && (
            <p className="flex flex-wrap items-center gap-2 text-muted">
              {t(ruleNote)}
              <button type="button" onClick={() => onUndo(savedRuleId)} className="cursor-pointer underline hover:text-ink">
                {t(undoLabel)}
              </button>
            </p>
          )}
          {error && <p className="text-danger">{error}</p>}
        </div>
      )}
    </div>
  );
}

// The usage line of a turn, as its answer or the turn's end shows it; null when there is none.
export function turnUsage(item: Item<"turn_end">): string | null {
  return item.status === "completed" || item.usage ? turnUsageText(item.usage) : null;
}

// How a turn ended, when there is something to say. A failed answer is an alert card (design: States,
// "Chat: agent error"): what failed as its title, the engine's own words and the next step under it.
// When the agent could not reach its own computer, the card opens this conversation's Computer
// panel, where that computer is started and fixed (`onOpenComputer`), and the Computers page too
// when the agent also has a cloud computer there (`computersHref`). A stopped or interrupted one is
// a quiet note. The usage line follows when no answer of the turn carries it.
export function TurnEnd({
  item,
  showUsage = true,
  agentName,
  onOpenComputer,
  computersHref,
  onRetry,
}: {
  item: Item<"turn_end">;
  showUsage?: boolean;
  agentName?: string | null;
  onOpenComputer?: () => void;
  computersHref?: string;
  // The last turn failed or was stopped: send the person's message again as a new turn.
  onRetry?: RetryAction;
}) {
  const t = useT();
  const usage = showUsage ? turnUsage(item) : null;
  const failed = item.status === "failed" ? failedTurnCopy(item.errorCode) : null;
  const ended = endedTurnKeys(item);
  const detail = item.error.trim();
  const computer = failed?.openComputerPanel && (onOpenComputer || computersHref);
  const actions = computer || onRetry ? (
    <>
      {/* Fixing the computer comes first when that is what failed; then asking again. */}
      {computer && onOpenComputer && <Button onClick={onOpenComputer}>{t("chatPage.openComputerPanel")}</Button>}
      {computer && computersHref && <LinkButton href={computersHref} variant={onOpenComputer ? "ghost" : "secondary"}>{t("chatPage.openComputers")}</LinkButton>}
      {onRetry && <RetryButton action={onRetry} labelled variant={computer ? "ghost" : "secondary"} />}
    </>
  ) : undefined;
  return (
    <>
      {failed && (
        <Banner
          tone="danger"
          title={t(failed.titleKey, { name: agentName || t("approval.yourAgent") })}
          action={actions}
        >
          {(detail || failed.nextKey) && (
            <>
              {detail && <p className="whitespace-pre-wrap break-words">{detail}</p>}
              {failed.nextKey && <p className={cn(detail && "mt-1")}>{t(failed.nextKey)}</p>}
            </>
          )}
        </Banner>
      )}
      {ended && (
        <div className="flex flex-col items-start gap-2.5 rounded-card border border-line bg-raised px-4 py-3 text-sm text-muted shadow-1">
          <p className="whitespace-pre-wrap break-words">{ended.map((key) => t(key)).join(" ")}</p>
          {onRetry && <RetryButton action={onRetry} labelled />}
        </div>
      )}
      {usage && (
        <p className="group/msg -mt-2 text-right text-small text-faint" title={t("chatPage.usageHint")}>
          <span className={REVEAL}>{usage}</span>
        </p>
      )}
    </>
  );
}

// ------------------------------------------------------------------------------------ retry
// "Retry" sends the person's last message again (its text, its attachments and its skills) as a new
// turn: the answer above stays, and the new one follows it. The label says so, so nobody expects the
// old answer to be replaced. `busy` while the message is on its way.
export type RetryAction = { run: () => void; busy: boolean };

function RetryButton({ action, labelled = false, variant = "secondary" }: { action: RetryAction; labelled?: boolean; variant?: "secondary" | "ghost" }) {
  const t = useT();
  if (labelled) {
    return (
      <Button
        variant={variant}
        size="sm"
        onClick={action.run}
        loading={action.busy}
        icon={<RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />}
        title={t("transcript.retry.hint")}
      >
        {t("transcript.retry.label")}
      </Button>
    );
  }
  return (
    <button
      type="button"
      onClick={action.run}
      disabled={action.busy}
      aria-busy={action.busy}
      aria-label={t("transcript.retry.short")}
      title={t("transcript.retry.hint")}
      className={ACTION}
    >
      <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" className={cn(action.busy && "motion-safe:animate-spin")} />
    </button>
  );
}

// ------------------------------------------------------------------------------ system noise
// What the app did by itself (design: "› 3 system events · cache keep-alive ok"): one dim row that
// opens to show each event. Nothing is hidden: a reset session, a summary of earlier messages, a
// switch to the fallback engine and what recall gave the agent each keep their full text inside.

type Translate = ReturnType<typeof useT>;

const NOISE_KIND_KEY: Record<string, string> = {
  keep_alive: "transcript.noise.keepAlive",
  session_reset: "transcript.noise.sessionReset",
  compacted: "transcript.noise.compacted",
  engine_switched: "transcript.noise.engineSwitchedShort",
  recalled: "transcript.noise.recalled",
};

function keepAliveLine(event: KeepAliveEvent, t: Translate): string {
  if (event.ended === null) return t("transcript.noise.keepAliveRunning");
  const reply = event.reply.replace(/\s+/g, " ").trim();
  if (event.ended !== "completed" || !reply) return t("transcript.noise.keepAliveUnfinished");
  return t("transcript.noise.keepAliveAnswered", { text: reply.length > 60 ? `${reply.slice(0, 59)}…` : reply });
}

function engineLine(item: Item<"engine_switched">, t: Translate): string {
  return item.model
    ? t("transcript.noise.engineSwitchedModel", { from: item.from, to: item.to, model: item.model })
    : t("transcript.noise.engineSwitched", { from: item.from, to: item.to });
}

function recalledLine(item: Item<"recalled">, t: Translate): string {
  const n = item.notes.length + item.conversations.length;
  return n === 1 ? t("transcript.noise.recalledOne") : t("transcript.noise.recalledCount", { n });
}

// One event's own line: what the collapsed row says when it holds a single event.
function noiseLine(event: NoiseEvent<TranscriptItem>, t: Translate): string {
  switch (event.kind) {
    case "keep_alive":
      return keepAliveLine(event, t);
    case "engine_switched":
      return engineLine(event.item as Item<"engine_switched">, t);
    case "recalled":
      return recalledLine(event.item as Item<"recalled">, t);
    default:
      return t(NOISE_KIND_KEY[event.kind]);
  }
}

function CompactedEvent({ item }: { item: Item<"compacted"> }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const body = item.folded > 1 ? t("transcript.noise.compactedBody", { n: item.folded })
    : item.folded === 1 ? t("transcript.noise.compactedBodyOne") : t("transcript.noise.compactedBodyNone");
  return (
    <div className="flex flex-col gap-1">
      <p className="font-medium text-ink">{t("transcript.noise.compacted")}</p>
      <p>
        {body}
        {item.writtenBy && ` ${t("transcript.noise.compactedBy", { model: item.writtenBy })}`}
      </p>
      {item.summary && (
        <>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="cursor-pointer self-start text-accent-text underline underline-offset-2 hover:text-ink touch:min-h-11">
            {open ? t("transcript.noise.hideSummary") : t("transcript.noise.showSummary")}
          </button>
          {open && <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-field bg-code p-2.5 font-mono text-xs text-ink">{item.summary}</pre>}
        </>
      )}
    </div>
  );
}

function RecalledEvent({ item }: { item: Item<"recalled"> }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-1">
      <p className="font-medium text-ink">{recalledLine(item, t)}</p>
      <p className="text-faint">{t("transcript.noise.recalledHint")}</p>
      {(item.notes.length > 0 || item.conversations.length > 0) && (
        <ul className="flex flex-col gap-1">
          {item.notes.map((note, i) => (
            <li key={`n${i}`} className="break-words">
              <span className="font-mono text-ink">memory/{note.name}</span>: {note.snippet}
            </li>
          ))}
          {item.conversations.map((passage, i) => (
            <li key={`c${i}`} className="break-words">
              <span className="font-medium text-ink">{passage.title || t("transcript.noise.untitled")}</span>
              {passage.at && <span className="tabular-nums text-faint"> · {passage.at.slice(0, 10)}</span>}
              {" · "}
              {t(passage.role === "user" ? "transcript.noise.youSaid" : "transcript.noise.agentSaid")}: {passage.snippet}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NoiseEventView({ event }: { event: NoiseEvent<TranscriptItem> }) {
  const t = useT();
  switch (event.kind) {
    case "keep_alive": {
      const time = formatMessageTime(event.ts, t);
      return (
        <p className="flex min-w-0 gap-2">
          {time && (
            <time dateTime={event.ts ?? undefined} title={event.ts ? new Date(event.ts).toLocaleString() : undefined} className="shrink-0 tabular-nums text-faint">
              {time}
            </time>
          )}
          <span className="min-w-0 break-words">{keepAliveLine(event, t)}</span>
        </p>
      );
    }
    case "session_reset": {
      const item = event.item as Item<"session_reset">;
      return (
        <div className="flex flex-col gap-1">
          <p className="font-medium text-ink">{t("transcript.noise.sessionReset")}</p>
          <p className="break-words">{item.message || t("transcript.noise.sessionResetBody")}</p>
        </div>
      );
    }
    case "compacted":
      return <CompactedEvent item={event.item as Item<"compacted">} />;
    case "engine_switched": {
      const item = event.item as Item<"engine_switched">;
      return (
        <div className="flex flex-col gap-1">
          <p className="font-medium text-ink">{engineLine(item, t)}</p>
          {item.message && <p className="whitespace-pre-wrap break-words">{item.message}</p>}
        </div>
      );
    }
    case "recalled":
      return <RecalledEvent item={event.item as Item<"recalled">} />;
  }
}

// A run of system events as one dim, expandable row. Its button names what it holds, so a screen
// reader hears "3 system events, Cache keep-alive" and whether it is open.
export function SystemNoise({ items }: { items: TranscriptItem[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const events = noiseEvents(items);
  if (events.length === 0) return null;
  const summary = noiseSummary(events);
  const title = summary.count === 1 ? noiseLine(events[0], t) : t("transcript.noise.events", { n: summary.count });
  const kinds = summary.count === 1 ? [] : summary.kinds.map((kind) => t(NOISE_KIND_KEY[kind.kind]));
  const keepAlive = events.some((event) => event.kind === "keep_alive");
  return (
    <div className="flex min-w-0 flex-col text-xs text-faint">
      <button
        type="button"
        aria-expanded={open}
        title={t("transcript.noise.open")}
        onClick={() => setOpen((on) => !on)}
        className="-mx-1.5 inline-flex min-h-7 min-w-0 max-w-[calc(100%+0.75rem)] cursor-pointer items-center gap-1.5 self-start rounded-field px-1.5 text-left transition-colors duration-(--dur-fast) hover:bg-hover hover:text-muted touch:min-h-11"
      >
        <ChevronRight size={12} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0 transition-transform duration-(--dur-fast)", open && "rotate-90")} />
        <span className="min-w-0 truncate">
          {title}
          {kinds.length > 0 && <span> · {kinds.join(" · ")}</span>}
        </span>
      </button>
      {open && (
        <div className="ml-[11px] mt-1 flex flex-col gap-2 border-l border-line py-1 pl-3.5 text-muted">
          {keepAlive && <p className="animate-list-in text-faint">{t("transcript.noise.keepAliveHint")}</p>}
          <ul className="flex flex-col gap-2">
            {events.map((event, index) => (
              <li key={event.key} className="animate-list-in" style={{ "--list-index": index + 1 } as React.CSSProperties}>
                <NoiseEventView event={event} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
