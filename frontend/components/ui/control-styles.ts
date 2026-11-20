// The class lists behind ui/Button, ui/LinkButton and the text fields (ui/Input, ui/Select), kept
// apart from the components so lib/controls.test.mjs can check them (and that cn keeps every one).
// Import them from "./Button" and "./Input" as before.

// deny is the quiet "no" beside an approval's Allow: danger text on no fill. danger is the solid
// fill for a destructive action (Delete, Remove).
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "deny";
export type ButtonSize = "sm" | "md" | "lg";

// Shared by Button and LinkButton, so a link that looks like a button can never drift from it. The
// hover and the press (a slight sink) move colour, box-shadow, filter and transform over --dur-fast
// (120 ms); the global reduced-motion rule turns the transition off and motion-safe keeps the sink
// out. `not-disabled:` rather than `enabled:`, so a LinkButton (an <a>, never :enabled) gets them
// too. A disabled button is a grey fill with a faint label (5.4:1), not a faded copy of its colour;
// a busy one (aria-busy, from `loading`) keeps its look under the spinner.
export const BUTTON_BASE =
  "inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-field font-medium " +
  "transition duration-(--dur-fast) ease-(--ease-ui) not-disabled:active:motion-safe:translate-y-[0.5px] not-disabled:active:motion-safe:scale-[0.985] " +
  "disabled:cursor-not-allowed disabled:not-aria-busy:bg-hover disabled:not-aria-busy:bg-none disabled:not-aria-busy:text-faint " +
  "disabled:not-aria-busy:shadow-none disabled:not-aria-busy:filter-none aria-busy:cursor-wait";

// The danger fill's own light: a top highlight, a bottom shade and a short drop shadow.
const DANGER_SHEEN = "shadow-[inset_0_1px_0_rgb(255_255_255/0.18),inset_0_-1px_0_rgb(0_0_0/0.14),0_1px_2px_rgb(0_0_0/0.12)]";

export const VARIANTS: Record<ButtonVariant, string> = {
  // The brand gradient (the flat accent under it, for anything that drops background images) with
  // its sheen and glow, read from the accent on the element so an agent's colour recolours it.
  // Hover brightens 6% (white stays above 4.5:1 on both stops); the press darkens 6% and swaps the
  // glow for an inner shade.
  primary:
    "bg-accent bg-accent-gradient text-accent-fg shadow-accent not-disabled:hover:brightness-106 not-disabled:active:brightness-94 not-disabled:active:shadow-(--accent-press)",
  // A raised key (white in light, the card colour in dark) with a strong hairline and step 1's shadow.
  secondary: "bg-raised text-ink shadow-1 inset-ring inset-ring-line-strong not-disabled:hover:bg-hover not-disabled:active:bg-hover",
  ghost: "text-muted not-disabled:hover:bg-hover not-disabled:hover:text-ink",
  // 8% darker on hover, 12% with the inner shade when pressed (brightness .92 and .88 are exactly
  // those black layers), so the white label only gains contrast.
  danger: `bg-danger-fill text-accent-fg ${DANGER_SHEEN} not-disabled:hover:brightness-92 not-disabled:active:brightness-88 not-disabled:active:shadow-(--accent-press)`,
  deny: "text-danger not-disabled:hover:bg-danger-bg",
};

// 32 px (sm, 13 px text), 36 px (md, 14 px, the default) and 44 px (lg, 16 px, a rounder 12 px
// corner); every size is at least 44 px on a touch screen.
export const SIZES: Record<ButtonSize, string> = {
  sm: "h-control-md px-3 text-label touch:h-touch",
  md: "h-control px-3.5 text-sm touch:h-touch",
  lg: "h-touch rounded-[12px] px-[18px] text-lead",
};

// One look for every text control: a 1 px line-field edge (3:1 on every ground a field sits on,
// WCAG 1.4.11) on the raised fill with a faint inner shade, darker on hover. Focus draws a 2 px edge
// in the focus colour (the border plus a 1 px shadow, 3:1 or more on every ground, so the cue never
// rests on the faint halo alone) and a 3 px halo around it, in place of the page's outline; aria-invalid draws
// the danger edge and halo (the message under the field says what to fix). A disabled field is the
// inset well with a faint value. 16 px on touch screens stops iOS zooming on focus.
export const CONTROL =
  "w-full rounded-field border border-line-field bg-raised px-3 py-2 text-sm text-ink placeholder:text-faint inset-shadow-[0_1px_1px_rgb(0_0_0/0.03)] " +
  "transition-[border-color,box-shadow,background-color] duration-(--dur-fast) ease-(--ease-ui) hover:border-faint " +
  "focus-visible:border-focus focus-visible:shadow-[0_0_0_1px_var(--focus)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-(--focus-halo) " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-3 aria-[invalid=true]:ring-(--danger-halo) " +
  "disabled:cursor-not-allowed disabled:border-line-strong disabled:bg-inset disabled:text-faint touch:text-base";

// The chosen row in a list or nav (a selected result, the open conversation, the settings page you
// are on, a selected file): the iris accent-bg with its label in ink (ink and ink-muted hold 4.5:1
// on it, scripts/check-contrast.mjs), dE 3.8 from a hovered row, so it never reads as hover.
export const SELECTED = "bg-accent-bg text-ink";

// The active option in a listbox or the command palette (design type-and-scales section 7): the
// accent at 15% with its label in accent-text.
export const SELECTED_OPTION = "bg-(--select-tint) text-accent-text";

// The amber wash of a card that waits on you (an approval in chat, on Today, and the sign-in's
// picture of one): the warning-bg at 60% fading out by three quarters down, over the raised fill.
export const WAITING_WASH = "bg-[linear-gradient(180deg,color-mix(in_srgb,var(--warning-bg)_60%,transparent),transparent_75%)]";
