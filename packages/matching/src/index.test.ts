import { describe, expect, it } from 'vitest';
import type { ContentBundle, Pack, Positions, Thesis, Topic, Vote, VoteResult } from '@wk/content-schema';
import {
  computeGroupMatches,
  computeMatches,
  computePartyMatch,
  distribution,
  partyPosition,
  programValue,
  voteValue,
} from './index.ts';

type MatchingBundle = Pick<ContentBundle, 'pack' | 'topics' | 'theses' | 'positions' | 'votes'>;

const pack = (parties: string[]): Pack => ({
  id: 'btw2025',
  title: 'Bundestagswahl 2025',
  election: 'Bundestagswahl 2025',
  updated: '2025-01-01',
  party_selection_criterion: 'Im Bundestag vertretene Parteien (Testkriterium)',
  parties,
  topics: ['klima', 'sozial'],
  disclaimer: 'Keine Wahlempfehlung.',
  review_status: 'draft',
});

const topic = (id: string, theses: string[]): Topic => ({
  id,
  title: id,
  subtitle: 'Testthema',
  color: '#123456',
  icon: 'x',
  intro: { scenes: [{ type: 'title', title: id, duration: 6 }] },
  theses,
  quiz: [],
  next_topics: [],
  hotspots: [],
});

const thesis = (id: string, topicId: string): Thesis => ({
  id,
  topic: topicId,
  statement: 'Das ist eine ausreichend lange Test-These.',
  core: true,
  explainer: 'Kurze Erklärung.',
  pro: ['Pro'],
  contra: ['Contra'],
  sources: [],
});

const result = (yes: number, no: number, abstain: number, absent = 0): VoteResult => ({
  yes,
  no,
  abstain,
  absent,
});

const vote = (id: string, results: Record<string, VoteResult>): Vote => ({
  id,
  title: `Abstimmung ${id}`,
  date: '2025-01-15',
  source: 'quelle',
  results,
});

function makeBundle(): MatchingBundle {
  const parties = ['cdu-csu', 'afd', 'spd'];
  const program = (entries: Array<[string, 'agree' | 'neutral' | 'disagree' | 'no_statement']>) =>
    entries.map(([party, position]) => ({
      party,
      position,
      justification: 'Test',
      source: 'quelle',
      last_updated: '2025-01-01',
    }));

  const positions: Positions[] = [
    {
      thesis: 'klima-1',
      program: program([
        ['cdu-csu', 'agree'],
        ['afd', 'disagree'],
        ['spd', 'neutral'],
      ]),
      votes: [{ vote: 'v1', polarity: 'same' }],
    },
    {
      thesis: 'klima-2',
      program: program([
        ['cdu-csu', 'neutral'],
        ['afd', 'no_statement'],
        ['spd', 'agree'],
      ]),
      votes: [
        { vote: 'v1', polarity: 'inverse' },
        { vote: 'v2', polarity: 'same' },
      ],
    },
    {
      thesis: 'sozial-1',
      program: program([
        ['cdu-csu', 'agree'],
        ['afd', 'no_statement'],
        ['spd', 'disagree'],
      ]),
      votes: [],
    },
  ];

  return {
    pack: pack(parties),
    topics: [topic('klima', ['klima-1', 'klima-2']), topic('sozial', ['sozial-1'])],
    theses: [thesis('klima-1', 'klima'), thesis('klima-2', 'klima'), thesis('sozial-1', 'sozial')],
    positions,
    votes: [
      vote('v1', {
        'cdu-csu': result(8, 2, 0),
        afd: result(0, 10, 0),
        spd: result(5, 5, 0),
      }),
      vote('v2', {
        'cdu-csu': result(3, 1, 1, 2),
        afd: result(0, 0, 0, 5),
        spd: result(4, 0, 1),
      }),
    ],
  };
}

describe('programValue', () => {
  it('ordnet Programmpositionen der Skala −2 … +2 zu', () => {
    expect(programValue('agree')).toBe(2);
    expect(programValue('neutral')).toBe(0);
    expect(programValue('disagree')).toBe(-2);
    expect(programValue('no_statement')).toBeNull();
  });
});

describe('voteValue', () => {
  it('berechnet den Fraktionsanteil inklusive Enthaltungen', () => {
    // (6 − 2) / (6 + 2 + 2) × 2 = 0,8
    expect(voteValue(result(6, 2, 2), 'same')).toBeCloseTo(0.8);
    expect(voteValue(result(6, 2, 2), 'inverse')).toBeCloseTo(-0.8);
  });

  it('ignoriert Abwesende im Nenner', () => {
    // (1 − 0) / (1 + 0 + 0) × 2 = 2, obwohl 99 abwesend sind
    expect(voteValue(result(1, 0, 0, 99), 'same')).toBe(2);
  });

  it('kehrt das Vorzeichen bei Polarität inverse um', () => {
    expect(voteValue(result(0, 10, 0), 'same')).toBe(-2);
    expect(voteValue(result(0, 10, 0), 'inverse')).toBe(2);
  });

  it('liefert null bei 0 abgegebenen Stimmen', () => {
    expect(voteValue(result(0, 0, 0), 'same')).toBeNull();
    expect(voteValue(result(0, 0, 0, 42), 'inverse')).toBeNull();
  });

  it('liefert null ohne Ergebnis', () => {
    expect(voteValue(undefined, 'same')).toBeNull();
  });
});

describe('partyPosition', () => {
  const bundle = makeBundle();

  it('liest Programmpositionen je Partei', () => {
    expect(partyPosition(bundle, 'klima-1', 'cdu-csu', 'program')).toBe(2);
    expect(partyPosition(bundle, 'klima-1', 'afd', 'program')).toBe(-2);
    expect(partyPosition(bundle, 'klima-1', 'spd', 'program')).toBe(0);
    expect(partyPosition(bundle, 'klima-2', 'afd', 'program')).toBeNull(); // no_statement
  });

  it('liefert null für unbekannte These oder Partei', () => {
    expect(partyPosition(bundle, 'gibt-es-nicht', 'cdu-csu', 'program')).toBeNull();
    expect(partyPosition(bundle, 'klima-1', 'piraten', 'program')).toBeNull();
  });

  it('liest Abstimmungsposition inkl. Polarität', () => {
    expect(partyPosition(bundle, 'klima-1', 'cdu-csu', 'votes')).toBeCloseTo(1.2);
    expect(partyPosition(bundle, 'klima-1', 'afd', 'votes')).toBe(-2);
    expect(partyPosition(bundle, 'klima-1', 'spd', 'votes')).toBe(0);
  });

  it('mittelt mehrere Abstimmungen und überspringt nicht auswertbare', () => {
    // cdu-csu: v1 inverse = −1,2; v2 same = +0,8 → Mittelwert −0,2
    expect(partyPosition(bundle, 'klima-2', 'cdu-csu', 'votes')).toBeCloseTo(-0.2);
    // afd: v1 inverse = +2; v2 hat 0 abgegebene Stimmen → zählt nicht
    expect(partyPosition(bundle, 'klima-2', 'afd', 'votes')).toBe(2);
  });

  it('liefert null, wenn keine Abstimmung verknüpft oder auswertbar ist', () => {
    expect(partyPosition(bundle, 'sozial-1', 'cdu-csu', 'votes')).toBeNull();
    expect(partyPosition(bundle, 'klima-1', 'piraten', 'votes')).toBeNull();
  });
});

describe('computePartyMatch', () => {
  const bundle = makeBundle();

  it('berechnet Punkte, Prozent (gerundet), byTopic und contributions ohne Gewichtung', () => {
    const match = computePartyMatch(
      bundle,
      { 'klima-1': 2, 'klima-2': 1, 'sozial-1': -1 },
      {},
      'cdu-csu',
      'program',
    );
    // klima-1: 4, klima-2: 3, sozial-1: 1 → 8/12 = 66,666… → 66,7
    expect(match.partyId).toBe('cdu-csu');
    expect(match.source).toBe('program');
    expect(match.counted).toBe(3);
    expect(match.points).toBe(8);
    expect(match.max).toBe(12);
    expect(match.percent).toBe(66.7);
    expect(match.byTopic).toEqual({
      klima: { points: 7, max: 8, percent: 87.5 },
      sozial: { points: 1, max: 4, percent: 25 },
    });
    expect(match.contributions).toHaveLength(3);
    expect(match.contributions.every((c) => c.weight === 1)).toBe(true);
  });

  it('gewichtet als wichtig markierte Themen mit ×2', () => {
    const match = computePartyMatch(
      bundle,
      { 'klima-1': 2, 'klima-2': 1, 'sozial-1': -1 },
      { klima: true },
      'cdu-csu',
      'program',
    );
    // klima: (4+3)×2 = 14 von 16; sozial: 1×1 von 4 → gesamt 15/20 = 75 %
    expect(match.points).toBe(15);
    expect(match.max).toBe(20);
    expect(match.percent).toBe(75);
    expect(match.byTopic).toEqual({
      klima: { points: 14, max: 16, percent: 87.5 },
      sozial: { points: 1, max: 4, percent: 25 },
    });
    expect(match.contributions.find((c) => c.thesisId === 'klima-1')?.weight).toBe(2);
    expect(match.contributions.find((c) => c.thesisId === 'klima-1')?.points).toBe(8);
    expect(match.contributions.find((c) => c.thesisId === 'sozial-1')?.weight).toBe(1);
  });

  it('überspringt nicht beantwortete Thesen (null oder fehlend)', () => {
    const match = computePartyMatch(
      bundle,
      { 'klima-1': null, 'sozial-1': -1 },
      {},
      'cdu-csu',
      'program',
    );
    expect(match.counted).toBe(1);
    expect(match.points).toBe(1);
    expect(match.max).toBe(4);
    expect(match.percent).toBe(25);
    expect(match.contributions.map((c) => c.thesisId)).toEqual(['sozial-1']);
    expect(match.byTopic).toEqual({ sozial: { points: 1, max: 4, percent: 25 } });
  });

  it('überspringt Thesen mit no_statement', () => {
    const match = computePartyMatch(bundle, { 'klima-2': 2 }, {}, 'afd', 'program');
    expect(match.counted).toBe(0);
    expect(match.contributions).toEqual([]);
    expect(match.percent).toBeNull();
    expect(match.byTopic).toEqual({});
  });

  it('liefert null-Percent, wenn keine vergleichbare These existiert', () => {
    const emptyAnswers = computePartyMatch(bundle, {}, {}, 'cdu-csu', 'program');
    expect(emptyAnswers.counted).toBe(0);
    expect(emptyAnswers.points).toBe(0);
    expect(emptyAnswers.max).toBe(0);
    expect(emptyAnswers.percent).toBeNull();
    expect(emptyAnswers.byTopic).toEqual({});

    const unknownParty = computePartyMatch(
      bundle,
      { 'klima-1': 2, 'klima-2': 1, 'sozial-1': -1 },
      {},
      'piraten',
      'program',
    );
    expect(unknownParty.counted).toBe(0);
    expect(unknownParty.percent).toBeNull();
  });

  it('wertet Abstimmungen über partyPosition aus', () => {
    const match = computePartyMatch(
      bundle,
      { 'klima-1': 2, 'klima-2': 1, 'sozial-1': -1 },
      {},
      'cdu-csu',
      'votes',
    );
    // klima-1: 4 − |2 − 1,2| = 3,2; klima-2: 4 − |1 − (−0,2)| = 2,8; sozial-1 fehlt
    expect(match.source).toBe('votes');
    expect(match.counted).toBe(2);
    expect(match.points).toBeCloseTo(6);
    expect(match.max).toBe(8);
    expect(match.percent).toBe(75);
    expect(match.byTopic).toEqual({ klima: { points: 6, max: 8, percent: 75 } });
  });
});

describe('computeMatches', () => {
  it('berechnet Programm- und Abstimmungswerte für alle Parteien und zählt Antworten', () => {
    const bundle = makeBundle();
    const result = computeMatches(bundle, { 'klima-1': 2, 'klima-2': null, 'sozial-1': -1 }, { klima: true });
    expect(result.answered).toBe(2);
    expect(result.program).toHaveLength(3);
    expect(result.votes).toHaveLength(3);
    expect(result.program.map((m) => m.partyId)).toEqual(['cdu-csu', 'afd', 'spd']);
    expect(result.votes.map((m) => m.partyId)).toEqual(['cdu-csu', 'afd', 'spd']);
    expect(result.program.every((m) => m.source === 'program')).toBe(true);
    expect(result.votes.every((m) => m.source === 'votes')).toBe(true);
  });
});

describe('computeGroupMatches', () => {
  const bundle = makeBundle();

  it('mittelt individuelle Prozentwerte und Themenwerte', () => {
    const a = { 'klima-1': 2, 'klima-2': 1, 'sozial-1': -1 } as const;
    const b = { 'klima-1': -2, 'klima-2': 0, 'sozial-1': 2 } as const;
    const group = computeGroupMatches(bundle, [a, b]);

    const cdu = group.find((m) => m.partyId === 'cdu-csu');
    expect(cdu).toBeDefined();
    // a: 8/12 = 66,7; b: 8/12 = 66,7 → Mittel 66,7
    expect(cdu?.percent).toBe(66.7);
    // klima: a 87,5; b 50 → 68,75 → 68,8
    expect(cdu?.byTopic.klima).toBe(68.8);
    // sozial: a 25 (1/4); b 100 (4/4) → 62,5
    expect(cdu?.byTopic.sozial).toBe(62.5);
    expect(cdu?.n).toBe(2);
  });

  it('zählt nur Teilnehmende mit vergleichbaren Antworten in n', () => {
    const a = { 'klima-1': 2, 'klima-2': 1, 'sozial-1': -1 } as const;
    const group = computeGroupMatches(bundle, [a, {}]);
    const cdu = group.find((m) => m.partyId === 'cdu-csu');
    expect(cdu?.n).toBe(1);
    expect(cdu?.percent).toBe(66.7);
  });

  it('liefert null-Werte für leere Gruppen', () => {
    const group = computeGroupMatches(bundle, []);
    expect(group).toHaveLength(3);
    for (const m of group) {
      expect(m.percent).toBeNull();
      expect(m.n).toBe(0);
      expect(m.byTopic.klima).toBeNull();
      expect(m.byTopic.sozial).toBeNull();
    }
  });

  it('nutzt die gewählte Quelle', () => {
    const answers = { 'klima-1': 2, 'klima-2': 1, 'sozial-1': -1 } as const;
    const group = computeGroupMatches(bundle, [answers], 'votes');
    const cdu = group.find((m) => m.partyId === 'cdu-csu');
    const single = computePartyMatch(bundle, answers, {}, 'cdu-csu', 'votes');
    expect(cdu?.percent).toBe(single.percent);
    expect(cdu?.byTopic.klima).toBe(single.byTopic.klima?.percent ?? null);
  });
});

describe('distribution', () => {
  it('zählt Antwortwerte, Übersprungene und berechnet Mittelwert/Streuung', () => {
    const d = distribution([2, 1, 0, -1, -2, null, 2, 2]);
    expect(d.counts).toEqual({ '2': 3, '1': 1, '0': 1, '-1': 1, '-2': 1 });
    expect(d.skipped).toBe(1);
    expect(d.total).toBe(8);
    expect(d.mean).toBeCloseTo(0.57);
    expect(d.spread).toBeCloseTo(1.5);
  });

  it('liefert null für Mittelwert und Streuung ohne gültige Antworten', () => {
    const d = distribution([null, null]);
    expect(d.counts).toEqual({ '2': 0, '1': 0, '0': 0, '-1': 0, '-2': 0 });
    expect(d.skipped).toBe(2);
    expect(d.total).toBe(2);
    expect(d.mean).toBeNull();
    expect(d.spread).toBeNull();
  });

  it('behandelt leere Eingabe und einzelne Antworten', () => {
    const empty = distribution([]);
    expect(empty.total).toBe(0);
    expect(empty.skipped).toBe(0);
    expect(empty.mean).toBeNull();
    expect(empty.spread).toBeNull();

    const single = distribution([2]);
    expect(single.counts['2']).toBe(1);
    expect(single.mean).toBe(2);
    expect(single.spread).toBe(0);
  });
});
