import type { ReactNode } from "react";
import { Check, CircleAlert, CircleX, Clock, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";

// The status language: colour means status and nothing else, and every status carries a word
// and its own icon, never colour alone (warning and danger, success and danger collapse for
// deuteranopes). done = finished, allowed, connected; waiting = needs you; denied = denied,
// failed, destructive; running = an agent is working; idle = neutral.
export type Status = "done" | "waiting" | "denied" | "running" | "idle";

const PILL: Record<Status, string> = {
  done: "bg-success-bg text-success-on",
  waiting: "bg-warning-bg text-warning-on",
  denied: "bg-danger-bg text-danger-on",
  running: "bg-running-bg text-running-on",
  idle: "bg-hover text-gray-on",
};

const DOT: Record<Status, string> = {
  done: "bg-success",
  waiting: "bg-warning",
  denied: "bg-danger",
  running: "bg-running",
  idle: "bg-faint",
};

const TEXT: Record<Status, string> = {
  done: "text-success",
  waiting: "text-warning",
  denied: "text-danger",
  running: "text-running",
  idle: "text-muted",
};

// Each status's own mark (design FINAL.md section 8): a spinner while running (a still arc under
// reduced motion), a clock while it waits on you, an x-circle on a pill or an alert in a status
// line for denied and failed, a check when done, and a plain dot when idle. Decorative: the word
// beside it is what a screen reader hears.
function StatusIcon({ status, size, line = false }: { status: Status; size: number; line?: boolean }) {
  const props = { size, strokeWidth: 2.2, "aria-hidden": true as const, className: "shrink-0" };
  switch (status) {
    case "running":
      return <LoaderCircle {...props} className="shrink-0 motion-safe:animate-spin" />;
    case "waiting":
      return <Clock {...props} />;
    case "denied":
      return line ? <CircleAlert {...props} /> : <CircleX {...props} />;
    case "done":
      return <Check {...props} strokeWidth={2.6} />;
    default:
      return <span aria-hidden="true" className="inline-block size-1.5 shrink-0 rounded-full bg-current" />;
  }
}

export function StatusDotMark({ status, pulse = false, className }: { status: Status; pulse?: boolean; className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block size-2 shrink-0 rounded-full", DOT[status], pulse && "animate-pulse", className)} />;
}

// A filled pill: icon and word on the status's pale fill (design: 22 px tall, 8 px sides, a 12 px
// icon in the text colour). `dot={false}` is only for a count whose accessible name already says
// what it counts (the section counts on Today): every status word keeps its icon.
export function StatusPill({
  status,
  children,
  className,
  dot = true,
}: {
  status: Status;
  children: ReactNode;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span className={cn("inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full px-2 text-small font-medium", PILL[status], className)}>
      {dot && <StatusIcon status={status} size={12} />}
      {children}
    </span>
  );
}

// Icon and word on the page itself, without a fill (status lines in lists and sidebar rows).
// `icon` replaces the status's own mark where a line needs another one.
export function StatusText({ status, children, className, icon }: { status: Status; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-small", TEXT[status], className)}>
      {icon ?? <StatusIcon status={status} size={12} line />}
      <span className="truncate">{children}</span>
    </span>
  );
}
