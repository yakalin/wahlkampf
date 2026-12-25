# Wahlkampf – Politik erleben

> **Wahlkampf – Politik erleben** (Wortspiel: Wahl-*Kampf*): Interaktive, gamifizierte Web-App zur politischen
> Bildung. Ein virtueller Rundgang durch einen stilisierten Bundestag mit filmischen Themen-Intros, Thesen,
> transparenter Übereinstimmungs-Auswertung, einem Gruppenmodus für Beamer + Smartphones und einem humorvollen
> Wahlkampf im Plenarsaal. Erscheinungsbild: Comic-/Pop-Art – helle Papierfläche mit dezentem Ben-Day-Raster,
> dicke Tinte-Konturen, harte Versatzschatten und ausgewogene CMYK-Akzente (Gelb, Cyan, Magenta), keine
> dominierende Parteifarbe.

> Ein Orientierungsangebot – **keine Wahlempfehlung**.

> [!IMPORTANT]
> **Privates Projekt im Entwurfsstadium.**
> - **Inhalte ungeprüft:** Parteipositionen, Zahlen und Quellen sind noch nicht vollständig redaktionell geprüft
>   (offene Stellen sind mit `[PRÜFEN]` markiert). Bitte nicht als verlässliche Quelle zitieren.
> - **Satire:** Die Figuren sind Karikaturen von Personen des öffentlichen Lebens. Kampf, Sprüche und
>   Sieger-Animationen sind satirisch überzeichnet und keine Tatsachenbehauptungen.
> - **Unabhängig:** Es besteht keine Verbindung zu Parteien, zu den dargestellten Personen, zum Deutschen Bundestag
>   oder zur Bundeszentrale für politische Bildung (bpb) und ihrem Wahl-O-Mat.

## Trailer



https://github.com/user-attachments/assets/f752f13e-9aeb-468b-a895-ec444a68c0e6





**Unser Ziel:** Politik erlebbar machen, Nichtwählende zum Wählen bringen und die Demokratie stärken. Bei der
Bundestagswahl 2025 haben über 10 Millionen Wahlberechtigte nicht gewählt
([Bundeswahlleiterin](https://www.bundeswahlleiterin.de/info/presse/mitteilungen/bundestagswahl-2025/29_25_endgueltiges-ergebnis.html):
60.510.631 Wahlberechtigte, 49.928.653 Wählende).

## Schnellstart

```bash
pnpm install
pnpm dev            # baut Inhalte, startet Web (http://localhost:5173) + Server (:3001)
```

| Befehl | Zweck |
|---|---|
| `pnpm content:build` | Content-Packs validieren und nach `apps/web/public/content/` bauen |
| `pnpm content:validate` | Nur validieren (CI) |
| `pnpm test` | Unit- und Integrationstests (Vitest) |
| `pnpm typecheck` | TypeScript-Prüfung aller Pakete |
| `pnpm build && pnpm start` | Produktions-Build, Server liefert SPA + Socket.IO auf :3001 |
| `docker build -t wahlkampf . && docker run -p 3001:3001 wahlkampf` | Container |

## Struktur

```
apps/web            React-SPA (Solo, Gruppen-Host, Teilnehmer, Wahlkampf)
apps/server         Fastify + Socket.IO (Sessions nur im RAM)
packages/content-schema   Zod-Schema für alle Inhalte
packages/matching         Übereinstimmungs-Berechnung (Methodik)
packages/protocol         Echtzeit-Protokoll, Ablaufplan, Quizpunkte
packages/game-logic       Wahlkampf-Choreografie aus Ergebnissen
content/packs/<pack>      Redaktionelle Inhalte (YAML) – ohne Code-Änderung pflegbar
scripts/                  Content-Build, Abstimmungs-Import (abgeordnetenwatch.de)
docs/                     Plan, Methodik, Import-Anleitung
```

## Inhalte pflegen

Alle politischen Inhalte liegen als YAML unter `content/packs/<pack>/` (Themen, Intro-Szenen, Thesen,
Quizfragen, Parteipositionen, Abstimmungen, Quellen, Wahlkampf-Figuren). Jede Faktenangabe und jede
Parteiposition braucht eine Quelle; `pnpm content:validate` prüft Vollständigkeit, Querverweise und
Gleichbehandlung. Solange `review_status: draft` gesetzt ist, zeigt die App einen Entwurfs-Hinweis.

## Datenschutz

- Solo-Modus: Antworten nur im `localStorage` des Geräts.
- Gruppenmodus: Antworten nur im Arbeitsspeicher des Servers, nie mit Nicknames verknüpft ausgeliefert,
  Verteilungen erst ab einer Mindestanzahl Antworten, automatische Löschung.
