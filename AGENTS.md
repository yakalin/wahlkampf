# AGENTS.md – Wahlkampf (gamifizierte Bundestags-App)

Diese Datei ist der Einstiegspunkt für neue (KI-)Sessions. Sie fasst Vision, Entscheidungen, Architektur,
Arbeitsweise und offenen Stand zusammen. Ausführlicher: `docs/PLAN.md` (Ursprungsplan), `docs/AGENT-BRIEFING.md`
(Briefing für Sub-Agents, Runden 1–3), `docs/IMPORT-ABSTIMMUNGEN.md`, `README.md`.

---

## 1. Projekt in Kürze

**„Wahlkampf – Politik erleben“** (Wortspiel: Wahl-*Kampf*): Web-App zur politischen Bildung für eine **politische Weiterbildungsakademie**.
Kombination aus Wahl-O-Mat (Thesen → Übereinstimmung mit Parteien), virtuellem Rundgang durch einen stilisierten
3D-Bundestag und Kahoot-artigem Gruppenmodus. Abschluss: humorvoller 3D-Arcade-Wahlkampf der Kandidat:innen
(„Showdown“ ist der interne Code-/Routenname) als **Grand Reveal** vor der transparenten Auswertung.
Erscheinungsbild seit Runde 5: Comic-/Pop-Art (helle Papierfläche, Ben-Day-Punktraster, dicke Tinte-Konturen,
harte Versatzschatten, CMYK-Akzente Gelb/Cyan/Magenta; Schriften Bangers + Comic Neue, Arcade Press Start 2P).

Ablauf Solo: Startseite (Vorplatz) → Eingangshalle mit Türen → 9 Themenräume (filmisches Intro → Wissensquiz →
Thesen) → Einzug in den Plenarsaal → Wahlkampf → Auswertung (Anzeigetafel im Plenarsaal).
Ablauf Gruppe: Host (Beamer) erstellt Session (Code + QR), Teilnehmende antworten am Handy; je Raum Intro → Quiz
(mit Rangliste) → These → anonyme Verteilung → Diskussion (→ optional Revote) … → Wahlkampf → Gruppenauswertung.

### Nicht verhandelbare Grundsätze
- **Keine Wahlempfehlung**, politisch neutral, Beutelsbacher Konsens (Überwältigungsverbot, Kontroversität).
- Fakten / Forderungen / Einordnungen getrennt kennzeichnen (`kind: fact|demand|interpretation|context`); jede
  Faktenangabe und jede Parteiposition braucht eine Quelle.
- Datenschutz (politische Meinung = Art. 9 DSGVO): Solo nur `localStorage`; Gruppe nur RAM, automatische Löschung,
  **Nicknames nie mit Meinungsantworten verknüpft** an Clients senden, Verteilungen erst ab `minGroupSize` (k-Anonymität).
- Der Wahlkampf (intern „Showdown“) ist reine Visualisierung: Ausgang/Platzierung kommt **ausschließlich** aus den Übereinstimmungswerten
  (deterministisches Script), Physik/Animation ist nur Optik. Gleiche Behandlung aller Figuren (gleich viele Moves,
  gleich aufwendige Sieger-Animationen). Keine erfundenen Zitate realer Personen, kein Blut, keine Ideologie-Symbole.
- **Kein Bundesadler/Bundeswappen** (rechtlich geschützt); Reichstag nur „inspiriert von“, kein exakter Nachbau.
  Keine Nachbauten existierender Spiele/Figuren.
- UI-Sprache **Deutsch, du-Form**, sachlich-freundlich. Barrierearm (Tastatur, ARIA, `prefers-reduced-motion` → 2D).
- Inhalte müssen **ohne Code-Änderung** pflegbar sein (YAML im Content-Pack).

### Entscheidungen des Auftraggebers (chronologisch)
1. Kontext: politische Weiterbildungsakademie. Tech-Stack: „was am besten passt“ (siehe unten).
2. Showdown-Figuren: **Kanzler-/Spitzenkandidat:innen als Karikaturen** (Merz, Weidel, Scholz, Habeck, Reichinnek),
   „Nur Logos“-Modus als Fallback umschaltbar.
3. Datenquellen: **Wahlprogramme UND namentliche Abstimmungen** (abgeordnetenwatch.de), getrennt ausgewiesen.
4. Parteien lagen zu nah beieinander → mehr, **trennschärfere Thesen** nach Wahl-O-Mat-Vorbild (umgesetzt, s. u.).
5. **Gruppensession max. 15–30 min** → Gruppe nutzt standardmäßig nur Kernthesen, Revote aus, Diskussion 60 s.
6. 3D: **Option C** – stilisierter 3D-Bundestag mit **geführter Kamerafahrt** (keine freie Steuerung), HTML-Overlays.
7. 3D-Assets: **Code-Geometrie + CC0** (keine Designer-Modelle).
8. Showdown vor den Ergebnissen; echte **Echtzeit-Rauferei** mit Ragdoll-Physik; Sieger steht am Ende triumphierend;
   **individuelle lustige Sieger-Animation** je Kandidat:in.
9. Die inhaltliche Datenprüfung (`[PRÜFEN]`-Stellen) macht der Auftraggeber selbst später.

---

## 2. Befehle

```bash
pnpm install
pnpm dev                 # Content bauen, Web (http://localhost:5173, proxied /socket.io → :3001) + Server (:3001)
pnpm content:build       # YAML → apps/web/public/content/<pack>.json (+ index.json)
pnpm content:validate    # nur prüfen (CI)
pnpm content:report      # Trennschärfe-Bericht (Spiegel-Matrix + Warnungen), alle Thesen + Kernthesen
pnpm test                # Vitest (215 Tests: Pakete, Server inkl. Socket-Integration, Timeline-Invarianten, Hallen-Layout)
pnpm typecheck           # tsc in allen Paketen
pnpm e2e                 # Playwright (System-Chromium, baut & startet Server auf :3111 bzw. $E2E_PORT; Solo + Gruppe)
pnpm build && pnpm start # Produktion: Server liefert SPA + Socket.IO auf :3001
docker build -t wahlkampf . && docker run -p 3001:3001 wahlkampf
pnpm tsx scripts/import-votes.ts --list [--search <text>]          # Abstimmungen auflisten
pnpm tsx scripts/import-votes.ts --poll <id> --pack btw2025         # → content/imports/btw2025/
```

**Visuelle Prüfung** (wichtig bei 3D-Arbeit – Screenshots ansehen und iterieren):
```bash
pnpm build && PORT=3077 node apps/server/dist/index.js &   # danach Prozess wieder beenden
node scripts/dev/screenshot.mjs http://localhost:3077 /tmp/shots 1400 900 "goto:/|6000" shot:home
# Solo-Zustand setzen: "js:localStorage.setItem('plenum-solo-v1', JSON.stringify({state:{…}, version:2}))"
```
Headless nutzt SwiftShader (langsam, aber WebGL vorhanden). Animationen mit `motion` laufen in
`--virtual-time-budget`-Screenshots NICHT ab → immer das CDP-Skript mit Echtzeit verwenden.

---

## 3. Stack & Versionen (mit Fallstricken)

- pnpm 12 Monorepo (`pnpm-workspace.yaml`, `allowBuilds: esbuild`), TypeScript **~6.0** strict
  (`noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `allowImportingTsExtensions`), ESM. Pakete exportieren
  TS-Quellen direkt (`main: src/index.ts`), Import per `@wk/<name>`.
- Web: React 19, Vite 8, Tailwind v4 (Tokens in `apps/web/src/styles.css` → Klassen `bg-surface`, `text-muted`,
  `text-accent`, `ring-line`, `font-display`, `font-arcade` …), React Router 7 (`from 'react-router'`), Zustand 5,
  `motion` (`motion/react`), selbst gehostete Fonts via `@fontsource` (Bangers als Comic-Display, Comic Neue für
  Fließtext, Inter als Fallback, Press Start 2P für Arcade-Texte; Fraunces bleibt für die Victory-Vorschau).
- 3D: `three` **~0.187 (gepinnt, wegen Peer-Dep von postprocessing)**, `@react-three/fiber` 9, `drei` 10,
  `@react-three/rapier` 2, `@react-three/postprocessing` 3. PixiJS 8 nur noch für den 2D-Showdown-Fallback.
- Server: Node 24, Fastify 5, Socket.IO 4, `@fastify/static` 11, Build per esbuild.
- Tests: Vitest 4, Playwright (`playwright.config.ts`, `CHROMIUM_PATH` oder `/etc/profiles/per-user/yakalin/bin/chromium`).

**Bekannte Workarounds – nicht „aufräumen“, ohne es zu testen:**
- `WorldCanvas` nutzt `createRoot` aus `@react-three/fiber` statt `<Canvas>`: `<Canvas>` blieb im Produktions-Build
  (R3F 9.8 + React 19.3) am Suspense-Gate hängen. Der Showdown hat einen eigenen Canvas.
- 3D-Texte (drei `<Text>`/troika) nutzen lokale **DejaVu-TTFs** (`apps/web/public/assets/3d/fonts/`, siehe
  `CREDITS.md`) – die @fontsource-WOFF2-Variable-Fonts lassen sich von troika nicht parsen.
- `#main` bekommt in 3D `will-change: transform` (Overlay-Übergänge) → ist Containing-Block für `position: fixed`.
  Vollflächige Effekte daher an `.wk-world-layer` hängen (z. B. Landing-Scrim via `html.wk-landing`).
- Showdown-Chunk (Wahlkampf) ist ~945 KB gzip (Rapier-WASM). Wird nur in `/plenarsaal`, `/showdown` und `/host`
  geladen, nicht auf Teilnehmer-Handys (`/play`).

---

## 4. Struktur & wichtige Dateien

```
apps/web/src/
  App.tsx                     Routen (lazy) + persistente <WorldCanvas/> hinter allen Routen
  ui/index.tsx                Basis-UI: Page, Card, Button, ButtonLink, ProgressBar, KindBadge, SourceRef, AnswerScale, DraftBanner
  lib/content.tsx             ContentProvider/useContent() – lädt /content/<pack>.json
  lib/soloStore.ts            useSolo() (localStorage 'plenum-solo-v1', v2): answers, weights, completedTopics,
                              quizPoints, tourOrder, thesisSet ('core'|'all'), showdownSeen
  lib/socket.ts               typisierter Socket.IO-Client, emitAck, Resume-Tokens (sessionStorage)
  routes/                     Landing, Hall(/tour), Room(/raum/:topicId), Plenary(/plenarsaal), Results(/ergebnis),
                              Methodik, Quellen, Datenschutz, Host, Join(/join/:code?), Play, Showdown(/showdown)
  features/world3d/           3D-Tour: store.ts (useWorld, Station, useStation), WorldCanvas, World, CameraRig
                              (Catmull-Rom, Bogenlänge), transition.ts (useTravelNavigate/travelTo, useArrived,
                              TravelLink), Entrance, Hall, Room3D, props, Plenary, layout.ts, plenaryLayout.ts, world.css
  features/plenary3d/         EIN gemeinsamer Plenarsaal (PlenaryHall {quality, ring?, crowd?}, layout.ts,
                              Vorschau: /plenary-preview.html?cam=0..5)
  features/showdown3d/        3D-Showdown: ShowdownStage (Props in types.ts = feste Schnittstelle), Showdown3DPlayer,
                              StageScene, stage.ts (Timeline-getriebene Welt), Caricature, rig/moves, Ragdoll,
                              VictoryStage, Particles, resolve.ts (WebGL-/Qualitätserkennung)
  features/showdown/          2D-Fallback (PixiJS Arena, ShowdownPlayer), ReducedSequence, ResultBoard, sfx.ts
                              (prozedurale WebAudio-SFX), commentary.ts (CommentaryPicker, ohne Wiederholung)
  features/intro-player/      IntroPlayer (Szenen title/text/stat/chart/positions, Autoplay, Untertitel/Transkript)
  features/questions/         QuizCard, ThesisCard
  features/hall, room/        2D-Türen, Tour-Logik (tour.ts), TopicComplete
  features/results/           PartyMatchBars, TopicHeatmap, ThesisBreakdown, QuizSummary (auch für Gruppe genutzt)
  features/group-host/        HostSetup (Zeitschätzung), HostLobby (QR), HostStage, HostQuiz/Thesis/Reveal/
                              Discussion, HostShowdown (eingebettete ShowdownStage), HostSummary
  features/group-player/      PlayerScreens/Quiz/Thesis/Result (persönliches Ergebnis nur lokal)
apps/server/src/
  index.ts                    Fastify + Socket.IO, createServer({contentDir, port}), Rate-Limit, SPA-Fallback
  sessions/Session.ts         State-Machine über buildPlan, Antworten (RAM), Quizpunkte, Leaderboard, Reconnect
  sessions/SessionManager.ts  Codes, Tokens, TTL (4 h inaktiv / 30 min nach Ende)
  aggregation/aggregate.ts    HostAggregate inkl. k-Anonymität, Shifts, groupMatches (ab Phase showdown)
packages/
  content-schema/             Zod-Schemas + Typen, validate.ts (Querverweise, Regeln), discrimination.ts (Trennschärfe)
  matching/                   computeMatches/computeGroupMatches/distribution – Methodik (siehe Kopfkommentar)
  protocol/                   Socket-Events, Phasen, SessionOptions, buildPlan, selectTheses,
                              estimateDurationSeconds, quizPoints, estimateCorrectness
  game-logic/                 buildShowdownScript (Ausgang), buildBrawlTimeline + hpAt (Echtzeit-Rauferei),
                              fromPartyMatches/fromGroupMatches
content/
  packs/btw2025/              pack.yaml, parties/, fighters/ (appearance, victory, catchphrases), topics/ (Intro-
                              Szenen), theses/, quiz/, positions/, sources/, showdown/commentary.yaml
  drafts/btw2025-kandidaten.yaml   Pool von ~60 Kandidatenthesen (nicht im Bundle)
  imports/btw2025/            importierte Abstimmungen (redaktionell prüfen, dann ins Pack verschieben + verknüpfen)
scripts/                      build-content.ts, import-votes.ts (+Test), dev/screenshot.mjs
e2e/                          solo.spec.ts, group.spec.ts (inkl. Datenschutz-Check: keine Nicknames im Host-DOM)
```

---

## 5. Kernlogik

**Matching** (`packages/matching`): Nutzer u ∈ {+2…−2}, übersprungen zählt nicht. Partei p: Programm agree=+2,
neutral=0, disagree=−2, no_statement=zählt nicht; Abstimmung = (Ja−Nein)/(Ja+Nein+Enthaltung)·2 mit Polarität,
Mittelwert über Abstimmungen. Punkte = 4 − |u − p|, „wichtig“ ×2, Prozent = Σ/Σmax. Programm und Abstimmungen
werden **getrennt** ausgewiesen. Neutral-Antworten ergeben 50 % für alle – Unterschiede entstehen vor allem durch
die Thesenauswahl, nicht durch die Formel (Formel bewusst NICHT künstlich spreizen).

**Trennschärfe** (`pnpm content:report`): Spiegel-Matrix („antwortet exakt wie Partei X → % bei Y“), Ziele:
jedes Parteienpaar unterscheidet sich bei ≥ 25 % aller Thesen (Kern: ≥ 20 %), max. 4 (Kern: 2) Thesen mit
identischem Lager-Muster, keine These ohne Unterschied. Aktuell: 9 Räume, 45 Thesen, 18 Kernthesen (2/Raum),
**keine Warnungen** (SPD/Grüne knapp: 26,7 %, hängt u. a. an europa-04 Mercosur). Außerdem redaktionelle Hinweise
(`contentLint`: Balance Pro/Contra, Suggestivfragen, fehlende Leitfragen) – aktuell keine. Regeln: jedes Sachthema nur einmal, Thesen thematisch im richtigen Raum, keine bereits
geltende Rechtslage als Forderung, Positiv-/Negativformulierungen mischen.

**Sessions** (`packages/protocol` + Server): Plan = lobby → je Thema [intro → (quiz → quiz-reveal)* → je These
(thesis r1 → reveal r1 → discussion → (thesis r2 → reveal r2)?)] → **showdown → summary** → ended.
Defaults: `thesisSet: 'core'`, `revote: false`, `discussionSeconds: 60`, `discussionMethod: 'open'`, `minGroupSize: 5`,
`quiz: true`; Host-Vorauswahl der Themen: `pack.default_topics`.

**Wahlkampf (Showdown)**: `buildShowdownScript` (Ausgang, K.O.-Reihenfolge = Gesamtranking, Gleichstand =
„KOALITIONSVERHANDLUNGEN!“) → `buildBrawlTimeline` verteilt den Schaden je Runde auf viele Austausche; HUD liest
ausschließlich `hpAt()`. Invarianten sind getestet (`packages/game-logic/src/timeline.test.ts`). Seed variiert pro
Abspielen (Solo: `plenum-solo-<timestamp>`, Gruppe: `plenum-group-<code>`) → andere Choreografie, gleicher Ausgang.
Fallbacks: kein WebGL → 2D-PixiJS, Reduced Motion → statische Rundenkarten; `onFinished` wird immer aufgerufen.

---

## 6. Feste Schnittstellen (nur bewusst ändern, alle Nutzer anpassen)

`packages/content-schema` (Schemas/Typen), `packages/matching`, `packages/protocol`, `apps/web/src/ui/index.tsx`,
`lib/content.tsx`, `lib/soloStore.ts`, `features/world3d/store.ts` + `useStation.ts`,
`features/showdown3d/types.ts` (`ShowdownStageProps`), `features/plenary3d/PlenaryHall.tsx` (Props) + `layout.ts`
(Ursprung = Ring-Mitte, −Z = Präsidium). Nach Schemaänderungen: Test-Fixtures in `packages/*/src/*.test.ts` und
`apps/server/src/testing/fixture.ts` mitziehen.

---

## 7. Arbeitsweise mit Sub-Agents

Der Auftraggeber möchte, dass größere Teilaufgaben an **DeepSeek-Subagents** gehen:
Modell `opencode-go/deepseek-v4.1-flash` (Agent-Typ `general`).

**Nur dort Subagents einsetzen, wo es sich lohnt.** Kleine, überschaubare Aufgaben direkt selbst erledigen –
z. B. einzelne Bugfixes, kleine UI-/CSS-Korrekturen, eine neue Option, Textänderungen, Specs/Doku, Änderungen in
wenigen Dateien. Ein Subagent kostet Briefing, Einarbeitung und Nachprüfung; das lohnt sich nur bei:
- umfangreichen, klar abgrenzbaren Paketen (z. B. ein neuer 3D-Raum, eine große Komponente, viel Content),
- mehreren unabhängigen Teilaufgaben, die parallel laufen können,
- langen Iterationen mit visueller Prüfung (Screenshots), die viel Kontext verbrauchen würden.
Im Zweifel: selbst machen, wenn es voraussichtlich schneller geht als Briefing + Prüfung.

Bewährtes Vorgehen, wenn Subagents sinnvoll sind:
1. Gemeinsame Grundlagen/Schnittstellen selbst bauen und committen (Schema, Protokoll, Stubs mit stabilen Props).
2. `docs/AGENT-BRIEFING.md` um einen Abschnitt „Runde N“ ergänzen (Feedback, Entscheidungen, neue Schnittstellen).
3. Agents parallel starten, jeder mit **klar abgegrenztem Datei-Besitz**, „nicht committen“, Abschluss-Checks
   (typecheck/test/build/e2e) und – bei UI/3D – Pflicht zur **visuellen Selbstprüfung per Screenshot**.
4. Ergebnisse selbst prüfen (Tests, Screenshots ansehen, Inhalte lesen!), dann pro Agent committen.
   Erfahrung: Content-Agents optimieren Kennzahlen notfalls mit unpassenden/doppelten Thesen → Inhalte immer lesen.

Commits: kleine, thematische Commits auf `main`, deutsche Commit-Messages.

---

## 8. Stand (Runde 12) & offene Punkte

Runde 12 (erledigt): **Drei neue Räume + gestufte Diskussion** (Specs `docs/SPEC-NEUE-RAEUME.md`,
`docs/SPEC-DISKUSSION.md`, Briefing Runde 12). Neue Räume `wohnen` (inkl. verschobener Vergesellschaftungs-These
`wohnen-05`; Rente bekam `rente-06`), `gesundheit`, `europa` – Content je Raum in eigenen Dateien
(`topics|theses|positions|quiz|sources|easy/<id>.yaml`), 3D je Raum in `world3d/rooms/topics/<id>.tsx`
(Requisiten, Ambiente, `<ID>_SPEC`); `propVariantForTopic` ordnet neue Räume vor den alten Regeln zu. Halle für 6–9
Türen (Variante A: 15° Abstand, ab 7 Türen Bogen nach links versetzt – rechte Tür ≤ 52°, ≥ 22° Abstand zum
Plenar-Portal bei 74°, 9 Türen: −68° … +52°; Hallenkamera blickt zur Bogenmitte, `hallCameraPreset`; Korridore
gestaffelt 24/34 m; Hallen-FOV nach Türzahl, `layout.test.ts`). Themenfarben: Migration Fuchsia (vorher Violett,
zu nah an Rente-Blau), Wohnen Ziegelrot, Gesundheit Grasgrün, Europa Pink. Wahlkampf: `defaultRoundMs` (8,4 s bis 6 Runden, mind. 6 s → ≤ 90 s).
Diskussion: Schema `thesis.discussion` (Leitfragen/Rollen), Argumente optional `{text, source, kind}` (lesen über
`toArgument`), Leitfragen für alle 45 Thesen; Host-Unterschritte (`group-host/discussionControl.ts`, Leitfrage →
Pro/Contra paarweise mit Seed → Rollen, „Alles zeigen“, Methoden `open|line|perspectives`), Handy: Leitfrage +
zufällige Rollenkarte (`group-player/perspective.ts`), Solo: „Zum Weiterdenken“. E2E-Port per `E2E_PORT`.
Offen: Inhalte der neuen Räume sind Entwurf (viele `[PRÜFEN]`-Positionen, v. a. europa-03/-04, gesundheit-04/-05,
wohnen-02/-03); gesundheit-04 (Pflegevollversicherung) und -05 (Eigenanteil-Deckel) liegen thematisch nah
beieinander; Quizfragen im Raum Europa wiederholen Intro-Zahlen. Standard-Session (6 Räume, Kernthesen) wird auf
≈ 40 min geschätzt (Ziel 15–30) – Vorauswahl/Ablauf ggf. kürzen. Halle mit 9 Türen nutzt sehr weiten Blickwinkel
(Hochformat: Türen klein); 3D-Diskussion „Alles zeigen“ bei 1366×768 recht kleine Schrift; `/room-preview.html`
u. a. Vorschauen laufen nur im Vite-Dev-Server. Hardware-Test weiterhin offen.

Runde 11 (erledigt): **Einfache Sprache** – je Thema `content/packs/btw2025/easy/<thema>.yaml` (Schema
`EasyTopicSchema`, Prüfung in `validate.ts`, Anwendung `applyEasyLanguage` in `packages/content-schema/src/easy.ts`);
`ContentProvider` tauscht Texte zentral (`plainLanguage`, `plainLanguageAvailable` in `useContent()`), fehlende
Fassungen → Original. Solo-Schalter neben dem 3D-Schalter (`lib/plainLanguage.ts`, lokal gespeichert), Gruppe:
Session-Option `plainLanguage` (Setup + Host-Leiste, gilt für Beamer und Handys). Thesen in Einfacher Sprache
müssen dieselbe Aussage/Richtung behalten (Matching!). Außerdem: Host-Intro mit einer Taste durchblättern
(`group-host/introControl.ts`), Diskussionsrunden abschaltbar (`options.discussion`), 3D-Bild rückt neben Panels
(`world3d/FrameInsetSync.tsx`, `useFrameInset`). Specs für die nächsten Runden: `docs/SPEC-DISKUSSION.md`,
`docs/SPEC-NEUE-RAEUME.md`.
Offen: Einfache-Sprache-Texte redaktionell prüfen (Entwurf); Parteipositions-Begründungen in der Auswertung sind
noch nicht vereinfacht.

Runde 10 (erledigt): **3D-Welt im Gruppen-Host** (`/host`). Station kommt aus der Session-Phase statt aus der URL
(`group-host/useHostWorld.ts`: Setup/Lobby → Vorplatz, Themenphasen → Raum inkl. Immersions-Sync, Wahlkampf →
Plenarsaal-Arena, Auswertung → Sitzansicht mit Färbung nach Gruppenergebnis). Welt-Store: `tourOverride` (Session-
Themen statt soloStore, `useWorldTour`), `interactive` (Host: keine Klicks), `crowd` (nur Lobby – Datenschutz).
Lobby: Teilnehmende ploppen als Figuren mit Namensschild auf (`world3d/LobbyCrowd.tsx`, `world3d/lobby/*`), Panels
am Rand. Räume: `group-host/world/HostWorldStage.tsx` (Raum-Panels per Portal an `<body>`, Host-Leiste außerhalb
`#main`). Saal: `group-host/plenary/*` (Einzug, Wahlkampf über der Leiste, kompakte Auswertungsspalte, Scope-Auswahl
`hostSummaryScope.ts` steuert auch die Sitzfärbung). 2D-Fallback über „3D aus“. Dev-Hilfe:
`node scripts/dev/fake-players.mjs <CODE> [n] [server] [abstandMs]`.
Offen: Hardware-Test am echten Beamer (Performance mit Figuren/Räumen), sehr lange Nicknames in der Lobby prüfen.

Runde 9 (erledigt): **Lebensbalken = Übereinstimmung** (`buildShowdownScript`): feste Paarungen je Themenrunde
(Kreismethode), getroffen wird man vom Gegenüber, wenn es beim Thema besser ist; Verlust je Figur = 100 − gerundete
Gesamtübereinstimmung, verteilt gewichtet nach 100 − Themenwert → nach der letzten Runde stehen alle Balken exakt auf dem
Ergebnis (kein Sprung im Finale; `round.hits` mit mehreren Trefferpaaren). Timeline plant Laufwege (1,3 s), Knockdowns
nur bei freier Erholungszeit, weiche „Hit-Lane“ gegen Gedränge; Stresstest mit Zufallsdaten. HUD-Hinweis + exakte
Prozente nach der letzten Runde. K.O.-Kamera im Finale: weite Rahmung inkl. vorausberechneter Landezone,
Verdeckungsprüfung (Vorschau `/move-preview.html?scene=finale&ko=1`). Plenarsaal-Eingang in freiem Gang
(`PLENARY_ENTRANCE_BAY_DEG`, Einzug bei 67°), Hallenportal bündig in der Wand.
Offen: Hardware-Test des Finales (nur headless geprüft), im Hochformat ist die K.O.-Aktion recht klein.

Runde 8 (erledigt): K.O.-Flüge ohne Durchdringung (kinematische Kapseln `FighterBodyCollider`, Pfosten-/Seil-Collider
an sichtbarer Geometrie, `planKnockback`/`keepKnockPathClear`, Ragdolls schlafen erst am Boden,
`VICTORY_PROP_ZONES`, K.O.-Kamera im Ring, K.O.-Burst am Bildrand); Themenraum adaptiv (großer zentraler Modus mit
großer Schrift / Fokus-Modus zur Gegenseite der Requisite, `data-mode`/`data-side` → CameraRig); Hotspot-Zuordnungen
inhaltlich korrigiert; Karikaturen ähnlicher (neue optionale `appearance`-Felder `face_shape`, `chin`, `nose`,
`brows`, `eyes`, `expression`, `hair_front`; Weidel bewusst dunkelbraun). Vorschau-Szenarien:
`/move-preview.html?ko=1&scene=post|rope|fighter|lying`. Offen: mobile Fokus-Sheets bei langen Szenen scrollen;
Karikaturen weiterhin im Kugelkopf-Stil (stärkere Ähnlichkeit bräuchte anderen Kopfstil); Hardware-Test.

Runde 7 (erledigt): Geführter Themenraum (Kamera fährt je Intro-Szene zur Requisite, Hauptinfo unten-mittig mit
Zipfel, Kapitel-Chips statt Entdecken-Leiste, `useRoomSync.ts`); Hallenfahrt mit Geschwindigkeitsprofil + max.
70°/s Drehung (`CameraRig.planTravel`); Startseite ohne weißen Verlauf (Comic-Cover-Bänder `.wk-cover-title`);
Kampf: 13 Moves (`SHOWDOWN_BASE_MOVES` + `SHOWDOWN_BIG_MOVES`: Roundhouse, Backflip-Kick, Flying Knee, Spinning
Backfist, Dropkick, Superman Punch, Suplex), Backflip-Ausweichen, Taunt-Events, faire Verteilung großer Moves
(Test), Zeitlupen-K.O. mit Orbit/Speedlines/Staub; Vorschau `/move-preview.html?move=…&ko=1`.
Offen: 1366×768 Panel im Raum recht groß; Hotspot-Szenen-Zuordnung teils inhaltlich schief (YAML); K.O.-Kamera
gelegentlich durch Ringseile; Hardware-Test.

Runde 6 (erledigt): Raumübergänge ohne Himmel-Blank (Halle als Brückenzone, `compileAsync` + `readyStationKey`,
Warmlauf-Frame, Comic-Wipe `.wk-travel-cover`); Kampf-Separation aus Körpermaßen (`fighterMetrics`,
`fightSeparation.test.ts`); Raum-Interface im Comic-Look (Intro-Comic-Strip, Quiz/Thesen-Panels); immersive Räume
(`features/room/immersion/*` Store/Hotspots, `world3d/rooms/*` Ambiente/Fortschritt, Schema `topic.hotspots`
→ verweist nur auf vorhandene Intro-Szenen); Raum-Layout mit 3D-Fläche (Seitenspalte ≥1024 px, Sheet mobil) und
phasenabhängiger Raumkamera (`rooms/viewpoints.ts`). Offen: Migration-Intro widersprüchliche Zahlen (187.581 vs.
236.000, beide [PRÜFEN]); Hardware-Test; Wipe ggf. abschwächen.

Runde 5 (erledigt): Comic-/Pop-Art-Redesign inkl. 3D (Tageshimmel `Sky.tsx`, helle Comic-Panels über der Welt;
dunkle Token-Palette nur in Elementen mit `data-dark-scope` – Wahlkampf-Arena, Intro-Kinopanel); sichtbare Texte
„Showdown“ → „Wahlkampf“ (Code/Routen unverändert); Wahlkampf im Vollbild (Portal an `document.body`, Fullscreen-API),
Sprungangriffe, Seil-Abpraller, Comic-Einblendungen, am Ende liegen alle Verlierer (Timeline-Test); neue Köpfe/Haare
(`showdown3d/caricatureHead.tsx`, auch im Ragdoll); Plenarsaal: linke Hälfte voll, Kamera-View `seats` über dem
Rednerpult, Abgeordnete setzen sich beim Umschalten um (`planSeatChange`); Sieger: `pirate_patch` (Piraten-Scholz),
Flieger/Mietendeckel neu. Vorschauen zusätzlich: `/fighter-preview.html?id=…`, `/victory-preview.html?template=…&t=…`.
Offen: Hardware-Test (Performance, Ton, echte Fullscreen-API), Eingangshalle wirkt etwas überbelichtet, Abgeordnete
reagieren im Kampf nicht, Bloom/Vignette bei Tageslicht auf High-Tier prüfen, sehr schmale Hochformat-Handys schneiden
im Saal außen an.

Erledigt: Solo-Tour (2D + 3D), 6 Themenräume, Intro-Player, Quiz, Thesen, Express/Komplett, Auswertung
(Programm/Abstimmung, Heatmap, Thesen-Aufschlüsselung), Methodik/Quellen/Datenschutz, Gruppenmodus komplett
(inkl. Zeitschätzung, eingebetteter Showdown, Summary), Server mit Tests, 3D-Bundestag mit choreografierten
Kamerafahrten, gemeinsamer realistischer Plenarsaal, 3D-Echtzeit-Showdown mit Ragdolls, Kommentar-Pool,
5 Sieger-Animationen, CI, Docker, E2E.

Runde 4 (erledigt): Umbenennung + Plakat-Redesign „Wahlkampf“ (in Runde 5 durch Comic-Stil ersetzt); Showdown mit Schrittzyklus/Fuß-IK (`packages/game-logic/src/gait.ts`),
Hitstop, Kombos, Clash-Events (ohne HP-Einfluss); Abgeordnete auf allen Sitzen + Reveal-Einfärbung nach Übereinstimmung
(`plenary3d/Delegates.tsx`, `seating.ts`, Auswertung: Umschaltleiste Gesamt/je Raum, `/ergebnis?scope=<topicId>`);
Themenraum-Requisiten repariert; Satire-Sieger-Animationen je Partei (`showdown3d/victory/`, `fighter.victory.shout` +
`shout_source`, Label „SATIRE“). Dev-Vorschauen: `/plenary-preview.html`, `/room-preview.html`, `/victory-preview.html`.
Offen aus Runde 4: Belege der Ausrufe mit [PRÜFEN] (Merz, Scholz); Sitzfärbung im Gruppenmodus (Host hat keinen 3D-Saal);
Abschiebeflieger teils von Figuren verdeckt, Mietendeckel schneidet sein Schild; Ragdoll-Übergang ohne Crossfade.

Offen / bekannte Mängel:
- **Inhalte sind Entwurf** (`review_status: draft`): ~83 `[PRÜFEN]`-Stellen (v. a. Parteipositionen), Zahlen in
  Intros prüfen. Abstimmungen aus `content/imports/` noch nicht mit Thesen verknüpft → Vergleich „laut
  Abstimmungsverhalten“ wird ausgeblendet, bis `positions/*.yaml` `votes:` enthält.
- Datenschutzerklärung: `[PLATZHALTER]` für verantwortliche Stelle/Kontakt der Akademie.
- Weidel-Karikatur: Pferdeschwanz wirkt in manchen Ansichten gestreift/zu hell; Karikaturen allgemein noch grob.
- Startseite: ganz schwacher Kasten des nächsten Abschnitts am unteren Rand sichtbar.
- 3D/Showdown nur headless (SwiftShader) geprüft – Performance, Flüssigkeit der Kamerafahrten und Ton auf echter
  Hardware (Handy, Laptop, Beamer) noch testen.
- Showdown rendert den Plenarsaal in eigenem Canvas (gleiches Modell wie die Tour, aber kein nahtloser Übergang
  aus der Tour-Kamera in den Showdown).
- Doppelte Namensanzeige im Showdown (Figur-Label + HUD) teilweise noch vorhanden.
- `three`-Warnung „THREE.Clock deprecated“ (aus R3F, harmlos).
- Ideen für später: weitere Content-Packs (Landtagswahlen, BTW 2029), Lehrkräfte-Material,
  juristische Prüfung der Karikaturen durch die Akademie.
