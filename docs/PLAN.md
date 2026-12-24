# Umsetzungsplan: Interaktive, gamifizierte Bundestags-App

Stand: 2026-12-23 · Auftraggeber: Politische Weiterbildungsakademie

---

## 0. Getroffene Entscheidungen

| Thema | Entscheidung |
|---|---|
| Kontext | Projekt einer politischen Weiterbildungsakademie → Beutelsbacher Konsens gilt |
| Showdown | Kanzlerkandidaten/Spitzenpersonen als Kämpfer (austauschbar, mit „Nur Logos“-Fallback) |
| Datenquellen | Wahlprogramme **und** namentliche Abstimmungen (abgeordnetenwatch.de API), getrennt ausgewiesen |
| Wahlbezug | Wahlunabhängig: Inhalte als austauschbare „Content-Packs“ (z. B. `btw2025`, später `btw2029`, Landtagswahlen) |
| Fragetypen | Meinungsthesen (nie bewertet, anonym) + Fakten-/Schätzfragen (Punkte, Rangliste) |
| Verzweigung | Alle bekommen dieselben Kernthesen; Verzweigung nur bei Reihenfolge + optionalen Vertiefungen |
| Gruppenmodus | Inkl. Diskussionsphase und optionaler Zweitabstimmung („Meinungswandel“) |
| Darstellung | 2D/2.5D (Parallax, Kamerafahrten), datengetriebene Animationen statt Videoproduktion |

---

## 1. Tech-Stack

| Bereich | Wahl |
|---|---|
| Sprache / Repo | TypeScript, pnpm-Workspaces-Monorepo |
| Frontend | React 19 + Vite, React Router, Zustand (State) |
| Styling | Tailwind CSS + CSS-Variablen für Themes (Raum-Farbwelten) |
| Animation | Motion (Framer Motion) für UI/Intros/Infografiken; PixiJS für den Showdown |
| Charts | visx oder eigene SVG-Komponenten (animierbar, barrierearm) |
| Audio | Howler.js (SFX, Kommentator), global stummschaltbar |
| Backend | Node 22 + Fastify + Socket.IO |
| Session-State | In-Memory (Map), optional Redis-Adapter für Skalierung |
| Inhalte | YAML/Markdown im Repo, Zod-Schemas, Build-Validierung; Decap CMS als Redaktions-UI |
| QR-Code | `qrcode` (serverseitig oder clientseitig gerendert) |
| Tests | Vitest (Logik, Matching, Protokoll), Playwright (E2E inkl. Multi-Client-Gruppenszenario) |
| Deployment | Docker (ein Container: Fastify liefert SPA + Socket.IO), Hosting in DE (z. B. Hetzner), Caddy für TLS |
| Qualität | ESLint, Prettier, GitHub Actions CI (lint, typecheck, test, content-validate) |

---

## 2. Projektstruktur

```
wahlkampf/
├─ apps/
│  ├─ web/                    # React-SPA (Solo, Teilnehmer, Host, Showdown)
│  │  ├─ src/
│  │  │  ├─ routes/           # /, /tour, /raum/:id, /ergebnis, /host, /join/:code, /play, /methodik, /quellen
│  │  │  ├─ features/
│  │  │  │  ├─ hall/          # Eingangshalle / Navigation
│  │  │  │  ├─ room/          # Themenraum: Intro → Thesen → Weiterleitung
│  │  │  │  ├─ intro-player/  # Szenen-Engine für filmische Intros
│  │  │  │  ├─ questions/     # Thesen- & Quizkomponenten
│  │  │  │  ├─ results/       # Persönliche Auswertung
│  │  │  │  ├─ group-host/    # Präsentationsansicht
│  │  │  │  ├─ group-player/  # Teilnehmeransicht (mobile-first)
│  │  │  │  └─ showdown/      # PixiJS-Arena
│  │  │  ├─ ui/               # Design-System-Komponenten
│  │  │  └─ lib/              # Storage, Socket-Client, a11y-Helfer
│  └─ server/                 # Fastify + Socket.IO
│     └─ src/
│        ├─ sessions/         # SessionManager, State-Machine, Codes, TTL
│        ├─ aggregation/      # Verteilungen, k-Anonymität, Streuung
│        └─ http/             # Health, Content-Auslieferung, QR
├─ packages/
│  ├─ content-schema/         # Zod-Schemas + Typen für alle Inhalte
│  ├─ matching/               # Pure Matching-Logik (Client + Server nutzen dieselbe)
│  ├─ protocol/               # Socket-Events + Payload-Schemas (Zod)
│  └─ game-logic/             # Quiz-Punkte, Showdown-Choreografie aus Ergebnissen
├─ content/
│  └─ packs/btw2025/
│     ├─ pack.yaml            # Metadaten, Parteien-Auswahl + Kriterium, Stand
│     ├─ parties/*.yaml
│     ├─ fighters/*.yaml      # Personen/Skins, austauschbar
│     ├─ topics/*.yaml        # Themenräume inkl. Intro-Szenen
│     ├─ theses/*.yaml
│     ├─ quiz/*.yaml
│     ├─ positions/*.yaml     # Programm-Positionen
│     ├─ votes/*.yaml         # Importierte Abstimmungen + Thesen-Zuordnung
│     └─ sources.yaml
├─ scripts/
│  ├─ import-votes.ts         # abgeordnetenwatch-API → votes/*.yaml (Entwurf, redaktionell zu prüfen)
│  └─ validate-content.ts
└─ docs/                      # Methodik, Redaktionsleitfaden, Datenschutz, Lehrkräfte-Material
```

---

## 3. Inhaltsschema (Auszug)

```yaml
# topics/klima.yaml
id: klima
title: Klima und Energie
color: "#2f8f6b"
order_hint: 3
intro:
  duration_s: 75
  scenes:
    - type: title
      text: "Klima und Energie"
    - type: stat
      kind: fact            # fact | demand | interpretation (Pflichtfeld → Trennung sichtbar)
      value: "≈ 55 %"
      label: "Anteil erneuerbarer Energien am Bruttostromverbrauch 2024"
      source: uba-2025-ee
    - type: chart
      chart: line
      data_ref: co2-emissionen-1990-2024
      source: uba-2025-thg
    - type: positions
      text: "Die Parteien setzen unterschiedliche Schwerpunkte …"
theses: [klima-01, klima-02]
quiz: [klima-q1]
deep_dives: [klima-vertiefung-ccs]
```

```yaml
# theses/klima-01.yaml
id: klima-01
topic: klima
statement: "Das Verbrenner-Aus für Neuwagen ab 2035 soll bestehen bleiben."
explainer: "Die EU hat beschlossen …"
pro: ["…"]
contra: ["…"]
sources: [eu-2023-co2-flotten]
```

```yaml
# positions/klima-01.yaml
thesis: klima-01
program:
  - party: cdu-csu
    position: disagree      # agree | neutral | disagree
    justification: "…"
    source: cdu-wahlprogramm-2025-s42
    last_updated: 2025-01-20
votes:
  - vote_ref: bt-2024-xxx    # aus votes/*.yaml
    polarity: same           # Ja-Stimme = Zustimmung zur These (same) oder Ablehnung (inverse)
```

```yaml
# fighters/merz.yaml
id: merz
party: cdu-csu
display_name: "Friedrich Merz"
mode: person                 # person | logo (Fallback-Skin)
sprite_sheet: fighters/merz.png
catchphrases:                # nur Kampfsprüche oder belegte Forderungen mit Quelle
  - text: "Ran an die Schuldenbremse!"
    sourced: false
```

**Regeln (per `validate-content` erzwungen):**
- Jede `stat`/Faktenszene braucht `source`, jede Position `source` + `last_updated`.
- Jede Partei des Packs braucht zu jeder These eine Programmposition (oder explizit `no_statement`).
- Alle Fighter haben gleiche Anzahl Animationen/Sprüche (Gleichbehandlungs-Check).
- Parteiauswahl-Kriterium muss in `pack.yaml` dokumentiert sein.

---

## 4. Matching-Methodik (packages/matching)

- Nutzerantwort auf 5er-Skala: `+2, +1, 0, −1, −2`; „überspringen“ → Frage fällt raus.
- Parteiposition:
  - **Programm:** agree = +2, neutral = 0, disagree = −2.
  - **Abstimmung:** Fraktionsanteil `(Ja − Nein) / abgegebene Stimmen` × 2 (−2…+2), Polarität beachtet; mehrere Abstimmungen je These → Mittelwert.
- Punkte je These: `4 − |u − p|` (0…4); Themen-Gewichtung „wichtig“ ⇒ ×2.
- Übereinstimmung = Σ Punkte / Σ max. Punkte × 100 %.
- Ausgewiesen werden **getrennt**: „laut Programm“, „laut Abstimmungsverhalten“ (nur über Thesen mit Abstimmungsdaten, Anzahl angezeigt), dazu Aufschlüsselung je Thema und je These.
- Berechnung läuft clientseitig; dieselbe Funktion nutzt der Server für Gruppen-Durchschnitte.
- `/methodik`-Seite erklärt Formel mit interaktivem Beispiel.
- Ergebnisseite: Parteien alphabetisch oder zufällig sortierbar, Hinweis „Keine Wahlempfehlung“.

---

## 5. Gruppenmodus

### Session-State-Machine
```
lobby → [für jedes Thema: intro → quiz? → thesis → reveal → discussion → revote?] → summary → showdown → ended
```
Der Host steuert jeden Übergang; automatisch weiter, wenn alle geantwortet haben (Host kann jederzeit überspringen / Timer setzen).

### Socket-Protokoll (packages/protocol, Zod-validiert)

Host → Server: `host:create`, `host:start`, `host:advance`, `host:skip`, `host:kick`, `host:end`, `host:setOptions` (k-Min, Revote an/aus, Fighter-Modus Person/Logo)
Teilnehmer → Server: `player:join {code, nickname}`, `player:answer {thesisId, value, round}`, `player:quizAnswer`, `player:resume {token}`
Server → alle: `session:state` (Phase, Thema, Fortschritt „x/y geantwortet“ – ohne Namen↔Antwort)
Server → Host: `agg:distribution {thesisId, counts | suppressed}`, `agg:spread`, `agg:shift` (Revote), `agg:quizLeaderboard`, `agg:partyMatch` (nur Summary/Showdown)
Server → Teilnehmer: `player:ack`, persönliche Quiz-Punkte

- Session-Code: 6 Zeichen ohne verwechselbare Zeichen (kein 0/O/1/I), QR mit `/join/CODE`.
- Reconnect über zufälliges Resume-Token in `sessionStorage`; Host-Reconnect über Host-Token.
- Session-TTL: 4 h Inaktivität → vollständige Löschung.

### Datenschutz
- Keine Accounts, keine Persistenz politischer Antworten auf dem Server (nur RAM, Löschung bei Session-Ende).
- Server hält Antworten nur unter zufälliger Participant-ID; Nickname wird nie mit Antworten an irgendeinen Client geschickt.
- **k-Anonymität pro Anzeige**: Verteilung nur bei ≥ k Antworten (Standard k = 5, konfigurierbar, min 3).
- Solo-Modus: Antworten nur in `localStorage`, „Alles löschen“-Button.
- Keine Third-Party-Tracker, selbst gehostete Fonts.
- Datenschutzerklärung + Art.-9-DSGVO-Hinweis in `docs/`.

### Gruppenvisualisierung
- Gestapelter 5er-Balken je These + Streuungsindikator („Gruppe einig ↔ gespalten“, auf Basis der Standardabweichung).
- Revote: Pfeil-/Sankey-Darstellung des Meinungswandels.
- Diskussionsphase: Pro/Contra-Argumente auf Großbildschirm, Timer.

---

## 6. Finaler Showdown

- **Grundlage:** durchschnittliche Gruppenübereinstimmung je Partei, berechnet je Thema.
- **Choreografie (packages/game-logic, deterministisch aus den Daten):**
  - Runde pro Thema; Lebensbalken = Übereinstimmung: jede Figur verliert je Runde den Anteil ihrer fehlenden Übereinstimmung, der auf das Thema entfällt (Gewicht 100 − Themenwert); getroffen wird sie von einer Figur mit höherer Themenübereinstimmung. Nach der letzten Runde steht jeder Balken auf der Gesamtübereinstimmung (Runde 9).
  - Bei mehreren Parteien: Turnier-Bracket bzw. Battle-Royale-Format; die Endplatzierung entspricht genau dem Gesamt-Ranking.
  - Jede Runde zeigt eingeblendet: Thema + Prozentwerte (Transparenz).
- **Darstellung:** PixiJS, eigene stilisierte 2D-Karikaturen (selbst illustriert, keine Fotos, kein Nachbau bestehender Spiele), Arena im stilisierten Plenarsaal, Lebensbalken, fliegende Wahlzettel, Kommentator (Text + optional Audio).
- **Schutzregeln:** keine erfundenen Zitate realer Personen; „K.O.“ = Wahlzettel-Regen, keine Gewaltdarstellung; gleicher Animationsumfang für alle; Abschluss-Tafel mit allen Prozentwerten + „Visualisierung, keine Empfehlung“; Fighter-Modus „Nur Logos“ umschaltbar.
- Solo-Variante: Showdown basiert auf eigener Übereinstimmung.
- `prefers-reduced-motion` → statische Ergebnisszene.

---

## 7. Design & Barrierefreiheit

- Designsprache: Glas/Licht/Kuppel-Motiv, Dokumentar-Typografie, je Raum eigene Farbwelt; Arcade-Stil nur im Showdown.
- Mobile-first für Teilnehmer, eigene 16:9-Layouts für Host (große Schrift, Distanzlesbarkeit).
- WCAG 2.2 AA: Tastaturbedienung, Fokus-Styles, Kontraste, ARIA-Live für Fortschritt, Untertitel/Transkript für jede Intro-Szene (automatisch, da textbasiert), Skip-Intro, Reduced Motion, Ton aus per Default auf Teilnehmergeräten.
- Später: Einfache-Sprache-Variante als Content-Feld.

---

## 8. Meilensteine

### M0 – Fundament
- Monorepo, Tooling, CI, Docker-Grundgerüst
- `content-schema` + `validate-content`
- Design-Tokens & Basis-UI-Komponenten

### M1 – Solo-Kern (Phase 1 der Vision)
- Landingpage, Eingangshalle mit 5 Raum-Türen + Fortschritt
- Intro-Player (Szenen-Engine: title, stat, chart, positions, quote-with-source)
- Thesen-Komponente (5er-Skala, überspringen, „wichtig“ markieren)
- Fakten-/Schätzquiz (Solo ohne Rangliste)
- `matching`-Paket inkl. Tests
- Ergebnisseite (Programm vs. Abstimmung, je Thema/These), `/methodik`, `/quellen`
- Content-Pack `btw2025` mit 5 Themen × 2–3 Thesen (Platzhalter → redaktionell geprüft)

### M2 – Gruppenmodus (Phase 2)
- Server: SessionManager, State-Machine, Codes, TTL, Reconnect
- `protocol`-Paket
- Host-Ansicht (Lobby mit QR, Phasensteuerung, Verteilungen, Streuung, Diskussion, Revote)
- Teilnehmer-Ansicht (Join, Nickname, Antworten, persönliches Ergebnis)
- Quiz-Rangliste (nur Faktenfragen)
- k-Anonymität, Playwright-Test mit 30 simulierten Clients

### M3 – Showdown & Polishing (Phase 3)
- `game-logic`-Choreografie + Tests
- PixiJS-Arena, Fighter-Skins (Platzhalter → Illustrationen), Kommentator, SFX
- Raumübergänge, Mikroanimationen
- `import-votes`-Skript, Decap CMS
- Lehrkräfte-/Moderationsleitfaden, Datenschutzerklärung

### M4 – Härtung
- Lasttest (z. B. 10 Sessions × 40 Teilnehmer), Accessibility-Audit, Lighthouse
- Redaktions-Review aller Inhalte (Vier-Augen-Prinzip), juristische Prüfung der Fighter-Darstellung

---

## 9. Subagent-Aufteilung (bei Umsetzung)

Geeignet für parallele DeepSeek-V4.1-Flash-Subagents (`opencode-go/deepseek-v4.1-flash`), jeweils mit klarer Schnittstelle:
- UI-Komponenten des Design-Systems
- Intro-Szenen-Typen
- Charts/Gruppenvisualisierungen
- Testsuites (Matching, Protokoll, E2E)
- Inhaltsentwürfe für Themenräume (**nur Entwürfe, zwingend menschliche Redaktion**)

Beim Haupt-Agent bleiben: Architektur, `content-schema`, `matching`, `protocol`, Session-State-Machine, Datenschutzlogik, Showdown-Choreografie.

---

## 10. Offene Punkte

- Parteiauswahl-Kriterium (z. B. „im aktuellen Bundestag vertreten“) – Entscheidung der Akademie
- Welche Personen als Fighter, solange die Kandidaten für 2029 unbekannt sind (Vorschlag: aktuelle Partei-/Fraktionsvorsitzende)
- Wer illustriert die Figuren / Räume (intern, Freelancer, KI-gestützt mit Nachbearbeitung)?
- Redaktionsteam + Freigabeprozess für Inhalte
- Hosting-Verantwortung bei der Akademie (Domain, Server, Impressum)
