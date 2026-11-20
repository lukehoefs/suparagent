// Copy for Phase 5 of the redesign: speed and motion (cached pages, layout-true skeletons, computer
// thumbnails, toasts for saves and errors).
// Only that track adds keys here, so parallel work never edits the same table; copy several phases
// share goes in redesign-shared-extra.ts. Every key needs all 13 locales with real translations (not
// English copies) and the same {placeholders}: tsc checks each table against `en`, and
// lib/redesign-locales.test.mjs checks the rest. Registered in lib/i18n.ts (supplementalCatalogs).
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

export const redesignP5Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
