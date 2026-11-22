"use client";

// Small pieces the Routines tab's sections share: the section heading, the error text, the
// failed-to-load banner with its retry, the list's loading rows, and the cache key of a read.
import { useCallback, type ReactNode } from "react";
import { resolveLocale } from "@/lib/i18n";
import { shellOwner } from "@/lib/shell-keys";
import { cacheKey } from "@/lib/swr";
import { useLanguageChoice, useT } from "@/lib/use-i18n";
import { useSession } from "@/components/AuthGate";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Card } from "@/components/ui/Surface";

export function SectionHeader({ id, title, subtitle, action }: { id: string; title: string; subtitle: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-64">
        <h2 id={id} className="text-h3 font-semibold text-ink">{title}</h2>
        <p className="mt-0.5 text-small text-muted">{subtitle}</p>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

/** The server's own message when it gave one, otherwise a plain "that did not work". */
export function useErrorText() {
  const t = useT();
  return useCallback((err: unknown) => (err instanceof Error && err.message ? err.message : t("agentAutomation.failed")), [t]);
}

export function useLocale(): string {
  return resolveLocale(useLanguageChoice());
}

/** The client cache key (lib/swr.ts) for an API path read by this tab, for the signed-in person. */
export function useCacheKey(path: string): string {
  const { session } = useSession();
  return cacheKey(shellOwner(session), path);
}

// The section's list while it is first read, shaped like its rows: a title line, a detail line and,
// for routines, the row of buttons; for rooms, the switch at the end.
export function RowsSkeleton({ rows = 2, kind }: { rows?: number; kind: "routine" | "rule" | "room" }) {
  const t = useT();
  return (
    <Card className="p-0" role="status" aria-busy="true">
      <span className="sr-only">{t("common.loading")}</span>
      <ul aria-hidden="true" className="divide-y divide-line">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className={kind === "routine" ? "flex flex-col gap-2.5 px-4 py-3" : "flex items-center gap-3 px-4 py-3"}>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-40" />
                {kind === "routine" && <Skeleton className="h-4 w-16" />}
              </div>
              <Skeleton className="h-3.5 w-64 max-w-full" />
            </div>
            {kind === "routine" && (
              <div className="flex gap-2 pt-0.5">
                <Skeleton className="h-control-md w-20 rounded-field" />
                <Skeleton className="h-control-md w-16 rounded-field" />
              </div>
            )}
            {kind === "rule" && <Skeleton className="h-control-md w-20 shrink-0 rounded-field" />}
            {kind === "room" && <Skeleton className="h-5 w-9 shrink-0 rounded-pill" />}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useT();
  return (
    <Banner tone="danger" action={<Button size="sm" onClick={onRetry}>{t("agentAutomation.retry")}</Button>}>
      {message}
    </Banner>
  );
}
