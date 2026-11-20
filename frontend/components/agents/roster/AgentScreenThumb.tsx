"use client";

import { Monitor } from "lucide-react";
import { useRef } from "react";
import { compactTime, formatCompactTime } from "@/lib/sidebar";
import { LANGUAGE_TAGS } from "@/lib/i18n";
import { useLanguageChoice, useT } from "@/lib/use-i18n";
import { useScreenPicture } from "@/components/computers/useScreenPicture";
import { Skeleton } from "@/components/ui/Skeleton";

// Pictures for a card are read less often than the computers page reads them: a glance, not a view.
const EVERY_MS = 15_000;

/**
 * A small, live-ish picture of an agent's computer on its card (16:10): the last picture kept this
 * session at once (lib/screen-cache.ts), a skeleton until the first one arrives, then a fresh one
 * about every 15 s while the card is on screen and the tab shows (useScreenPicture watches the
 * frame with an IntersectionObserver). A picture that could not be refreshed says when it was taken.
 * Owner and admin only, and only while the computer is on: the screenshot routes are admin-only,
 * so the caller decides whether to draw it at all.
 */
export function AgentScreenThumb({ source, id, name }: { source: "remote" | "local"; id: number; name: string }) {
  const t = useT();
  const locale = LANGUAGE_TAGS[useLanguageChoice()];
  const frame = useRef<HTMLDivElement>(null);
  const screen = useScreenPicture({ source, id, active: true, target: frame, everyMs: EVERY_MS });
  const taken = screen.capturedAt !== null ? compactTime(new Date(screen.capturedAt).toISOString()) : null;
  return (
    <div ref={frame} className="relative aspect-[16/10] w-full overflow-hidden rounded-field border border-line bg-inset">
      {screen.url ? (
        // A local object URL of the picture (the bytes sit behind the session): nothing for next/image to optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={screen.url} alt={t("computers.card.preview", { name })} draggable={false} className="size-full select-none object-cover object-top" />
      ) : screen.loading ? (
        <>
          <Skeleton className="absolute inset-0 rounded-none" />
          <span className="sr-only">{t("agentCard.screenLoading", { name })}</span>
        </>
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-1.5 text-small text-muted">
          <Monitor size={20} strokeWidth={1.6} aria-hidden="true" className="text-faint" />
          {t("computers.picture.none")}
        </span>
      )}
      {screen.url && screen.stale && taken && (
        <span className="absolute bottom-1.5 left-1.5 inline-flex h-[22px] items-center rounded-full bg-raised/90 px-2 text-2xs font-medium text-muted shadow-1">
          {t("agentCard.lastSeen", { time: formatCompactTime(taken, locale, { now: t("agentRow.now"), yesterday: t("agentRow.yesterday") }) })}
        </span>
      )}
    </div>
  );
}
