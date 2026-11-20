"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/use-i18n";
import { applyTheme, parseChoice, THEME_CHOICES, writeChoice, type ThemeChoice } from "@/lib/theme";

const ICONS = { system: Monitor, light: Sun, dark: Moon } as const;
const LABELS = { system: "theme.system", light: "theme.light", dark: "theme.dark" } as const;

const DARK_QUERY = "(prefers-color-scheme: dark)";

// The page itself is the source of truth: the pre-paint script (lib/theme.ts) put the choice on
// <html data-theme-choice>. Reading it here means no storage read after hydration.
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const snapshot = (): ThemeChoice => parseChoice(document.documentElement.dataset.themeChoice);
const serverSnapshot = (): ThemeChoice => "system";

/** Remember and apply a theme choice, and tell every component that shows it. */
export function chooseTheme(next: ThemeChoice): void {
  writeChoice(() => window.localStorage, next);
  applyTheme(document, next, window.matchMedia(DARK_QUERY).matches);
  listeners.forEach((listener) => listener());
}

/** The current choice. While it is "system", the page follows the operating system live. */
export function useThemeChoice(): ThemeChoice {
  const choice = useSyncExternalStore(subscribe, snapshot, serverSnapshot);

  useEffect(() => {
    if (choice !== "system") return;
    const query = window.matchMedia(DARK_QUERY);
    const follow = () => applyTheme(document, "system", query.matches);
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, [choice]);

  return choice;
}

export const THEME_LABELS = LABELS;
export const THEME_ICONS = ICONS;

// System / Light / Dark. The choice is remembered in this browser only; when it is "system"
// the page follows the operating system live. A segmented tray: the inset well with a hairline, the
// chosen option a raised thumb (8 px corners inside the 10 px tray) with step 1's shadow and its icon
// in accent-text. In dark the card colour is too close to the well to show, so the thumb takes the
// hover fill and a field-edge outline (3:1 on the well, WCAG 1.4.11).
export function ThemeToggle({ className, iconOnly = false, onChange }: { className?: string; iconOnly?: boolean; onChange?: (choice: ThemeChoice) => void }) {
  const t = useT();
  const choice = useThemeChoice();

  const pick = (next: ThemeChoice) => {
    chooseTheme(next);
    onChange?.(next);
  };

  return (
    <div role="radiogroup" aria-label={t("theme.label")} className={cn("inline-flex rounded-field border border-line bg-inset p-0.5", className)}>
      {THEME_CHOICES.map((value) => {
        const Icon = ICONS[value];
        const selected = value === choice;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={iconOnly ? t(LABELS[value]) : undefined}
            title={iconOnly ? t(LABELS[value]) : undefined}
            onClick={() => pick(value)}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg text-label transition-[color,background-color,box-shadow] duration-(--dur-fast) ease-(--ease-ui) touch:h-11",
              iconOnly ? "px-2.5 touch:min-w-11" : "px-3",
              selected
                ? "bg-raised text-ink shadow-1 [&_svg]:text-accent-text dark:bg-hover dark:shadow-none dark:inset-ring dark:inset-ring-line-field"
                : "text-muted hover:text-ink",
            )}
          >
            <Icon size={14} aria-hidden="true" />
            {iconOnly ? null : t(LABELS[value])}
          </button>
        );
      })}
    </div>
  );
}
