import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { BUTTON_BASE, SIZES, VARIANTS, type ButtonSize, type ButtonVariant } from "./control-styles";
import { Spinner } from "./Spinner";

// The class lists live in ./control-styles (checked by lib/controls.test.mjs); they stay importable
// from here, where LinkButton and older call sites look for them.
export { BUTTON_BASE, SIZES, VARIANTS };
export type { ButtonSize, ButtonVariant };

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
};

// primary is the brand gradient (one per view), secondary the raised key, ghost a quiet text
// button, danger the solid fill for a destructive action and deny danger text on no fill.
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading = false, icon, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(BUTTON_BASE, VARIANTS[variant], SIZES[size], className)}
      {...rest}
    >
      {loading ? <Spinner size={14} label="" /> : icon}
      {children}
    </button>
  );
});
