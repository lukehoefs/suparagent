// A list item arriving (the list-in keyframe in app/globals.css, "Redesign 5.4: motion"): fades in
// and rises 4 px over 160 ms, each item waiting 20 ms more than the one before (at most six steps).
// Only under motion-safe; reduced motion shows the list as it is.
//
//   {rows.map((row, index) => <li key={row.id} className={cn("…", LIST_IN)} style={listIndex(index)}>)}
import type { CSSProperties } from "react";

export const LIST_IN = "motion-safe:animate-list-in";

/** The item's place in its list, which sets its stagger. */
export function listIndex(index: number): CSSProperties {
  return { "--list-index": index } as CSSProperties;
}
