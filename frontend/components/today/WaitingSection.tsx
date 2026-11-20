"use client";

import { AlertTriangle, Check, ChevronRight, Gauge, KeyRound, Repeat } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { api, ApiError, type ApprovalScope } from "@/lib/api";
import { aboutSentence, allowAllNote, parseRisk, riskTag, scopeIsExact, showAllowAll, toolDisplayName } from "@/lib/approval-card";
import { isScreenInput } from "@/lib/approvals";
import { approvalShortcut } from "@/lib/chat-state";
import { cn } from "@/lib/cn";
import { isComputerTool, toolLabel } from "@/lib/computers";
import { can } from "@/lib/permissions";
import { relativeTime } from "@/lib/relative-time";
import { allowAllGroups, requestLine, type WaitingApproval, type WaitingItem, type WaitingRow } from "@/lib/today";
import { useT } from "@/lib/use-i18n";
import { useSession } from "@/components/AuthGate";
import { ApprovalAnswers, type AnswerKey, type ApprovalDecision } from "@/components/approvals/ApprovalAnswers";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { WAITING_WASH } from "@/components/ui/control-styles";
import { LinkButton } from "@/components/ui/LinkButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { useToast } from "@/components/ui/Toast";
import { SECTION_IDS } from "./TodayHero";
import { SectionEmpty, SectionNote, TODAY_CARD, TodaySection } from "./TodaySection";
import type { TodayFormat } from "./useTodayFormat";

// Each item is its own card (design: preview.png, "Needs you"): a call that waits on an answer here
// wears the amber edge and wash of the chat's approval card, with its answers right on it; a
// question, an engine to sign in or a routine to fix is a plain card with its one link.
const CARD = "relative flex min-w-0 scroll-mt-20 flex-col gap-3 p-3.5 sm:p-4";
const CALL = cn(CARD, "group/approval rounded-card border border-warning-line bg-raised shadow-1", WAITING_WASH);
const PLAIN_ITEM = cn(CARD, TODAY_CARD);
// The face and the lines beside it, the face on the first line.
const HEAD = "flex min-w-0 items-start gap-3";
const HEADLINE = "text-body text-ink";
// A row's one link: beside the text on a wide card, full width and 44 px under it on a phone.
const ROW_ACTION = "max-sm:h-touch max-sm:w-full";
// Marks where a translated sentence puts the agent's name or the tool.
const NAME = "\u0001";
const TOOL = "\u0000";
// Where focus goes after "Allow all" when its button stays: back to the button.
const ALLOW_ALL = "\u0002allow-all";

type RowRef = (key: string) => (node: HTMLLIElement | null) => void;

export function WaitingSection({
  items,
  loading,
  runningFailed,
  briefFailed,
  more,
  agentName,
  hidden,
  onHide,
  onAnswered,
  now,
  format,
}: {
  items: WaitingItem[];
  loading: boolean;
  // What is running could not be read (the calls then come from the brief, as links).
  runningFailed: boolean;
  // The brief could not be read: engines, questions, routines and repeated failures are unknown.
  briefFailed: boolean;
  // What else waits that the brief left out.
  more: number;
  agentName: (id: number | null) => string | null;
  // Answered here, and hidden until the next read drops them (the page keeps the set, so the strip's
  // count drops at once too).
  hidden: ReadonlySet<string>;
  onHide: (keys: readonly string[]) => void;
  // An approval was answered here (or turned out to be answered already): read again.
  onAnswered: () => void;
  now: Date;
  format: TodayFormat;
}) {
  const t = useT();
  const toast = useToast();
  const { session } = useSession();
  const mayAnswer = can(session?.permissions, "approve");
  const [allowingAll, setAllowingAll] = useState(false);
  // What the last "Allow all" left for its own answer, or why it failed.
  const [allNote, setAllNote] = useState<{ text: string; failed: boolean } | null>(null);
  const shown = items.filter((item) => !hidden.has(item.key));
  // An answered item leaves with the button that had focus: focus goes on to the next item (the
  // card itself, where A and D answer it), else to the section's heading.
  const rows = useRef(new Map<string, HTMLLIElement>());
  const heading = useRef<HTMLHeadingElement>(null);
  const allButton = useRef<HTMLButtonElement>(null);
  const latest = useRef(shown);
  const focusNext = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    latest.current = shown;
    const target = focusNext.current;
    if (target === undefined) return;
    focusNext.current = undefined;
    const node = target === ALLOW_ALL ? allButton.current : target !== null ? rows.current.get(target) : null;
    (node ?? heading.current)?.focus();
  });
  const rowRef: RowRef = (key) => (node) => {
    if (node) rows.current.set(key, node);
    else rows.current.delete(key);
  };
  const hide = (keys: readonly string[], keepAllowAll = false) => {
    const gone = new Set(keys);
    const list = latest.current;
    const index = list.findIndex((item) => gone.has(item.key));
    const rest = list.filter((item) => !gone.has(item.key));
    const next = index >= 0 ? (rest[index] ?? rest[index - 1] ?? null) : null;
    // Focus left with the call (its buttons were disabled while the answer was sent), unless the
    // person has gone on to something else meanwhile.
    const active = document.activeElement;
    const lost = !active || active === document.body || active === allButton.current || keys.some((key) => rows.current.get(key)?.contains(active));
    if (lost) focusNext.current = keepAllowAll ? ALLOW_ALL : (next?.key ?? null);
    onHide(keys);
  };
  const partial = runningFailed || briefFailed;
  // One primary action on the page: the allow of the first call that can be answered here.
  const firstCall = shown.find((item): item is WaitingApproval => item.type === "approval" && item.call !== null)?.key ?? null;
  // "Allow all N": every call listed that can be answered here, once each.
  const callCount = allowAllGroups(shown).reduce((sum, group) => sum + group.ids.length, 0);
  const offerAllowAll = mayAnswer && showAllowAll(callCount);

  const allowAll = async () => {
    if (allowingAll) return;
    const asked = allowAllGroups(latest.current);
    if (asked.length === 0) return;
    setAllowingAll(true);
    setAllNote(null);
    const results = await Promise.allSettled(asked.map((group) => api.allowAllThreadApprovals(group.threadId, group.ids)));
    let allowed = 0;
    let skipped = 0;
    const failures: string[] = [];
    // A conversation that skipped none has none of these left waiting; one that skipped some
    // keeps its calls until the next read says which.
    const done: string[] = [];
    for (const [index, result] of results.entries()) {
      if (result.status === "fulfilled") {
        allowed += result.value.allowed;
        skipped += result.value.skipped;
        if (result.value.skipped <= 0) done.push(...asked[index].keys);
      } else {
        failures.push(result.reason instanceof ApiError ? result.reason.message : t("approvalCard.allowAllError"));
      }
    }
    setAllowingAll(false);
    if (allowed > 0) toast(t("today.waiting.allowedAll", { count: allowed }), "success");
    const note = allowAllNote({ allowed, skipped });
    if (failures.length > 0) setAllNote({ text: failures[0], failed: true });
    else if (note) setAllNote({ text: t(note.key, note.params), failed: false });
    if (done.length > 0) {
      const left = allowAllGroups(latest.current.filter((item) => !done.includes(item.key))).reduce((sum, group) => sum + group.ids.length, 0);
      hide(done, showAllowAll(left));
    } else {
      // Nothing left the list: focus goes back to the button (it was disabled while it worked).
      const active = document.activeElement;
      if (!active || active === document.body || active === allButton.current) focusNext.current = ALLOW_ALL;
    }
    if (allowed > 0 || skipped > 0) onAnswered();
  };

  // Every call listed, allowed once each: beside the title, where the strip above already says how
  // many wait.
  const badge = offerAllowAll ? (
    <Button ref={allButton} variant="ghost" size="sm" loading={allowingAll} title={t("approvalCard.allowAllHint")} onClick={() => void allowAll()} className="-mr-2 text-muted hover:text-ink">
      {t("approvalCard.allowAll", { count: callCount })}
    </Button>
  ) : null;

  let body: ReactNode;
  if (loading) {
    // The shape of a call's card: the face and two lines, the quoted request, two answers.
    body = (
      <div role="status" aria-busy="true" className={cn(PLAIN_ITEM, "gap-3")}>
        <span className="sr-only">{t("today.loading")}</span>
        <div className={HEAD}>
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
        <Skeleton className="h-9 rounded-field" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28 rounded-field" />
          <Skeleton className="h-9 w-16 rounded-field" />
        </div>
      </div>
    );
  } else if (runningFailed && briefFailed) {
    body = <div className={TODAY_CARD}><SectionNote tone="danger">{t("today.waiting.loadFailed")}</SectionNote></div>;
  } else {
    // The all-clear only when both reads came in and nothing was left out: otherwise what did
    // load, and what could not be.
    const notes = partial || more > 0 ? (
      <div className={TODAY_CARD}>
        {partial && <SectionNote tone="danger">{t("today.waiting.partialFailed")}</SectionNote>}
        {more > 0 && <SectionNote>{t("today.waiting.more", { count: more })}</SectionNote>}
      </div>
    ) : null;
    const allowAllLine = allNote && shown.length > 0 ? (
      <p role={allNote.failed ? "alert" : "status"} className={cn("text-label", allNote.failed ? "text-danger" : "text-muted")}>{allNote.text}</p>
    ) : null;
    body = shown.length === 0 ? (
      notes ?? (
        <div className={TODAY_CARD}>
          <SectionEmpty icon={Check} title={t("today.waiting.emptyTitle")} description={t("today.waiting.emptyBody")} />
        </div>
      )
    ) : (
      <>
        {allowAllLine}
        <ul className="flex flex-col gap-3">
          {shown.map((item, index) => item.type === "approval" ? (
            <ApprovalItem
              key={item.key}
              item={item}
              index={index}
              rowRef={rowRef(item.key)}
              name={agentName(item.agentId)}
              primary={item.key === firstCall}
              mayAnswer={mayAnswer}
              now={now}
              format={format}
              onDone={(gone) => {
                setAllNote(null);
                if (gone) hide([item.key]);
                onAnswered();
              }}
            />
          ) : (
            <RowItem key={item.key} item={item} index={index} rowRef={rowRef(item.key)} name={agentName(item.agentId)} />
          ))}
        </ul>
        {notes}
      </>
    );
  }
  return (
    <TodaySection id={SECTION_IDS.waiting} title={t("today.needs.title")} badge={badge} headingRef={heading} cards>
      {body}
    </TodaySection>
  );
}

// A translated sentence with the agent's name in bold, and the tool (if any) in mono, wherever the
// language puts them.
function Sentence({ template, name, tool }: { template: string; name: string; tool?: string }) {
  return (
    <>
      {template.split(/(\u0000|\u0001)/).map((part, index) => (
        <Fragment key={index}>
          {/* The tool's name moves to the next line whole, and breaks only where it cannot fit one. */}
          {part === NAME ? <strong className="font-semibold">{name}</strong> : part === TOOL ? <span className="break-words font-mono text-[0.9375em]">{tool}</span> : part}
        </Fragment>
      ))}
    </>
  );
}

// "4 min ago", with the exact time on hover and for assistive tech's <time>.
function Ago({ iso, now, format }: { iso: string | null; now: Date; format: TodayFormat }) {
  const t = useT();
  if (!iso) return null;
  const rel = relativeTime(iso, now.getTime());
  if (!rel) return null;
  const text = "key" in rel ? t(rel.key, "n" in rel ? { n: rel.n } : undefined) : rel.date;
  return <time dateTime={iso} title={format.when(iso, now)} className="tabular-nums">{text}</time>;
}

function ApprovalItem({
  item,
  index,
  rowRef,
  name,
  primary,
  mayAnswer,
  now,
  format,
  onDone,
}: {
  item: WaitingApproval;
  index: number;
  rowRef: (node: HTMLLIElement | null) => void;
  name: string | null;
  primary: boolean;
  mayAnswer: boolean;
  now: Date;
  format: TodayFormat;
  onDone: (gone: boolean) => void;
}) {
  const t = useT();
  const toast = useToast();
  const [sending, setSending] = useState<AnswerKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const textId = useId();
  const detailsId = useId();
  const who = name || t("approval.yourAgent");
  const call = item.call;
  const style = { "--list-index": index } as CSSProperties;

  if (!call) {
    // Only the brief knows of it, not what it would run: it is answered in its conversation.
    return (
      <li ref={rowRef} tabIndex={-1} style={style} className={cn(CALL, "motion-safe:animate-list-in sm:flex-row sm:items-center")}>
        <div className={cn(HEAD, "flex-1")}>
          <Avatar agentId={item.agentId} name={name} size="md" status="waiting" edge="raised" />
          <div className="min-w-0 flex-1">
            <p className={HEADLINE}><Sentence template={t("today.waiting.asks", { name: NAME })} name={who} /></p>
            <p className="mt-0.5 line-clamp-2 break-words text-small text-muted">{item.summary}</p>
          </div>
        </div>
        <LinkButton href={item.href} className={ROW_ACTION}>{t("today.waiting.openChat")}</LinkButton>
      </li>
    );
  }

  const tool = isComputerTool(call.tool) ? toolLabel(call.tool) : toolDisplayName(call.tool, call.summary);
  const aboutRule = aboutSentence(call.tool, call.tool_summary, call.kind);
  const about = aboutRule ? ("key" in aboutRule ? t(aboutRule.key) : aboutRule.text) : null;
  const tag = riskTag(parseRisk(call.risk));
  // A call that changes, deletes or sends says so on its meta line; a read-only one in its details.
  const warning = tag && tag.tone !== "done" ? tag : null;
  const quietTag = tag && tag.tone === "done" ? tag : null;
  // What it asks for (the quoted search, the command, the address); without that, what the tool does.
  const request = requestLine(call.tool, call.input, call.summary, tool);
  const second = request ? (request.quoted ? t("chatPage.tool.quoted", { text: request.text }) : request.text) : about;
  const aboutInDetails = request ? about : null;
  // The engine's own summary of the call, in full, where the line above does not already say it.
  const summary = call.summary?.trim() && call.summary.trim() !== request?.text ? call.summary.trim() : null;
  const entries = Object.entries(call.input ?? {});
  const hasDetails = Boolean(quietTag || aboutInDetails || summary || entries.length > 0);
  const screenInput = isScreenInput(call.tool);

  const answer = async (decision: ApprovalDecision, scope: ApprovalScope = "once") => {
    if (sending) return;
    setSending(decision === "deny" ? "deny" : scope);
    setError(null);
    try {
      const result = await api.answerThreadApproval(item.threadId, call.id, decision, false, scope);
      if (decision === "deny") {
        // Green is for what was allowed; a denial is the person's own choice, said in grey.
        toast(t("today.waiting.denied", { tool }), "info");
      } else if (scope !== "once" && result?.scope_error) {
        // The server allowed it once only (this call's reach could not be saved): say so and why.
        toast(t("today.needs.onceOnly", { tool, reason: result.scope_error }), "info");
      } else if (scope !== "once") {
        const ruleId = result?.scope_rule_id ?? null;
        toast(t(scope === "hour" ? "today.needs.allowedHour" : "today.needs.allowedChat", { tool }), "success", ruleId === null ? undefined : {
          action: {
            label: t("approvalCard.stopAllowing"),
            onClick: () => {
              api.deleteApprovalRule(ruleId, item.threadId)
                .then(() => toast(t("approvalCard.allowUndone"), "info"))
                .catch(() => toast(t("today.needs.stopFailed"), "danger"));
            },
          },
        });
      } else {
        toast(t("today.waiting.allowed", { tool }), "success");
      }
      onDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === "approval_not_waiting") {
        setError(t("today.waiting.alreadyAnswered"));
        onDone(false);
      } else {
        setError(err instanceof ApiError && err.status === 403 ? err.message : t("approvalCard.answerError"));
      }
    } finally {
      setSending(null);
    }
  };

  // A and D answer the call whose card has focus (as the chat's docked card does), never while
  // typing, with a modifier or a held key.
  const onKeyDown = (event: KeyboardEvent<HTMLLIElement>) => {
    if (!mayAnswer || sending) return;
    const decision = approvalShortcut({
      key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, shiftKey: event.shiftKey,
      repeat: event.repeat, target: event.target as HTMLElement,
    });
    if (!decision) return;
    event.preventDefault();
    void answer(decision);
  };

  return (
    <li ref={rowRef} tabIndex={-1} style={style} onKeyDown={onKeyDown} className={cn(CALL, "motion-safe:animate-list-in")}>
      <div className={HEAD}>
        <Avatar agentId={item.agentId} name={name} size="md" status="waiting" edge="raised" />
        <div className="min-w-0 flex-1">
          <p id={textId} className={HEADLINE}>
            {/* The sentence opens the conversation it was asked in. */}
            <Link href={item.href} className="rounded-inner underline-offset-2 hover:underline">
              <Sentence template={t("approval.wantsToUse", { name: NAME, tool: TOOL })} name={who} tool={tool} />
              {item.title && <span className="sr-only"> ({t("today.waiting.in", { title: item.title })})</span>}
            </Link>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted">
            {warning && <StatusPill status={warning.tone} className="h-5 px-2">{t(warning.key)}</StatusPill>}
            <Ago iso={call.created_at} now={now} format={format} />
          </p>
        </div>
      </div>
      {second && (hasDetails ? (
        // What it asks for, in the inset well the chat's card uses; it also opens the rest of the
        // call (every argument, what the tool does). Its name says what it does before what it
        // quotes: "Show details “…”".
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((value) => !value)}
          className="group/details flex w-full min-w-0 cursor-pointer items-start gap-2 rounded-field bg-inset px-3 py-2 text-left text-small text-ink transition-colors duration-(--dur-fast) hover:bg-hover"
        >
          <span className="sr-only">{t(open ? "today.waiting.hideDetails" : "today.waiting.details")}</span>
          <span className="line-clamp-2 min-w-0 flex-1 break-words">{second}</span>
          <ChevronRight size={14} strokeWidth={1.7} aria-hidden="true" className={cn("mt-0.5 shrink-0 text-faint transition-transform duration-(--dur-fast)", open && "rotate-90")} />
        </button>
      ) : (
        <p className="line-clamp-2 break-words rounded-field bg-inset px-3 py-2 text-small text-ink">{second}</p>
      ))}
      {open && (
        <div id={detailsId} className="flex min-w-0 flex-col gap-2">
          {(quietTag || aboutInDetails) && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted">
              {quietTag && <StatusPill status={quietTag.tone} className="h-5 px-2">{t(quietTag.key)}</StatusPill>}
              {aboutInDetails && <span>{aboutInDetails}</span>}
            </p>
          )}
          {summary && <p className="break-words text-small text-muted">{summary}</p>}
          {entries.length > 0 && (
            <dl className="flex flex-col gap-1.5 rounded-field border border-line px-3 py-2 font-mono text-small">
              {entries.map(([key, value]) => (
                <div key={key} className="min-w-0">
                  <dt className="text-muted">{key}</dt>
                  <dd className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-ink">{typeof value === "string" ? value : JSON.stringify(value, null, 2)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
      {mayAnswer ? (
        <ApprovalAnswers
          answers={call.scopes}
          screenInput={screenInput}
          exact={scopeIsExact(call.tool, call.kind)}
          scope={sending}
          primary={primary}
          shortcuts="focus"
          describedBy={textId}
          onAnswer={(decision, scope) => void answer(decision, scope)}
        />
      ) : (
        <p className="text-small text-muted">{t("approvalCard.noPermission")}</p>
      )}
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
    </li>
  );
}

const ROW_ICONS = { signed_out: KeyRound, out_of_credit: Gauge, usage_limit: Gauge, routine: Repeat } as const;

function RowItem({ item, index, rowRef, name }: { item: WaitingRow; index: number; rowRef: (node: HTMLLIElement | null) => void; name: string | null }) {
  const t = useT();
  const { row } = item;
  const Icon = ROW_ICONS[row.kind as keyof typeof ROW_ICONS] ?? AlertTriangle;
  return (
    <li
      ref={rowRef}
      tabIndex={-1}
      style={{ "--list-index": index } as CSSProperties}
      className={cn(PLAIN_ITEM, "motion-safe:animate-list-in sm:flex-row sm:items-center sm:gap-4")}
    >
      <div className={cn(HEAD, "flex-1")}>
        {item.agentId !== null ? (
          <Avatar agentId={item.agentId} name={name} size="md" status="waiting" edge="raised" />
        ) : (
          <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-warning-bg text-warning-on">
            <Icon size={15} strokeWidth={1.8} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {item.type === "question" ? (
            <>
              <p className={HEADLINE}>
                <Sentence template={t("today.waiting.question", { name: NAME })} name={name || t("approval.yourAgent")} />
              </p>
              <p className="mt-0.5 line-clamp-2 break-words text-small text-muted">{row.title}</p>
            </>
          ) : (
            <>
              <p className={cn(HEADLINE, "break-words font-medium")}>{row.title}</p>
              {row.detail && <p className="mt-0.5 break-words text-small text-muted">{row.detail}</p>}
            </>
          )}
        </div>
      </div>
      {item.href && <LinkButton href={item.href} className={ROW_ACTION}>{t(item.actionKey)}</LinkButton>}
    </li>
  );
}
