"use client";

import {
  ArrowDown,
  Bot,
  CalendarDays,
  Check,
  ChevronDown,
  Database,
  FilePen,
  FileText,
  Globe,
  Layers,
  Mail,
  Monitor,
  Search,
  Square,
  SquareTerminal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { decidedPill } from "@/lib/chat-state";
import { cn } from "@/lib/cn";
import { isComputerTool } from "@/lib/computers";
import { formatToolDuration, isAddress, toolArgument, toolDurationMs, toolResultCount } from "@/lib/chat-page";
import { runningMs, toolHeading, toolsTotalMs, type ToolGlyph, type ToolHeading } from "@/lib/tool-card";
import type { TranscriptItem } from "@/lib/transcript";
import { toolRunSummary } from "@/lib/transcript-view";
import { useLanguageChoice, useT } from "@/lib/use-i18n";
import { BrandIcon } from "@/components/ui/BrandIcon";
import { StatusPill, StatusText } from "@/components/ui/StatusPill";

type Item<K extends TranscriptItem["kind"]> = Extract<TranscriptItem, { kind: K }>;

// A value is shown exactly as it will be used, so a person approves what runs:
// strings verbatim (a command, file contents), anything else as JSON.
export function formatValue(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

const PREVIEW_CHARS = 4000;

// Long tool output is cut for display so one big result cannot swamp the page.
export function LongText({ value }: { value: string }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const cut = !all && value.length > PREVIEW_CHARS;
  return (
    <>
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-field bg-code p-2.5 font-mono text-xs text-ink">
        {cut ? value.slice(0, PREVIEW_CHARS) : value}
      </pre>
      {cut && (
        <button type="button" onClick={() => setAll(true)} className="mt-1 cursor-pointer text-xs text-muted underline underline-offset-2 hover:text-ink touch:min-h-11">
          {t("transcript.tool.showAll", { n: value.length.toLocaleString() })}
        </button>
      )}
    </>
  );
}

// Marks a call that runs in the agent's computer rather than on this machine.
export function ComputerBadge() {
  const t = useT();
  return (
    <span
      className="shrink-0 rounded-xs bg-accent/15 px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-wide text-accent-text"
      title={t("chatPage.tool.computerHint")}
    >
      {t("chatPage.tool.computer")}
    </span>
  );
}

const GLYPH_ICON: Record<ToolGlyph, LucideIcon> = {
  search: Search,
  web: Globe,
  terminal: SquareTerminal,
  read: FileText,
  write: FilePen,
  computer: Monitor,
  mail: Mail,
  calendar: CalendarDays,
  data: Database,
  agent: Bot,
  tool: Wrench,
};

// The mark of a call (design: the small tile at the start of each tool card): the app's own logo
// when one is vendored, else a line icon for the kind of work. `tone="waiting"` puts the line icon
// on the amber of a call that waits on the person. Decorative: the name is always beside it.
export function ToolIcon({ heading, size = 24, tone = "neutral", className }: { heading: ToolHeading; size?: number; tone?: "neutral" | "waiting"; className?: string }) {
  if (heading.slug) return <BrandIcon slug={heading.slug} size={size} className={className} />;
  const Icon = GLYPH_ICON[heading.glyph];
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        size >= 28 ? "rounded-field" : "rounded-inner",
        tone === "waiting" ? "bg-warning-bg text-warning" : "bg-inset text-muted",
        className,
      )}
    >
      <Icon size={Math.round(size * 0.58)} strokeWidth={1.75} />
    </span>
  );
}

// When a running call was first seen, by its key, for one whose start time is not known.
const firstSeen = new Map<string, number>();
function firstSeenAt(key: string): number {
  let at = firstSeen.get(key);
  if (at === undefined) {
    at = Date.now();
    firstSeen.set(key, at);
    if (firstSeen.size > 200) firstSeen.delete(firstSeen.keys().next().value as string);
  }
  return at;
}

// The time now, every second while `on`: a running call's live elapsed time.
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on]);
  return now;
}

// The call's app and own name: the app in ink and the exact name in mono beside it (only the app on
// a phone, where the open card shows the name); an engine tool is its name alone.
function ToolName({ heading, className }: { heading: ToolHeading; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-baseline gap-1.5", className)}>
      {heading.app && <span className="min-w-0 shrink-0 truncate font-medium text-ink max-sm:shrink">{heading.app}</span>}
      <span className={cn("min-w-0 truncate font-mono text-xs", heading.app ? "text-muted max-sm:hidden" : "font-medium text-ink")}>{heading.tool}</span>
    </span>
  );
}

// What a call was asked to do, in quotes ("freight capacity November"), or a web address as it is.
function Argument({ item, className }: { item: Item<"tool">; className?: string }) {
  const t = useT();
  const argument = toolArgument(item.name, item.input, item.summary);
  if (!argument) return <span className="min-w-0 flex-1" />;
  return (
    <span className={cn("min-w-0 flex-1 truncate text-muted", className)} title={argument}>
      {isAddress(argument) ? argument : t("chatPage.tool.quoted", { text: argument })}
    </span>
  );
}

// The right end of a row: how long it took (live while it runs) and its state as an icon or a pill
// with its word. Colour is status: blue running, green done, red failed, grey stopped.
function ToolState({ item, approval }: { item: Item<"tool">; approval?: Item<"approval"> }) {
  const t = useT();
  const locale = useLanguageChoice();
  const running = item.state === "running";
  const now = useNow(running);
  const ms = running ? runningMs(item.startedAt, firstSeenAt(item.key), now) : toolDurationMs(item, approval);
  const took = ms === null ? null : formatToolDuration(ms, locale);
  const count = item.state === "done" ? toolResultCount(item.output) : null;
  return (
    <>
      {count !== null && (
        <span className="shrink-0 whitespace-nowrap text-muted max-sm:hidden">{count === 1 ? t("chatPage.tool.resultsOne") : t("chatPage.tool.results", { n: count })}</span>
      )}
      {took && (
        <span className="shrink-0 whitespace-nowrap tabular-nums text-faint" title={running ? undefined : t("chatPage.tool.took", { time: took })}>
          {took}
        </span>
      )}
      {item.state === "running" && <StatusPill status="running" className="h-5 px-1.5 text-2xs">{t("chatPage.tool.running")}</StatusPill>}
      {item.state === "done" && (
        <span role="img" aria-label={t("chatPage.tool.done")} title={t("chatPage.tool.done")} className="inline-flex shrink-0 text-success">
          <Check size={14} strokeWidth={2.4} aria-hidden="true" />
        </span>
      )}
      {item.state === "error" && <StatusText status="denied" className="shrink-0 font-medium">{t("chatPage.tool.failed")}</StatusText>}
      {item.state === "stopped" && (
        <StatusText status="idle" className="shrink-0" icon={<Square size={10} strokeWidth={2.2} aria-hidden="true" className="shrink-0" />}>
          {t("chatPage.tool.stopped")}
        </StatusText>
      )}
    </>
  );
}

// One call (design: a compact tool card row): its mark, app and name, what it was called with, the
// approval it needed ("Always in this chat"), its results and time, and its state. It opens (a
// <details>) to the full input and output.
function ToolRow({ item, approval }: { item: Item<"tool">; approval?: Item<"approval"> }) {
  const t = useT();
  const heading = toolHeading(item.name, item.summary);
  const pill = approval ? decidedPill(approval.status, approval.resolvedBy, approval.reach ?? null) : null;
  return (
    <details className="group/row">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2.5 px-3 py-1.5 text-small transition-colors duration-(--dur-fast) hover:bg-hover/60 touch:min-h-11 [&::-webkit-details-marker]:hidden">
        <ToolIcon heading={heading} />
        {isComputerTool(item.name) && <ComputerBadge />}
        <ToolName heading={heading} className="max-w-[45%] shrink" />
        {pill && (
          <StatusPill status={pill.tone} className="h-5 min-w-0 max-w-[40%] px-1.5 text-2xs max-sm:hidden">
            <span className="truncate" title={t(pill.key)}>{t(pill.key)}</span>
          </StatusPill>
        )}
        <Argument item={item} />
        <ToolState item={item} approval={approval} />
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-faint transition-transform duration-(--dur-fast) group-open/row:rotate-180" />
      </summary>
      <div className="flex flex-col gap-3 border-t border-line bg-surface px-3 py-3 text-small">
        <p className="break-words text-muted">
          <span className="font-mono text-xs text-ink">{heading.tool}</span>
          {heading.app && <span> · {heading.app}</span>}
          {pill && <span> · {t(pill.key)}</span>}
        </p>
        <div>
          <p className="mb-1 text-2xs font-medium uppercase tracking-[0.06em] text-faint">{t("chatPage.tool.input")}</p>
          <LongText value={formatValue(item.input)} />
        </div>
        {item.state === "stopped" && <p className="text-muted">{t("chatPage.tool.unfinished")}</p>}
        {(item.state === "done" || item.state === "error") && (
          <div>
            <p className={cn("mb-1 text-2xs font-medium uppercase tracking-[0.06em]", item.state === "error" ? "text-danger" : "text-faint")}>
              {item.state === "error" ? t("chatPage.tool.error") : t("chatPage.tool.output")}
              {item.truncated && <span className="normal-case tracking-normal"> ({t("chatPage.tool.cut")})</span>}
            </p>
            {item.output ? <LongText value={item.output} /> : <p className="text-muted">{t("chatPage.tool.noOutput")}</p>}
          </div>
        )}
        {approval?.resolvedPerson && <p className="text-faint">{t("chatPage.tool.answeredBy", { name: approval.resolvedPerson })}</p>}
      </div>
    </details>
  );
}

// A call that waits for the person's answer, where it stands in the conversation: amber, with the
// same words as the header ("Waiting for you") and a button to the question, which is docked above
// the message box (DockedApproval). It has no output yet, so it does not open.
function AwaitingRow({ item, onAnswer }: { item: Item<"tool">; onAnswer?: () => void }) {
  const t = useT();
  const heading = toolHeading(item.name, item.summary);
  return (
    <div className="flex min-h-11 items-center gap-2.5 bg-warning-bg/45 px-3 py-1.5 text-small">
      <ToolIcon heading={heading} tone="waiting" />
      {isComputerTool(item.name) && <ComputerBadge />}
      {/* On a phone the quote goes (the docked card below shows it) and the pill keeps its clock,
          with its word for screen readers, so the name has the room. */}
      <ToolName heading={heading} className="max-w-[45%] shrink max-sm:max-w-none max-sm:flex-1" />
      <Argument item={item} className="max-sm:hidden" />
      <StatusPill status="waiting" className="h-5 px-1.5 text-2xs max-sm:size-5 max-sm:justify-center max-sm:px-0">
        <span className="max-sm:sr-only">{t("status.waiting")}</span>
      </StatusPill>
      {onAnswer && (
        <button
          type="button"
          onClick={onAnswer}
          title={t("transcript.approval.answerHint")}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-field px-2 font-medium text-warning-on transition-colors duration-(--dur-fast) hover:bg-warning-bg touch:h-11"
        >
          {t("transcript.approval.answer")}
          <ArrowDown size={13} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

// Tool calls in a row as one card (design: the tool cards). A single call is its own compact card;
// several get a header that names how many, what state they are in and how long they took, with the
// marks of their apps. Open while any call runs, waits or failed, and for short runs; a long
// finished run starts folded so the answer stays in view.
export function ToolGroup({
  tools,
  approvals,
  waiting,
  onAnswer,
}: {
  tools: Item<"tool">[];
  approvals: Record<string, Item<"approval">>;
  // The calls (by key) whose approval is waiting: they read "Waiting for you" and point to it.
  waiting?: ReadonlySet<string>;
  // Brings the docked question into view and focus.
  onAnswer?: () => void;
}) {
  const t = useT();
  const locale = useLanguageChoice();
  const { total, failed } = toolRunSummary(tools);
  const waits = tools.filter((tool) => waiting?.has(tool.key)).length;
  const running = tools.filter((tool) => tool.state === "running").length - waits;
  const [open, setOpen] = useState(running > 0 || waits > 0 || failed > 0 || total <= 3);
  const shown = open || waits > 0;
  const row = (tool: Item<"tool">) =>
    waiting?.has(tool.key) ? <AwaitingRow key={tool.key} item={tool} onAnswer={onAnswer} /> : <ToolRow key={tool.key} item={tool} approval={approvals[tool.key]} />;
  if (total === 1) {
    return <div className="overflow-hidden rounded-card border border-line bg-raised shadow-1">{row(tools[0])}</div>;
  }
  const span = toolsTotalMs(tools, approvals);
  // The run's mark: its one app's (or kind of work's) when every call shares it, else a stack.
  const headings = tools.map((tool) => toolHeading(tool.name, tool.summary));
  const markOf = (heading: ToolHeading) => heading.slug ?? heading.app ?? heading.glyph;
  const shared = headings.every((heading) => markOf(heading) === markOf(headings[0])) ? headings[0] : null;
  return (
    <div className="overflow-hidden rounded-card border border-line bg-raised shadow-1">
      <button
        type="button"
        aria-expanded={shown}
        onClick={() => setOpen((on) => !on)}
        className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 px-3 text-left text-small transition-colors duration-(--dur-fast) hover:bg-hover/60 touch:min-h-11"
      >
        {shared ? (
          <ToolIcon heading={shared} />
        ) : (
          <span aria-hidden="true" className="inline-flex size-6 shrink-0 items-center justify-center rounded-inner bg-inset text-muted">
            <Layers size={14} strokeWidth={1.75} />
          </span>
        )}
        <span className="font-medium text-ink">{total === 1 ? t("tools.countOne") : t("tools.count", { n: total })}</span>
        {waits > 0 && <StatusText status="waiting">{t("status.waiting")}</StatusText>}
        {running > 0 && <StatusText status="running">{t("status.working")}</StatusText>}
        {failed > 0 && <StatusText status="denied">{t("chatPage.tool.failedCount", { n: failed })}</StatusText>}
        {span !== null && <span className="ml-auto shrink-0 tabular-nums text-faint" title={t("chatPage.tool.took", { time: formatToolDuration(span, locale) })}>{formatToolDuration(span, locale)}</span>}
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0 text-faint transition-transform duration-(--dur-fast)", span === null && "ml-auto", shown && "rotate-180")} />
      </button>
      {shown && <div className="divide-y divide-line border-t border-line">{tools.map(row)}</div>}
    </div>
  );
}

// An approval waiting for the person whose call is not in the conversation (the engine asked before
// it showed the call): a one-line stub where it was asked, pointing to the docked question.
export function ApprovalStub({ item, agentName, onAnswer }: { item: Item<"approval">; agentName?: string | null; onAnswer?: () => void }) {
  const t = useT();
  const heading = toolHeading(item.tool, item.summary);
  return (
    <div className="flex min-h-11 items-center gap-2.5 overflow-hidden rounded-card border border-warning-line bg-warning-bg/45 px-3 py-1.5 text-small shadow-1">
      <ToolIcon heading={heading} tone="waiting" />
      <span className="min-w-0 flex-1 truncate text-ink">
        {t("approval.wantsToUse", { name: agentName || t("approval.yourAgent"), tool: heading.tool })}
      </span>
      <StatusPill status="waiting" className="h-5 px-1.5 text-2xs max-sm:size-5 max-sm:justify-center max-sm:px-0">
        <span className="max-sm:sr-only">{t("status.waiting")}</span>
      </StatusPill>
      {onAnswer && (
        <button
          type="button"
          onClick={onAnswer}
          title={t("transcript.approval.answerHint")}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-field px-2 font-medium text-warning-on transition-colors duration-(--dur-fast) hover:bg-warning-bg touch:h-11"
        >
          {t("transcript.approval.answer")}
          <ArrowDown size={13} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
