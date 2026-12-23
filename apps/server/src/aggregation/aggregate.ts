/**
 * Aggregation der Gruppenantworten für den Host.
 *
 * Datenschutz:
 *  - Aggregate enthalten ausschließlich anonyme Summen/Verteilungen, nie Nicknames.
 *  - Jede Verteilung/Rangliste wird erst ab `options.minGroupSize` Antworten freigegeben,
 *    sonst als `{ suppressed: true, n }` ausgeliefert.
 */
import { computeGroupMatches, distribution } from '@wk/matching';
import type { AnswerValue, Answers } from '@wk/content-schema';
import {
  distKey,
  type HostAggregate,
  type MaybeSuppressed,
  type QuizAggregate,
  type ShiftAggregate,
} from '@wk/protocol';
import type { Session } from '../sessions/Session.ts';

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10000) / 10000;

function suppress<T>(n: number, k: number, data: () => T): MaybeSuppressed<T> {
  if (n < k) return { suppressed: true, n };
  return { suppressed: false, data: data() };
}

export function aggregateHost(session: Session): HostAggregate {
  const { bundle, options, participants } = session;
  const k = options.minGroupSize;
  const people = [...participants.values()];

  /* ---------------- Verteilungen je These + Runde ---------------- */
  const distributions: HostAggregate['distributions'] = {};
  const rounds: Array<1 | 2> = options.revote ? [1, 2] : [1];
  for (const thesis of bundle.theses) {
    for (const round of rounds) {
      const values: Array<AnswerValue | null> = [];
      for (const p of people) {
        const map = p.answers[round];
        if (map.has(thesis.id)) values.push(map.get(thesis.id) ?? null);
      }
      distributions[distKey(thesis.id, round)] = suppress(values.length, k, () =>
        distribution(values),
      );
    }
  }

  /* ---------------- Meinungswandel (Revote) ----------------------- */
  const shifts: HostAggregate['shifts'] = {};
  if (options.revote) {
    for (const thesis of bundle.theses) {
      const before: number[] = [];
      const after: number[] = [];
      let changed = 0;
      let n = 0;
      for (const p of people) {
        const a = p.answers[1].get(thesis.id);
        const b = p.answers[2].get(thesis.id);
        // Nur Teilnehmende mit gültigen Antworten in beiden Runden zählen.
        if (a === undefined || a === null || b === undefined || b === null) continue;
        n++;
        before.push(a);
        after.push(b);
        if (a !== b) changed++;
      }
      shifts[thesis.id] = suppress(n, k, (): ShiftAggregate => ({
        thesisId: thesis.id,
        changedShare: n > 0 ? round4(changed / n) : 0,
        meanBefore: n > 0 ? round2(before.reduce((s, x) => s + x, 0) / n) : null,
        meanAfter: n > 0 ? round2(after.reduce((s, x) => s + x, 0) / n) : null,
      }));
    }
  }

  /* ---------------- Quiz-Aggregate -------------------------------- */
  const quiz: HostAggregate['quiz'] = {};
  for (const q of bundle.quiz) {
    const entries = people
      .map((p) => p.quiz.get(q.id))
      .filter((e): e is NonNullable<typeof e> => e !== undefined);
    const n = entries.length;
    quiz[q.id] = suppress(n, k, (): QuizAggregate => {
      const correctCount = entries.filter((e) => e.correct).length;
      const correctShare = round4(correctCount / n);
      if (q.type === 'choice') {
        const optionCounts = new Array<number>(q.options.length).fill(0);
        for (const e of entries) {
          if (e.choice !== undefined && optionCounts[e.choice] !== undefined) {
            optionCounts[e.choice] = (optionCounts[e.choice] ?? 0) + 1;
          }
        }
        return { quizId: q.id, n, optionCounts, correctShare };
      }
      const estimates = entries
        .map((e) => e.estimate)
        .filter((v): v is number => typeof v === 'number')
        .sort((a, b) => a - b);
      const count = estimates.length;
      const mean = count ? estimates.reduce((s, x) => s + x, 0) / count : 0;
      const mid = Math.floor(count / 2);
      const median = count
        ? count % 2 === 1
          ? (estimates[mid] ?? 0)
          : ((estimates[mid - 1] ?? 0) + (estimates[mid] ?? 0)) / 2
        : 0;
      return {
        quizId: q.id,
        n,
        estimate: {
          mean: round2(mean),
          median: round2(median),
          min: estimates[0] ?? 0,
          max: estimates[count - 1] ?? 0,
        },
        correctShare,
      };
    });
  }

  /* ---------------- Gruppen-Matching (erst ab summary) ----------- */
  let groupMatches: HostAggregate['groupMatches'] = null;
  const phaseType = session.phase.type;
  if (phaseType === 'summary' || phaseType === 'showdown' || phaseType === 'ended') {
    const allAnswers: Answers[] = [];
    for (const p of people) {
      const answers: Answers = {};
      let hasRealAnswer = false;
      for (const thesis of bundle.theses) {
        let value: AnswerValue | null | undefined;
        if (p.answers[2].has(thesis.id)) value = p.answers[2].get(thesis.id);
        else if (p.answers[1].has(thesis.id)) value = p.answers[1].get(thesis.id);
        if (value !== undefined) {
          answers[thesis.id] = value;
          if (value !== null) hasRealAnswer = true;
        }
      }
      if (hasRealAnswer) allAnswers.push(answers);
    }
    const n = allAnswers.length;
    groupMatches = suppress(n, k, () => ({
      program: computeGroupMatches(bundle, allAnswers, 'program'),
      votes: computeGroupMatches(bundle, allAnswers, 'votes'),
    }));
  }

  return { distributions, shifts, quiz, groupMatches };
}
