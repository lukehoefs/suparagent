"use client";

import { Clock } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Lockup } from "@/components/ui/Logo";
import { WAITING_WASH } from "@/components/ui/control-styles";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useT } from "@/lib/use-i18n";
import { SignInLanguage } from "./SignInLanguage";

// The sample team on the brand panel (design: SignIn.html), decoration only: one initial each on the
// avatar's identity gradient (the agent colours from app/globals.css), in the slots these five had.
// Atlas, the agent the sample card names, leads the row, in its petrol.
const SAMPLE_TEAM = [
  ["A", 10],
  ["P", 4],
  ["V", 2],
  ["F", 3],
  ["L", 6],
] as const;
const SAMPLE_AGENT = "Atlas";
const SAMPLE_TOOL = "searxng_web_search";

// The frame of the sign-in and join pages (screens/SignIn.html, SignInJoin.html): the brand panel and
// the form panel, side by side on a wide screen and stacked, brand first, on a narrow one. Both follow
// the theme, as the app does: the brand panel is the canvas with its soft wash (the app's sidebar
// ground), the form panel the page. On a wide screen the brand panel holds the lockup, the headline
// (centred) and a picture of the product: a team and an approval waiting, drawn with the app's own
// avatar gradient and amber-washed approval card. That picture is aria-hidden and built from spans,
// so nothing in it looks clickable to a screen reader or does nothing when pressed; it is left out on
// a phone. People took a solid "Allow once" for a live prompt, so the picture says what it is: a
// figure with a caption whose two "buttons" are dimmed chips that take no pointer (only the chips are
// dimmed, so the faces keep their real colours).
// The theme switch (icon only) sits beside the language picker, so the choice can be made before
// signing in; both are remembered in this browser. On a wide screen they head the form panel; on a
// phone they share the lockup's row (the picker shows the language's code there).
// On a phone the hero shrinks to the lockup and a one-line headline (its pitch is left out; with
// `pitch={false}`, as on an invite, the headline too), and the form follows straight after it, so
// Sign in is in view on a 375 x 667 screen without scrolling.
export function SignInLayout({ children, pitch = true }: { children: ReactNode; pitch?: boolean }) {
  const t = useT();
  const [requestBefore, requestAfter] = t("approval.wantsToUse", { name: SAMPLE_AGENT }).split("{tool}");
  return (
    // A column on a phone, so the hero keeps its own height and the form panel takes the rest (wrapped
    // flex lines would share the window's height and open a gap under the headline).
    <div className="flex min-h-dvh flex-wrap text-ink max-sm:flex-col max-sm:flex-nowrap">
      <header className="flex min-w-0 flex-[1_1_420px] flex-col justify-start gap-4 px-4 py-5 max-sm:flex-none sm:min-h-70 sm:justify-between sm:gap-10 sm:px-12 sm:py-10">
        {/* The lockup at 28 px (the final design's 28-32 px for sign-in), on the 33 px row the 22 px
            wordmark line had in SignIn.html: the panel's space-between then puts the headline and
            the sample team where the design has them. The wordmark takes the ink colour. */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
          <div className="flex h-[33px] shrink-0 items-center text-ink">
            <Lockup height={28} className="max-sm:h-[22px] max-sm:w-auto" />
          </div>
          <div className="flex items-center gap-2 sm:hidden">
            <ThemeToggle iconOnly />
            <SignInLanguage compact />
          </div>
        </div>
        <div className={cn("flex flex-col gap-3.5", !pitch && "max-sm:hidden")}>
          {/* The display steps (Geist 600, tracking that tightens with size): 24 px on a phone, 40 px from sm. */}
          <p className="max-w-[440px] text-h1 text-ink sm:text-d1">{t("signin.heroTitle")}</p>
          <p className="max-w-[400px] text-lead text-muted max-sm:hidden">{t("signin.heroBody")}</p>
        </div>
        {/* The caption sits above the picture so it is read first. The whole figure stays aria-hidden:
            its caption describes a picture a screen reader does not get, so it would only be noise. */}
        <figure aria-hidden="true" className="m-0 hidden max-w-[420px] flex-col gap-3 sm:flex">
          <figcaption className="text-sm text-muted">{t("signin.illustrationCaption")}</figcaption>
          <div className="pointer-events-none flex select-none flex-col gap-4">
            <div className="flex gap-2.5">
              {SAMPLE_TEAM.map(([initial, slot]) => (
                <span
                  key={initial}
                  style={{ backgroundImage: `linear-gradient(135deg, var(--identity-${slot}), var(--identity-end-${slot}))` }}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full font-display text-lg font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),inset_0_-1px_1px_rgb(0_0_0/0.12)]"
                >
                  {initial}
                </span>
              ))}
            </div>
            <div className={cn("flex flex-col gap-2.5 rounded-card border border-warning-line bg-raised px-4 py-3.5 shadow-1", WAITING_WASH)}>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-pill bg-warning-bg px-2 py-0.5 text-2xs font-semibold text-warning-on">
                  <Clock size={12} aria-hidden="true" />
                  {t("approval.waiting")}
                </span>
                <span>
                  {requestBefore}
                  <span className="font-mono">{SAMPLE_TOOL}</span>
                  {requestAfter}
                </span>
              </div>
              <div className="flex gap-2 opacity-75">
                <span className="inline-flex h-7 items-center rounded-pill border border-accent px-3 text-xs font-medium text-accent-text">{t("approval.allowOnce")}</span>
                <span className="inline-flex h-7 items-center rounded-pill px-3 text-xs font-medium text-danger">{t("approval.deny")}</span>
              </div>
            </div>
          </div>
        </figure>
      </header>
      {/* On a phone the form panel fades in from the hero's canvas instead of starting at a hard edge. */}
      <main className="flex min-w-0 flex-[1_1_420px] flex-col bg-surface px-4 pb-8 max-sm:flex-auto max-sm:bg-transparent max-sm:bg-[linear-gradient(to_bottom,transparent,var(--bg-surface)_40px)] sm:min-h-130 sm:px-6 sm:pt-5">
        <div className="hidden flex-wrap items-center justify-end gap-2 sm:flex">
          <ThemeToggle iconOnly />
          <SignInLanguage />
        </div>
        <div className="flex justify-center pt-4 sm:flex-1 sm:items-center sm:py-8">
          <div className="flex w-full max-w-[360px] flex-col gap-5">{children}</div>
        </div>
      </main>
    </div>
  );
}

// The page title and the line under it.
export function SignInHeading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div>
      <h1 className="text-h1 text-ink">{title}</h1>
      {subtitle ? <p className="mt-1.5 text-sm text-muted">{subtitle}</p> : null}
    </div>
  );
}

// The ruled-off lines under the form that lead to another way in: 14 px like the subtitle, so the
// other ways in read as easily as the form.
export function SignInFooter({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 border-t border-line pt-4 text-sm leading-normal text-muted">{children}</div>;
}

// A link or a link-styled button inside a footer line: accent text (7.6:1 on the light page, 6.6:1
// on the dark one) one weight up from the line, underlined so it never relies on colour alone, and
// 44 px tall on a touch screen. The portal's sign-in (lukehoefs/orbit, features/auth) draws its links
// the same.
export const SIGNIN_LINK =
  "cursor-pointer rounded-inner font-medium text-accent-text underline underline-offset-2 hover:no-underline touch:inline-flex touch:min-h-touch touch:items-center";
