# Briefing für parallele Entwicklungs-Agents

Projekt: **„Plenum“** – interaktive, gamifizierte Web-App zur politischen Bildung (Auftraggeber: politische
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
