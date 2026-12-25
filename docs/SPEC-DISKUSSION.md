# Spec: Diskussionsimpulse & Moderationshilfe (Gruppenmodus)

Status: **umgesetzt in Runde 12** (Entscheidungen siehe `docs/AGENT-BRIEFING.md`, Runde 12) · ursprünglich: geplant · Zielrunde: 12 · Verantwortlich: neue Session (siehe `AGENTS.md`, Arbeitsweise mit Sub-Agents)

## 1. Ziel

Die Diskussionsphase im Gruppenmodus soll Moderierenden – auch unerfahrenen – eine **strukturierte,
kontroverse und faire Diskussion** ermöglichen, ohne dass sie sich vorbereiten müssen. Gleichzeitig darf sie
die Session nicht verlängern (Vorgabe 15–30 min) und muss am Beamer lesbar bleiben.

Leitprinzipien: Beutelsbacher Konsens (Kontroversität: was kontrovers ist, erscheint kontrovers; Überwältigungs-
verbot: keine Lenkung zu einer Position), Fakten/Forderungen/Einordnungen getrennt, jede Faktenangabe mit Quelle.

## 2. Ist-Stand (Dezember 2026)

- Phase `discussion` (Protokoll `packages/protocol/src/index.ts`, `buildPlan`) folgt auf `reveal` jeder These,
  optional abschaltbar (`options.discussion`, Runde 10/11), Timer `discussionSeconds` (0 = ohne Timer).
- Host-Anzeige `apps/web/src/features/group-host/HostDiscussion.tsx`: These, Timer, **ein fester, generischer
  Impulssatz** („Welche Argumente überzeugen euch …“) und die Listen `thesis.pro` / `thesis.contra` aus dem
  Content (alle sofort sichtbar). In 3D eingebettet über `group-host/world/HostWorldStage.tsx` (Raum-Panel).
- Content: `ThesisSchema` (`packages/content-schema/src/index.ts`) hat `explainer`, `pro: string[]`,
  `contra: string[]`, `sources: id[]` – Argumente **ohne eigene Quellen**, keine Leitfragen.
- Teilnehmer-Handy (`features/group-player/*`) zeigt in der Diskussion nur einen Wartehinweis.
- Einfache Sprache (Runde 11): `easy/<thema>.yaml` kann `pro`/`contra` vereinfachen.

Lücken: keine thesenspezifischen Leitfragen, alles gleichzeitig sichtbar (überfrachtet, nimmt die Diskussion
vorweg), keine Methode/Struktur, keine Verbindung zur eben gezeigten Verteilung, Handys ungenutzt.

## 3. Umfang

### 3.1 Content-Erweiterung (Schema, optional, abwärtskompatibel)

Neues optionales Feld `discussion` an `ThesisSchema`:

```yaml
- id: klima-01
  ...
  discussion:
    questions:            # 1–3 offene Leitfragen, neutral formuliert
      - "Was wäre für dich ein fairer Weg zur Klimaneutralität im Verkehr?"
      - "Wer sollte die Kosten des Umstiegs tragen?"
    perspectives:         # optional, 2–4 Rollenkarten für Perspektivwechsel
      - role: "Pendlerin vom Land"
        prompt: "Wie wirkt sich die Regel auf deinen Arbeitsweg aus?"
      - role: "Autozulieferer"
        prompt: "Was bedeutet die Regel für Arbeitsplätze?"
```

Zusätzlich dürfen Argumente optional eine Quelle tragen (bestehende String-Listen bleiben gültig):

```yaml
  pro:
    - "Klimaschutz im Verkehr kommt voran."            # wie bisher
    - text: "Der Verkehr verfehlt seine Klimaziele."   # neu: mit Quelle
      source: uba-thg-2025
      kind: fact                                       # fact | demand | interpretation
```

Validierung (`validate.ts`): `questions` 1–3, je ≤ 140 Zeichen, keine Suggestivfragen (redaktionell; technisch:
kein „Sollte man nicht …“ – optionaler Lint-Hinweis); `perspectives` 2–4; Quellen existieren; Argumente mit
`kind: fact` brauchen eine Quelle; **Balance-Regel: `pro.length === contra.length`** (heute nicht geprüft – zuerst
den Bestand prüfen, ggf. als Warnung in `content:report`, nicht als Fehler). Einfache Sprache: `EasyThesisSchema`
um `discussion.questions`/`perspectives` erweitern, `applyEasyLanguage` entsprechend.

Content-Aufgabe: Leitfragen für alle 30 Thesen (Kernthesen zuerst), Entwurfsstatus, Inhalte lesen und prüfen
(Erfahrung aus früheren Runden: Content-Agents formulieren gern suggestiv oder einseitig).

### 3.2 Host-Bildschirm: gestufte Diskussion

Die Diskussionsphase bekommt **Unterschritte**, die mit derselben Taste (→ / Leertaste / „Weiter“) durchlaufen
werden – analog zum Intro (Runde 11: `group-host/introControl.ts`, `stepForward` in `routes/Host.tsx`):

1. **Frage** – These + erste Leitfrage groß; kleine Erinnerung an die Verteilung aus `reveal` (Mini-Balken aus
   `aggregate.distributions[distKey(thesisId, round)]`, nur wenn nicht `suppressed`).
2. **Argumente** – Pro und Contra werden **paarweise abwechselnd** eingeblendet (je Tastendruck ein Paar), nie
   eine Seite zuerst komplett; Reihenfolge Pro/Contra pro These per Seed wechseln (Überwältigungsverbot).
   Argumente mit `kind` zeigen `KindBadge`, mit Quelle `SourceRef`.
3. **Perspektivwechsel** (nur wenn `perspectives` vorhanden) – Rollenkarten.
4. Nach dem letzten Unterschritt schaltet die Taste die Session weiter.

Technik: Unterschritte sind **reine Host-Anzeige** (kein Server-Zustand, kein Protokoll-Change nötig); ein
`hostDiscussionController` nach dem Muster von `hostIntroController`. Timer läuft unabhängig weiter.
„Alles zeigen“-Knopf für Moderierende, die frei diskutieren wollen. 2D- und 3D-Layout (Raum-Panel, Beamer-Schrift,
Panel darf nichts Wichtiges verdecken – ggf. `useFrameInset`).

### 3.3 Methoden-Auswahl (Setup)

Neue Session-Option `discussionMethod: 'open' | 'line' | 'perspectives'` (Protokoll + `HostSetup.tsx` +
Server-Allowlist `apps/server/src/index.ts` + `Session.setOptions` – jederzeit änderbar, da reine Anzeige):
- `open` (Standard): wie 3.2.
- `line` – „Positionslinie“: Beamer zeigt eine Linie „stimme voll zu ↔ stimme gar nicht zu“ mit der Bitte, sich
  im Raum aufzustellen; danach Argumente. Keine Daten nötig.
- `perspectives` – startet mit den Rollenkarten; auf Handys bekommt jede Person eine zufällige Rolle (siehe 3.4).
Zeitschätzung (`estimateDurationSeconds`) unverändert (Timer bestimmt die Dauer).

### 3.4 Teilnehmer-Handys (optional, zweite Ausbaustufe)

- In der Diskussion zeigt das Handy die aktuelle Leitfrage und – bei `perspectives` – eine **zufällige Rollenkarte**
  (clientseitig per Seed aus `participantId` + `thesisId`, kein Server-Zustand, keine Verknüpfung mit Antworten).
- Kein Chat, keine Freitexte (Datenschutz Art. 9, Moderationsaufwand).

### 3.5 Solo-Rundgang (klein)

`features/questions/ThesisCard.tsx`: Leitfragen als aufklappbarer Bereich „Zum Weiterdenken“ unter Pro/Contra.

## 4. Nicht-Ziele

Keine Freitext-Eingaben oder Abstimmungen über Argumente; keine KI-generierten Inhalte zur Laufzeit; keine
Bewertung „richtiger“ Argumente; keine Moderationsnotizen auf einem Zweitgerät (eigene, spätere Spec: bräuchte
Host-Token-Weitergabe).

## 5. Dateien (voraussichtlich)

| Bereich | Dateien |
|---|---|
| Schema/Validierung | `packages/content-schema/src/index.ts`, `validate.ts`, `easy.ts`, `validate.test.ts`, `scripts/build-content.ts` (nur falls nötig), `discrimination.ts`/`content:report` (Balance-Warnung) |
| Protokoll/Server | `packages/protocol/src/index.ts` (`discussionMethod`), `apps/server/src/index.ts`, `apps/server/src/sessions/Session.ts` (+ Tests) |
| Host | `features/group-host/HostDiscussion.tsx`, neues `features/group-host/discussionControl.ts`, `routes/Host.tsx` (`stepForward`), `group-host/world/HostWorldStage.tsx`, `HostSetup.tsx`, `HostLobby.tsx` (Optionsanzeige) |
| Handy | `features/group-player/*` (Diskussionsansicht) |
| Solo | `features/questions/ThesisCard.tsx` |
| Content | `content/packs/btw2025/theses/theses.yaml`, `content/packs/btw2025/easy/*.yaml` |

Feste Schnittstellen beachten (AGENTS.md Abschnitt 6); Test-Fixtures in `packages/*/src/*.test.ts` und
`apps/server/src/testing/fixture.ts` mitziehen.

## 6. Abnahmekriterien

1. Eine Diskussion lässt sich mit nur einer Taste vollständig durchlaufen (Frage → Argumentpaare → ggf. Rollen →
   nächste Phase); ← geht einen Unterschritt zurück; Tastendruck während einer Kamerafahrt überspringt nichts.
2. Pro und Contra erscheinen nie einseitig; bei gleichem Seed gleiche Reihenfolge, über Thesen wechselnd.
3. Thesen ohne `discussion` funktionieren wie heute (generischer Impuls).
4. Distributions-Erinnerung respektiert `minGroupSize` (k-Anonymität) – bei `suppressed` kein Balken.
5. Beamer 1920×1080 und 1366×768: nichts abgeschnitten, Host-Leiste frei, Raum-Requisiten nicht verdeckt.
6. Einfache Sprache wirkt auch auf Leitfragen/Rollen.
7. `pnpm content:build`, `pnpm typecheck`, `pnpm test`, `pnpm e2e` grün; `e2e/group.spec.ts` um die Unterschritte
   erweitert (Diskussion durchklicken).
8. Inhalte: alle Leitfragen gelesen – neutral, offen, nicht suggestiv; Rollen ausgewogen.

## 7. Offene Entscheidungen (vor Umsetzung mit dem Projektinhaber klären)

- Sollen Argumente standardmäßig gestuft (3.2) oder alle sofort erscheinen? Empfehlung: gestuft, mit „Alles zeigen“.
- Positionslinie (`line`) gewünscht? Braucht physischen Raum – für Online-Seminare ungeeignet.
- Handy-Rollenkarten (3.4) in Runde 12 oder später?
