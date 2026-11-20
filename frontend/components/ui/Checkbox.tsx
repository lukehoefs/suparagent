import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode; description?: ReactNode };

// Native inputs keep keyboard, form and screen-reader behaviour for free; the label is the whole hit area.
export const Checkbox = forwardRef<HTMLInputElement, Props>(function Checkbox({ label, description, className, ...rest }, ref) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 text-sm text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:text-faint touch:min-h-11", className)}>
      <input ref={ref} type="checkbox" className="mt-0.5 size-4 shrink-0 cursor-pointer accent-(--accent)" {...rest} />
      <span className="min-w-0">
        {label}
        {description ? <span className="block text-xs text-muted">{description}</span> : null}
      </span>
    </label>
  );
});

// A checkbox drawn as an on/off switch (role="switch"), the same 34 x 20 look as ui/Switch: the
// toggle-off grey (3:1 on the card) or the flat accent, under a white thumb.
export const Switch = forwardRef<HTMLInputElement, Props>(function Switch({ label, description, className, ...rest }, ref) {
  return (
    <label className={cn("flex cursor-pointer items-start justify-between gap-4 text-sm text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:text-faint touch:min-h-11", className)}>
      <span className="min-w-0">
        {label}
        {description ? <span className="block text-xs text-muted">{description}</span> : null}
      </span>
      <input ref={ref} type="checkbox" role="switch" className="peer sr-only" {...rest} />
      <span
        aria-hidden="true"
        className="relative mt-0.5 h-5 w-[34px] shrink-0 rounded-full bg-toggle-off transition-colors duration-(--dur-fast) peer-checked:bg-accent peer-disabled:bg-hover peer-disabled:after:bg-faint peer-disabled:after:shadow-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-[0_1px_2px_rgb(0_0_0/0.25)] after:transition-transform after:duration-(--dur-fast) peer-checked:after:translate-x-3.5"
      />
    </label>
  );
});
