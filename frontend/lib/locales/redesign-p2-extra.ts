// Copy for Phase 2 of the redesign: agents as characters (avatars, status rings, the sidebar chat
// list, agent cards).
// Only that track adds keys here, so parallel work never edits the same table; copy several phases
// share goes in redesign-shared-extra.ts. Every key needs all 13 locales with real translations (not
// English copies) and the same {placeholders}: tsc checks each table against `en`, and
// lib/redesign-locales.test.mjs checks the rest. Registered in lib/i18n.ts (supplementalCatalogs).
const en = {
  // The fourth agent status (lib/sidebar.ts AgentStatus): its newest conversation failed, its
  // session needs a reset, or its engine stopped it. Said beside the red ring and its alert icon.
  "agentStatus.error": "Error",
  // A group's spoken label, after "waiting for you: 1, working: 2".
  "agentStatus.errorCount": "with an error: {n}",
} as const;
type Keys = keyof typeof en;

const de: Record<Keys, string> = {
  "agentStatus.error": "Fehler",
  "agentStatus.errorCount": "mit Fehler: {n}",
};

const es: Record<Keys, string> = {
  "agentStatus.error": "Fallo",
  "agentStatus.errorCount": "con fallo: {n}",
};

const fr: Record<Keys, string> = {
  "agentStatus.error": "Erreur",
  "agentStatus.errorCount": "en erreur : {n}",
};

const it: Record<Keys, string> = {
  "agentStatus.error": "Errore",
  "agentStatus.errorCount": "con errore: {n}",
};

const ja: Record<Keys, string> = {
  "agentStatus.error": "エラー",
  "agentStatus.errorCount": "エラー: {n}",
};

const ko: Record<Keys, string> = {
  "agentStatus.error": "오류",
  "agentStatus.errorCount": "오류: {n}",
};

const nl: Record<Keys, string> = {
  "agentStatus.error": "Fout",
  "agentStatus.errorCount": "met een fout: {n}",
};

const pl: Record<Keys, string> = {
  "agentStatus.error": "Błąd",
  "agentStatus.errorCount": "z błędem: {n}",
};

const pt: Record<Keys, string> = {
  "agentStatus.error": "Erro",
  "agentStatus.errorCount": "com erro: {n}",
};

const ru: Record<Keys, string> = {
  "agentStatus.error": "Ошибка",
  "agentStatus.errorCount": "с ошибкой: {n}",
};

const tr: Record<Keys, string> = {
  "agentStatus.error": "Hata",
  "agentStatus.errorCount": "hatalı: {n}",
};

const zh: Record<Keys, string> = {
  "agentStatus.error": "出错",
  "agentStatus.errorCount": "出错：{n}",
};

export const redesignP2Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
