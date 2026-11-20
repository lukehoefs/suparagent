// Copy for Phase 5 of the redesign: speed and motion (cached pages, layout-true skeletons, computer
// thumbnails, toasts for saves and errors).
// Only that track adds keys here, so parallel work never edits the same table; copy several phases
// share goes in redesign-shared-extra.ts. Every key needs all 13 locales with real translations (not
// English copies) and the same {placeholders}: tsc checks each table against `en`, and
// lib/redesign-locales.test.mjs checks the rest. Registered in lib/i18n.ts (supplementalCatalogs).
const en = {
  // The chat's message box while the page asks which engines can answer (ChatApp; the frame shows meanwhile).
  "chatFrame.checkingEngines": "Checking the engines…",
  // What a screen reader hears while the frame's placeholder shows (components/shell/PageFallback.tsx).
  "pageFallback.page": "Loading the page…",
  "pageFallback.chat": "Loading the chat…",
} as const;
type Keys = keyof typeof en;

const de: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Die Engines werden geprüft…",
  "pageFallback.page": "Seite wird geladen…",
  "pageFallback.chat": "Chat wird geladen…",
};
const es: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Comprobando los motores…",
  "pageFallback.page": "Cargando la página…",
  "pageFallback.chat": "Cargando el chat…",
};
const fr: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Vérification des moteurs…",
  "pageFallback.page": "Chargement de la page…",
  "pageFallback.chat": "Chargement du chat…",
};
const it: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Verifica dei motori in corso…",
  "pageFallback.page": "Caricamento della pagina…",
  "pageFallback.chat": "Caricamento della chat…",
};
const ja: Record<Keys, string> = {
  "chatFrame.checkingEngines": "エンジンを確認しています…",
  "pageFallback.page": "ページを読み込んでいます…",
  "pageFallback.chat": "チャットを読み込んでいます…",
};
const ko: Record<Keys, string> = {
  "chatFrame.checkingEngines": "엔진을 확인하는 중…",
  "pageFallback.page": "페이지를 불러오는 중…",
  "pageFallback.chat": "채팅을 불러오는 중…",
};
const nl: Record<Keys, string> = {
  "chatFrame.checkingEngines": "De engines worden gecontroleerd…",
  "pageFallback.page": "Pagina wordt geladen…",
  "pageFallback.chat": "Chat wordt geladen…",
};
const pl: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Sprawdzanie silników…",
  "pageFallback.page": "Wczytywanie strony…",
  "pageFallback.chat": "Wczytywanie czatu…",
};
const pt: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Verificando os motores…",
  "pageFallback.page": "Carregando a página…",
  "pageFallback.chat": "Carregando o chat…",
};
const ru: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Проверяем движки…",
  "pageFallback.page": "Загрузка страницы…",
  "pageFallback.chat": "Загрузка чата…",
};
const tr: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Motorlar kontrol ediliyor…",
  "pageFallback.page": "Sayfa yükleniyor…",
  "pageFallback.chat": "Sohbet yükleniyor…",
};
const zh: Record<Keys, string> = {
  "chatFrame.checkingEngines": "正在检查引擎…",
  "pageFallback.page": "正在加载页面…",
  "pageFallback.chat": "正在加载聊天…",
};

export const redesignP5Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
