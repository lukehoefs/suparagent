"use client";

import { Clock } from "lucide-react";
import type { ReactNode } from "react";
import { Lockup } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useT } from "@/lib/use-i18n";
import { SignInLanguage } from "./SignInLanguage";

// The sample team on the brand panel (design: SignIn.html), decoration only: one initial each on the
// avatar's identity gradient (the agent colours from app/globals.css), in the slots these five had.
const SAMPLE_TEAM = [
  ["P", 4],
  ["V", 2],
  ["F", 3],
  ["L", 6],
  ["S", 5],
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
// figure with a caption, dimmed, whose two "buttons" are outlined chips that take no pointer.
// The theme switch (icon only) sits beside the language picker, so the choice can be made before
// signing in; both are remembered in this browser.
export function SignInLayout({ children }: { children: ReactNode }) {
  const t = useT();
  const [requestBefore, requestAfter] = t("approval.wantsToUse", { name: SAMPLE_AGENT }).split("{tool}");
  return (
    <div className="flex min-h-dvh flex-wrap text-ink">
      <header className="flex min-w-0 flex-[1_1_420px] flex-col justify-between gap-8 px-4 py-8 sm:min-h-70 sm:gap-10 sm:px-12 sm:py-10">
        {/* The lockup at 28 px (the final design's 28-32 px for sign-in), on the 33 px row the 22 px
            wordmark line had in SignIn.html: the panel's space-between then puts the headline and
            the sample team where the design has them. The wordmark takes the ink colour. */}
        <div className="flex h-[33px] shrink-0 items-center text-ink">
          <Lockup height={28} />
        </div>
        <div className="flex flex-col gap-3.5">
          {/* The display steps (Geist 600, tracking that tightens with size): 32 px on a phone, 40 px from sm. */}
          <p className="max-w-[440px] text-d2 text-ink sm:text-d1">{t("signin.heroTitle")}</p>
          <p className="max-w-[400px] text-lead text-muted">{t("signin.heroBody")}</p>
        </div>
        {/* The caption sits above the picture so it is read first. The whole figure stays aria-hidden:
            its caption describes a picture a screen reader does not get, so it would only be noise. */}
        <figure aria-hidden="true" className="m-0 hidden max-w-[420px] flex-col gap-3 sm:flex">
          <figcaption className="text-sm text-muted">{t("signin.illustrationCaption")}</figcaption>
          <div className="pointer-events-none flex select-none flex-col gap-4 opacity-75">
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
            <div className="flex flex-col gap-2.5 rounded-card border border-warning-line bg-raised bg-[linear-gradient(180deg,color-mix(in_srgb,var(--warning-bg)_60%,transparent),transparent_75%)] px-4 py-3.5 shadow-1">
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
              <div className="flex gap-2">
                <span className="inline-flex h-7 items-center rounded-pill border border-accent px-3 text-xs font-medium text-accent-text">{t("approval.allowOnce")}</span>
                <span className="inline-flex h-7 items-center rounded-pill border border-line-strong px-3 text-xs font-medium text-danger">{t("approval.deny")}</span>
              </div>
            </div>
          </div>
        </figure>
      </header>
      <main className="flex min-w-0 flex-[1_1_420px] flex-col bg-surface px-4 pb-8 pt-5 sm:min-h-130 sm:px-6">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ThemeToggle iconOnly />
          <SignInLanguage />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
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
