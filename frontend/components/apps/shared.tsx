"use client";

// Small pieces the Apps page sections share (design: Apps.html).
import { ChevronDown } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { CatalogApp } from "@/lib/apps-catalog";
import type { Problem } from "@/lib/apps-page";
import { pluralForm } from "@/lib/blueprint-browse";
import { resolveLocale } from "@/lib/i18n";
import { useLanguageChoice, useT } from "@/lib/use-i18n";
import { useAppShell } from "@/components/shell/AppShell";
import { Banner } from "@/components/ui/Banner";
import { BrandIcon } from "@/components/ui/BrandIcon";
import { Button } from "@/components/ui/Button";

// Card grids collapse to one column on a phone (390 px) without sideways scroll.
export const APP_GRID = "grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-3";
// Server cards keep their own height (items-start): one with a hint or its Details open never
// stretches the others in its row into empty space.
export const SERVER_GRID = "grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] items-start gap-4";
// Wide enough that a name, its one-line subtitle and Connect or a pill sit side by side.
export const MARKET_GRID = "grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-3";

export type AgentOption = { id: number; name: string };

// The agents tools can be granted to: every agent that is not archived, from the shell's list.
export function useAgentOptions(): AgentOption[] | null {
  const { agents } = useAppShell();
  return useMemo(() => agents === null ? null : agents.filter((agent) => agent.archived_at === null).map(({ id, name }) => ({ id, name })), [agents]);
}

// "{n} tools" in the reader's language (one, few, many, other).
export function useCount() {
  const t = useT();
  const locale = resolveLocale(useLanguageChoice());
  return (base: string, n: number) => t(`${base}.${pluralForm(locale, n)}`, { n });
}

export function ProblemBanner({ problem, onDismiss, action }: { problem: Problem; onDismiss?: () => void; action?: ReactNode }) {
  const t = useT();
  return <Banner tone="danger" title={t(problem.key)} onDismiss={onDismiss} action={action}>{problem.detail}</Banner>;
}

// With a line of intro, the action sits on the intro's last line; without one, it is centred on the
// title, so a 44 px button does not lift above the heading's baseline.
// The page's two sections (Connected, Marketplace) are h2 at the h2 step; the groups inside
// Connected (Apps, Custom MCP servers) are h3 at the title step.
export function SectionHeading({ id, title, intro, action, level = 2 }: { id?: string; title: string; intro?: string; action?: ReactNode; level?: 2 | 3 }) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className={cn("flex flex-wrap justify-between gap-3", intro ? "items-end" : "items-center")}>
      <div className="min-w-0">
        <Heading id={id} tabIndex={id ? -1 : undefined} className={cn("scroll-mt-4 text-ink outline-none", level === 2 ? "text-h2" : "text-title")}>{title}</Heading>
        {intro ? <p className="mt-1 max-w-[70ch] text-body text-muted">{intro}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

// An app's logo (ui/BrandIcon): its vendored brand mark, else Composio's logo (from a Composio host
// only), else its initial on the identity gradient its name hashes to.
export function AppIcon({ app, size = 32 }: { app: Pick<CatalogApp, "icon" | "name"> & { app?: string | null }; size?: number }) {
  return <BrandIcon app={app.app ?? null} name={app.name} logo={app.icon} size={size} />;
}

// "Details": the quiet disclosure for what a card keeps out of sight (a server's whole address, how
// it signs in, the name it reports, a listing's manifest). `label` names the thing it belongs to for
// a screen reader ("Details for Web search"); the visible word stays the start of that name.
export function DetailsToggle({ open, onToggle, controls, label, className }: {
  open: boolean;
  onToggle: () => void;
  controls: string;
  label?: string;
  className?: string;
}) {
  const t = useT();
  return (
    <Button variant="ghost" aria-expanded={open} aria-controls={controls} aria-label={label} onClick={onToggle} className={cn("gap-1 px-2.5", className)}>
      {t("apps.details.show")}
      <ChevronDown size={15} aria-hidden="true" className={cn("transition-transform duration-(--dur-fast) ease-(--ease-ui)", open && "rotate-180")} />
    </Button>
  );
}

// The rows a Details disclosure shows: a label and its value, on the inset well. Long values (an
// address, a digest) break anywhere rather than widen the card.
export function DetailRows({ id, rows, children, className }: {
  id?: string;
  rows: readonly (readonly [string, ReactNode])[];
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div id={id} className={cn("flex animate-fade-in flex-col gap-3 rounded-field bg-inset p-3", className)}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-small">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="whitespace-nowrap text-muted">{label}</dt>
            <dd className="min-w-0 text-ink [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </div>
  );
}

// A sentence with one value in it, in any word order: the template is split where the value goes.
// A template without the marker is shown as it is.
export function WithValue({ text, marker, children }: { text: string; marker: string; children: ReactNode }) {
  const at = text.indexOf(marker);
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}{children}{text.slice(at + marker.length)}</>;
}

// The same with the value in bold.
export function WithStrong({ text, marker, value }: { text: string; marker: string; value: string }) {
  return <WithValue text={text} marker={marker}><strong className="font-semibold text-ink">{value}</strong></WithValue>;
}
