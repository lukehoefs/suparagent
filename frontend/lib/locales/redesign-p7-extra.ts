// Copy for Phase 7 of the redesign: Apps and Settings (logos, Connected and Marketplace, status
// pills, grouped settings).
// Only that track adds keys here, so parallel work never edits the same table; copy several phases
// share goes in redesign-shared-extra.ts. Every key needs all 13 locales with real translations (not
// English copies) and the same {placeholders}: tsc checks each table against `en`, and
// lib/redesign-locales.test.mjs checks the rest. Registered in lib/i18n.ts (supplementalCatalogs).
const en = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Details",
  "apps.details.for": "Details for {name}",
  "apps.details.reports": "Reports as",
  "apps.details.addedBy": "Added by",
  "apps.details.newerKeeps": "This copy keeps its pinned manifest until you update it.",
  "apps.market.testedShort": "Tested",
} as const;
type Keys = keyof typeof en;

const de: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Einzelheiten",
  "apps.details.for": "Einzelheiten zu {name}",
  "apps.details.reports": "Meldet sich als",
  "apps.details.addedBy": "Hinzugefügt von",
  "apps.details.newerKeeps": "Diese Kopie behält ihr festgelegtes Manifest, bis du sie aktualisierst.",
  "apps.market.testedShort": "Geprüft",
};

const es: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Detalles",
  "apps.details.for": "Detalles de {name}",
  "apps.details.reports": "Se identifica como",
  "apps.details.addedBy": "Añadido por",
  "apps.details.newerKeeps": "Esta copia conserva su manifiesto fijado hasta que la actualices.",
  "apps.market.testedShort": "Probado",
};

const fr: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Détails",
  "apps.details.for": "Détails de {name}",
  "apps.details.reports": "Se présente comme",
  "apps.details.addedBy": "Ajouté par",
  "apps.details.newerKeeps": "Cette copie garde son manifeste figé jusqu’à ce que vous la mettiez à jour.",
  "apps.market.testedShort": "Testé",
};

const it: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Dettagli",
  "apps.details.for": "Dettagli di {name}",
  "apps.details.reports": "Si presenta come",
  "apps.details.addedBy": "Aggiunto da",
  "apps.details.newerKeeps": "Questa copia mantiene il manifest bloccato finché non la aggiorni.",
  "apps.market.testedShort": "Testato",
};

const ja: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "詳細",
  "apps.details.for": "{name} の詳細",
  "apps.details.reports": "名乗っている名前",
  "apps.details.addedBy": "追加した人",
  "apps.details.newerKeeps": "更新するまで、このコピーは固定されたマニフェストを使い続けます。",
  "apps.market.testedShort": "検証済み",
};

const ko: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "세부 정보",
  "apps.details.for": "{name} 세부 정보",
  "apps.details.reports": "스스로 밝힌 이름",
  "apps.details.addedBy": "추가한 사람",
  "apps.details.newerKeeps": "업데이트하기 전까지 이 사본은 고정된 매니페스트를 계속 씁니다.",
  "apps.market.testedShort": "검증됨",
};

const nl: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Gegevens",
  "apps.details.for": "Gegevens van {name}",
  "apps.details.reports": "Meldt zich als",
  "apps.details.addedBy": "Toegevoegd door",
  "apps.details.newerKeeps": "Deze kopie houdt haar vastgezette manifest tot je haar bijwerkt.",
  "apps.market.testedShort": "Getest",
};

const pl: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Szczegóły",
  "apps.details.for": "Szczegóły: {name}",
  "apps.details.reports": "Przedstawia się jako",
  "apps.details.addedBy": "Dodane przez",
  "apps.details.newerKeeps": "Ta kopia zachowuje przypięty manifest, dopóki jej nie zaktualizujesz.",
  "apps.market.testedShort": "Przetestowany",
};

const pt: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Detalhes",
  "apps.details.for": "Detalhes de {name}",
  "apps.details.reports": "Identifica-se como",
  "apps.details.addedBy": "Adicionado por",
  "apps.details.newerKeeps": "Esta cópia mantém o manifesto fixado até você atualizá-la.",
  "apps.market.testedShort": "Testado",
};

const ru: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Подробности",
  "apps.details.for": "Подробности: {name}",
  "apps.details.reports": "Называет себя",
  "apps.details.addedBy": "Кто добавил",
  "apps.details.newerKeeps": "Эта копия использует закреплённый манифест, пока вы её не обновите.",
  "apps.market.testedShort": "Проверен",
};

const tr: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Ayrıntılar",
  "apps.details.for": "{name} ayrıntıları",
  "apps.details.reports": "Bildirdiği ad",
  "apps.details.addedBy": "Ekleyen",
  "apps.details.newerKeeps": "Bu kopya, siz güncelleyene kadar sabitlenmiş bildirim dosyasını kullanır.",
  "apps.market.testedShort": "Test edildi",
};

const zh: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "详情",
  "apps.details.for": "{name} 的详情",
  "apps.details.reports": "自报名称",
  "apps.details.addedBy": "添加者",
  "apps.details.newerKeeps": "在你更新之前，此副本会继续使用已固定的清单。",
  "apps.market.testedShort": "已测试",
};

export const redesignP7Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
