import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge must know the theme's own sizes (app/globals.css `@theme`), or it reads
// `text-label` as a colour and drops it next to `text-muted`, `h-control` as unknown, and
// `shadow-1` or `shadow-accent` as a shadow colour. bg-accent-gradient is a background image
// (the brand gradient), so it keeps a bg-* colour beside it.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["2xs", "caption", "small", "label", "body", "lead", "title", "h1", "h2", "h3", "heading", "d1", "d2", "chat"],
      spacing: ["control-sm", "control-md", "control", "touch"],
      container: ["measure"],
      radius: ["xs", "inner", "field", "card", "panel", "chat", "pill"],
      shadow: ["card", "pop", "float", "modal", "1", "2", "3", "accent"],
    },
    classGroups: {
      "bg-image": [{ bg: ["accent-gradient"] }],
    },
  },
});

// Joins class names and lets the last Tailwind utility win ("p-2" then "p-4" is "p-4").
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
