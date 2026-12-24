import { describe, expect, it } from 'vitest';
import {
  estimateDurationSeconds,
  selectTheses,
  Nickname,
  SessionCode,
  SessionOptionsSchema,
  buildPlan,
  estimateCorrectness,
  quizPoints,
  type Phase,
  type PlanInput,
  type SessionOptions,
} from './index.ts';

const planBundle: PlanInput = {
  topics: [
    { id: 'klima', theses: ['klima-1', 'klima-2'], quiz: ['klima-q1'] },
    { id: 'sozial', theses: ['sozial-1'], quiz: [] },
  ],
};

const options = (overrides: Partial<SessionOptions> = {}): SessionOptions =>
  SessionOptionsSchema.parse(overrides);

/** Kompakte, lesbare Darstellung einer Phase für Reihenfolge-Tests. */
const label = (p: Phase): string => {
  switch (p.type) {
    case 'intro':
      return `intro:${p.topicId}`;
    case 'quiz':
      return `quiz:${p.quizId}`;
    case 'quiz-reveal':
      return `quiz-reveal:${p.quizId}`;
    case 'thesis':
      return `thesis:${p.thesisId}:${p.round}`;
    case 'reveal':
      return `reveal:${p.thesisId}:${p.round}`;
    case 'discussion':
      return `discussion:${p.thesisId}`;
    default:
      return p.type;
  }
};

describe('SessionCode', () => {
  it('trimmt und schreibt in Großbuchstaben um', () => {
    expect(SessionCode.parse('  ab2cd9  ')).toBe('AB2CD9');
    expect(SessionCode.parse('xyz789')).toBe('XYZ789');
  });

  it('akzeptiert alle Zeichen des Alphabets', () => {
    expect(SessionCode.safeParse('ABCDEF').success).toBe(true);
    expect(SessionCode.safeParse('GHJKLM').success).toBe(true);
    expect(SessionCode.safeParse('NPQRST').success).toBe(true);
    expect(SessionCode.safeParse('UVWXYZ').success).toBe(true);
    expect(SessionCode.safeParse('234567').success).toBe(true);
    expect(SessionCode.safeParse('89').success).toBe(false); // zu kurz
  });

  it.each([
    ['O', 'ABCDEO'],
    ['0', 'ABCDE0'],
    ['I', 'ABCDEI'],
    ['1', 'ABCDE1'],
    ['o klein', 'abcdeo'],
  ])('lehnt verwechselbare Zeichen ab (%s)', (_name, code) => {
    expect(SessionCode.safeParse(code).success).toBe(false);
  });

  it('lehnt falsche Länge und Sonderzeichen ab', () => {
    expect(SessionCode.safeParse('ABC23').success).toBe(false);
    expect(SessionCode.safeParse('ABC2345').success).toBe(false);
    expect(SessionCode.safeParse('ABC-23').success).toBe(false);
    expect(SessionCode.safeParse('').success).toBe(false);
  });
});

describe('Nickname', () => {
  it('trimmt und normalisiert Leerzeichen', () => {
    expect(Nickname.parse('  Anna   Maria  ')).toBe('Anna Maria');
    expect(Nickname.parse(' Max\tMustermann ')).toBe('Max Mustermann');
    expect(Nickname.parse('Lena\nMeyer')).toBe('Lena Meyer');
  });

  it('prüft Länge nach Normalisierung (2–20 Zeichen)', () => {
    expect(Nickname.safeParse(' A ').success).toBe(false);
    expect(Nickname.safeParse('AB').success).toBe(true);
    expect(Nickname.safeParse('A'.repeat(20)).success).toBe(true);
    expect(Nickname.safeParse('A'.repeat(21)).success).toBe(false);
  });
});

describe('buildPlan', () => {
  it('baut den Ablauf ohne Quiz und ohne Revote', () => {
    const plan = buildPlan(planBundle, options({ quiz: false, revote: false }));
    expect(plan.map(label)).toEqual([
      'lobby',
      'intro:klima',
      'thesis:klima-1:1',
      'reveal:klima-1:1',
      'discussion:klima-1',
      'thesis:klima-2:1',
      'reveal:klima-2:1',
      'discussion:klima-2',
      'intro:sozial',
      'thesis:sozial-1:1',
      'reveal:sozial-1:1',
      'discussion:sozial-1',
      'showdown',
      'summary',
      'ended',
    ]);
    expect(plan.every((p) => p.type !== 'quiz' && p.type !== 'quiz-reveal')).toBe(true);
    const discussions = plan.filter((p) => p.type === 'discussion');
    expect(discussions).toHaveLength(3);
    expect(discussions.every((p) => p.type === 'discussion' && p.endsAt === null)).toBe(true);
  });

  it('ohne Diskussionsrunden: weder Diskussion noch Revote, auch wenn revote gesetzt ist', () => {
    const plan = buildPlan(planBundle, options({ quiz: false, revote: true, discussion: false }));
    expect(plan.map(label)).toEqual([
      'lobby',
      'intro:klima',
      'thesis:klima-1:1',
      'reveal:klima-1:1',
      'thesis:klima-2:1',
      'reveal:klima-2:1',
      'intro:sozial',
      'thesis:sozial-1:1',
      'reveal:sozial-1:1',
      'showdown',
      'summary',
      'ended',
    ]);
  });

  it('baut den Ablauf mit Quiz und Revote', () => {
    const plan = buildPlan(
      { topics: [{ id: 'klima', theses: ['a'], quiz: ['q'] }] },
      options({ quiz: true, revote: true }),
    );
    expect(plan.map(label)).toEqual([
      'lobby',
      'intro:klima',
      'quiz:q',
      'quiz-reveal:q',
      'thesis:a:1',
      'reveal:a:1',
      'discussion:a',
      'thesis:a:2',
      'reveal:a:2',
      'showdown',
      'summary',
      'ended',
    ]);
    const quiz = plan.find((p) => p.type === 'quiz');
    expect(quiz?.type === 'quiz' && quiz.endsAt).toBe(0);
  });

  it('unterstützt alle vier Kombinationen aus quiz/revote', () => {
    const base = { topics: [{ id: 't', theses: ['a'], quiz: ['q'] }] };
    expect(buildPlan(base, options({ quiz: true, revote: false })).map(label)).toEqual([
      'lobby',
      'intro:t',
      'quiz:q',
      'quiz-reveal:q',
      'thesis:a:1',
      'reveal:a:1',
      'discussion:a',
      'showdown',
      'summary',
      'ended',
    ]);
    expect(buildPlan(base, options({ quiz: false, revote: true })).map(label)).toEqual([
      'lobby',
      'intro:t',
      'thesis:a:1',
      'reveal:a:1',
      'discussion:a',
      'thesis:a:2',
      'reveal:a:2',
      'showdown',
      'summary',
      'ended',
    ]);
  });

  it('wählt Themen gemäß options.topics in gewählter Reihenfolge aus', () => {
    const plan = buildPlan(
      planBundle,
      options({ quiz: false, revote: false, topics: ['sozial'] }),
    );
    expect(plan.map(label)).toEqual([
      'lobby',
      'intro:sozial',
      'thesis:sozial-1:1',
      'reveal:sozial-1:1',
      'discussion:sozial-1',
      'showdown',
      'summary',
      'ended',
    ]);

    const reordered = buildPlan(
      planBundle,
      options({ quiz: false, revote: false, topics: ['sozial', 'klima'] }),
    );
    expect(
      reordered
        .filter((p) => p.type === 'intro')
        .map((p) => (p.type === 'intro' ? p.topicId : '')),
    ).toEqual(['sozial', 'klima']);
  });

  it('ignoriert unbekannte Themen-IDs in options.topics', () => {
    const plan = buildPlan(
      planBundle,
      options({ quiz: false, revote: false, topics: ['unbekannt', 'klima'] }),
    );
    expect(plan.map(label)).toContain('intro:klima');
    expect(plan.map(label)).not.toContain('intro:sozial');
    expect(plan.map(label)).not.toContain('intro:unbekannt');
  });

  it('nutzt alle Themen in Bundle-Reihenfolge, wenn keine Auswahl gesetzt ist', () => {
    const plan = buildPlan(planBundle, options({ quiz: false, revote: false }));
    expect(plan.filter((p) => p.type === 'intro').map(label)).toEqual([
      'intro:klima',
      'intro:sozial',
    ]);
  });
});

describe('quizPoints', () => {
  it('gibt 0 Punkte bei falscher Antwort (correctness ≤ 0)', () => {
    expect(quizPoints({ correctness: 0, elapsedMs: 0, timeLimitMs: 20_000 })).toBe(0);
    expect(quizPoints({ correctness: -1, elapsedMs: 0, timeLimitMs: 20_000 })).toBe(0);
  });

  it('gibt maximal 1000 Punkte sofort und mindestens 500 bei Zeitlimit', () => {
    expect(quizPoints({ correctness: 1, elapsedMs: 0, timeLimitMs: 20_000 })).toBe(1000);
    expect(quizPoints({ correctness: 1, elapsedMs: 10_000, timeLimitMs: 20_000 })).toBe(750);
    expect(quizPoints({ correctness: 1, elapsedMs: 20_000, timeLimitMs: 20_000 })).toBe(500);
    // Nach Ablauf des Zeitlimits kein negativer Bonus
    expect(quizPoints({ correctness: 1, elapsedMs: 30_000, timeLimitMs: 20_000 })).toBe(500);
  });

  it('skaliert mit correctness und rundet kaufmännisch', () => {
    expect(quizPoints({ correctness: 0.5, elapsedMs: 0, timeLimitMs: 10_000 })).toBe(500);
    expect(quizPoints({ correctness: 0.5, elapsedMs: 10_000, timeLimitMs: 10_000 })).toBe(250);
    // 0,5 × (500 + 500 × 0,25) = 312,5 → 313
    expect(quizPoints({ correctness: 0.5, elapsedMs: 15_000, timeLimitMs: 20_000 })).toBe(313);
  });
});

describe('estimateCorrectness', () => {
  it('gibt volle Punkte innerhalb der Toleranz (inkl. Rand)', () => {
    expect(estimateCorrectness(100, 100, 5)).toBe(1);
    expect(estimateCorrectness(105, 100, 5)).toBe(1);
    expect(estimateCorrectness(95, 100, 5)).toBe(1);
  });

  it('fällt außerhalb der Toleranz linear ab', () => {
    // answer 100 → fall = max(20, 10) = 20; Abweichung 10+20 = 30 → 0
    expect(estimateCorrectness(115, 100, 10)).toBeCloseTo(0.75);
    expect(estimateCorrectness(130, 100, 10)).toBe(0);
    expect(estimateCorrectness(200, 100, 10)).toBe(0);
  });

  it('berücksichtigt 10 % der Antwortgröße als Fallback', () => {
    // answer 1000 → fall = max(10, 100) = 100; d = 5 + 50 = 55 → 1 − 50/100 = 0,5
    expect(estimateCorrectness(1055, 1000, 5)).toBeCloseTo(0.5);
  });

  it('behandelt Toleranz 0 bei Antwort 0', () => {
    expect(estimateCorrectness(0, 0, 0)).toBe(1);
    expect(estimateCorrectness(1, 0, 0)).toBe(0);
  });
});

describe('Kernthesen & Zeitschätzung', () => {
  const bundle: PlanInput = {
    topics: [
      { id: 'klima', theses: ['klima-1', 'klima-2', 'klima-3'], quiz: ['klima-q1'] },
      { id: 'sozial', theses: ['sozial-1', 'sozial-2'], quiz: [] },
    ],
    theses: [
      { id: 'klima-1', core: false },
      { id: 'klima-2', core: true },
      { id: 'klima-3', core: true },
      { id: 'sozial-1', core: false },
      { id: 'sozial-2', core: false },
    ],
  };

  it('wählt nur Kernthesen, mindestens eine pro Thema', () => {
    expect(selectTheses(bundle, bundle.topics[0]!, 'core')).toEqual(['klima-2', 'klima-3']);
    expect(selectTheses(bundle, bundle.topics[1]!, 'core')).toEqual(['sozial-1']);
    expect(selectTheses(bundle, bundle.topics[0]!, 'all')).toHaveLength(3);
  });

  it('Standardoptionen nutzen Kernthesen und Showdown vor Auswertung', () => {
    const plan = buildPlan(bundle, options({ quiz: false }));
    const theses = plan.filter((p) => p.type === 'thesis');
    expect(theses).toHaveLength(3);
    expect(plan.slice(-3).map((p) => p.type)).toEqual(['showdown', 'summary', 'ended']);
  });

  it('schätzt die Dauer plausibel und mehr Thesen dauern länger', () => {
    const core = estimateDurationSeconds(bundle, options());
    const all = estimateDurationSeconds(bundle, options({ thesisSet: 'all', revote: true }));
    expect(core).toBeGreaterThan(300);
    expect(all).toBeGreaterThan(core);
  });
});
