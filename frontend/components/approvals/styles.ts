import { cn } from "@/lib/cn";
import { BUTTON_BASE, CONTROL, SIZES, VARIANTS } from "@/components/ui/control-styles";

// The approvals screens use the app's own controls (components/ui/control-styles): the field with
// its 3:1 line-field edge, 2 px focus edge and halo, and 44 px on touch; the secondary and primary
// buttons with their grey disabled look (never a fade).
// FIELD_BOX is the field without a width, for one that sets its own (w-36, w-auto): adding a width
// class to FIELD does not work, because w-full can win in the stylesheet.
export const FIELD = cn(CONTROL, "touch:min-h-11");
export const FIELD_BOX = FIELD.split(/\s+/).filter((c) => c !== "w-full").join(" ");
export const BUTTON = cn(BUTTON_BASE, VARIANTS.secondary, SIZES.sm);
export const PRIMARY = cn(BUTTON_BASE, VARIANTS.primary, SIZES.md);
// A first-step remove (a saved rule): danger text on no fill, the solid danger fill waits in its confirmation.
export const DENY = cn(BUTTON_BASE, VARIANTS.deny, SIZES.sm);
