# Spec: Neue Themenräume (Wohnen & Mieten, Gesundheit & Pflege, Europa & Außenpolitik)

Status: **umgesetzt in Runde 12** (Entscheidungen siehe `docs/AGENT-BRIEFING.md`, Runde 12) · ursprünglich: geplant · Zielrunde: 12/13 · Verantwortlich: neue Session (siehe `AGENTS.md`)

## 1. Ziel

Das Content-Pack `btw2025` um bis zu drei trennscharfe Themenräume erweitern – inhaltlich auf dem Niveau der
bestehenden sechs Räume (Intro, Wissensfragen, Thesen, Parteipositionen mit Quellen, Einfache Sprache) und
technisch voll integriert (3D-Raum mit eigenen Requisiten und Ambiente, Hotspots, Kamera, Halle, Wahlkampf,
Gruppenmodus, Auswertung). Empfohlene Reihenfolge: **1. Wohnen & Mieten**, 2. Gesundheit & Pflege,
3. Europa & Außenpolitik – je Raum ein eigener, abgeschlossener Arbeitsschritt.

## 2. Vorarbeit: Architektur-Engpässe (MUSS vor dem ersten neuen Raum gelöst werden)

### 2.1 Eingangshalle hat Platz für höchstens 6 Türen

`apps/web/src/features/world3d/layout.ts`: Türen sitzen auf `HALL_DOOR_RADIUS = 15.5` im Bogen
`±HALL_DOOR_SPREAD_WIDE_DEG = ±40°` (ab 6 Türen). Türbreite `DOOR_WIDTH = 3.2` (`Hall.tsx`) + Säulen ≈ 4,2 m.
- 6 Türen: 16° Abstand ≈ 4,3 m Bogen → passt gerade.
- 7 Türen: 13,3° ≈ 3,6 m · 9 Türen: 10° ≈ 2,7 m → **Türen überlappen**.

Zusätzlich liegen die Räume radial hinter den Türen (`ROOM_CORRIDOR_LENGTH = 24`, `ROOM_DEPTH = 15.5`,
`ROOM_HALF_WIDTH = 6`): Schon bei 16° Abstand sind benachbarte Räume am Korridorende nur ≈ 11 m auseinander
(Raumbreite 12 m). Bei Raum→Raum-Fahrten sind Quell- und Zielraum gleichzeitig gemountet (`World.tsx`) – mehr
Räume würden sich sichtbar durchdringen.

Lösungsvarianten (Entscheidung in der Umsetzungssession, Empfehlung fett):
- **A) Bogen erweitern + Räume tiefer staffeln:** Spread auf bis zu ±60° (Plenar-Portal liegt bei 74°,
  `PLENARY_PORTAL_ANGLE_DEG`) → 9 Türen à 15°; Raum-Korridore abwechselnd länger (z. B. 24 / 34 m), damit
  Nachbarräume versetzt liegen. Prüfen: Hallenkamera `HALL_CAMERA` muss alle Türen zeigen, `CameraRig.planTravel`
  (max. 70°/s Drehung, Runde 7) bleibt menschlich.
- B) Zweite Türreihe/Galerie (Treppe) – aufwendig.
- C) Halle nur mit den Themen der aktuellen Tour (Host wählt ohnehin aus, `tourOverride`): reicht für den
  Gruppenmodus, aber nicht für den Solo-Rundgang mit allen Räumen.

Abnahme: Halle mit 6, 7, 8, 9 Türen per Screenshot (`/room-preview.html`, Halle über `/tour`), keine
Überlappung von Türen, Säulen, Schildern; Raum→Raum-Fahrten zwischen Nachbarräumen ohne Durchdringung.

### 2.2 Wahlkampf-Dauer wächst mit der Themenzahl

`packages/game-logic/src/index.ts`: `buildShowdownScript` erzeugt `max(Themen, Figuren)` Runden,
`buildBrawlTimeline` je Runde `roundMs = 8400`. Der Test „angemessene Gesamtdauer (~60–90 s)“
(`timeline.test.ts`) bricht bei ≥ 8 Themen. Lösung: `roundMs` aus der Rundenzahl ableiten (Gesamtdauer der Runden
≈ 50 s, `roundMs` mindestens ~6 s) **oder** höchstens 6 Runden und Themen bündeln. Wichtig: Lebensbalken-Invariante
(Runde 9: nach der letzten Runde = Gesamtübereinstimmung) und alle Timeline-Tests müssen grün bleiben; die
Physik-Tests `apps/web/src/features/showdown3d/fightSeparation.test.ts` ebenfalls (kürzere Runden = engere
Belegung; siehe Runde-9-Erfahrungen zu Laufwegen/Knockdowns).

### 2.3 Automatische Requisiten-Zuordnung kollidiert

`features/world3d/props.tsx` → `propVariantForTopic()` ordnet per Regex zu: **„gesundheit“/„health“ ergibt
heute die Renten-Requisiten** (`rente`), „bildung“ → `digitales`. Neue Varianten (`wohnen`, `gesundheit`,
`europa`) explizit vor den bestehenden Regeln einordnen.

### 2.4 Zeit im Gruppenmodus

Mehr Räume verlängern die Standard-Session (alle Themen vorausgewählt in `HostSetup.tsx`). Vorschlag: Standard-
Auswahl auf die 6 bisherigen bzw. „empfohlene 4–5“ begrenzen und die Zeitschätzung deutlich zeigen.

## 3. Pro Raum: Content (YAML, ohne Code pflegbar)

Alles im Entwurfsstatus (`review_status: draft`), unsichere Angaben mit `[PRÜFEN]`. Neutralität, Trennung
fact/demand/interpretation/context, jede Faktenangabe und Parteiposition mit Quelle.

| Datei | Inhalt |
|---|---|
| `content/packs/btw2025/pack.yaml` | Thema in `topics` aufnehmen (Reihenfolge) |
| `topics/<id>.yaml` | `title`, `subtitle`, `color` (unterscheidbar von bestehenden), `icon`, `intro.scenes` (6–8 Szenen: title, context, ≥ 2 Fakten-Szenen stat/chart mit Quelle, positions-Szene neutral, Ausblick), `theses` (5), `quiz` (1–2), `next_topics`, `hotspots` (≤ 4, verweisen auf Intro-Szenen mit Requisiten) |
| `theses/theses.yaml` | 5 Thesen, davon 2 `core: true`; `statement`, `explainer`, `pro`/`contra` (gleich viele), `sources` |
| `positions/positions.yaml` | je These alle 5 Parteien (`agree`/`neutral`/`disagree`/`no_statement`) mit `justification`, `source`, `last_updated`; `votes: []` |
| `quiz/quiz.yaml` | 1–2 Wissensfragen (`choice` oder `estimate`) mit Quelle und Erklärung |
| `sources/*.yaml` | Wahlprogramme (vorhanden) + Fachquellen (Destatis, BMG, BBSR, Eurostat …) mit `accessed` |
| `easy/<id>.yaml` | Einfache Sprache (Regeln: `docs/AGENT-BRIEFING.md` Runde 11) |

Thesen-Qualität (bewährte Regeln, AGENTS.md Abschnitt 5): jedes Sachthema nur einmal im ganzen Pack, keine bereits
geltende Rechtslage als Forderung, Positiv-/Negativformulierungen mischen, These thematisch im richtigen Raum.
**Trennschärfe:** `pnpm content:report` ohne Warnungen (jedes Parteienpaar unterscheidet sich bei ≥ 25 % aller
Thesen, Kern ≥ 20 %, keine These ohne Unterschied). Content-Agents optimieren Kennzahlen notfalls mit unpassenden
Thesen – **alle Thesen und Positionen lesen**.

Ideen-Pool (nur Vorschläge, redaktionell prüfen; Kandidaten auch in `content/drafts/btw2025-kandidaten.yaml`):
- *Wohnen & Mieten:* Mietpreisbremse verlängern/verschärfen · bundesweiter Mietendeckel · Grunderwerbsteuer für
  erstes Eigenheim senken · Bauvorschriften lockern (Gebäudetyp E) · mehr Sozialwohnungen durch den Bund.
- *Gesundheit & Pflege:* Bürgerversicherung statt PKV/GKV-Trennung · Eigenanteil in der Pflege deckeln ·
  Krankenhausreform/Zentralisierung · Cannabis-Legalisierung zurücknehmen · Widerspruchslösung Organspende.
- *Europa & Außenpolitik:* Einstimmigkeit in der EU-Außenpolitik abschaffen · Taurus/Waffenlieferungen Ukraine
  (Abgrenzung zu „Sicherheit & Verteidigung“ beachten!) · EU-Erweiterung (Ukraine, Westbalkan) · Entwicklungs-
  zusammenarbeit kürzen · gemeinsame EU-Schulden.
Achtung Überschneidungen mit bestehenden Thesen (Stand Dezember 2026, `theses.yaml`):
- „Große Wohnungskonzerne sollen vergesellschaftet werden.“ liegt heute im Raum **Rente & Soziales** – beim Raum
  Wohnen & Mieten entscheiden: dorthin verschieben (dann Positionen/Kernthesen/Trennschärfe beider Räume neu
  prüfen) oder im Wohnraum ein anderes Sachthema wählen.
- „Die gesetzliche Rente soll zu einer Erwerbstätigenversicherung ausgebaut werden …“ (Rente) ist nah an einer
  Bürgerversicherung – in Gesundheit & Pflege klar auf die Kranken-/Pflegeversicherung abgrenzen.
- „Deutschland soll die Ukraine weiterhin militärisch unterstützen.“ liegt im Raum **Sicherheit** – Europa &
  Außenpolitik darf das nicht wiederholen.
- Mietendeckel ist eine Sieger-Animation (`rent_cap_smash`) – inhaltlich unabhängig halten.

## 4. Pro Raum: 3D und Code

| Bereich | Datei | Aufgabe |
|---|---|---|
| Requisiten | `features/world3d/props.tsx` | neue `PropVariant` + `<XyzProps/>` (Code-Geometrie, CC0-Stil wie bestehende Räume), Requisiten mit `HotspotTarget`, Quiz-Requisite |
| Ambiente | `features/world3d/rooms/ambience.tsx` | `<XyzAmbience/>` (Partikel/Licht passend zum Thema, dezent) |
| Kamera/Hotspots | `features/world3d/rooms/viewpoints.ts` | `ROOM_SPECS[<id>]`: `quiz`-Requisite, `hotspots` mit `point`/`distance`/`inset` passend zu den Requisiten-Positionen |
| Icon | `features/hall/topicIcon.ts` | Emoji/Glyph (Fallbacks für `wohnen`, `gesundheit`, `europa` existieren teilweise) |
| Sieger-/Kommentar | `content/packs/btw2025/showdown/commentary.yaml` | prüfen, ob Themen-Platzhalter `{topic}` gut klingen; keine neuen Pflichten |

Raum-Regeln (Runden 6–8): Requisiten links/rechts der Leinwand, nichts vor der Leinwand; Panel-Fokus-Modus
weicht auf die Gegenseite der Requisite aus (`roomHotspotSide`); Hotspot-Szenen inhaltlich passend zuordnen.
Vorschau: `/room-preview.html` (Raum wählen), Kamera je Phase prüfen.

## 5. Gruppenmodus, Auswertung, Tests

- Host: Raum erscheint automatisch in `HostSetup` (Themenauswahl), Halle/Räume über `tourOverride`; Lobby/Plenarsaal
  unverändert. Zeitschätzung prüfen (2.4).
- Auswertung: Heatmap/Scopes (`features/results/*`, `group-host/plenary/*`) skalieren auf 7–9 Themen (Umschalter
  umbrechen, Heatmap-Spalten lesbar) – Screenshots.
- Tests: `packages/content-schema` (Bundle valide), `packages/matching` (unverändert), `packages/game-logic`
  (Dauer, 2.2), `e2e/solo.spec.ts` (nutzt `bundle.topics[0]` – Reihenfolge beachten), `e2e/group.spec.ts`.

## 6. Abnahmekriterien (pro Raum)

1. `pnpm content:build` und `pnpm content:report` ohne Fehler/Warnungen; Inhalte gelesen (neutral, belegt, keine
   Dopplungen mit anderen Räumen).
2. Raum im Solo-Rundgang komplett spielbar (Intro mit Kamerafahrten zu Requisiten, Quiz, Thesen, Abschluss),
   2D-Fallback ebenso.
3. Halle zeigt alle Türen ohne Überlappung; Fahrten Halle↔Raum und Raum↔Nachbarraum sauber (2.1).
4. Wahlkampf mit allen Themen ≤ 90 s, Lebensbalken-Invariante gilt (2.2).
5. Gruppenmodus: Raum wählbar, 3D-Raumphasen wie bei den bestehenden Räumen; Auswertung lesbar.
6. Einfache Sprache vollständig (`easy/<id>.yaml`).
7. `pnpm typecheck`, `pnpm test`, `pnpm e2e` grün; Screenshots 1920×1080, 1366×768, 390×844.

## 7. Offene Entscheidungen

- Welche Räume und in welcher Reihenfolge? (Empfehlung: Wohnen & Mieten zuerst.)
- Halle: Variante A (empfohlen) oder C als Zwischenlösung?
- Wahlkampf: dynamische Rundenlänge oder Themenbündelung?
- Standardauswahl im Host-Setup bei mehr als 6 Räumen.
