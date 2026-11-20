"use client";

import { createContext, useContext, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// The open Settings page's title (SettingsShell provides it). A card named the same as its page
// keeps that name for screen readers only, so a phone does not show "General" three times over
// (the section picker, the page title and the card).
export const SettingsPageTitle = createContext<string | null>(null);

// One look for every block on a Settings page (design: WorkspaceSettings.html): a card with a
// hairline border and no shadow, a header (title, a line of help, an optional action on the right)
// on its own hairline, and the rows below it. `meta` sits under the help in the header: when the
// setting applies and whether it saved, for a card that is one control and has no rows.
// The title and help keep at least 16rem (or the whole row): when the action leaves them less, the
// action wraps onto a line of its own instead of squeezing the title to a word per line.
export function SettingsCard({
  title,
  description,
  action,
  meta,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const pageTitle = useContext(SettingsPageTitle);
  const titleHidden = pageTitle !== null && title.trim() === pageTitle.trim();
  const header = Boolean(!titleHidden || description || action || meta);
  return (
    <section aria-label={title} className={cn("flex min-w-0 flex-col rounded-card border border-line bg-raised", className)}>
      {header ? (
        <div className={cn("flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5", children ? "border-b border-line" : null)}>
          <div className="min-w-[min(100%,16rem)] flex-1">
            {/* h3: the open page's own title (SettingsShell) is the h2 above every card. */}
            <h3 className={titleHidden ? "sr-only" : "text-h3 font-semibold text-ink"}>{title}</h3>
            {description ? <p className={cn("max-w-[65ch] text-small text-muted", !titleHidden && "mt-0.5")}>{description}</p> : null}
            {meta ? <div className={cn("flex flex-wrap items-center gap-3", (!titleHidden || description) && "mt-2")}>{meta}</div> : null}
          </div>
          {action}
        </div>
      ) : (
        <h3 className="sr-only">{title}</h3>
      )}
      {children ? <div className="flex min-w-0 flex-col gap-3.5 p-4 sm:p-5">{children}</div> : null}
    </section>
  );
}
