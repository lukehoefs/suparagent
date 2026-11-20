import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Tooltip } from "./Tooltip";

const SIZE = { sm: "size-8", md: "size-9" } as const;

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & {
  // The accessible name and the tooltip. Required: an icon alone says nothing to a screen reader.
  label: string;
  children: ReactNode;
  pressed?: boolean;
  // 32 px (sm) or 36 px (md, the default); 44 px on a touch screen either way.
  size?: keyof typeof SIZE;
};

// A quiet square key for one icon: muted at rest, the hover fill and ink on hover, and a slight sink
// when pressed (motion-safe; the global reduced-motion rule stops the transition).
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, children, className, pressed, size = "md", type = "button", ...rest },
  ref,
) {
  return (
    <Tooltip content={label}>
      <button
        ref={ref}
        type={type}
        aria-label={label}
        aria-pressed={pressed}
        className={cn(
          "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-field text-muted transition duration-(--dur-fast) ease-(--ease-ui) touch:size-11",
          "not-disabled:hover:bg-hover not-disabled:hover:text-ink not-disabled:active:motion-safe:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50",
          SIZE[size],
          pressed && "bg-hover text-ink",
          className,
        )}
        {...rest}
      >
        {children}
      </button>
    </Tooltip>
  );
});
