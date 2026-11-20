"use client";

import { Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/use-i18n";

// One one-click suggestion. `label` is translated copy; `onPick` usually leaves a prefill
// (lib/prefill.ts) and opens the page that takes it.
export type StarterItem = { id: string; label: string; onPick: () => void };

// A short choice, not a menu: anything past the third is not shown.
export const MAX_STARTERS = 3;

/**
 * Up to three suggestion buttons for an empty page or section (design brief: illustration, one line
 * of copy, three starters). A centred row that wraps; on phones each takes the full width. 36 px
 * tall with a mouse and 44 px on touch screens. Pass them to EmptyState as `suggestions`, or place
 * them yourself:
 *   <Starters items={[{ id: "weekly-report", label: t("…"), onPick: () => start("weekly-report") }]} />
 * `label` names the group for screen readers ("Ideas to start with" by default).
 */
export function Starters({ items, label, className }: { items: readonly StarterItem[]; label?: string; className?: string }) {
  const t = useT();
  const shown = items.slice(0, MAX_STARTERS);
  if (shown.length === 0) return null;
  return (
    <div role="group" aria-label={label ?? t("starters.label")} className={cn("flex w-full flex-wrap justify-center gap-2", className)}>
      {shown.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onPick}
          className="inline-flex min-h-control cursor-pointer items-center gap-2 rounded-full border border-line bg-raised px-3.5 py-1.5 text-left text-label font-medium text-ink transition-colors duration-(--dur-fast) hover:bg-hover max-sm:w-full touch:min-h-touch"
        >
          <Sparkles size={14} strokeWidth={1.7} aria-hidden="true" className="shrink-0 text-accent-text" />
          <span className="min-w-0">{item.label}</span>
        </button>
      ))}
    </div>
  );
}
