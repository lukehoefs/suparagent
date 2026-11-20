// Copy for the redesign's shared building blocks (the foundation track): toasts, starter suggestions,
// illustrations, and words more than one phase shows. Phase tracks put their own copy in their
// redesign-p<N>-extra.ts, so parallel work never edits the same table. Every key needs all 13
// locales with real translations (not English copies) and the same {placeholders}: tsc checks each table
// against `en`, and lib/redesign-locales.test.mjs checks the rest. Registered in lib/i18n.ts
// (supplementalCatalogs).
const en = {} as const;
type Keys = keyof typeof en;

const de: Record<Keys, string> = {};
const es: Record<Keys, string> = {};
const fr: Record<Keys, string> = {};
const it: Record<Keys, string> = {};
const ja: Record<Keys, string> = {};
const ko: Record<Keys, string> = {};
const nl: Record<Keys, string> = {};
const pl: Record<Keys, string> = {};
const pt: Record<Keys, string> = {};
const ru: Record<Keys, string> = {};
const tr: Record<Keys, string> = {};
const zh: Record<Keys, string> = {};

export const redesignSharedMessages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
