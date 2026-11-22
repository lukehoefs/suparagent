import type { LucideIcon } from "lucide-react";
import { useId, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/cn";
import { EmptyState } from "@/components/ui/EmptyState";
import type { StarterItem } from "@/components/ui/Starters";

// The card every list on Today sits in: the card radius, a hairline and step 1's shadow.
export const TODAY_CARD = "rounded-card border border-line bg-raised shadow-1";

// One section of the Today page (design: preview.png, "Needs you" and "Working now"): its title
// above, in the display face, and what it lists below. A list is one card whose rows are divided by
// hairlines (routine results, due tasks), and fills the height its grid row gives it, so the two
// cards of a row end level. `cards`: each item is its own card instead (the calls that wait, the
// agents at work). `headingRef`: the heading can take focus, for when the row that had it is gone.
export function TodaySection({
  id: anchor,
  title,
  badge,
  cards = false,
  children,
  footer,
  className,
  headingRef,
}: {
  // The section's own id, for the strip's links (#needs-you); scrolled to clear the phone's app bar.
  id?: string;
  title: string;
  badge?: ReactNode;
  cards?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const id = useId();
  return (
    <section id={anchor} aria-labelledby={id} className={cn("flex min-w-0 scroll-mt-20 flex-col gap-3", className)}>
      {/* As tall as a small button, so a header with one ("Allow all") is as tall as one without. */}
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 id={id} ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="text-h3 text-ink">{title}</h2>
        {badge}
      </div>
      {cards ? (
        <div className="flex min-w-0 flex-col gap-3">
          {children}
          {footer}
        </div>
      ) : (
        <div className={cn(TODAY_CARD, "flex min-w-0 flex-1 flex-col overflow-hidden")}>
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
          {footer ? <div className="border-t border-line px-4 py-3">{footer}</div> : null}
        </div>
      )}
    </section>
  );
}

// What a section says while it has nothing to list, or could not be read.
export function SectionNote({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "danger" }) {
  return (
    <p role={tone === "danger" ? "alert" : undefined} className={cn("px-4 py-3 text-label", tone === "danger" ? "text-danger" : "text-muted")}>
      {children}
    </p>
  );
}

// What a section shows while it has nothing to list: the same calm block in every card (one icon
// or drawing, centred, a title and a line of why, and up to three starters), so an empty morning
// reads as calm, not as four different kinds of blank.
export function SectionEmpty({
  icon: Icon,
  illustration,
  title,
  description,
  suggestions,
}: {
  icon?: LucideIcon;
  illustration?: ReactNode;
  title: string;
  description: string;
  suggestions?: readonly StarterItem[];
}) {
  return (
    <EmptyState
      headingLevel={3}
      icon={Icon ? <Icon size={24} strokeWidth={1.7} /> : undefined}
      illustration={illustration}
      title={title}
      description={description}
      suggestions={suggestions}
      className="my-auto py-8"
    />
  );
}
