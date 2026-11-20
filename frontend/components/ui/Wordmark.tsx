import { cn } from "@/lib/cn";
import { Lockup } from "./Logo";

// The brand in the app's chrome (the sidebar header, both phone bars, the sign-in panel): the
// lockup, the "lt" mark beside the outlined wordmark (components/ui/Logo.tsx; the final design's
// "mark in the UI"). It is never live text. It sizes with the font size a call site sets: 20 px
// (the default) gives the sidebar's 22 px lockup and the phone bars' 18 px gives 20 px. The
// wordmark takes the text colour (ink by default); the tile keeps its brand gradient.
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center text-[20px] leading-6 text-ink", className)}>
      <Lockup height="1.1em" />
    </span>
  );
}
