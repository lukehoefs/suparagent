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

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Connected",
  "apps.connectedSection.intro": "The apps and servers your agents can reach. An agent uses one only once you allow it for that agent.",
  "apps.connectedSection.noApps": "No apps connected yet. Connect one from the marketplace below.",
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

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Verbunden",
  "apps.connectedSection.intro": "Die Apps und Server, die deine Agenten erreichen können. Ein Agent nutzt sie erst, wenn du es ihm erlaubst.",
  "apps.connectedSection.noApps": "Noch keine Apps verbunden. Verbinde eine aus dem Marktplatz unten.",
};

const es: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Detalles",
  "apps.details.for": "Detalles de {name}",
  "apps.details.reports": "Se identifica como",
  "apps.details.addedBy": "Añadido por",
  "apps.details.newerKeeps": "Esta copia conserva su manifiesto fijado hasta que la actualices.",
  "apps.market.testedShort": "Probado",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Conectado",
  "apps.connectedSection.intro": "Las aplicaciones y los servidores a los que pueden llegar tus agentes. Un agente solo usa uno cuando se lo permites.",
  "apps.connectedSection.noApps": "Aún no hay aplicaciones conectadas. Conecta una desde el Marketplace de abajo.",
};

const fr: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Détails",
  "apps.details.for": "Détails de {name}",
  "apps.details.reports": "Se présente comme",
  "apps.details.addedBy": "Ajouté par",
  "apps.details.newerKeeps": "Cette copie garde son manifeste figé jusqu’à ce que vous la mettiez à jour.",
  "apps.market.testedShort": "Testé",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Connecté",
  "apps.connectedSection.intro": "Les applications et serveurs que vos agents peuvent joindre. Un agent n’en utilise un qu’une fois que vous le lui autorisez.",
  "apps.connectedSection.noApps": "Aucune application connectée pour l’instant. Connectez-en une depuis le Marketplace ci-dessous.",
};

const it: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Dettagli",
  "apps.details.for": "Dettagli di {name}",
  "apps.details.reports": "Si presenta come",
  "apps.details.addedBy": "Aggiunto da",
  "apps.details.newerKeeps": "Questa copia mantiene il manifest bloccato finché non la aggiorni.",
  "apps.market.testedShort": "Testato",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Collegato",
  "apps.connectedSection.intro": "Le app e i server che i tuoi agenti possono raggiungere. Un agente ne usa uno solo dopo che glielo consenti.",
  "apps.connectedSection.noApps": "Ancora nessuna app collegata. Collegane una dal Marketplace qui sotto.",
};

const ja: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "詳細",
  "apps.details.for": "{name} の詳細",
  "apps.details.reports": "名乗っている名前",
  "apps.details.addedBy": "追加した人",
  "apps.details.newerKeeps": "更新するまで、このコピーは固定されたマニフェストを使い続けます。",
  "apps.market.testedShort": "検証済み",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "接続済み",
  "apps.connectedSection.intro": "エージェントが届くアプリとサーバーです。エージェントごとに許可するまで、そのエージェントは使いません。",
  "apps.connectedSection.noApps": "まだ接続されたアプリはありません。下のマーケットプレイスから接続してください。",
};

const ko: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "세부 정보",
  "apps.details.for": "{name} 세부 정보",
  "apps.details.reports": "스스로 밝힌 이름",
  "apps.details.addedBy": "추가한 사람",
  "apps.details.newerKeeps": "업데이트하기 전까지 이 사본은 고정된 매니페스트를 계속 씁니다.",
  "apps.market.testedShort": "검증됨",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "연결됨",
  "apps.connectedSection.intro": "에이전트가 닿을 수 있는 앱과 서버입니다. 에이전트마다 허용해야 그 에이전트가 사용합니다.",
  "apps.connectedSection.noApps": "아직 연결된 앱이 없습니다. 아래 마켓플레이스에서 연결하세요.",
};

const nl: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Gegevens",
  "apps.details.for": "Gegevens van {name}",
  "apps.details.reports": "Meldt zich als",
  "apps.details.addedBy": "Toegevoegd door",
  "apps.details.newerKeeps": "Deze kopie houdt haar vastgezette manifest tot je haar bijwerkt.",
  "apps.market.testedShort": "Getest",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Verbonden",
  "apps.connectedSection.intro": "De apps en servers die je agents kunnen bereiken. Een agent gebruikt er pas een als je dat voor die agent toestaat.",
  "apps.connectedSection.noApps": "Nog geen apps verbonden. Verbind er een vanuit de marktplaats hieronder.",
};

const pl: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Szczegóły",
  "apps.details.for": "Szczegóły: {name}",
  "apps.details.reports": "Przedstawia się jako",
  "apps.details.addedBy": "Dodane przez",
  "apps.details.newerKeeps": "Ta kopia zachowuje przypięty manifest, dopóki jej nie zaktualizujesz.",
  "apps.market.testedShort": "Przetestowany",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Połączone",
  "apps.connectedSection.intro": "Aplikacje i serwery, do których mają dostęp Twoi agenci. Agent korzysta z nich dopiero, gdy mu na to pozwolisz.",
  "apps.connectedSection.noApps": "Nie połączono jeszcze żadnej aplikacji. Połącz ją z sekcji Marketplace poniżej.",
};

const pt: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Detalhes",
  "apps.details.for": "Detalhes de {name}",
  "apps.details.reports": "Identifica-se como",
  "apps.details.addedBy": "Adicionado por",
  "apps.details.newerKeeps": "Esta cópia mantém o manifesto fixado até você atualizá-la.",
  "apps.market.testedShort": "Testado",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Conectado",
  "apps.connectedSection.intro": "Os aplicativos e servidores que seus agentes podem acessar. Um agente só usa um depois que você permite para ele.",
  "apps.connectedSection.noApps": "Nenhum aplicativo conectado ainda. Conecte um pelo Marketplace abaixo.",
};

const ru: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Подробности",
  "apps.details.for": "Подробности: {name}",
  "apps.details.reports": "Называет себя",
  "apps.details.addedBy": "Кто добавил",
  "apps.details.newerKeeps": "Эта копия использует закреплённый манифест, пока вы её не обновите.",
  "apps.market.testedShort": "Проверен",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Подключено",
  "apps.connectedSection.intro": "Приложения и серверы, доступные вашим агентам. Агент пользуется ими, только когда вы разрешите это именно ему.",
  "apps.connectedSection.noApps": "Пока нет подключённых приложений. Подключите одно из маркетплейса ниже.",
};

const tr: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "Ayrıntılar",
  "apps.details.for": "{name} ayrıntıları",
  "apps.details.reports": "Bildirdiği ad",
  "apps.details.addedBy": "Ekleyen",
  "apps.details.newerKeeps": "Bu kopya, siz güncelleyene kadar sabitlenmiş bildirim dosyasını kullanır.",
  "apps.market.testedShort": "Test edildi",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "Bağlı",
  "apps.connectedSection.intro": "Ajanlarınızın erişebildiği uygulamalar ve sunucular. Bir ajan, ancak siz o ajana izin verdiğinizde birini kullanır.",
  "apps.connectedSection.noApps": "Henüz bağlı uygulama yok. Aşağıdaki pazar yerinden birini bağlayın.",
};

const zh: Record<Keys, string> = {
  // 7.2 Apps: a card shows a host or publisher; the whole address waits behind Details.
  "apps.details.show": "详情",
  "apps.details.for": "{name} 的详情",
  "apps.details.reports": "自报名称",
  "apps.details.addedBy": "添加者",
  "apps.details.newerKeeps": "在你更新之前，此副本会继续使用已固定的清单。",
  "apps.market.testedShort": "已测试",

  // 7.3 Apps: Connected (Composio accounts, added listings, custom servers) and the marketplace (the rest).
  "apps.connectedSection.title": "已连接",
  "apps.connectedSection.intro": "你的智能体可以访问的应用和服务器。只有在你为某个智能体允许后，它才会使用。",
  "apps.connectedSection.noApps": "还没有连接任何应用。请从下方的市场中连接一个。",
};

export const redesignP7Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
