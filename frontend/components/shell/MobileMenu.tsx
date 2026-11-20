"use client";

import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { createContext, useContext, useRef, type PointerEvent, type ReactNode } from "react";
import { useT } from "@/lib/use-i18n";

// True inside the sheet. The sheet is frosted glass (a backdrop filter), so a panel that opens in
// place inside it (the workspace switcher's list) stays solid: a second backdrop filter there would
// blur only the sheet itself. Portaled menus and tooltips render at the page level, unaffected.
const InSheet = createContext(false);
export const useInSheet = () => useContext(InSheet);

/**
 * The phone menu (design: MobileMenu.html): a sheet that rises from the bottom over the page,
 * holding the sidebar's phone layout (<Sidebar sheet />): what waits for you, the pinned agents,
 * the "Go to" tiles, the conversations and who is signed in. A floating panel of frosted glass
 * (glass-strong: the dimmed page shows through faintly, blurred, under a light edge and the soft
 * float shadow), no border. Radix gives the focus trap and Escape; the Close button at the top
 * (first in the focus order, 44 px) is the way out for touch, screen-reader and switch users, who
 * have no Escape key and cannot reach the dimmed page. A tap on the dimmed page closes it too, and
 * focus goes back to whatever opened it. The grab handle works: dragging the top strip down moves
 * the sheet with the finger, and letting go past 80 px (or with a quick flick) closes it; short of
 * that it springs back in 160 ms (CSS only).
 * The sheet is solid (glass-solid over its glass): it leaves a 44 px band of the dimmed page in view
 * above it, and Today's soft glow must not show through it as a stray lavender haze.
 */
// How far down, or how fast (px per ms), a drag on the handle must go to close the sheet.
const DISMISS_PX = 80;
const FLICK_SPEED = 0.6;
export function MobileMenu({
  open,
  onOpenChange,
  label,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Read by screen readers as the sheet's name.
  label: string;
  children: ReactNode;
}) {
  const t = useT();
  const opener = useRef<HTMLElement | null>(null);
  const sheet = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ id: number; y: number; at: number; dy: number } | null>(null);
  const place = (dy: number, animate: boolean) => {
    const node = sheet.current;
    if (!node) return;
    node.style.transition = animate ? "transform 160ms var(--ease-ui)" : "none";
    node.style.transform = dy > 0 ? `translateY(${dy}px)` : "";
  };
  const onDragStart = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
    drag.current = { id: event.pointerId, y: event.clientY, at: event.timeStamp, dy: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onDragMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    current.dy = Math.max(0, event.clientY - current.y);
    place(current.dy, false);
  };
  const onDragEnd = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    const speed = current.dy / Math.max(1, event.timeStamp - current.at);
    if (event.type !== "pointercancel" && (current.dy > DISMISS_PX || (current.dy > 16 && speed > FLICK_SPEED))) {
      onOpenChange(false);
      return;
    }
    place(0, true);
  };
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        {/* The shared scrim: the page dims behind the sheet (colour only; the sheet frosts what it covers). */}
        <RadixDialog.Overlay className="fixed inset-0 z-40 animate-fade-in glass-scrim" />
        <RadixDialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={() => { opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
          onCloseAutoFocus={(event) => { event.preventDefault(); opener.current?.focus(); }}
          ref={sheet}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-env(safe-area-inset-top)-2.75rem)] animate-sheet-in flex-col rounded-t-[28px] glass-strong glass-solid text-ink outline-none"
        >
          <RadixDialog.Title className="sr-only">{label}</RadixDialog.Title>
          {/* The grab handle and the strip around it take a downward drag (touch-none, so the page
              does not scroll instead); the Close button beside it stays the control for everyone. */}
          <div
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            className="relative flex shrink-0 cursor-grab touch-none select-none justify-end px-2 pt-1.5 active:cursor-grabbing"
          >
            <span aria-hidden="true" className="absolute left-1/2 top-2.5 h-1 w-10 -translate-x-1/2 rounded-full bg-line-strong" />
            <RadixDialog.Close
              aria-label={t("common.close")}
              className="inline-flex size-11 cursor-pointer items-center justify-center rounded-field text-muted transition-colors duration-(--dur-fast) hover:bg-hover hover:text-ink"
            >
              <X size={20} strokeWidth={1.7} aria-hidden="true" />
            </RadixDialog.Close>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1">
            <InSheet.Provider value={true}>{children}</InSheet.Provider>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
