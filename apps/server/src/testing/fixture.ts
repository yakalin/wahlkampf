import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ContentBundleSchema, type ContentBundle } from '@wk/content-schema';

export const TEST_PACK_ID = 'testpack';

/** Kleines, vollständiges In-Memory-Test-Bundle (unabhängig vom echten Content-Ordner). */
export function buildTestBundle(): ContentBundle {
  return ContentBundleSchema.parse({
    pack: {
      id: TEST_PACK_ID,
      title: 'Test-Paket',
      election: 'Testwahl 2026',
      updated: '2026-01-01',
      party_selection_criterion: 'Alle Parteien im Testparlament sind enthalten.',
      parties: ['alpha', 'beta'],
      topics: ['thema'],
      disclaimer: 'Nur Testdaten.',
      review_status: 'reviewed',
    },
    parties: [
      { id: 'alpha', name: 'Alpha', short: 'A', color: '#3366cc' },
      { id: 'beta', name: 'Beta', short: 'B', color: '#cc6633' },
    ],
    fighters: [
      {
        id: 'alpha-figur',
        party: 'alpha',
        display_name: 'Alpha Figur',
        mode: 'person',
        catchphrases: [{ text: 'Vorwärts.' }],
      },
      {
        id: 'beta-figur',
        party: 'beta',
        display_name: 'Beta Figur',
        mode: 'person',
        catchphrases: [{ text: 'Stopp.' }],
      },
    ],
    topics: [
      {
        id: 'thema',
        title: 'Testthema',
        subtitle: 'Ein Thema zum Testen',
        color: '#2f8f6b',
        icon: '🏛️',
        intro: {
          scenes: [{ type: 'title', title: 'Willkommen', duration: 3 }],
        },
        theses: ['these-a', 'these-b'],
        quiz: ['quiz-choice', 'quiz-estimate'],
        hotspots: [{ prop: 'turm', label: 'Turm', scene: 0 }],
      },
    ],
    theses: [
      {
        id: 'these-a',
        topic: 'thema',
        statement: 'Die erste Testthese ist hinreichend lang formuliert.',
        core: true,
        explainer: 'Erklärung zur ersten These.',
        pro: ['Dafür spricht etwas.'],
        contra: ['Dagegen spricht etwas.'],
      },
      {
        id: 'these-b',
        topic: 'thema',
        statement: 'Die zweite Testthese ist ebenfalls ausreichend lang.',
        explainer: 'Erklärung zur zweiten These.',
        pro: ['Dafür spricht etwas.'],
        contra: ['Dagegen spricht etwas.'],
      },
    ],
    quiz: [
      {
        id: 'quiz-choice',
        topic: 'thema',
        type: 'choice',
        question: 'Welche Antwort ist richtig?',
        options: ['Null', 'Eins', 'Zwei'],
        correct: 1,
        explanation: 'Eins ist richtig.',
        source: 'quelle',
        time_limit: 20,
      },
      {
        id: 'quiz-estimate',
        topic: 'thema',
        type: 'estimate',
        question: 'Wie hoch ist der Wert?',
        answer: 100,
        min: 0,
        max: 200,
        step: 5,
        unit: 'Prozent',
        tolerance: 10,
        explanation: 'Der Wert liegt bei 100.',
        source: 'quelle',
        time_limit: 20,
      },
    ],
    positions: [
      {
        thesis: 'these-a',
        program: [
          {
            party: 'alpha',
            position: 'agree',
            justification: 'Alpha stimmt zu.',
            source: 'quelle',
            last_updated: '2026-01-01',
          },
          {
            party: 'beta',
            position: 'disagree',
            justification: 'Beta stimmt nicht zu.',
            source: 'quelle',
            last_updated: '2026-01-01',
          },
        ],
        votes: [{ vote: 'vote-1', polarity: 'same' }],
      },
      {
        thesis: 'these-b',
        program: [
          {
            party: 'alpha',
            position: 'disagree',
            justification: 'Alpha stimmt nicht zu.',
            source: 'quelle',
            last_updated: '2026-01-01',
          },
          {
            party: 'beta',
            position: 'agree',
            justification: 'Beta stimmt zu.',
            source: 'quelle',
            last_updated: '2026-01-01',
          },
        ],
      },
    ],
    votes: [
      {
        id: 'vote-1',
        title: 'Testabstimmung',
        date: '2026-01-15',
        source: 'quelle',
        results: {
          alpha: { yes: 100, no: 40, abstain: 10 },
          beta: { yes: 30, no: 90, abstain: 5 },
        },
      },
    ],
    sources: [
      {
        id: 'quelle',
        title: 'Testquelle',
        publisher: 'Testverlag',
        accessed: '2026-01-01',
      },
    ],
    built_at: '2026-01-01T00:00:00.000Z',
  });
}

export interface TempContent {
  dir: string;
  cleanup: () => void;
}

/** Schreibt das Test-Bundle als `<packId>.json` in ein temporäres Verzeichnis. */
export function createTempContent(bundle: ContentBundle = buildTestBundle()): TempContent {
  const root = mkdtempSync(join(tmpdir(), 'wk-server-test-'));
  const dir = join(root, 'content');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${bundle.pack.id}.json`), JSON.stringify(bundle));
  return {
    dir,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}
