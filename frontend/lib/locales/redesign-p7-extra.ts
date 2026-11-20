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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Sign in again",
  "apps.fix.signInAgainHint": "The server turned down its sign-in. Sign in again to continue.",
  "apps.fix.secretHint": "The server rejected the saved secret. Replace it and the server is tested again right away.",
  "apps.fix.duplicateHint": "Same name and address as another server. If this one is a leftover copy, remove it.",
  "apps.fix.removeDuplicate": "Remove duplicate",
  "apps.fix.removeDuplicateAria": "Remove duplicate {name}",
  "apps.fix.replaceTitle": "Replace the secret for {name}",
  "apps.fix.addTitle": "Add the secret for {name}",
  "apps.fix.secretBody": "It is saved encrypted, never shown again and never given to an agent. The server is tested as soon as it is saved.",
  "apps.fix.newSecret": "New secret",
  "apps.fix.secretHintField": "Paste the token or key the server's provider gave you.",
  "apps.fix.headerHint": "Sent in the {header} header.",
  "apps.fix.saveAndTest": "Save and test",
  "apps.fix.secretSavedToast": "Secret saved for {name}. Test passed: {tools} found.",
  "apps.fix.savedTestFailed": "The secret was saved, but the test failed",
  "apps.fix.signOutTitle": "Sign out of {name}?",
  "apps.fix.signOutBody": "The server turns off and its tool grants are cleared. To remove access completely, also remove lukethomas in that service's connected-apps settings.",
  "apps.fix.removeSecretTitle": "Remove the secret for {name}?",
  "apps.fix.removeSecretBody": "The server turns off and its tool grants are cleared. Add a secret and test it again before agents can use it.",
  "apps.fix.removeTokenTitle": "Remove the saved token for {name}?",
  "apps.fix.removeTokenBody": "Every agent's tool grants for this server are cleared. Save a token again to find its tools.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Erneut anmelden",
  "apps.fix.signInAgainHint": "Der Server hat die Anmeldung abgelehnt. Melde dich erneut an, um fortzufahren.",
  "apps.fix.secretHint": "Der Server hat das gespeicherte Geheimnis abgelehnt. Ersetze es, dann wird der Server sofort erneut getestet.",
  "apps.fix.duplicateHint": "Gleicher Name und gleiche Adresse wie ein anderer Server. Wenn dies eine übrig gebliebene Kopie ist, entferne sie.",
  "apps.fix.removeDuplicate": "Duplikat entfernen",
  "apps.fix.removeDuplicateAria": "Duplikat {name} entfernen",
  "apps.fix.replaceTitle": "Geheimnis für {name} ersetzen",
  "apps.fix.addTitle": "Geheimnis für {name} hinzufügen",
  "apps.fix.secretBody": "Es wird verschlüsselt gespeichert, nie wieder angezeigt und nie an einen Agenten gegeben. Der Server wird getestet, sobald es gespeichert ist.",
  "apps.fix.newSecret": "Neues Geheimnis",
  "apps.fix.secretHintField": "Füge das Token oder den Schlüssel ein, den du vom Anbieter des Servers bekommen hast.",
  "apps.fix.headerHint": "Wird im Header {header} gesendet.",
  "apps.fix.saveAndTest": "Speichern und testen",
  "apps.fix.secretSavedToast": "Geheimnis für {name} gespeichert. Test bestanden: {tools} gefunden.",
  "apps.fix.savedTestFailed": "Das Geheimnis wurde gespeichert, aber der Test ist fehlgeschlagen",
  "apps.fix.signOutTitle": "Von {name} abmelden?",
  "apps.fix.signOutBody": "Der Server wird ausgeschaltet und seine Werkzeugfreigaben werden gelöscht. Um den Zugriff ganz zu entfernen, entferne lukethomas auch in den Einstellungen für verbundene Apps dieses Dienstes.",
  "apps.fix.removeSecretTitle": "Geheimnis für {name} entfernen?",
  "apps.fix.removeSecretBody": "Der Server wird ausgeschaltet und seine Werkzeugfreigaben werden gelöscht. Füge ein Geheimnis hinzu und teste erneut, bevor Agenten ihn nutzen können.",
  "apps.fix.removeTokenTitle": "Gespeichertes Token für {name} entfernen?",
  "apps.fix.removeTokenBody": "Die Werkzeugfreigaben aller Agenten für diesen Server werden gelöscht. Speichere erneut ein Token, um seine Werkzeuge zu finden.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Volver a iniciar sesión",
  "apps.fix.signInAgainHint": "El servidor rechazó el inicio de sesión. Vuelve a iniciar sesión para continuar.",
  "apps.fix.secretHint": "El servidor rechazó el secreto guardado. Sustitúyelo y el servidor se vuelve a probar al momento.",
  "apps.fix.duplicateHint": "Mismo nombre y dirección que otro servidor. Si este es una copia sobrante, quítalo.",
  "apps.fix.removeDuplicate": "Quitar duplicado",
  "apps.fix.removeDuplicateAria": "Quitar duplicado {name}",
  "apps.fix.replaceTitle": "Sustituir el secreto de {name}",
  "apps.fix.addTitle": "Añadir el secreto de {name}",
  "apps.fix.secretBody": "Se guarda cifrado, no se vuelve a mostrar y nunca se da a un agente. El servidor se prueba en cuanto se guarda.",
  "apps.fix.newSecret": "Secreto nuevo",
  "apps.fix.secretHintField": "Pega el token o la clave que te dio el proveedor del servidor.",
  "apps.fix.headerHint": "Se envía en la cabecera {header}.",
  "apps.fix.saveAndTest": "Guardar y probar",
  "apps.fix.secretSavedToast": "Secreto guardado para {name}. Prueba superada: {tools} encontradas.",
  "apps.fix.savedTestFailed": "El secreto se guardó, pero la prueba falló",
  "apps.fix.signOutTitle": "¿Cerrar sesión en {name}?",
  "apps.fix.signOutBody": "El servidor se apaga y se borran sus permisos de herramientas. Para quitar el acceso del todo, quita también lukethomas en los ajustes de aplicaciones conectadas de ese servicio.",
  "apps.fix.removeSecretTitle": "¿Quitar el secreto de {name}?",
  "apps.fix.removeSecretBody": "El servidor se apaga y se borran sus permisos de herramientas. Añade un secreto y vuelve a probarlo antes de que los agentes puedan usarlo.",
  "apps.fix.removeTokenTitle": "¿Quitar el token guardado de {name}?",
  "apps.fix.removeTokenBody": "Se borran los permisos de herramientas de todos los agentes para este servidor. Guarda un token de nuevo para encontrar sus herramientas.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Se reconnecter",
  "apps.fix.signInAgainHint": "Le serveur a refusé la connexion. Reconnectez-vous pour continuer.",
  "apps.fix.secretHint": "Le serveur a refusé le secret enregistré. Remplacez-le et le serveur est testé à nouveau aussitôt.",
  "apps.fix.duplicateHint": "Même nom et même adresse qu’un autre serveur. S’il s’agit d’une copie oubliée, supprimez-la.",
  "apps.fix.removeDuplicate": "Supprimer le doublon",
  "apps.fix.removeDuplicateAria": "Supprimer le doublon {name}",
  "apps.fix.replaceTitle": "Remplacer le secret de {name}",
  "apps.fix.addTitle": "Ajouter le secret de {name}",
  "apps.fix.secretBody": "Il est enregistré chiffré, n’est plus jamais affiché et n’est jamais donné à un agent. Le serveur est testé dès l’enregistrement.",
  "apps.fix.newSecret": "Nouveau secret",
  "apps.fix.secretHintField": "Collez le jeton ou la clé fournis par le fournisseur du serveur.",
  "apps.fix.headerHint": "Envoyé dans l’en-tête {header}.",
  "apps.fix.saveAndTest": "Enregistrer et tester",
  "apps.fix.secretSavedToast": "Secret enregistré pour {name}. Test réussi : {tools} trouvés.",
  "apps.fix.savedTestFailed": "Le secret est enregistré, mais le test a échoué",
  "apps.fix.signOutTitle": "Se déconnecter de {name} ?",
  "apps.fix.signOutBody": "Le serveur est désactivé et ses autorisations d’outils sont effacées. Pour retirer complètement l’accès, retirez aussi lukethomas dans les réglages d’applications connectées de ce service.",
  "apps.fix.removeSecretTitle": "Supprimer le secret de {name} ?",
  "apps.fix.removeSecretBody": "Le serveur est désactivé et ses autorisations d’outils sont effacées. Ajoutez un secret et testez-le à nouveau avant que les agents puissent l’utiliser.",
  "apps.fix.removeTokenTitle": "Supprimer le jeton enregistré de {name} ?",
  "apps.fix.removeTokenBody": "Les autorisations d’outils de tous les agents pour ce serveur sont effacées. Enregistrez à nouveau un jeton pour trouver ses outils.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Accedi di nuovo",
  "apps.fix.signInAgainHint": "Il server ha rifiutato l’accesso. Accedi di nuovo per continuare.",
  "apps.fix.secretHint": "Il server ha rifiutato il segreto salvato. Sostituiscilo e il server viene subito testato di nuovo.",
  "apps.fix.duplicateHint": "Stesso nome e indirizzo di un altro server. Se questa è una copia rimasta, rimuovila.",
  "apps.fix.removeDuplicate": "Rimuovi duplicato",
  "apps.fix.removeDuplicateAria": "Rimuovi duplicato {name}",
  "apps.fix.replaceTitle": "Sostituisci il segreto di {name}",
  "apps.fix.addTitle": "Aggiungi il segreto di {name}",
  "apps.fix.secretBody": "Viene salvato cifrato, non viene più mostrato e non viene mai dato a un agente. Il server viene testato appena è salvato.",
  "apps.fix.newSecret": "Nuovo segreto",
  "apps.fix.secretHintField": "Incolla il token o la chiave che ti ha dato il fornitore del server.",
  "apps.fix.headerHint": "Inviato nell’intestazione {header}.",
  "apps.fix.saveAndTest": "Salva e testa",
  "apps.fix.secretSavedToast": "Segreto salvato per {name}. Test superato: {tools} trovati.",
  "apps.fix.savedTestFailed": "Il segreto è stato salvato, ma il test non è riuscito",
  "apps.fix.signOutTitle": "Uscire da {name}?",
  "apps.fix.signOutBody": "Il server si spegne e i suoi permessi sugli strumenti vengono cancellati. Per togliere del tutto l’accesso, rimuovi anche lukethomas nelle impostazioni delle app collegate di quel servizio.",
  "apps.fix.removeSecretTitle": "Rimuovere il segreto di {name}?",
  "apps.fix.removeSecretBody": "Il server si spegne e i suoi permessi sugli strumenti vengono cancellati. Aggiungi un segreto e testalo di nuovo prima che gli agenti possano usarlo.",
  "apps.fix.removeTokenTitle": "Rimuovere il token salvato di {name}?",
  "apps.fix.removeTokenBody": "I permessi sugli strumenti di tutti gli agenti per questo server vengono cancellati. Salva di nuovo un token per trovarne gli strumenti.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "もう一度サインイン",
  "apps.fix.signInAgainHint": "サーバーがサインインを拒否しました。続けるには、もう一度サインインしてください。",
  "apps.fix.secretHint": "保存したシークレットがサーバーに拒否されました。置き換えると、すぐにサーバーをもう一度テストします。",
  "apps.fix.duplicateHint": "別のサーバーと名前もアドレスも同じです。残ったコピーなら削除してください。",
  "apps.fix.removeDuplicate": "重複を削除",
  "apps.fix.removeDuplicateAria": "重複を削除: {name}",
  "apps.fix.replaceTitle": "{name} のシークレットを置き換える",
  "apps.fix.addTitle": "{name} のシークレットを追加",
  "apps.fix.secretBody": "暗号化して保存され、再表示されることも、エージェントに渡されることもありません。保存するとすぐにサーバーをテストします。",
  "apps.fix.newSecret": "新しいシークレット",
  "apps.fix.secretHintField": "サーバーの提供元から受け取ったトークンまたはキーを貼り付けてください。",
  "apps.fix.headerHint": "{header} ヘッダーで送信します。",
  "apps.fix.saveAndTest": "保存してテスト",
  "apps.fix.secretSavedToast": "{name} のシークレットを保存しました。テスト成功: {tools} が見つかりました。",
  "apps.fix.savedTestFailed": "シークレットは保存しましたが、テストに失敗しました",
  "apps.fix.signOutTitle": "{name} からサインアウトしますか?",
  "apps.fix.signOutBody": "サーバーはオフになり、ツールの許可は消去されます。アクセスを完全に取り消すには、そのサービスの接続済みアプリ設定でも lukethomas を削除してください。",
  "apps.fix.removeSecretTitle": "{name} のシークレットを削除しますか?",
  "apps.fix.removeSecretBody": "サーバーはオフになり、ツールの許可は消去されます。エージェントが使えるようにするには、シークレットを追加してもう一度テストしてください。",
  "apps.fix.removeTokenTitle": "{name} の保存済みトークンを削除しますか?",
  "apps.fix.removeTokenBody": "このサーバーに対するすべてのエージェントのツール許可が消去されます。ツールを探すには、もう一度トークンを保存してください。",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "다시 로그인",
  "apps.fix.signInAgainHint": "서버가 로그인을 거부했습니다. 계속하려면 다시 로그인하세요.",
  "apps.fix.secretHint": "서버가 저장된 비밀을 거부했습니다. 바꾸면 서버를 바로 다시 테스트합니다.",
  "apps.fix.duplicateHint": "다른 서버와 이름과 주소가 같습니다. 남은 사본이라면 제거하세요.",
  "apps.fix.removeDuplicate": "중복 제거",
  "apps.fix.removeDuplicateAria": "중복 제거: {name}",
  "apps.fix.replaceTitle": "{name}의 비밀 바꾸기",
  "apps.fix.addTitle": "{name}의 비밀 추가",
  "apps.fix.secretBody": "암호화되어 저장되며 다시 표시되거나 에이전트에게 전달되지 않습니다. 저장하는 즉시 서버를 테스트합니다.",
  "apps.fix.newSecret": "새 비밀",
  "apps.fix.secretHintField": "서버 제공자에게 받은 토큰이나 키를 붙여 넣으세요.",
  "apps.fix.headerHint": "{header} 헤더로 전송됩니다.",
  "apps.fix.saveAndTest": "저장하고 테스트",
  "apps.fix.secretSavedToast": "{name}의 비밀을 저장했습니다. 테스트 통과: {tools}를 찾았습니다.",
  "apps.fix.savedTestFailed": "비밀은 저장했지만 테스트에 실패했습니다",
  "apps.fix.signOutTitle": "{name}에서 로그아웃할까요?",
  "apps.fix.signOutBody": "서버가 꺼지고 도구 허용이 지워집니다. 접근을 완전히 없애려면 그 서비스의 연결된 앱 설정에서도 lukethomas를 제거하세요.",
  "apps.fix.removeSecretTitle": "{name}의 비밀을 제거할까요?",
  "apps.fix.removeSecretBody": "서버가 꺼지고 도구 허용이 지워집니다. 에이전트가 쓰려면 비밀을 추가하고 다시 테스트하세요.",
  "apps.fix.removeTokenTitle": "{name}의 저장된 토큰을 제거할까요?",
  "apps.fix.removeTokenBody": "이 서버에 대한 모든 에이전트의 도구 허용이 지워집니다. 도구를 찾으려면 토큰을 다시 저장하세요.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Opnieuw inloggen",
  "apps.fix.signInAgainHint": "De server heeft de aanmelding geweigerd. Log opnieuw in om verder te gaan.",
  "apps.fix.secretHint": "De server heeft het opgeslagen geheim geweigerd. Vervang het en de server wordt meteen opnieuw getest.",
  "apps.fix.duplicateHint": "Dezelfde naam en hetzelfde adres als een andere server. Is dit een overgebleven kopie, verwijder hem dan.",
  "apps.fix.removeDuplicate": "Duplicaat verwijderen",
  "apps.fix.removeDuplicateAria": "Duplicaat {name} verwijderen",
  "apps.fix.replaceTitle": "Geheim van {name} vervangen",
  "apps.fix.addTitle": "Geheim voor {name} toevoegen",
  "apps.fix.secretBody": "Het wordt versleuteld opgeslagen, nooit meer getoond en nooit aan een agent gegeven. De server wordt getest zodra het is opgeslagen.",
  "apps.fix.newSecret": "Nieuw geheim",
  "apps.fix.secretHintField": "Plak het token of de sleutel die je van de aanbieder van de server hebt gekregen.",
  "apps.fix.headerHint": "Verzonden in de header {header}.",
  "apps.fix.saveAndTest": "Opslaan en testen",
  "apps.fix.secretSavedToast": "Geheim voor {name} opgeslagen. Test geslaagd: {tools} gevonden.",
  "apps.fix.savedTestFailed": "Het geheim is opgeslagen, maar de test is mislukt",
  "apps.fix.signOutTitle": "Afmelden bij {name}?",
  "apps.fix.signOutBody": "De server gaat uit en zijn toolrechten worden gewist. Verwijder lukethomas ook in de instellingen voor verbonden apps van die dienst om de toegang helemaal in te trekken.",
  "apps.fix.removeSecretTitle": "Geheim van {name} verwijderen?",
  "apps.fix.removeSecretBody": "De server gaat uit en zijn toolrechten worden gewist. Voeg een geheim toe en test opnieuw voordat agents hem kunnen gebruiken.",
  "apps.fix.removeTokenTitle": "Opgeslagen token van {name} verwijderen?",
  "apps.fix.removeTokenBody": "De toolrechten van alle agents voor deze server worden gewist. Sla opnieuw een token op om de tools te vinden.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Zaloguj się ponownie",
  "apps.fix.signInAgainHint": "Serwer odrzucił logowanie. Zaloguj się ponownie, aby kontynuować.",
  "apps.fix.secretHint": "Serwer odrzucił zapisany sekret. Zamień go, a serwer zostanie od razu przetestowany ponownie.",
  "apps.fix.duplicateHint": "Ta sama nazwa i adres co inny serwer. Jeśli to pozostała kopia, usuń ją.",
  "apps.fix.removeDuplicate": "Usuń duplikat",
  "apps.fix.removeDuplicateAria": "Usuń duplikat {name}",
  "apps.fix.replaceTitle": "Zamień sekret serwera {name}",
  "apps.fix.addTitle": "Dodaj sekret serwera {name}",
  "apps.fix.secretBody": "Jest zapisywany w postaci zaszyfrowanej, nigdy więcej nie jest pokazywany ani przekazywany agentowi. Serwer zostanie przetestowany zaraz po zapisaniu.",
  "apps.fix.newSecret": "Nowy sekret",
  "apps.fix.secretHintField": "Wklej token lub klucz od dostawcy serwera.",
  "apps.fix.headerHint": "Wysyłany w nagłówku {header}.",
  "apps.fix.saveAndTest": "Zapisz i przetestuj",
  "apps.fix.secretSavedToast": "Zapisano sekret serwera {name}. Test zaliczony: znaleziono {tools}.",
  "apps.fix.savedTestFailed": "Sekret zapisano, ale test się nie powiódł",
  "apps.fix.signOutTitle": "Wylogować z {name}?",
  "apps.fix.signOutBody": "Serwer zostanie wyłączony, a jego uprawnienia do narzędzi wyczyszczone. Aby całkowicie odebrać dostęp, usuń też lukethomas w ustawieniach połączonych aplikacji tej usługi.",
  "apps.fix.removeSecretTitle": "Usunąć sekret serwera {name}?",
  "apps.fix.removeSecretBody": "Serwer zostanie wyłączony, a jego uprawnienia do narzędzi wyczyszczone. Dodaj sekret i przetestuj ponownie, zanim agenci będą mogli z niego korzystać.",
  "apps.fix.removeTokenTitle": "Usunąć zapisany token serwera {name}?",
  "apps.fix.removeTokenBody": "Uprawnienia wszystkich agentów do narzędzi tego serwera zostaną wyczyszczone. Zapisz token ponownie, aby znaleźć jego narzędzia.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Entrar novamente",
  "apps.fix.signInAgainHint": "O servidor recusou o login. Entre novamente para continuar.",
  "apps.fix.secretHint": "O servidor recusou o segredo salvo. Substitua-o e o servidor é testado de novo na hora.",
  "apps.fix.duplicateHint": "Mesmo nome e endereço de outro servidor. Se este for uma cópia que sobrou, remova-o.",
  "apps.fix.removeDuplicate": "Remover duplicado",
  "apps.fix.removeDuplicateAria": "Remover duplicado {name}",
  "apps.fix.replaceTitle": "Substituir o segredo de {name}",
  "apps.fix.addTitle": "Adicionar o segredo de {name}",
  "apps.fix.secretBody": "Ele é salvo criptografado, nunca mais aparece e nunca é dado a um agente. O servidor é testado assim que ele é salvo.",
  "apps.fix.newSecret": "Novo segredo",
  "apps.fix.secretHintField": "Cole o token ou a chave que o provedor do servidor forneceu.",
  "apps.fix.headerHint": "Enviado no cabeçalho {header}.",
  "apps.fix.saveAndTest": "Salvar e testar",
  "apps.fix.secretSavedToast": "Segredo salvo para {name}. Teste aprovado: {tools} encontradas.",
  "apps.fix.savedTestFailed": "O segredo foi salvo, mas o teste falhou",
  "apps.fix.signOutTitle": "Sair de {name}?",
  "apps.fix.signOutBody": "O servidor é desligado e as permissões de ferramentas dele são apagadas. Para remover o acesso por completo, remova também o lukethomas nas configurações de apps conectados desse serviço.",
  "apps.fix.removeSecretTitle": "Remover o segredo de {name}?",
  "apps.fix.removeSecretBody": "O servidor é desligado e as permissões de ferramentas dele são apagadas. Adicione um segredo e teste de novo antes que os agentes possam usá-lo.",
  "apps.fix.removeTokenTitle": "Remover o token salvo de {name}?",
  "apps.fix.removeTokenBody": "As permissões de ferramentas de todos os agentes para este servidor são apagadas. Salve um token de novo para encontrar as ferramentas dele.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Войти снова",
  "apps.fix.signInAgainHint": "Сервер отклонил вход. Войдите снова, чтобы продолжить.",
  "apps.fix.secretHint": "Сервер отклонил сохранённый секрет. Замените его, и сервер сразу проверится снова.",
  "apps.fix.duplicateHint": "То же имя и адрес, что у другого сервера. Если это оставшаяся копия, удалите её.",
  "apps.fix.removeDuplicate": "Удалить дубликат",
  "apps.fix.removeDuplicateAria": "Удалить дубликат {name}",
  "apps.fix.replaceTitle": "Замена секрета для {name}",
  "apps.fix.addTitle": "Секрет для {name}",
  "apps.fix.secretBody": "Он хранится в зашифрованном виде, больше не показывается и никогда не передаётся агенту. Сервер проверяется сразу после сохранения.",
  "apps.fix.newSecret": "Новый секрет",
  "apps.fix.secretHintField": "Вставьте токен или ключ, выданный поставщиком сервера.",
  "apps.fix.headerHint": "Передаётся в заголовке {header}.",
  "apps.fix.saveAndTest": "Сохранить и проверить",
  "apps.fix.secretSavedToast": "Секрет для {name} сохранён. Проверка пройдена: найдено {tools}.",
  "apps.fix.savedTestFailed": "Секрет сохранён, но проверка не прошла",
  "apps.fix.signOutTitle": "Выйти из {name}?",
  "apps.fix.signOutBody": "Сервер выключится, а его разрешения на инструменты будут сброшены. Чтобы полностью убрать доступ, удалите lukethomas и в настройках подключённых приложений этого сервиса.",
  "apps.fix.removeSecretTitle": "Удалить секрет для {name}?",
  "apps.fix.removeSecretBody": "Сервер выключится, а его разрешения на инструменты будут сброшены. Добавьте секрет и проверьте сервер снова, прежде чем агенты смогут им пользоваться.",
  "apps.fix.removeTokenTitle": "Удалить сохранённый токен для {name}?",
  "apps.fix.removeTokenBody": "Разрешения всех агентов на инструменты этого сервера будут сброшены. Сохраните токен снова, чтобы найти его инструменты.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "Yeniden oturum aç",
  "apps.fix.signInAgainHint": "Sunucu oturum açmayı reddetti. Devam etmek için yeniden oturum açın.",
  "apps.fix.secretHint": "Sunucu kayıtlı gizli anahtarı reddetti. Değiştirdiğinizde sunucu hemen yeniden test edilir.",
  "apps.fix.duplicateHint": "Başka bir sunucuyla aynı ad ve adres. Bu artık kalmış bir kopyaysa kaldırın.",
  "apps.fix.removeDuplicate": "Kopyayı kaldır",
  "apps.fix.removeDuplicateAria": "Kopyayı kaldır: {name}",
  "apps.fix.replaceTitle": "{name} için gizli anahtarı değiştir",
  "apps.fix.addTitle": "{name} için gizli anahtar ekle",
  "apps.fix.secretBody": "Şifrelenerek kaydedilir, bir daha gösterilmez ve hiçbir ajana verilmez. Kaydedilir kaydedilmez sunucu test edilir.",
  "apps.fix.newSecret": "Yeni gizli anahtar",
  "apps.fix.secretHintField": "Sunucunun sağlayıcısının verdiği belirteci veya anahtarı yapıştırın.",
  "apps.fix.headerHint": "{header} başlığında gönderilir.",
  "apps.fix.saveAndTest": "Kaydet ve test et",
  "apps.fix.secretSavedToast": "{name} için gizli anahtar kaydedildi. Test geçti: {tools} bulundu.",
  "apps.fix.savedTestFailed": "Gizli anahtar kaydedildi ancak test başarısız oldu",
  "apps.fix.signOutTitle": "{name} oturumu kapatılsın mı?",
  "apps.fix.signOutBody": "Sunucu kapanır ve araç izinleri temizlenir. Erişimi tamamen kaldırmak için o hizmetin bağlı uygulamalar ayarlarından da lukethomas'ı kaldırın.",
  "apps.fix.removeSecretTitle": "{name} için gizli anahtar kaldırılsın mı?",
  "apps.fix.removeSecretBody": "Sunucu kapanır ve araç izinleri temizlenir. Ajanların kullanabilmesi için gizli anahtar ekleyip yeniden test edin.",
  "apps.fix.removeTokenTitle": "{name} için kayıtlı belirteç kaldırılsın mı?",
  "apps.fix.removeTokenBody": "Tüm ajanların bu sunucu için araç izinleri temizlenir. Araçlarını bulmak için yeniden bir belirteç kaydedin.",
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

  // 7.4 Apps: a clear status and a fix button (Replace secret, Sign in again, Test again), and confirmations.
  "apps.fix.signInAgain": "重新登录",
  "apps.fix.signInAgainHint": "服务器拒绝了登录。请重新登录以继续。",
  "apps.fix.secretHint": "服务器拒绝了已保存的密钥。替换后会立即重新测试服务器。",
  "apps.fix.duplicateHint": "与另一台服务器的名称和地址相同。如果这是遗留的副本，请将其移除。",
  "apps.fix.removeDuplicate": "移除重复项",
  "apps.fix.removeDuplicateAria": "移除重复项 {name}",
  "apps.fix.replaceTitle": "替换 {name} 的密钥",
  "apps.fix.addTitle": "添加 {name} 的密钥",
  "apps.fix.secretBody": "它会加密保存，不会再次显示，也不会交给任何智能体。保存后会立即测试服务器。",
  "apps.fix.newSecret": "新密钥",
  "apps.fix.secretHintField": "粘贴服务器提供方给你的令牌或密钥。",
  "apps.fix.headerHint": "通过 {header} 请求头发送。",
  "apps.fix.saveAndTest": "保存并测试",
  "apps.fix.secretSavedToast": "已保存 {name} 的密钥。测试通过：找到 {tools}。",
  "apps.fix.savedTestFailed": "密钥已保存，但测试失败",
  "apps.fix.signOutTitle": "要退出 {name} 吗？",
  "apps.fix.signOutBody": "服务器会关闭，其工具授权会被清除。要彻底移除访问权限，还需在该服务的已连接应用设置中移除 lukethomas。",
  "apps.fix.removeSecretTitle": "要移除 {name} 的密钥吗？",
  "apps.fix.removeSecretBody": "服务器会关闭，其工具授权会被清除。添加密钥并重新测试后，智能体才能使用它。",
  "apps.fix.removeTokenTitle": "要移除 {name} 已保存的令牌吗？",
  "apps.fix.removeTokenBody": "所有智能体对此服务器的工具授权都会被清除。请重新保存令牌以查找其工具。",
};

export const redesignP7Messages = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
