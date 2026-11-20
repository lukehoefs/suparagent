// A stable look for an agent, derived from its id: no uploads, no stored field, the same
// on every device. No runtime imports, so node tests can load it (and the phone's
// theme-drift test compiles and runs this file as it is).

// Ten colours that carry white text at 4.5:1 or better (checked by scripts/check-contrast.mjs,
// which reads the same values from globals.css as --identity-1 .. --identity-10), each with an end
// stop (--identity-end-1 .. --identity-end-10) that holds white at 4.5:1 too. The phone app copies
// the ten start colours (mobile/src/lib/identity.ts).
export const IDENTITY_COUNT = 10;

// Hashed from the id, not the name, so a renamed agent keeps its colour, and the phone picks the
// same one (theme-drift.test.ts runs this function beside the phone's).
export function identityIndex(id: number | string): number {
  const text = String(id);
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash % IDENTITY_COUNT;
}

// An index as a slot 0..9: fractions drop, anything outside wraps, and a non-number is slot 0.
function slotOf(index: number): number {
  const whole = Number.isFinite(index) ? Math.trunc(index) : 0;
  return ((whole % IDENTITY_COUNT) + IDENTITY_COUNT) % IDENTITY_COUNT;
}

export function identityVar(id: number | string): string {
  return `var(--identity-${identityIndex(id) + 1})`;
}

/** The colour an agent's avatar gradient runs into: its slot's end stop. */
export function identityEndVar(id: number | string): string {
  return `var(--identity-end-${identityIndex(id) + 1})`;
}

/** The avatar face for identity slot `index` (0..9, as identityIndex returns): a 135 degree
 *  gradient from the slot's colour into its end stop, the same in both themes. White initials hold
 *  4.5:1 on both stops, so they hold across the whole face. A background image, so set the start
 *  colour as the background colour too (forced colours drop the image and keep the colour). */
export function identityGradient(index: number): string {
  const slot = slotOf(index) + 1;
  return `linear-gradient(135deg, var(--identity-${slot}), var(--identity-end-${slot}))`;
}

// The first letter or digit of a name, upper-cased; "?" when there is none.
export function initialOf(name: string | null | undefined): string {
  for (const char of (name ?? "").trim()) {
    if (/[\p{L}\p{N}]/u.test(char)) return char.toUpperCase();
  }
  return "?";
}

/** The letters on an avatar: one for a one-word name ("Atlas" → "A"), two only for a name of two
 *  words or more, the first letter of each of the first two ("LH Tech" → "LT"). Words are what
 *  is left after dropping everything but letters and digits, so "✨ Mira" is one word. */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).map((word) => [...word].filter((char) => /[\p{L}\p{N}]/u.test(char)).join("")).filter(Boolean);
  if (words.length >= 2) return ([...words[0]][0] + [...words[1]][0]).toUpperCase();
  return initialOf(name);
}
