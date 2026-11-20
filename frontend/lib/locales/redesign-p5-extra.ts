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
  // Over a computer's last picture when it is not current (components/computers/ComputerScreen.tsx); {time} is "5 min ago", "yesterday" or a date.
  "computers.lastSeen": "Last seen {time}",
  // Toasts on the agent settings page (components/agents/AgentSettingsPage.tsx); archive and pin carry Undo.
  "agentSettings.toast.archived": "Archived {name}",
  "agentSettings.toast.restored": "{name} is back from the archive",
  "agentSettings.toast.pinned": "Pinned {name} in the sidebar",
  "agentSettings.toast.unpinned": "Unpinned {name} from the sidebar",
  "agentSettings.toast.deleted": "Deleted {name}",
  // Routines tab: an always-allow rule removed ({command} is the command or its first words), and the Hold switch on a room.
  "agentSettings.toast.ruleRemoved": "{command} asks first again",
  "agentSettings.toast.held": "{name} is on hold in {room}",
  "agentSettings.toast.unheld": "{name} answers in {room} again",
} as const;
type Keys = keyof typeof en;

const de: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Die Engines werden geprüft…",
  "pageFallback.page": "Seite wird geladen…",
  "pageFallback.chat": "Chat wird geladen…",
  "computers.lastSeen": "Zuletzt gesehen: {time}",
  "agentSettings.toast.archived": "{name} archiviert",
  "agentSettings.toast.restored": "{name} ist wieder aus dem Archiv da",
  "agentSettings.toast.pinned": "{name} in der Seitenleiste angeheftet",
  "agentSettings.toast.unpinned": "{name} von der Seitenleiste gelöst",
  "agentSettings.toast.deleted": "{name} gelöscht",
  "agentSettings.toast.ruleRemoved": "{command} fragt wieder vorher nach",
  "agentSettings.toast.held": "{name} pausiert in {room}",
  "agentSettings.toast.unheld": "{name} antwortet wieder in {room}",
};
const es: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Comprobando los motores…",
  "pageFallback.page": "Cargando la página…",
  "pageFallback.chat": "Cargando el chat…",
  "computers.lastSeen": "Visto por última vez: {time}",
  "agentSettings.toast.archived": "{name} archivado",
  "agentSettings.toast.restored": "{name} ha vuelto del archivo",
  "agentSettings.toast.pinned": "{name} fijado en la barra lateral",
  "agentSettings.toast.unpinned": "{name} ya no está fijado en la barra lateral",
  "agentSettings.toast.deleted": "{name} eliminado",
  "agentSettings.toast.ruleRemoved": "{command} vuelve a pedir permiso",
  "agentSettings.toast.held": "{name} está en pausa en {room}",
  "agentSettings.toast.unheld": "{name} vuelve a responder en {room}",
};
const fr: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Vérification des moteurs…",
  "pageFallback.page": "Chargement de la page…",
  "pageFallback.chat": "Chargement du chat…",
  "computers.lastSeen": "Vu pour la dernière fois : {time}",
  "agentSettings.toast.archived": "{name} archivé",
  "agentSettings.toast.restored": "{name} est sorti des archives",
  "agentSettings.toast.pinned": "{name} épinglé dans la barre latérale",
  "agentSettings.toast.unpinned": "{name} détaché de la barre latérale",
  "agentSettings.toast.deleted": "{name} supprimé",
  "agentSettings.toast.ruleRemoved": "{command} redemande l'autorisation",
  "agentSettings.toast.held": "{name} est en pause dans {room}",
  "agentSettings.toast.unheld": "{name} répond de nouveau dans {room}",
};
const it: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Verifica dei motori in corso…",
  "pageFallback.page": "Caricamento della pagina…",
  "pageFallback.chat": "Caricamento della chat…",
  "computers.lastSeen": "Visto l'ultima volta: {time}",
  "agentSettings.toast.archived": "{name} archiviato",
  "agentSettings.toast.restored": "{name} è tornato dall'archivio",
  "agentSettings.toast.pinned": "{name} fissato nella barra laterale",
  "agentSettings.toast.unpinned": "{name} rimosso dai fissati della barra laterale",
  "agentSettings.toast.deleted": "{name} eliminato",
  "agentSettings.toast.ruleRemoved": "{command} chiede di nuovo il permesso",
  "agentSettings.toast.held": "{name} è in pausa in {room}",
  "agentSettings.toast.unheld": "{name} risponde di nuovo in {room}",
};
const ja: Record<Keys, string> = {
  "chatFrame.checkingEngines": "エンジンを確認しています…",
  "pageFallback.page": "ページを読み込んでいます…",
  "pageFallback.chat": "チャットを読み込んでいます…",
  "computers.lastSeen": "最終確認: {time}",
  "agentSettings.toast.archived": "{name} をアーカイブしました",
  "agentSettings.toast.restored": "{name} をアーカイブから戻しました",
  "agentSettings.toast.pinned": "{name} をサイドバーに固定しました",
  "agentSettings.toast.unpinned": "{name} のサイドバーへの固定を外しました",
  "agentSettings.toast.deleted": "{name} を削除しました",
  "agentSettings.toast.ruleRemoved": "{command} は再び事前に確認します",
  "agentSettings.toast.held": "{name} は {room} で保留中です",
  "agentSettings.toast.unheld": "{name} は {room} で再び応答します",
};
const ko: Record<Keys, string> = {
  "chatFrame.checkingEngines": "엔진을 확인하는 중…",
  "pageFallback.page": "페이지를 불러오는 중…",
  "pageFallback.chat": "채팅을 불러오는 중…",
  "computers.lastSeen": "마지막 확인: {time}",
  "agentSettings.toast.archived": "{name}을(를) 보관했습니다",
  "agentSettings.toast.restored": "{name}을(를) 보관함에서 복원했습니다",
  "agentSettings.toast.pinned": "{name}을(를) 사이드바에 고정했습니다",
  "agentSettings.toast.unpinned": "{name}의 사이드바 고정을 해제했습니다",
  "agentSettings.toast.deleted": "{name}을(를) 삭제했습니다",
  "agentSettings.toast.ruleRemoved": "{command}은(는) 다시 먼저 확인을 요청합니다",
  "agentSettings.toast.held": "{name}은(는) {room}에서 보류 중입니다",
  "agentSettings.toast.unheld": "{name}이(가) {room}에서 다시 답합니다",
};
const nl: Record<Keys, string> = {
  "chatFrame.checkingEngines": "De engines worden gecontroleerd…",
  "pageFallback.page": "Pagina wordt geladen…",
  "pageFallback.chat": "Chat wordt geladen…",
  "computers.lastSeen": "Laatst gezien: {time}",
  "agentSettings.toast.archived": "{name} gearchiveerd",
  "agentSettings.toast.restored": "{name} is terug uit het archief",
  "agentSettings.toast.pinned": "{name} vastgezet in de zijbalk",
  "agentSettings.toast.unpinned": "{name} losgemaakt uit de zijbalk",
  "agentSettings.toast.deleted": "{name} verwijderd",
  "agentSettings.toast.ruleRemoved": "{command} vraagt weer eerst toestemming",
  "agentSettings.toast.held": "{name} staat in de wacht in {room}",
  "agentSettings.toast.unheld": "{name} antwoordt weer in {room}",
};
const pl: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Sprawdzanie silników…",
  "pageFallback.page": "Wczytywanie strony…",
  "pageFallback.chat": "Wczytywanie czatu…",
  "computers.lastSeen": "Ostatnio widziany: {time}",
  "agentSettings.toast.archived": "Zarchiwizowano: {name}",
  "agentSettings.toast.restored": "Przywrócono z archiwum: {name}",
  "agentSettings.toast.pinned": "Przypięto w pasku bocznym: {name}",
  "agentSettings.toast.unpinned": "Odpięto z paska bocznego: {name}",
  "agentSettings.toast.deleted": "Usunięto: {name}",
  "agentSettings.toast.ruleRemoved": "{command} znów pyta o zgodę",
  "agentSettings.toast.held": "{name} jest wstrzymany w {room}",
  "agentSettings.toast.unheld": "{name} znów odpowiada w {room}",
};
const pt: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Verificando os motores…",
  "pageFallback.page": "Carregando a página…",
  "pageFallback.chat": "Carregando o chat…",
  "computers.lastSeen": "Visto pela última vez: {time}",
  "agentSettings.toast.archived": "{name} arquivado",
  "agentSettings.toast.restored": "{name} voltou do arquivo",
  "agentSettings.toast.pinned": "{name} fixado na barra lateral",
  "agentSettings.toast.unpinned": "{name} desafixado da barra lateral",
  "agentSettings.toast.deleted": "{name} excluído",
  "agentSettings.toast.ruleRemoved": "{command} volta a pedir permissão",
  "agentSettings.toast.held": "{name} está em espera em {room}",
  "agentSettings.toast.unheld": "{name} volta a responder em {room}",
};
const ru: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Проверяем движки…",
  "pageFallback.page": "Загрузка страницы…",
  "pageFallback.chat": "Загрузка чата…",
  "computers.lastSeen": "Последний снимок: {time}",
  "agentSettings.toast.archived": "{name} в архиве",
  "agentSettings.toast.restored": "{name} возвращён из архива",
  "agentSettings.toast.pinned": "{name} закреплён в боковой панели",
  "agentSettings.toast.unpinned": "{name} откреплён от боковой панели",
  "agentSettings.toast.deleted": "{name} удалён",
  "agentSettings.toast.ruleRemoved": "{command} снова спрашивает разрешения",
  "agentSettings.toast.held": "{name} приостановлен в {room}",
  "agentSettings.toast.unheld": "{name} снова отвечает в {room}",
};
const tr: Record<Keys, string> = {
  "chatFrame.checkingEngines": "Motorlar kontrol ediliyor…",
  "pageFallback.page": "Sayfa yükleniyor…",
  "pageFallback.chat": "Sohbet yükleniyor…",
  "computers.lastSeen": "Son görülme: {time}",
  "agentSettings.toast.archived": "{name} arşivlendi",
  "agentSettings.toast.restored": "{name} arşivden geri alındı",
  "agentSettings.toast.pinned": "{name} kenar çubuğuna sabitlendi",
  "agentSettings.toast.unpinned": "{name} kenar çubuğundan çıkarıldı",
  "agentSettings.toast.deleted": "{name} silindi",
  "agentSettings.toast.ruleRemoved": "{command} yeniden önce izin istiyor",
  "agentSettings.toast.held": "{name}, {room} içinde beklemede",
  "agentSettings.toast.unheld": "{name}, {room} içinde yeniden yanıt veriyor",
};
const zh: Record<Keys, string> = {
  "chatFrame.checkingEngines": "正在检查引擎…",
  "pageFallback.page": "正在加载页面…",
  "pageFallback.chat": "正在加载聊天…",
  "computers.lastSeen": "最近一次画面：{time}",
  "agentSettings.toast.archived": "已归档 {name}",
  "agentSettings.toast.restored": "{name} 已从归档中恢复",
  "agentSettings.toast.pinned": "已将 {name} 固定到侧边栏",
  "agentSettings.toast.unpinned": "已取消在侧边栏固定 {name}",
  "agentSettings.toast.deleted": "已删除 {name}",
  "agentSettings.toast.ruleRemoved": "{command} 将重新先征求同意",
  "agentSettings.toast.held": "{name} 在 {room} 中已暂停",
  "agentSettings.toast.unheld": "{name} 在 {room} 中恢复回复",
};

export const redesignP5Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
