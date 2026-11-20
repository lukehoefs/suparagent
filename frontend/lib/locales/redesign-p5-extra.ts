// Copy for Phase 5 of the redesign: speed and motion (cached pages, layout-true skeletons, computer
// thumbnails, toasts for saves and errors).
// Only that track adds keys here, so parallel work never edits the same table; copy several phases
// share goes in redesign-shared-extra.ts. Every key needs all 13 locales with real translations (not
// English copies) and the same {placeholders}: tsc checks each table against `en`, and
// lib/redesign-locales.test.mjs checks the rest. Registered in lib/i18n.ts (supplementalCatalogs).
const en = {
  // The chat's message box while the page asks which engines can answer (ChatApp; the frame shows meanwhile).
  "chatFrame.checkingEngines": "Checking the engines…",
} as const;
type Keys = keyof typeof en;

const de: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Die Engines werden geprüft…",
};
const es: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Comprobando los motores…",
};
const fr: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Vérification des moteurs…",
};
const it: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Verifica dei motori in corso…",
};
const ja: Record<Keys, string> = {
  "chatFrame.checkingEngines": "エンジンを確認しています…",
};
const ko: Record<Keys, string> = {
  "chatFrame.checkingEngines": "엔진을 확인하는 중…",
};
const nl: Record<Keys, string> = {
  "chatFrame.checkingEngines": "De engines worden gecontroleerd…",
};
const pl: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Sprawdzanie silników…",
};
const pt: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Verificando os motores…",
};
const ru: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Проверяем движки…",
};
const tr: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Motorlar kontrol ediliyor…",
};
const zh: Record<Keys, string> = {
  "chatFrame.checkingEngines": "正在检查引擎…",
};

export const redesignP5Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
