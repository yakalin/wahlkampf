# Namentliche Abstimmungen importieren

Das Skript `scripts/import-votes.ts` holt namentliche Abstimmungen aus der öffentlichen
API von [abgeordnetenwatch.de](https://www.abgeordnetenwatch.de/api) (v2, Daten unter CC0 1.0).
Es ermittelt automatisch die Parlamentsperiode „Bundestag 2025–2029“ und aggregiert die
Einzelstimmen je Fraktion zu `yes` / `no` / `abstain` / `absent` (`no_show` in der API).

## 1. Abstimmungen auflisten

```bash
pnpm tsx scripts/import-votes.ts --list
pnpm tsx scripts/import-votes.ts --list --search Klima
```

Ausgabe je Zeile: `id<TAB>Datum<TAB>Titel` (neueste zuerst).

## 2. Abstimmungen importieren

```bash
pnpm tsx scripts/import-votes.ts --poll 6824 --poll 6286 --pack btw2025
```

`--poll` kann mehrfach angegeben werden. Der Import:

- schreibt pro Abstimmung eine Entwurfsdatei nach `content/imports/<pack>/votes/bt-<poll-id>.yaml`
  (Format `VoteSchema` mit Ergebnis je Party-ID),
- schreibt eine passende Quelle nach `content/imports/<pack>/sources/aw-poll-<poll-id>.yaml`
  (Format `SourceSchema`, mit Abrufdatum),
- wartet mindestens 300 ms zwischen API-Requests, beachtet Pagination und den
  `User-Agent: plenum-content-import`.

Bekannte Fraktionen werden so auf Party-IDs abgebildet:

| Fraktion (abgeordnetenwatch.de) | Party-ID  |
| ------------------------------- | --------- |
| CDU/CSU                         | `cdu-csu` |
| AfD                             | `afd`     |
| SPD                             | `spd`     |
| BÜNDNIS 90/DIE GRÜNEN           | `gruene`  |
| Die Linke                       | `linke`   |

Unbekannte Fraktionen (z. B. `fraktionslos`) werden mit Warnung übersprungen und nicht in die
YAML geschrieben. Klammerzusätze wie „(Bundestag 2025 - 2029)“ und weiche Trennzeichen der API
werden bei der Zuordnung ignoriert.

**Wichtig:** Der Import schreibt bewusst **nicht** direkt in ein Content-Pack. Die Dateien sind
Entwürfe und müssen redaktionell geprüft werden (Titel, Datum, Ergebnis, ggf. fehlende
fraktionslose Stimmen, Quellen-URL).

## 3. Redaktionell ins Pack übernehmen

1. Datei aus `content/imports/<pack>/votes/` nach `content/packs/<pack>/votes/` verschieben.
2. Passende Quelldatei aus `content/imports/<pack>/sources/` nach `content/packs/<pack>/sources/`
   verschieben (oder in eine bestehende Quelldatei übernehmen).
3. In `content/packs/<pack>/positions/<these>.yaml` unter `votes:` verknüpfen:

```yaml
thesis: klima-01
program:
  # …
votes:
  - vote: bt-6824
    polarity: same
  - vote: bt-6286
    polarity: inverse
```

`polarity` beschreibt, was eine **Ja-Stimme** in dieser Abstimmung für die These bedeutet:

- `same`: Ja-Stimme = Zustimmung zur These (These und Abstimmungsgegenstand laufen in dieselbe Richtung).
- `inverse`: Ja-Stimme = Ablehnung der These.

Die Polarität muss redaktionell am konkreten Abstimmungstext geprüft werden; insbesondere bei
Beschlussempfehlungen und Änderungsanträgen kann die Richtung umgekehrt sein. Werden mehrere
Abstimmungen mit einer These verknüpft, bildet die Matching-Logik den Mittelwert der
Fraktionspositionen.

4. Validierung:

```bash
pnpm content:validate
pnpm test
```

Hinweis: In der Planungsdokumentation (`docs/PLAN.md`) steht im Beispiel noch `vote_ref`; das
tatsächliche Schema (`VoteLinkSchema` in `packages/content-schema`) verwendet das Feld `vote`.
