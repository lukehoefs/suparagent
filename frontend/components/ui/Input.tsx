import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { CONTROL } from "./control-styles";

export { Select } from "./Select";
export type { SelectProps, SelectOption, SelectGroup } from "./Select";

// The class list for every text control lives in ./control-styles (checked by
// lib/controls.test.mjs): a line-field edge, the focus edge and halo, the danger edge and halo
// under aria-invalid, and 16 px text on touch screens so iOS does not zoom.
export { CONTROL };

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  // 36 px on desktop, 44 px on touch screens (design tokens control and touch).
  return <input ref={ref} className={cn(CONTROL, "h-control touch:h-touch", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cn(CONTROL, "resize-y", className)} {...rest} />;
});

// Label, control, hint and error wired together. `children` receives the ids to spread on the control.
// The label is 13 px medium ink above the field; the hint under it is faint, and an error replaces
// the hint in the danger colour with an alert icon, so it never rests on colour alone.
// `labelClassName` adjusts the label where a screen needs another style.
export function Field({
  label,
  hint,
  error,
  className,
  labelClassName,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  labelClassName?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const id = useId();
  const note = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className={cn("text-small font-medium text-ink", labelClassName)}>{label}</label>
      {children({ id, "aria-describedby": note, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="flex items-start gap-1.5 text-xs text-danger">
          <CircleAlert size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span className="min-w-0">{error}</span>
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-faint">{hint}</p>
      ) : null}
    </div>
  );
}
