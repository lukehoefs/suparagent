"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { loadSidebarSize, shownWidth, SIDEBAR_DEFAULT, SIDEBAR_RAIL } from "@/lib/sidebar-width";
import { useT } from "@/lib/use-i18n";
import { Mark } from "@/components/ui/Logo";
import { Skeleton } from "@/components/ui/Skeleton";
import { Wordmark } from "@/components/ui/Wordmark";

const noChanges = () => () => {};

// The sidebar's width as the person left it, so the frame does not jump when the real one comes.
// The static page has no browser storage: it (and hydration) uses the default width.
function useSidebarWidth(): number {
  return useSyncExternalStore(noChanges, () => shownWidth(loadSidebarSize()), () => SIDEBAR_DEFAULT);
}

// The sidebar's shape: the wordmark (the mark on the rail, on its 36 px row as Sidebar draws it),
// the search field, a few rows, the page links and the account.
function SidebarShape({ rail }: { rail: boolean }) {
  if (rail) {
    return (
      <div className="flex h-full flex-col items-center gap-3 px-2 pb-3 pt-4">
        <div className="-mb-1 flex h-9 items-center">
          <Mark size={28} decorative />
        </div>
        {[0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="size-9 rounded-full" />)}
        <div className="mt-auto flex flex-col items-center gap-2 border-t border-line pt-2">
          {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="size-8" />)}
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col gap-3 px-3 pb-3 pt-4">
      <div className="flex h-8 shrink-0 items-center pl-2.5">
        <Wordmark />
      </div>
      <Skeleton className="h-9 rounded-field" />
      <div className="flex flex-col gap-1">
        {["w-3/5", "w-2/3", "w-1/2", "w-3/5", "w-2/5", "w-1/2"].map((width, row) => (
          <div key={row} className="flex h-9 items-center gap-2.5 px-2.5">
            <Skeleton className="size-6 shrink-0 rounded-full" />
            <Skeleton className={cn("h-2.5", width)} />
          </div>
        ))}
      </div>
      <div className="mt-auto flex flex-col gap-2 border-t border-line pt-2">
        <div className="grid grid-cols-2 gap-0.5">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
            <div key={item} className="flex h-control-md items-center gap-2 px-2">
              <Skeleton className="size-4 shrink-0" />
              <Skeleton className="h-2.5 w-14" />
            </div>
          ))}
        </div>
        <div className="flex h-11 items-center gap-2.5 px-2">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <Skeleton className="h-2.5 w-24" />
        </div>
      </div>
    </div>
  );
}

// A page's shape (the pages' common padding): its title and summary, then a row of cards.
function PageShape() {
  return (
    <div className="flex flex-col gap-4 px-4 pb-10 pt-5 sm:gap-6 sm:px-8 sm:pt-7">
      <div className="flex flex-col gap-2.5 py-1">
        <Skeleton className="h-7 w-56 max-w-full" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((card) => (
          <div key={card} className="flex flex-col gap-3 rounded-card border border-line bg-raised p-5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}

// The chat's shape: its header row, then a conversation loading (as Conversation's own skeleton).
function ChatShape() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-3 px-4 sm:px-6">
        <Skeleton className="size-8 shrink-0 rounded-full" />
        <Skeleton className="h-4 w-40" />
      </div>
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-3.5 px-4 py-8 sm:px-6">
        <Skeleton className="ml-auto h-9 w-[55%]" />
        <Skeleton className="h-2.5 w-[90%]" />
        <Skeleton className="h-2.5 w-3/4" />
        <Skeleton className="h-2.5 w-[82%]" />
        <Skeleton className="h-2.5 w-2/5" />
      </div>
    </div>
  );
}

/**
 * What a page shows before it can render (the layouts' Suspense fallback, then AuthGate while the
 * first session check runs): the app's frame, a sidebar beside the page from 768 px (as
 * SIDEBAR_INLINE) and the phone bar below it, with the page or the chat loading in it, so the real
 * frame takes its place without a jump. Decorative apart from its status line.
 */
export function PageFallback({ kind = "page" }: { kind?: "page" | "chat" }) {
  const t = useT();
  const width = useSidebarWidth();
  return (
    <div role="status" aria-busy="true" className="relative flex h-dvh overflow-clip">
      <span className="sr-only">{t(kind === "chat" ? "pageFallback.chat" : "pageFallback.page")}</span>
      <div aria-hidden="true" style={{ width }} className="hidden shrink-0 border-r border-line glass-canvas md:block">
        <SidebarShape rail={width === SIDEBAR_RAIL} />
      </div>
      <div aria-hidden="true" className="flex min-w-0 flex-1 flex-col">
        {kind === "page" && (
          // The phone bar, as AppShell draws it below 768 px.
          <div className="flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center border-b border-line glass-canvas pl-4 pr-2 pt-[env(safe-area-inset-top)] md:hidden">
            <Wordmark className="text-[18px]" />
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-hidden bg-surface">
          {kind === "chat" ? <ChatShape /> : <PageShape />}
        </div>
      </div>
    </div>
  );
}
