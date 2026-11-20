// Copy for Phase 4 of the redesign: a chat that feels alive (layout, system noise, tool cards,
// message chrome, composer, live computer).
// Only that track adds keys here, so parallel work never edits the same table; copy several phases
// share goes in redesign-shared-extra.ts. Every key needs all 13 locales with real translations (not
// English copies) and the same {placeholders}: tsc checks each table against `en`, and
// lib/redesign-locales.test.mjs checks the rest. Registered in lib/i18n.ts (supplementalCatalogs).
const en = {
  "liveComputer.none": "This agent has no cloud computer to show.",
} as const;
type Keys = keyof typeof en;

const de: Record<Keys, string> = {
  "liveComputer.none": "Dieser Agent hat keinen Cloud-Computer, der angezeigt werden kann.",
};
const es: Record<Keys, string> = {
  "liveComputer.none": "Este agente no tiene un ordenador en la nube que mostrar.",
};
const fr: Record<Keys, string> = {
  "liveComputer.none": "Cet agent n’a pas d’ordinateur cloud à afficher.",
};
const it: Record<Keys, string> = {
  "liveComputer.none": "Questo agente non ha un computer cloud da mostrare.",
};
const ja: Record<Keys, string> = {
  "liveComputer.none": "このエージェントには表示できるクラウドコンピューターがありません。",
};
const ko: Record<Keys, string> = {
  "liveComputer.none": "이 에이전트에는 표시할 클라우드 컴퓨터가 없습니다.",
};
const nl: Record<Keys, string> = {
  "liveComputer.none": "Deze agent heeft geen cloudcomputer om te tonen.",
};
const pl: Record<Keys, string> = {
  "liveComputer.none": "Ten agent nie ma komputera w chmurze do pokazania.",
};
const pt: Record<Keys, string> = {
  "liveComputer.none": "Este agente não tem um computador na nuvem para mostrar.",
};
const ru: Record<Keys, string> = {
  "liveComputer.none": "У этого агента нет облачного компьютера для показа.",
};
const tr: Record<Keys, string> = {
  "liveComputer.none": "Bu ajanın gösterilecek bir bulut bilgisayarı yok.",
};
const zh: Record<Keys, string> = {
  "liveComputer.none": "这个智能体没有可显示的云端电脑。",
};

export const redesignP4Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
