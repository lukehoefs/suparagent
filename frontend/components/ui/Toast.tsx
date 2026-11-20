"use client";

import { Check, Info, TriangleAlert, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/use-i18n";
import { Button } from "./Button";

export type ToastTone = "success" | "info" | "danger";
// A follow-up the person can take from the toast, such as Undo. Choosing it closes the toast.
export type ToastAction = { label: string; onClick: () => void };
export type ToastOptions = {
  action?: ToastAction;
  // How long it shows (clamped to 2-60 s). Defaults: 4 s, or 8 s for danger and for a toast with an action.
  durationMs?: number;
};
type Show = (message: string, tone?: ToastTone, options?: ToastOptions) => void;
type ToastItem = { id: number; tone: ToastTone; message: string; action?: ToastAction; leaving: boolean };
// The time left on one toast; `handle` is null while every toast waits (hover or focus).
type Timer = { remaining: number; started: number; handle: ReturnType<typeof setTimeout> | null };

const ToastContext = createContext<Show>(() => {});

/**
 * Short confirmations ("Saved"), optionally with one action:
 *   const toast = useToast();
 *   toast(t("tasks.archived"), "success", { action: { label: t("common.undo"), onClick: restore } });
 * Errors that need action belong in a Banner, not here. The toasts wait while the pointer is over
 * them or focus is in them (WCAG 2.2.1), and Escape closes the focused one.
 */
export const useToast = (): Show => useContext(ToastContext);

// The same icons as ui/Banner. Colour means status only, so a neutral note stays grey.
const ICONS = { success: Check, info: Info, danger: TriangleAlert } as const;
const COLOR = { success: "text-success", info: "text-muted", danger: "text-danger" } as const;
const MAX_SHOWN = 3;
const SHORT_MS = 4_000;
// Errors and toasts with an action stay longer so they can be read and used.
const LONG_MS = 8_000;
const MIN_MS = 2_000;
const MAX_MS = 60_000;
// After the pointer or focus leaves, a toast still shows at least this long.
const RESUME_MS = 1_000;
// The exit keyframe (globals.css, toast-out) removes the toast when it ends; this removes it should
// the browser not run the animation.
const EXIT_FALLBACK_MS = 400;

function durationOf(tone: ToastTone, options: ToastOptions): number {
  const wanted = options.durationMs ?? (tone === "danger" || options.action ? LONG_MS : SHORT_MS);
  return Math.min(MAX_MS, Math.max(MIN_MS, Number.isFinite(wanted) ? wanted : MAX_MS));
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const base = useId();
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const region = useRef<HTMLDivElement>(null);
  const timers = useRef(new Map<number, Timer>());
  const removals = useRef(new Set<number>());
  // Why the toasts wait: the toasts under the pointer, and whether focus is in one.
  const hovered = useRef(new Set<number>());
  const focused = useRef(false);
  const paused = useRef(false);

  const remove = useCallback((id: number) => setItems((all) => all.filter((item) => item.id !== id)), []);
  // Starts the exit; the effect below drops its timer and schedules the fallback removal.
  const dismiss = useCallback((id: number) => {
    setItems((all) => all.map((item) => (item.id === id && !item.leaving ? { ...item, leaving: true } : item)));
  }, []);
  const run = useCallback((id: number, timer: Timer) => {
    timer.started = Date.now();
    timer.handle = setTimeout(() => dismiss(id), timer.remaining);
  }, [dismiss]);
  // Every toast waits together: one leaving would move the others under the pointer.
  const sync = useCallback(() => {
    const hold = hovered.current.size > 0 || focused.current;
    if (hold === paused.current) return;
    paused.current = hold;
    const now = Date.now();
    for (const [id, timer] of timers.current) {
      if (hold) {
        if (timer.handle !== null) clearTimeout(timer.handle);
        timer.handle = null;
        timer.remaining = Math.max(RESUME_MS, timer.remaining - (now - timer.started));
      } else {
        run(id, timer);
      }
    }
  }, [run]);

  const show = useCallback<Show>((message, tone = "success", options = {}) => {
    const id = next.current++;
    const timer: Timer = { remaining: durationOf(tone, options), started: Date.now(), handle: null };
    timers.current.set(id, timer);
    if (!paused.current) run(id, timer);
    setItems((all) => {
      // At most MAX_SHOWN at once: the oldest beyond that leave as the new one arrives.
      const keep = new Set(all.filter((item) => !item.leaving).slice(-(MAX_SHOWN - 1)).map((item) => item.id));
      const rest = all.map((item) => (item.leaving || keep.has(item.id) ? item : { ...item, leaving: true }));
      return [...rest, { id, tone, message, action: options.action, leaving: false }];
    });
  }, [run]);

  // After each change: forget the timers and hover of toasts that are leaving or gone, make sure
  // each leaving one is removed, and re-check focus (a removed toast takes it with it silently).
  useEffect(() => {
    const live = new Set(items.filter((item) => !item.leaving).map((item) => item.id));
    for (const [id, timer] of timers.current) {
      if (live.has(id)) continue;
      if (timer.handle !== null) clearTimeout(timer.handle);
      timers.current.delete(id);
    }
    for (const id of hovered.current) if (!live.has(id)) hovered.current.delete(id);
    for (const id of removals.current) if (!items.some((item) => item.id === id)) removals.current.delete(id);
    for (const item of items) {
      if (!item.leaving || removals.current.has(item.id)) continue;
      removals.current.add(item.id);
      setTimeout(() => remove(item.id), EXIT_FALLBACK_MS);
    }
    focused.current = region.current?.contains(document.activeElement) ?? false;
    sync();
  }, [items, remove, sync]);

  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const timer of all.values()) if (timer.handle !== null) clearTimeout(timer.handle);
    };
  }, []);

  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        ref={region}
        aria-live="polite"
        onFocus={() => { focused.current = true; sync(); }}
        onBlur={(event) => { focused.current = region.current?.contains(event.relatedTarget as Node | null) ?? false; sync(); }}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {items.map((item) => {
          const Icon = ICONS[item.tone];
          const messageId = `${base}-${item.id}`;
          return (
            // A floating panel of plain glass: shadow, light edge, no border. The text stays ink and
            // the tone is only the icon; a toast that ever shows a status word needs glass-strong.
            // A leaving toast is inert, so focus and clicks cannot land on it while it fades.
            <div
              key={item.id}
              inert={item.leaving}
              onPointerEnter={() => { hovered.current.add(item.id); sync(); }}
              onPointerLeave={() => { hovered.current.delete(item.id); sync(); }}
              onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); dismiss(item.id); } }}
              onAnimationEnd={(event) => { if (item.leaving && event.animationName === "toast-out") remove(item.id); }}
              className={cn(
                "pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-card glass px-3 py-2.5 text-body text-ink",
                item.leaving ? "animate-toast-out" : "animate-pop-in",
              )}
            >
              <Icon size={16} strokeWidth={1.7} aria-hidden="true" className={cn("shrink-0", COLOR[item.tone])} />
              <span id={messageId} className="min-w-0 flex-1 break-words">{item.message}</span>
              {item.action ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-describedby={messageId}
                  onClick={() => { dismiss(item.id); item.action?.onClick(); }}
                  className="-my-1 font-semibold"
                >
                  {item.action.label}
                </Button>
              ) : null}
              <button type="button" onClick={() => dismiss(item.id)} aria-label={t("common.close")} aria-describedby={messageId} className="-my-1 -mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-field text-muted transition-colors duration-(--dur-fast) hover:bg-hover hover:text-ink touch:size-11">
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
