# Briefing für parallele Entwicklungs-Agents

Projekt: **„Wahlkampf“** (bis Runde 3: „Plenum“) – interaktive, gamifizierte Web-App zur politischen Bildung (Auftraggeber: politische
Weiterbildungsakademie). Nutzer machen einen virtuellen Rundgang durch einen stilisierten Bundestag:
Themenräume → filmische Einführung (animierte Szenen) → Thesen beantworten (5er-Skala) → Ergebnis
(Übereinstimmung mit Parteien) → humorvoller Arcade-„Showdown“. Außerdem Gruppenmodus à la Kahoot
(Host-Bildschirm + Smartphones). Vollständiger Plan: `docs/PLAN.md` (unbedingt lesen).

UI-Sprache: **Deutsch** (du-Form, sachlich, freundlich). Politisch strikt **neutral**. Keine Wahlempfehlung.

## Stack
- pnpm-Monorepo, TypeScript strict (`noUncheckedIndexedAccess`!), ESM, Imports zwischen Paketen per `@wk/<name>`.
- `apps/web`: React 19 + Vite 8 + Tailwind CSS v4 (Tokens in `apps/web/src/styles.css` – nutze Klassen wie
  `bg-surface`, `text-muted`, `text-accent`, `ring-line`, `bg-bg`, `font-display`, `font-arcade`),
  React Router 7 (`import { Link, useNavigate, useParams } from 'react-router'`), Zustand 5, `motion`
  (`import { motion, AnimatePresence } from 'motion/react'`), pixi.js 8, howler, qrcode, socket.io-client.
- `apps/server`: Node + Fastify 5 + Socket.IO 4.
- Tests: Vitest (`pnpm test` im Root).

## Feste Schnittstellen (NICHT ändern, nur benutzen)
- `packages/content-schema` – Inhaltsschema (Zod) + Typen (`ContentBundle`, `Topic`, `Thesis`, `Quiz`, `Scene`,
  `AnswerValue`, `Answers`, `ANSWER_OPTIONS` …) + `validateBundle`.
- `packages/matching` – `computeMatches`, `computeGroupMatches`, `distribution`, `partyPosition` …
- `packages/protocol` – Socket-Events, Phasen, `buildPlan`, `quizPoints`, `estimateCorrectness`, Payload-Schemas.
- `apps/web/src/ui/index.tsx` – gemeinsame UI-Bausteine (`Page`, `Card`, `Button`, `ButtonLink`, `ProgressBar`,
  `KindBadge`, `SourceRef`, `AnswerScale`, `ANSWER_COLOR`, `cx`).
- `apps/web/src/lib/content.tsx` – `useContent()` liefert `{ bundle, topic(id), thesis(id), quiz(id), party(id), source(id), parties }`.
- `apps/web/src/lib/soloStore.ts` – `useSolo()` (Zustand, localStorage) für den Solo-Modus.
- `apps/web/src/App.tsx` – Routen (bereits verdrahtet, lazy). Routen-Dateien unter `apps/web/src/routes/*.tsx`
  sind Platzhalter, die du ggf. ersetzt (default export beibehalten).

Wenn du an einer festen Schnittstelle etwas brauchst: **nicht ändern**, sondern im Abschlussbericht als
„Änderungswunsch“ beschreiben und lokal einen Workaround bauen.

## Regeln
1. Bearbeite **nur die Dateien/Ordner, die dir zugewiesen sind**. Andere Agents arbeiten parallel.
2. Keine neuen npm-Abhängigkeiten installieren (alles Nötige ist da). Falls zwingend nötig: im Bericht nennen.
3. **Nicht committen**, kein `git` außer `git status/diff`.
4. Vor Abschluss: `pnpm --filter <dein-paket> typecheck` (bzw. `pnpm test`) muss fehlerfrei laufen.
5. Barrierefreiheit: semantisches HTML, Tastaturbedienung, ARIA wo nötig, `prefers-reduced-motion` respektieren
   (`useReducedMotion` aus `motion/react`).
6. Datenschutz: Meinungsantworten im Gruppenmodus nie mit Nicknames verknüpft anzeigen/senden.
7. Kein Nachbau bestehender Spiele/Marken (Figuren, Logos, Sounds). Bundesadler/Bundeswappen nicht verwenden.
8. Abschlussbericht (kurz): geänderte Dateien, was funktioniert, was offen ist, Änderungswünsche.

---

## Runde 2 (Stand: neu)

Entscheidungen des Auftraggebers:
- **Gruppensession max. 15–30 min** → Gruppenmodus nutzt standardmäßig nur **Kernthesen** (`thesis.core`, 2 pro Raum),
  Revote aus, Diskussion 60 s. Solo: „Komplett“ (alle Thesen) oder „Express“ (nur Kernthesen) via `useSolo().thesisSet`.
  Thesen-Auswahl: `selectTheses(bundle, topic, set)` aus `@wk/protocol`. Dauer: `estimateDurationSeconds(bundle, options)`.
- **Trennschärfe** wie beim Wahl-O-Mat: `pnpm content:report` zeigt Spiegel-Matrix und Warnungen.
- **Ablauf:** Tour durch Themenräume → Einzug in den **Plenarsaal** → **Showdown als Grand Reveal** → Auswertung
  (Anzeigetafel im Plenarsaal). Protokoll: `... → showdown → summary → ended`.
- **3D (Option C):** stilisierter, vom Reichstag *inspirierter* (kein exakter Nachbau) Low-Poly-Bundestag mit
  **geführter Kamerafahrt auf Schienen**, React Three Fiber (`@react-three/fiber` v9, `@react-three/drei` v10,
  `@react-three/rapier` v2, `@react-three/postprocessing` v3, `three` 0.187). HTML-Inhalte als Overlay. 2D-Fallback bei
  `prefers-reduced-motion`, fehlendem WebGL oder schwachen Geräten. Assets: **Code-Geometrie + CC0** (Poly Haven,
  Kenney, Quaternius); jede CC0-Datei im Repo unter `apps/web/public/assets/3d/` mit Eintrag in `CREDITS.md`.
  Keine Laufzeit-Requests an fremde Server.
- **Showdown:** **Karikaturen** der Kandidat:innen (prozedural, Merkmale aus `fighter.appearance` im Content),
  Schläge/Tritte mit Animationen + **Ragdoll-Physik** (Rapier). Slapstick: kein Blut, keine Verletzungen, gleich
  viele/gleich gute Moves für alle. Ausgang kommt **ausschließlich** aus dem deterministischen `ShowdownScript`
  (Physik ist nur Optik).

Neue feste Schnittstellen:
- `apps/web/src/features/world3d/store.ts` – `useWorld`, `Station`, `useStation(station)`.
- `apps/web/src/features/showdown3d/types.ts` – `ShowdownStageProps`; `features/showdown3d/index.ts` exportiert `ShowdownStage`.
- `apps/web/src/lib/soloStore.ts` – neu: `thesisSet`, `setThesisSet`, `showdownSeen`, `setShowdownSeen`.
- Route `/plenarsaal` → `routes/Plenary.tsx`.

---

## Runde 3

Feedback des Auftraggebers: Text auf der Startseite schlecht lesbar (Licht vom Reichstag); Übergänge in/aus
Gebäude und Räumen nicht smooth; Interface erscheint, bevor man im Raum ist; Plenarsaal soll mehr wie der echte
aussehen; Lebensanzeige im Showdown nicht immer korrekt; Kommentartexte wiederholen sich; Kampf wirkt
rundenbasiert → gewünscht ist eine echte Rauferei mit viel Action; Sieger steht am Ende triumphierend da, mit
individueller, lustiger Sieger-Animation pro Kandidat:in.

Neue feste Schnittstellen:
- `apps/web/src/features/plenary3d/PlenaryHall.tsx` (`PlenaryHall`, `PlenaryHallProps {quality, ring?}`) +
  `layout.ts` – EIN gemeinsamer Plenarsaal für Tour-Welt und Showdown (lokale Koordinaten: Ring-Mitte = Ursprung).
- Content: `fighter.victory {template, caption}` (Templates: generic_dance, pilot_flyby, deadpan_doppelwumms,
  kitchen_table, alphorn, selfie_viral) und `content/packs/<pack>/showdown/commentary.yaml` → `bundle.commentary`
  (`CommentarySchema`, Kategorien `COMMENTARY_CATEGORIES`, Platzhalter {topic} {attacker} {defender} {winner} {percent}).

---

## Runde 4

Feedback/Entscheidungen des Auftraggebers:
1. **Umbenennung + Redesign: „Wahlkampf“** (Wortspiel: Wahl-*Kampf*). Nicht nur Name tauschen, sondern
   Look & Feel passend gestalten (Box-Plakat trifft Wahlplakat). Politisch neutral: kein Parteifarben-Übergewicht.
   Interner Paket-Scope `@wk/*` und localStorage-Keys (`plenum-solo-v1`) bleiben unverändert. „Plenum“/„Plenarsaal“
   als Raumbegriff bleibt erlaubt – nur der Produktname ändert sich.
2. **Kampf**: Figuren gleiten über den Boden, Kampf ist nicht spannend → echte Lauf-/Schrittzyklen mit
   Fußkontakt, Gewichtsverlagerung, Antizipation/Wind-up, Treffer-Impact (Hitstop, Kamera-Shake, Knockback),
   Kombos, Ausweichen, Close-ups. Ausgang/HP weiterhin NUR aus Timeline/`hpAt()`.
3. **Plenarsaal mit Abgeordneten**: Auf den Sitzen sitzen Figuren; im Reveal färben sie sich nach Parteien
   entsprechend der Übereinstimmung (Gesamt + umschaltbar je Raum/Thema).
4. **3D-Modellfehler** in Themenräumen beheben (z. B. Computer im Digitalisierungsraum).
5. **Neue, lustigere Sieger-Animationen je Partei** – bissige Satire, aber: Ausrufe nur **angelehnt an belegte
   Aussagen/Slogans** (Feld `shout` + `shout_source`), sichtbares Label **„Satire“**, alle fünf gleich spitz und
   gleich aufwendig. Vorgaben: AfD → Abschiebeflieger fliegt in die Arena, Weidel ruft „Dann heißt es eben
   Remigration!“ (Parteitag Riesa, 11.01.2025); CDU/CSU → Merz mit offenen Armen „Mehr arbeiten!“, es regnet Geld.
   Übrige analog (SPD/Scholz: Erinnerungslücke, Grüne/Habeck: Wärmepumpen-Regen, Linke/Reichinnek: Mietendeckel).

Neue feste Schnittstellen (vom Hauptagenten angelegt):
- Content-Schema `fighter.victory`: neue Templates `deportation_flight`, `money_rain`, `memory_gap`,
  `heat_pump_rain`, `rent_cap_smash`; neue Felder `shout?`, `shout_source?`, `satire` (default true).
- `features/showdown3d/victoryPoses.ts` (`victoryPose(t, template, phase)`) und `victoryCues.ts`
  (`updateVictoryCues(template, elapsed, ctx)`) – aus moves.ts/stage.ts herausgelöst, Besitz Victory-Agent.
- `features/plenary3d/PlenaryHall.tsx`: Prop `seatColoring?: SeatColoring | null`
  (`{ key, parties: [{partyId, color, share}] }`).
- `features/world3d/store.ts`: `plenaryColoring` / `setPlenaryColoring` (Routen setzen, Tour-Plenarsaal liest).

Parallelbetrieb (wichtig!): Mehrere Agents arbeiten gleichzeitig im selben Working Tree.
- **Nicht** `pnpm build`, `pnpm e2e` oder `pnpm start` ausführen (gemeinsames `dist/`, Port-Kollisionen) –
  macht der Hauptagent am Ende.
- Für Screenshots den Vite-Dev-Server auf dem **eigenen Port** starten:
  `pnpm --filter @wk/web exec vite --port <PORT> --strictPort` (im Hintergrund) und
  `node scripts/dev/screenshot.mjs http://localhost:<PORT> /tmp/wk-<agent> 1400 900 …`. Server am Ende beenden.
- Nur eigene Dateien ändern. Erlaubt: `pnpm typecheck`, `pnpm test`, `pnpm content:validate`.
- Nicht committen.

---

## Runde 5

Feedback des Auftraggebers zu Runde 4:
1. **Redesign gefällt nicht → Comic-Style** (Comic-/Pop-Art-Look statt Plakat-Look).
2. **„Showdown“ heißt in der UI jetzt überall „Wahlkampf“** („Zum Showdown“ → „Zum Wahlkampf“, „Finaler Showdown“ →
   „Der Wahlkampf“ o. ä.). Nur sichtbare Texte; Routen (`/showdown`), Dateinamen, Typen, Code-Bezeichner bleiben.
3. **Sieger-Animationen** teils fehlerhaft (v. a. Mietendeckel, Abschiebeflieger). Scholz: statt Erinnerungslücke
   **„Piraten-Scholz“** (Augenklappe + Piratenhut aufsetzen, Anspielung auf das Augenklappen-Foto nach dem Jogging-Unfall
   2023), Doppel-Wumms bleibt. Schema: Template `memory_gap` → **`pirate_patch`** (bereits umbenannt).
4. **Plenarsaal-Reveal**: links fehlen viele Abgeordnete; Kamera besser **über dem Rednerpult** mit Blick auf alle
   Sitze; Abgeordnete sollen sich beim Umschalten nicht nur umfärben, sondern **umsetzen** (lebhaft: aufstehen,
   laufen/hüpfen zum neuen Platz, hinsetzen).
5. **Wahlkampf (Showdown) im Vollbild** statt kleinem Fenster, actionreicher. Karikaturen von **Reichinnek und
   Weidel verbuggt (v. a. Haare)**. **Am Ende steht der Gewinner allein, alle anderen liegen am Boden**
   (Gleichstand: alle Sieger stehen).

Parallelbetrieb wie in Runde 4 (kein `pnpm build`/`e2e`/`start`, eigener Vite-Port, nur eigene Dateien, nicht committen).

### Nachbesserung Runde 5 (Comic-3D & helle Overlays)

Feedback des Auftraggebers nach dem ersten Comic-Redesign:
1. **3D-Overlays hell**: Der Comic-Look kam fast nur im 2D-Modus an; Overlays über der 3D-Welt (Header,
   Glas-Panels, Startseite, Tour, Räume, Auswertung) sind jetzt helle Comic-Papierpanels (Cremeweiß mit
   Ben-Day-Raster, dicke Tinte-Kontur, harter Versatzschatten, dunkle Schrift, opak genug für Lesbarkeit).
   Dunkle Token-Scopes (`styles.css`) bleiben nur für die Wahlkampf-Arena (`Showdown-Arena*`) und das
   Intro-Kinopanel (`Filmische Einführung`).
2. **Tageslicht-3D-Welt**: `Sky.tsx` liefert einen Pop-Art-Tageshimmel (Shader: kräftiges Blau, gelbe
   Sonne, Wolkenbänder, Punktraster + Low-Poly-Wolken als InstancedMesh). `Entrance.tsx`, `Hall.tsx`,
   `Room3D.tsx` (nur Farben/Licht) und `WorldCanvas.tsx` (Tone Mapping/Exposure/ClearColor) sind auf
   warme Creme-, Korall-, Himmelblau-, Wiesen- und CMYK-Akzente umgestellt; Schatten/Beleuchtung bleiben
   billig (keine neuen Postprocessing-Pässe), Kamera-/Routing-Logik unverändert.
3. **Auswertungstexte neutral**: Hinweise zur Sitzverteilung sagen „Blöcke nach Übereinstimmung sortiert,
   Blockgröße = Übereinstimmung“ (keine Links→rechts-Aussage mehr, da die Kamera über dem Rednerpult steht).
4. **Doku**: Fontliste in `apps/web/public/assets/3d/CREDITS.md` aktualisiert (Bangers, Comic Neue,
   Inter, Press Start 2P, Fraunces).

Hinweis: `plenary3d/*` und `showdown3d/*` bleiben bei den Parallel-Agents; die hellen Panels funktionieren
dort über die Tokens in `styles.css`/`world.css`.

---

## Runde 6

Feedback des Auftraggebers zu Runde 5:
1. **Übergänge**: Beim Wechsel zwischen Räumen (Halle ↔ Themenraum, → Plenarsaal) ist es kurz „blank“ – man sieht
   nur den Himmel. Ursache vermutlich: `World.tsx` mountet Zonen erst bei Stationswechsel (`showKind`/`showRoom`) und
   blendet Gruppen per Kameraposition aus (Shader-Kompilierung/Leerframes). → aussmoothen.
2. **Kampf**: Figuren kleben teilweise aneinander → Abstand/Separation.
3. **Themenraum-Interface** ist noch im alten Design (dunkles Kinopanel, alte Karten) → Comic-Look.
4. **Immersivere Themenräume**: Jeder Raum „spielt“ sich gleich → je Raum eigene, interessante Interaktion/
   Inszenierung. Neutralität und Quellenpflicht gelten weiter: keine neuen Faktenbehauptungen ohne Quelle –
   vorhandene Content-Inhalte (Intro-Szenen, Quiz-Erklärungen, Quellen) wiederverwenden.

Parallelbetrieb wie in Runde 4/5 (kein `pnpm build`/`e2e`/`start`, eigener Vite-Port, nur eigene Dateien,
nicht committen, Prozesse per PID beenden – nie `pkill -f`/`pgrep -f` mit Mustern, die die eigene Shell treffen).

---

## Runde 7

Feedback des Auftraggebers zu Runde 6:
1. **Geführter Raum statt Klicken**: Hotspots sind cool, aber man soll automatisch durch den Raum geführt werden
   (Kamera fährt passend zur Intro-Szene/Phase zu den Requisiten, Infos erscheinen dort), ohne klicken zu müssen.
   **Hauptinfos wieder in der Mitte** (nicht nur in der rechten Seitenspalte), abgestimmt mit Raum und Requisiten –
   gute UI/UX.
2. **Mehr Action im Kampf**: Roundhouse-Kick, Backflips, Uppercuts u. v. m.; Getroffene fliegen dramatisch in
   Zeitlupe zu Boden. „Gib alles!“ (Ausgang weiterhin nur aus der Timeline, Gleichbehandlung, Slapstick, kein Blut.)
3. **Halle**: Die Drehung der Kamera in der Eingangshalle (Weg Halle → Raum / Raum → Halle) ist zu schnell → so
   verlangsamen, dass man als Mensch mitkommt.
4. **Startseite**: Der weiße/helle Verlauf auf der linken Bildschirmhälfte wirkt komisch → entfernen (Lesbarkeit
   anders sicherstellen).

Parallelbetrieb wie zuvor.

---

## Runde 8

Feedback des Auftraggebers zu Runde 7:
1. **K.O.-Flüge** gehen teils in andere Objekte hinein (Figuren, Ringpfosten, Seile, Requisiten, Saalgeometrie) → fixen.
2. **Raum-Hauptelement** zu klein, Text zu klein → so groß wie möglich. Darf anfangs (Einstieg/Kontext-Szenen) die
   Requisiten überdecken und bei Szenen mit Requisite kompakter werden bzw. zur Seite gehen, damit die Kamera die
   Requisite zeigen kann.
3. **Hotspot-Zuordnung** inhaltlich korrigiert (vom Hauptagenten, nur YAML): Wirtschaft Balkendiagramm→Inflations-
   Chart, Euro-Münze→BIP; Migration Weltkugel→Einstieg „Einwanderungsland“, Wegweiser→„strengerer oder offenerer
   Kurs“; Rente Generationentreppe→„Gesellschaft altert“; Digitales Serverrack→„schnelles Internet“,
   Bildschirm→DigitalPakt, Kaffeetasse entfernt.
4. **Karikaturen ähnlicher an den echten Personen** (respektvoll, wiedererkennbar): Merz mit seiner typischen
   Frisur (hohe Stirn/zurückweichender Haaransatz mit markanter Strähne/„Insel“ vorn), Weidel bleibt **dunkelbraun**
   (Entscheidung Auftraggeber) mit glatt zurückgebundenem Haar, usw.

Parallelbetrieb wie zuvor.

---

## Runde 9

Feedback des Auftraggebers zu Runde 8:
1. **K.O.-Kamera im Finale** („Auszählung“, der Sieger knockt alle nacheinander aus): Kameraführung wirkt komisch,
   man sieht die K.O.s nicht vollständig → jeder K.O. muss klar im Bild sein (Angreifer + Getroffener + Flug bis zur
   Landung), ruhige, nachvollziehbare Kamera.
2. **Plenarsaal-Eingang** steckt im Publikum (Tribüne/Abgeordnete), **Tür in der Eingangshalle** zum Plenarsaal
   steckt teils in der Wand → sauber modellieren.
3. **Lebensbalken = Übereinstimmung** (vom Hauptagenten in `packages/game-logic`): Jede Themenrunde zieht genau den
   Anteil ab, bei dem die Figur beim Thema nicht übereinstimmt; nach der letzten Runde steht der Balken exakt auf der
   Gesamtübereinstimmung (kein Sprung mehr im Finale).

Parallelbetrieb wie zuvor.

---

## Runde 10 – 3D-Welt im Gruppen-Host

Wunsch des Auftraggebers: Die 3D-Features des Solo-Rundgangs sollen auch im Host-Modus (Beamer) laufen. Beim
Hosten sollen die Teilnehmenden **auf dem Vorplatz als Figuren aufploppen** (ähnlich den Abgeordneten), mit
**Namen über dem Kopf**.

Gerüst (vom Hauptagenten gebaut, feste Schnittstellen):
- `features/world3d/store.ts`: `tourOverride` (Themen/Fortschritt der Session statt soloStore), `interactive`
  (false im Host → Türen nicht klickbar), `crowd: CrowdMember[]` (nur in der Lobby gefüllt).
- `features/world3d/useWorldTour.ts`: Themenliste/Fortschritt für World/CameraRig (Solo oder Override).
- `features/group-host/useHostWorld.ts` (in `routes/Host.tsx` aufgerufen): Phase → Station
  (Setup/Lobby → `entrance`, Themenphasen → `room`, `showdown` → `plenary/arena`, `summary` → `plenary/board`),
  synchronisiert den Immersions-Store (`useImmersion`) inkl. Intro-Szenenindex (aus dem DOM des `IntroPlayer`),
  setzt die Sitzfärbung nach Gruppenergebnis in der Auswertung, füllt `crowd` nur in der Lobby.
- `features/world3d/LobbyCrowd.tsx`: Stub, in `World.tsx` beim Vorplatz gemountet.

Regeln: Datenschutz – Nicknames NUR in der Lobby (Figuren/Namensschilder); ab Session-Start keine Namen in der Welt.
Beamer-tauglich: große Schrift, Lesbarkeit aus mehreren Metern, Session darf durch Kamerafahrten nicht spürbar
länger werden (Fahrten laufen, während der Host weiterspricht; „Weiter“ bleibt immer bedienbar). 2D-Fallback bleibt:
der globale „3D an/aus“-Schalter (`WorldCanvas`) und reduzierte Bewegung zeigen die bisherige 2D-Host-Ansicht.
Teilnehmer-Handys (`/join`, `/play`) bekommen weiterhin KEIN 3D.

Parallelbetrieb wie zuvor.

---

## Runde 11 – Einfache Sprache

Wunsch des Auftraggebers: ein Schalter „Einfache Sprache“ (Solo-Rundgang und Gruppenmodus).

Technik (vom Hauptagenten gebaut): Pro Thema eine Datei `content/packs/btw2025/easy/<thema>.yaml`
(Schema `EasyTopicSchema` in `packages/content-schema/src/index.ts`, Prüfung in `validate.ts`, Anwendung in
`easy.ts`). Der `ContentProvider` ersetzt bei aktiver Einfacher Sprache die Texte zentral; fehlt eine Fassung,
erscheint das Original. Solo: Schalter unten links (`lib/plainLanguage.ts`, lokal gespeichert). Gruppe:
Session-Option `plainLanguage` (Host-Setup + Umschalter in der Host-Leiste), gilt für Beamer und alle Handys.

Regeln für die Texte (Einfache Sprache, NICHT die strengere „Leichte Sprache“):
- Kurze Sätze (Richtwert ≤ 15 Wörter), ein Gedanke pro Satz, aktiv statt passiv, Verben statt Nominalstil.
- Alltagswörter; Fachbegriffe ersetzen oder in einem kurzen Satz erklären (z. B. „Schuldenbremse: Regel, wie viele
  Schulden der Staat machen darf“). Keine Abkürzungen ohne Erklärung.
- **Thesen: gleiche Aussage und gleiche Richtung wie das Original.** Wer der einfachen Fassung zustimmt, muss auch
  dem Original zustimmen (die Antworten werden mit denselben Parteipositionen verglichen). Keine Abschwächung,
  keine Zuspitzung, keine zusätzliche Bedingung. Verneinungen nur, wenn das Original sie braucht.
- Keine neuen Fakten, Zahlen oder Wertungen. Zahlen exakt wie im Original (als Ziffern). `[PRÜFEN]`-Marker des
  Originals bleiben erhalten. Neutralität und Kontroversität bleiben: Pro/Contra gleich viele Punkte, gleiche
  Argumente, gleich fair formuliert.
- du-Form, sachlich-freundlich, keine Kindersprache.

## Runde 12 – Neue Themenräume & Diskussionsimpulse

Specs: `docs/SPEC-NEUE-RAEUME.md` und `docs/SPEC-DISKUSSION.md` (beide lesen). Entscheidungen des Auftraggebers:
- Neue Räume **Wohnen & Mieten** (`wohnen`), **Gesundheit & Pflege** (`gesundheit`), **Europa & Außenpolitik**
  (`europa`) – alle drei, je ein Agent.
- Halle: **Variante A** (Bogen bis ±60°, Raum-Korridore gestaffelt). Wahlkampf: **dynamische Rundenlänge**
  (erledigt: `defaultRoundMs` in `packages/game-logic`). Host-Vorauswahl: die 6 bisherigen Räume
  (`pack.default_topics`, erledigt).
- These „Große Wohnungskonzerne sollen vergesellschaftet werden.“ (`rente-05`) **wandert in den Raum Wohnen**;
  Rente bekommt eine neue fünfte These.
- Diskussion: Argumente **gestuft** (paarweise Pro/Contra) mit „Alles zeigen“; Methode **Positionslinie** als Option;
  **Handy-Rollenkarten** schon jetzt.

Vom Hauptagenten gebaut (feste Schnittstellen dieser Runde):
- Schema: `thesis.discussion = { questions: string[1–3, ≤140 Zeichen], perspectives?: {role ≤48, prompt ≤160}[2–4] }`;
  `pro`/`contra`-Einträge sind `string | { text, source?, kind?: fact|demand|interpretation }` – immer über
  `toArgument(a)` aus `@wk/content-schema` lesen. `kind: fact` braucht `source`. Einfache Sprache: `EasyThesis`
  kann `discussion.questions`/`perspectives` (gleiche Anzahl wie Original) und Argumente (gleiche Anzahl) vereinfachen.
  `contentLint()` meldet Balance (pro ≠ contra), mögliche Suggestivfragen und Thesen ohne Leitfragen
  (`pnpm content:report`).
- Protokoll: `SessionOptions.discussionMethod: 'open' | 'line' | 'perspectives'` (Standard `open`, jederzeit
  änderbar, reine Anzeige). `pack.default_topics` (Vorauswahl Host-Setup).
- 3D: je neuer Raum eine Datei `apps/web/src/features/world3d/rooms/topics/<id>.tsx` mit `<Id>Props({color})`,
  `<Id>Ambience()` und `<ID>_SPEC: RoomSpec` (Quiz-Requisite + Hotspot-Anker) – bereits in `props.tsx`,
  `rooms/ambience.tsx`, `rooms/viewpoints.ts` eingehängt (Stub mit Platzhalter-Würfel).
- Content je Raum in eigenen Dateien (der Loader liest alle YAML eines Ordners): `topics/<id>.yaml`,
  `theses/<id>.yaml`, `positions/<id>.yaml`, `quiz/<id>.yaml`, `sources/<id>.yaml`, `easy/<id>.yaml`.
- E2E-Port per `E2E_PORT` (Standard 3111) – in parallelen Worktrees immer einen eigenen Port setzen.

Arbeitsweise: Jeder Agent arbeitet in einem **eigenen git-Worktree** (Pfad im Auftrag), nicht im Hauptordner.
Nicht committen. Eigene Ports für Screenshot-Server (im Auftrag genannt).
