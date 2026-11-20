"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";

// The lukethomas mark, wordmark and lockup (design/final-mark, generated from its brand.json):
// the two-letter "lt" glyph on the continuous squircle tile with the iris gradient, and the
// outlined wordmark (Geist Medium, -0.028em, optical nudges). The tile keeps its fixed brand stops
// in both themes and under agent colour overrides: it is the logo, not the accent token. The
// wordmark follows currentColor (ink unless the parent says otherwise).
// Each one is role="img" named "lukethomas", or aria-hidden when `decorative` because text beside it
// already says the name. Gradient ids come from useId, so two marks on one page (the rail and the
// phone sheet, say) never share or lose a gradient. Under forced colours the tile drops out and the
// glyph takes the system text colour (the mono mark).

// The brand's own name: the same in every language, so it is not a translated string.
const NAME = "lukethomas";
const FROM = "#5e41f5";
const TO = "#7126e0";
// The squircle tile on a 64 grid.
const TILE = "M64 32C64 33.58 64 34.96 64 36.56C64 38.16 64 39.95 63.98 41.58C63.97 43.21 63.97 44.75 63.88 46.35C63.8 47.94 63.74 49.57 63.49 51.15C63.24 52.73 62.98 54.37 62.38 55.82C61.78 57.27 60.96 58.75 59.87 59.84C58.79 60.93 57.3 61.76 55.85 62.37C54.4 62.98 52.76 63.24 51.19 63.49C49.62 63.74 47.99 63.8 46.41 63.88C44.83 63.96 43.28 63.96 41.7 63.98C40.12 64 38.52 64 36.91 64C35.29 64 33.58 64 32 64C30.42 64 29.04 64 27.44 64C25.84 64 24.05 64 22.42 63.98C20.79 63.97 19.25 63.97 17.65 63.88C16.06 63.8 14.43 63.74 12.85 63.49C11.27 63.24 9.63 62.98 8.18 62.38C6.73 61.78 5.25 60.96 4.16 59.87C3.07 58.79 2.24 57.3 1.63 55.85C1.02 54.4 0.76 52.76 0.51 51.19C0.26 49.62 0.2 47.99 0.12 46.41C0.04 44.83 0.04 43.28 0.02 41.7C0 40.12 0 38.52 0 36.91C0 35.29 0 33.58 0 32C0 30.42 0 29.04 0 27.44C0 25.84 0 24.05 0.02 22.42C0.03 20.79 0.03 19.25 0.12 17.65C0.2 16.06 0.26 14.43 0.51 12.85C0.76 11.27 1.01 9.63 1.62 8.18C2.22 6.73 3.05 5.23 4.14 4.14C5.23 3.05 6.71 2.23 8.15 1.63C9.6 1.02 11.24 0.76 12.81 0.51C14.38 0.26 16.01 0.2 17.59 0.12C19.17 0.04 20.72 0.04 22.3 0.02C23.88 0 25.48 0 27.09 0C28.71 0 30.42 0 32 0C33.58 0 34.96 0 36.56 0C38.16 0 39.95 0 41.58 0.02C43.21 0.03 44.75 0.03 46.35 0.12C47.94 0.2 49.57 0.26 51.15 0.51C52.73 0.76 54.37 1.02 55.82 1.62C57.27 2.22 58.75 3.04 59.84 4.13C60.93 5.21 61.76 6.7 62.37 8.15C62.98 9.6 63.24 11.24 63.49 12.81C63.74 14.38 63.8 16.01 63.88 17.59C63.96 19.17 63.96 20.72 63.98 22.3C64 23.88 64 25.48 64 27.09C64 28.71 64 30.42 64 32Z";
// The pixel-hinted UI cut (round terminals): 2 px stems on whole pixels at 16 px, 4 px at 32.
const GLYPH = "M16 12A4 4 0 0 1 20 8A4 4 0 0 1 24 12V42A2 2 0 0 0 26 44A4 4 0 0 1 30 48A4 4 0 0 1 26 52A10 10 0 0 1 16 42ZM36 20A4 4 0 0 1 40 16A4 4 0 0 1 44 20V24H48A4 4 0 0 1 52 28A4 4 0 0 1 48 32H44V42A2 2 0 0 0 46 44H48A4 4 0 0 1 52 48A4 4 0 0 1 48 52H46A10 10 0 0 1 36 42V32H34A4 4 0 0 1 30 28A4 4 0 0 1 34 24H36Z";
// The favicon cut (square terminals), crisper below 20 px.
const GLYPH_SMALL = "M16 10A2 2 0 0 1 18 8H22A2 2 0 0 1 24 10V42A2 2 0 0 0 26 44H30A2 2 0 0 1 32 46V50A2 2 0 0 1 30 52H26A10 10 0 0 1 16 42ZM36 18A2 2 0 0 1 38 16H42A2 2 0 0 1 44 18V24H50A2 2 0 0 1 52 26V30A2 2 0 0 1 50 32H44V42A2 2 0 0 0 46 44H50A2 2 0 0 1 52 46V50A2 2 0 0 1 50 52H46A10 10 0 0 1 36 42V32H34A2 2 0 0 1 32 30V26A2 2 0 0 1 34 24H36Z";
const MONO_BOX = "8 6 48 48";
// The wordmark on its own box, and where the lockup puts it beside the 64 px tile.
const WORDMARK = "M3.60-34.08L3.60-5.71C3.60-2.21 5.90 0 9.31 0L12.53 0L12.53-4.22L10.46-4.22C9.31-4.22 8.78-4.80 8.78-5.90L8.78-34.08ZM37.10 0L37.10-25.44L31.97-25.44L31.97-10.66C31.97-6.19 29.66-3.79 26.06-3.79C22.66-3.79 21.36-6.19 21.36-10.66L21.36-25.44L16.18-25.44L16.18-9.07C16.18-3.50 19.10 0.58 24.72 0.58C27.98 0.58 30.91-0.82 32.26-4.08L32.30 0ZM43.01-34.08L43.01 0L48.19 0L48.19-6.72L52.61-11.52L60.38 0L66.43 0L56.02-14.78L65.95-25.44L59.38-25.44L48.19-12.96L48.19-34.08ZM66.43-12.72C66.43-4.61 71.23 0.58 78.58 0.58C83.76 0.58 88.22-2.45 89.76-7.30L84.38-7.68C83.33-5.28 81.07-3.84 78.58-3.84C74.59-3.84 72.19-6.58 71.90-11.23L90.10-11.23L90.10-12.91C89.81-21.98 84.62-26.02 78.58-26.02C71.23-26.02 66.43-20.83 66.43-12.72ZM71.95-15.12C72.53-19.20 74.88-21.60 78.58-21.60C81.41-21.60 84.05-19.92 84.67-15.12ZM95.76-31.20L95.76-25.44L91.92-25.44L91.92-21.22L95.76-21.22L95.76-7.34C95.76-2.54 98.45 0 103.39 0L107.66 0L107.66-4.22L103.87-4.22C101.95-4.22 100.94-5.28 100.94-7.34L100.94-21.22L107.71-21.22L107.71-25.44L100.94-25.44L100.94-31.20ZM111.46-34.08L111.46 0L116.64 0L116.64-14.54C116.64-19.01 118.94-21.41 122.64-21.41C126.14-21.41 127.49-19.01 127.49-14.54L127.49 0L132.67 0L132.67-16.37C132.67-21.79 129.79-26.02 124.08-26.02C121.01-26.02 118.13-24.86 116.64-22.03L116.64-34.08ZM148.51 0.58C155.86 0.58 160.66-4.61 160.66-12.72C160.66-20.83 155.86-26.02 148.51-26.02C141.17-26.02 136.37-20.83 136.37-12.72C136.37-4.61 141.17 0.58 148.51 0.58ZM141.74-12.72C141.74-18.24 144.19-21.55 148.51-21.55C152.83-21.55 155.28-18.24 155.28-12.72C155.28-7.20 152.83-3.89 148.51-3.89C144.19-3.89 141.74-7.20 141.74-12.72ZM164.64-25.44L164.64 0L169.82 0L169.82-14.78C169.82-19.15 171.84-21.65 175.39-21.65C178.22-21.65 179.86-19.20 179.86-14.78L179.86 0L184.75 0L184.75-14.78C184.75-19.20 186.72-21.65 190.32-21.65C193.20-21.65 194.78-19.25 194.78-14.78L194.78 0L199.92 0L199.92-16.37C199.92-22.56 196.85-26.02 191.71-26.02C187.87-26.02 185.23-24.19 184.08-20.74C182.98-24.10 180.34-26.02 176.69-26.02C173.28-26.02 170.69-24.29 169.49-21.31L169.30-25.44ZM204.72-17.81L210.05-17.47C210.77-20.30 212.69-21.79 215.62-21.79C219.31-21.79 221.14-19.87 221.18-15.79L213.94-14.40C208.08-13.25 204.29-11.76 204.29-6.67C204.29-2.16 208.37 0.58 213.46 0.58C217.68 0.58 220.51-1.49 221.62-3.89C221.86-0.34 225.02 0.05 227.33 0L228.96 0L228.96-4.08L227.90-4.08C226.90-4.08 226.37-4.51 226.37-5.76L226.37-15.22C226.37-22.18 222.58-26.02 215.62-26.02C209.76-26.02 205.73-22.94 204.72-17.81ZM209.66-6.77C209.66-9.98 212.45-10.27 215.90-10.90L221.28-11.86L221.28-11.62C221.28-6.14 218.35-3.41 214.56-3.41C211.25-3.41 209.66-4.94 209.66-6.77ZM247.30-17.42L252.62-17.71C251.76-22.80 247.54-26.02 242.02-26.02C235.68-26.02 231.65-22.99 231.65-18C231.65-13.10 236.30-11.66 241.68-10.51C244.42-9.89 247.63-9.60 247.63-6.86C247.63-4.51 244.75-3.74 242.54-3.74C239.04-3.74 236.83-5.52 236.35-8.35L231.02-8.02C231.41-2.69 236.06 0.58 242.59 0.58C247.97 0.58 253.01-1.63 253.01-6.62C253.01-11.62 248.93-13.34 242.59-14.50C240.00-14.98 237.07-15.89 237.02-18.19C236.98-20.40 239.04-21.70 241.63-21.70C244.22-21.70 246.77-20.11 247.30-17.42Z";
const WORDMARK_BOX = [3.6, -34.08, 249.41, 34.66] as const;
const LOCKUP_WIDTH = 334.92;
const LOCKUP_WORDMARK = "translate(78.35 49.28) scale(1.01)";

// A height in px (a number) or in a CSS unit; the width keeps the artwork's proportions.
export type LogoLength = number | `${number}${"px" | "em" | "rem"}`;

type LogoProps = {
  className?: string;
  // Hidden from assistive technology: visible text beside it already says "lukethomas".
  decorative?: boolean;
};

const round = (n: number) => Math.round(n * 100) / 100;

function box(height: LogoLength, ratio: number): { width: number | string; height: number | string } {
  if (typeof height === "number") return { width: round(height * ratio), height };
  const unit = height.match(/[a-z]+$/)![0];
  return { width: `${round(parseFloat(height) * ratio)}${unit}`, height };
}

function named(decorative?: boolean) {
  return decorative ? ({ "aria-hidden": true, focusable: "false" } as const) : ({ role: "img", "aria-label": NAME } as const);
}

// useId gives ":r1:" or "«r1»" depending on the React build; keep only what a url(#id) reference
// takes everywhere.
function useGradientId(): string {
  return `lt-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
}

function Gradient({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor={FROM} />
        <stop offset="1" stopColor={TO} />
      </linearGradient>
    </defs>
  );
}

// The tile and its white glyph. `tone="mono"` draws the glyph alone in currentColor (empty states,
// one-colour use, at 20 px or larger).
export function Mark({ size = 28, tone = "brand", className, decorative }: LogoProps & { size?: LogoLength; tone?: "brand" | "mono" }) {
  const id = useGradientId();
  if (tone === "mono") {
    return (
      <svg viewBox={MONO_BOX} width={size} height={size} fill="currentColor" className={cn("shrink-0", className)} {...named(decorative)}>
        <path d={GLYPH} />
      </svg>
    );
  }
  const small = typeof size === "number" ? size < 20 : size.endsWith("px") && parseFloat(size) < 20;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={cn("shrink-0", className)} {...named(decorative)}>
      <Gradient id={id} />
      <path d={TILE} fill={`url(#${id})`} className="forced-colors:hidden" />
      <path d={small ? GLYPH_SMALL : GLYPH} fill="#fff" className="forced-colors:fill-[CanvasText]" />
    </svg>
  );
}

// The wordmark alone, in currentColor. Without `height` the class sizes it (give it a height).
export function WordmarkSvg({ height, className, decorative }: LogoProps & { height?: LogoLength }) {
  const [x, y, w, h] = WORDMARK_BOX;
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} {...(height === undefined ? {} : box(height, w / h))} fill="currentColor" className={cn("shrink-0", className)} {...named(decorative)}>
      <path d={WORDMARK} />
    </svg>
  );
}

// The mark beside the wordmark: 22 px in the sidebar header, 24 on the phone bar, 28-32 on sign-in.
// Below 20 px the tile takes the favicon cut, as Mark does.
export function Lockup({ height = 22, className, decorative }: LogoProps & { height?: LogoLength }) {
  const id = useGradientId();
  const small = typeof height === "number" ? height < 20 : height.endsWith("px") && parseFloat(height) < 20;
  return (
    <svg viewBox={`0 0 ${LOCKUP_WIDTH} 64`} {...box(height, LOCKUP_WIDTH / 64)} className={cn("shrink-0", className)} {...named(decorative)}>
      <Gradient id={id} />
      <path d={TILE} fill={`url(#${id})`} className="forced-colors:hidden" />
      <path d={small ? GLYPH_SMALL : GLYPH} fill="#fff" className="forced-colors:fill-[CanvasText]" />
      <path d={WORDMARK} transform={LOCKUP_WORDMARK} fill="currentColor" />
    </svg>
  );
}
