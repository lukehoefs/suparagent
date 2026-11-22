// Whether the person asked for less motion (prefers-reduced-motion: reduce), for motion that CSS
// cannot stop on its own: a script's smooth scroll ignores the global reduced-motion rule in
// app/globals.css, so it asks here first. React-free so node tests load it.

type MatchMedia = (query: string) => { matches: boolean };

const QUERY = "(prefers-reduced-motion: reduce)";

function browserMatch(): MatchMedia | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia.bind(window) : null;
}

/** True when the person prefers reduced motion (false where nothing can say). */
export function prefersReducedMotion(match: MatchMedia | null = browserMatch()): boolean {
  try {
    return match ? match(QUERY).matches : false;
  } catch {
    return false;
  }
}

/** The scroll behaviour to pass to scrollIntoView or scrollTo: "auto" (a jump) under reduced motion. */
export function scrollBehavior(match: MatchMedia | null = browserMatch()): ScrollBehavior {
  return prefersReducedMotion(match) ? "auto" : "smooth";
}
