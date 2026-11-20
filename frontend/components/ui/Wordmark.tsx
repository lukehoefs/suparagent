import { cn } from "@/lib/cn";
import { Lockup, type LogoLength } from "./Logo";

// The brand in the app's chrome (the sidebar header, both phone bars, the sign-in panel): the
// lockup, the "lt" mark beside the outlined wordmark (components/ui/Logo.tsx; the final design's
// "mark in the UI"). It is never live text. It sizes with the font size a call site sets: 20 px
// (the default) gives the sidebar's 22 px lockup. `height` sets a whole-pixel size instead: the
// phone bars use 24 px, where the mark's stems land on whole pixels (an em-based 19.8 px blurred
// them). The wordmark takes the text colour (ink by default); the tile keeps its brand gradient.
export function Wordmark({ className, height = "1.1em" }: { className?: string; height?: LogoLength }) {
  return (
    <span className={cn("inline-flex items-center text-[20px] leading-6 text-ink", className)}>
      <Lockup height={height} />
    </span>
  );
}
