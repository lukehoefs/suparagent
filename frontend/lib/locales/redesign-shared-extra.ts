// Copy for the redesign's shared building blocks (the foundation track): toasts, starter suggestions,
// illustrations, and words more than one phase shows. Phase tracks put their own copy in their
// redesign-p<N>-extra.ts, so parallel work never edits the same table. Every key needs all 13
// locales with real translations (not English copies) and the same {placeholders}: tsc checks each table
// against `en`, and lib/redesign-locales.test.mjs checks the rest. Registered in lib/i18n.ts
// (supplementalCatalogs).
const en = {
  // The accessible name of a row of starter suggestions (components/ui/Starters.tsx).
  "starters.label": "Ideas to start with",
} as const;
type Keys = keyof typeof en;

const de: Record<Keys, string> = {
  "starters.label": "Ideen für den Anfang",
};
const es: Record<Keys, string> = {
  "starters.label": "Ideas para empezar",
};
const fr: Record<Keys, string> = {
  "starters.label": "Idées pour commencer",
};
const it: Record<Keys, string> = {
  "starters.label": "Idee per iniziare",
};
const ja: Record<Keys, string> = {
  "starters.label": "はじめるためのアイデア",
};
const ko: Record<Keys, string> = {
  "starters.label": "시작하기 좋은 아이디어",
};
const nl: Record<Keys, string> = {
  "starters.label": "Ideeën om mee te beginnen",
};
const pl: Record<Keys, string> = {
  "starters.label": "Pomysły na początek",
};
const pt: Record<Keys, string> = {
  "starters.label": "Ideias para começar",
};
const ru: Record<Keys, string> = {
  "starters.label": "Идеи для начала",
};
const tr: Record<Keys, string> = {
  "starters.label": "Başlamak için fikirler",
};
const zh: Record<Keys, string> = {
  "starters.label": "入门灵感",
};

export const redesignSharedMessages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
