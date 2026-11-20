"use client";

import { cn } from "@/lib/cn";

// An on/off switch, 34 x 20 (44 x 24 on touch, with an unseen 44 x 44 hit area). The flat accent
// marks "on" (never the gradient); off is the toggle-off grey, which keeps 3:1 against the card. The
// white thumb's place is the state cue as much as the fill (in dark the on fill on a hovered row is
// under 3:1). Disabled is the grey hover fill with a faint thumb, never a fade. The label is always
// given (visible or as the accessible name).
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "group relative inline-flex h-5 w-[34px] shrink-0 cursor-pointer items-center rounded-full transition-colors duration-(--dur-fast) ease-(--ease-ui) disabled:cursor-not-allowed disabled:bg-hover touch:h-6 touch:w-11",
        "touch:after:absolute touch:after:inset-x-0 touch:after:-inset-y-2.5 touch:after:content-['']",
        checked ? "bg-accent" : "bg-toggle-off",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-block size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.25)] transition-transform duration-(--dur-fast) ease-(--ease-ui) group-disabled:bg-faint group-disabled:shadow-none touch:size-5",
          checked ? "translate-x-4 touch:translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}
