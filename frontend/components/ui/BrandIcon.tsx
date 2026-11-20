"use client";

import { useState } from "react";
import { BRAND_ICONS, brandSlug, isComposioLogo, type BrandSlug } from "@/lib/brand-icons";
import { cn } from "@/lib/cn";
import { identityIndex, initialOf } from "@/lib/identity";

// An app's logo on a small tile, for app cards, server cards, tool calls and palette rows. In order:
//   1. a vendored brand mark (lib/brand-icons.ts), found from `slug`, or from the app id, name or
//      address; drawn in the text colour on a neutral tile, so it reads in both themes;
//   2. Composio's logo when `logo` is given and is https on a Composio host (the backend's rule; any
//      other address is ignored so no other site learns which apps the owner uses);
//   3. the name's first letter on the identity gradient its name hashes to, as agent avatars do.
// Decorative: the app's name is always written beside it.
export function BrandIcon({
  slug,
  app,
  name,
  url,
  logo,
  size = 32,
  className,
}: {
  slug?: BrandSlug | null;
  app?: string | null;
  name?: string | null;
  url?: string | null;
  logo?: string | null;
  // The tile's side in px; the mark is about 60% of it.
  size?: number;
  className?: string;
}) {
  // The logo address that failed to load, so a new address gets its own try.
  const [broken, setBroken] = useState<string | null>(null);
  const found = slug ?? brandSlug({ app, name, url });
  const tile = cn(
    "inline-flex shrink-0 select-none items-center justify-center overflow-hidden",
    size >= 28 ? "rounded-field" : "rounded-inner",
    className,
  );
  const box = { width: size, height: size };

  if (found) {
    const mark = Math.round(size * 0.6);
    return (
      <span aria-hidden="true" style={box} className={cn(tile, "bg-inset text-ink")}>
        <svg viewBox="0 0 24 24" width={mark} height={mark} fill="currentColor" focusable="false">
          <path d={BRAND_ICONS[found].path} />
        </svg>
      </span>
    );
  }

  if (isComposioLogo(logo) && broken !== logo) {
    return (
      // A remote picture that never carries the referrer; next/image cannot optimise it in a static export.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logo}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(logo)}
        style={box}
        className={cn(tile, "bg-inset object-contain")}
      />
    );
  }

  // The identity colours carry white text at 4.5:1 (scripts/check-contrast.mjs); the end stop falls
  // back to the start colour where the theme has no end stops, which leaves a flat tile.
  const seed = (name ?? app ?? "").trim().toLocaleLowerCase() || "?";
  const n = identityIndex(seed) + 1;
  return (
    <span
      aria-hidden="true"
      style={{ ...box, backgroundImage: `linear-gradient(135deg, var(--identity-${n}), var(--identity-end-${n}, var(--identity-${n})))`, fontSize: Math.round(size * 0.43) }}
      className={cn(tile, "font-semibold leading-none text-white")}
    >
      {initialOf(name ?? app)}
    </span>
  );
}
