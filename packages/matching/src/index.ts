/**
 * Matching-Methodik (siehe /methodik in der App):
 *
 *  - Nutzerantwort u ∈ {+2, +1, 0, −1, −2}; übersprungene Thesen zählen nicht.
 *  - Parteiposition p ∈ [−2, +2]:
 *      Programm:    agree = +2, neutral = 0, disagree = −2, no_statement = zählt nicht
 *      Abstimmung:  (Ja − Nein) / (Ja + Nein + Enthaltung) × 2, Polarität beachtet;
 *                   mehrere Abstimmungen je These → Mittelwert
 *  - Punkte je These: 4 − |u − p|  (0 … 4)
 *  - Als "wichtig" markierte Themen zählen doppelt.
 *  - Übereinstimmung = Σ Punkte / Σ maximal mögliche Punkte × 100 %
 *
 * Reine Funktionen ohne Seiteneffekte – identisch im Browser und auf dem Server nutzbar.
 */
import type {
  AnswerValue,
  Answers,
  ContentBundle,
  ProgramPositionValue,
  TopicWeights,
  VoteResult,
} from '@wk/content-schema';

export const MAX_POINTS_PER_THESIS = 4;
export const IMPORTANT_WEIGHT = 2;

export type PositionSource = 'program' | 'votes';

export function programValue(v: ProgramPositionValue): number | null {
  switch (v) {
    case 'agree':
      return 2;
    case 'neutral':
      return 0;
    case 'disagree':
      return -2;
    case 'no_statement':
      return null;
  }
}

/** Fraktionsposition aus einem Abstimmungsergebnis (−2 … +2) oder null, wenn keine Stimmen. */
export function voteValue(r: VoteResult | undefined, polarity: 'same' | 'inverse'): number | null {
  if (!r) return null;
  const cast = r.yes + r.no + r.abstain;
  if (cast === 0) return null;
  const v = ((r.yes - r.no) / cast) * 2;
  return polarity === 'same' ? v : -v;
}

/** Position einer Partei zu einer These aus der gewählten Quelle (oder null = nicht bewertbar). */
export function partyPosition(
  bundle: Pick<ContentBundle, 'positions' | 'votes'>,
  thesisId: string,
  partyId: string,
  source: PositionSource,
): number | null {
  const pos = bundle.positions.find((p) => p.thesis === thesisId);
  if (!pos) return null;
  if (source === 'program') {
    const entry = pos.program.find((p) => p.party === partyId);
    return entry ? programValue(entry.position) : null;
  }
  const values: number[] = [];
  for (const link of pos.votes) {
    const vote = bundle.votes.find((v) => v.id === link.vote);
    const v = voteValue(vote?.results[partyId], link.polarity);
    if (v !== null) values.push(v);
  }
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function thesisPoints(user: AnswerValue, party: number): number {
  return MAX_POINTS_PER_THESIS - Math.abs(user - party);
}

export interface ThesisContribution {
  thesisId: string;
  topicId: string;
  user: AnswerValue;
  party: number;
  weight: number;
  /** gewichtete Punkte */
  points: number;
  /** gewichtete Maximalpunkte */
  max: number;
}

export interface Score {
  points: number;
  max: number;
  /** 0–100 oder null, wenn keine vergleichbare These existiert */
  percent: number | null;
}

export interface PartyMatch extends Score {
  partyId: string;
  source: PositionSource;
  /** Anzahl Thesen, die in den Vergleich eingeflossen sind */
  counted: number;
  byTopic: Record<string, Score>;
  contributions: ThesisContribution[];
}

export interface MatchResult {
  program: PartyMatch[];
  votes: PartyMatch[];
  /** Anzahl beantworteter (nicht übersprungener) Thesen */
  answered: number;
}

const toScore = (points: number, max: number): Score => ({
  points,
  max,
  percent: max > 0 ? Math.round((points / max) * 1000) / 10 : null,
});

export function computePartyMatch(
  bundle: Pick<ContentBundle, 'theses' | 'positions' | 'votes'>,
  answers: Answers,
  weights: TopicWeights,
  partyId: string,
  source: PositionSource,
): PartyMatch {
  const contributions: ThesisContribution[] = [];
  const topicAgg: Record<string, { points: number; max: number }> = {};
  for (const thesis of bundle.theses) {
    const user = answers[thesis.id];
    if (user === null || user === undefined) continue;
    const party = partyPosition(bundle, thesis.id, partyId, source);
    if (party === null) continue;
    const weight = weights[thesis.topic] ? IMPORTANT_WEIGHT : 1;
    const c: ThesisContribution = {
      thesisId: thesis.id,
      topicId: thesis.topic,
      user,
      party,
      weight,
      points: thesisPoints(user, party) * weight,
      max: MAX_POINTS_PER_THESIS * weight,
    };
    contributions.push(c);
    const t = (topicAgg[thesis.topic] ??= { points: 0, max: 0 });
    t.points += c.points;
    t.max += c.max;
  }
  const points = contributions.reduce((a, c) => a + c.points, 0);
  const max = contributions.reduce((a, c) => a + c.max, 0);
  const byTopic: Record<string, Score> = {};
  for (const [k, v] of Object.entries(topicAgg)) byTopic[k] = toScore(v.points, v.max);
  return { partyId, source, counted: contributions.length, byTopic, contributions, ...toScore(points, max) };
}

export function computeMatches(
  bundle: Pick<ContentBundle, 'pack' | 'theses' | 'positions' | 'votes'>,
  answers: Answers,
  weights: TopicWeights = {},
): MatchResult {
  const parties = bundle.pack.parties;
  return {
    program: parties.map((p) => computePartyMatch(bundle, answers, weights, p, 'program')),
    votes: parties.map((p) => computePartyMatch(bundle, answers, weights, p, 'votes')),
    answered: Object.values(answers).filter((v) => v !== null && v !== undefined).length,
  };
}

/* ------------------------------------------------------------------ */
/* Gruppe                                                              */
/* ------------------------------------------------------------------ */

export interface GroupPartyMatch {
  partyId: string;
  /** Mittelwert der individuellen Übereinstimmungen (0–100) oder null */
  percent: number | null;
  /** Mittelwert je Thema */
  byTopic: Record<string, number | null>;
  /** Anzahl Teilnehmender, die eingeflossen sind */
  n: number;
}

const mean = (xs: number[]) =>
  xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;

/**
 * Durchschnittliche Übereinstimmung einer Gruppe mit jeder Partei – Grundlage für
 * Gruppenauswertung und Showdown. Gewichtungen werden in der Gruppe nicht verwendet.
 */
export function computeGroupMatches(
  bundle: Pick<ContentBundle, 'pack' | 'topics' | 'theses' | 'positions' | 'votes'>,
  allAnswers: Answers[],
  source: PositionSource = 'program',
): GroupPartyMatch[] {
  return bundle.pack.parties.map((partyId) => {
    const individual = allAnswers.map((a) => computePartyMatch(bundle, a, {}, partyId, source));
    const overall = individual.map((m) => m.percent).filter((p): p is number => p !== null);
    const byTopic: Record<string, number | null> = {};
    for (const t of bundle.topics) {
      byTopic[t.id] = mean(
        individual.map((m) => m.byTopic[t.id]?.percent).filter((p): p is number => p != null),
      );
    }
    return { partyId, percent: mean(overall), byTopic, n: overall.length };
  });
}

/* ------------------------------------------------------------------ */
/* Verteilung einer These (für Gruppenstatistik)                       */
/* ------------------------------------------------------------------ */

export interface Distribution {
  /** Anzahl je Antwortwert, Schlüssel "2" … "-2" */
  counts: Record<'2' | '1' | '0' | '-1' | '-2', number>;
  skipped: number;
  total: number;
  /** Mittelwert der Antworten (−2 … +2) oder null */
  mean: number | null;
  /** Standardabweichung (0 = einig, ~2 = maximal gespalten) */
  spread: number | null;
}

export function distribution(values: Array<AnswerValue | null>): Distribution {
  const counts = { '2': 0, '1': 0, '0': 0, '-1': 0, '-2': 0 } as Distribution['counts'];
  let skipped = 0;
  const xs: number[] = [];
  for (const v of values) {
    if (v === null) {
      skipped++;
      continue;
    }
    counts[String(v) as keyof Distribution['counts']]++;
    xs.push(v);
  }
  const m = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  const spread =
    m === null ? null : Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length);
  return {
    counts,
    skipped,
    total: values.length,
    mean: m === null ? null : Math.round(m * 100) / 100,
    spread: spread === null ? null : Math.round(spread * 100) / 100,
  };
}
