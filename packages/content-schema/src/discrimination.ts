/**
 * Trennschärfe-Analyse eines Content-Packs (nur Programmpositionen).
 *
 * Beantwortet die redaktionelle Frage: "Unterscheiden unsere Thesen die Parteien ausreichend?"
 * Orientierung am Vorgehen des Wahl-O-Mat: Thesen werden aus einem größeren Kandidatenpool
 * so ausgewählt, dass sich jedes Parteienpaar bei einem nennenswerten Anteil der Thesen
 * unterscheidet und keine Thesen redundant dasselbe Lager-Muster abfragen.
 *
 * Bewusst ohne Abhängigkeit zu @wk/matching (vermeidet Zyklus); Formel identisch: 4 − |u − p|.
 */
import type { ContentBundle, ProgramPositionValue } from './index.ts';

const VAL: Record<ProgramPositionValue, number | null> = { agree: 2, neutral: 0, disagree: -2, no_statement: null };
const SYM: Record<ProgramPositionValue, string> = { agree: '+', neutral: '0', disagree: '-', no_statement: '?' };

export interface DiscriminationOptions {
  /** nur Kernthesen betrachten */
  coreOnly?: boolean;
  /** Mindestanteil an Thesen, bei denen sich jedes Parteienpaar unterscheiden soll */
  minPairShare?: number;
  /** maximale Anzahl Thesen mit identischem Lager-Muster */
  maxSamePattern?: number;
}

export interface PairStat {
  a: string;
  b: string;
  /** Anzahl Thesen, bei denen beide eine Position haben */
  compared: number;
  /** Anteil Thesen mit unterschiedlicher Position (0–1) */
  differShare: number;
  /** Übereinstimmung (%), wenn jemand exakt wie Partei a antwortet, mit Partei b */
  mirrorMatch: number | null;
}

export interface ThesisStat {
  thesisId: string;
  core: boolean;
  /** Lager-Muster in Pack-Parteireihenfolge, z. B. "++--0" */
  pattern: string;
  /** Anzahl Parteienpaare, die sich bei dieser These unterscheiden */
  splitPairs: number;
}

export interface DiscriminationReport {
  parties: string[];
  theses: ThesisStat[];
  pairs: PairStat[];
  /** Muster → Thesen mit diesem Muster */
  patterns: Record<string, string[]>;
  warnings: string[];
}

export function discriminationReport(b: ContentBundle, opts: DiscriminationOptions = {}): DiscriminationReport {
  const { coreOnly = false, minPairShare = coreOnly ? 0.2 : 0.25, maxSamePattern = coreOnly ? 2 : 4 } = opts;
  const parties = b.pack.parties;
  const theses = b.theses.filter((t) => !coreOnly || t.core);
  const pos = (thesisId: string, party: string): ProgramPositionValue =>
    b.positions.find((p) => p.thesis === thesisId)?.program.find((p) => p.party === party)?.position ?? 'no_statement';

  const thesisStats: ThesisStat[] = theses.map((t) => {
    const vals = parties.map((p) => pos(t.id, p));
    let splitPairs = 0;
    for (let i = 0; i < parties.length; i++)
      for (let j = i + 1; j < parties.length; j++) {
        const x = VAL[vals[i]!];
        const y = VAL[vals[j]!];
        if (x !== null && y !== null && x !== y) splitPairs++;
      }
    return { thesisId: t.id, core: t.core, pattern: vals.map((v) => SYM[v]).join(''), splitPairs };
  });

  const pairs: PairStat[] = [];
  for (let i = 0; i < parties.length; i++)
    for (let j = 0; j < parties.length; j++) {
      if (i === j) continue;
      const a = parties[i]!;
      const c = parties[j]!;
      let compared = 0;
      let differ = 0;
      let points = 0;
      let max = 0;
      for (const t of theses) {
        const x = VAL[pos(t.id, a)];
        const y = VAL[pos(t.id, c)];
        if (x === null || y === null) continue;
        compared++;
        if (x !== y) differ++;
        points += 4 - Math.abs(x - y);
        max += 4;
      }
      pairs.push({
        a,
        b: c,
        compared,
        differShare: compared ? differ / compared : 0,
        mirrorMatch: max ? Math.round((points / max) * 1000) / 10 : null,
      });
    }

  const patterns: Record<string, string[]> = {};
  for (const t of thesisStats) (patterns[t.pattern] ??= []).push(t.thesisId);

  const warnings: string[] = [];
  const label = coreOnly ? '[Kernthesen] ' : '';
  for (const p of pairs) {
    if (p.a < p.b && p.differShare < minPairShare)
      warnings.push(
        `${label}${p.a} und ${p.b} unterscheiden sich nur bei ${Math.round(p.differShare * 100)} % der Thesen (Ziel ≥ ${Math.round(minPairShare * 100)} %)`,
      );
  }
  for (const [pattern, ids] of Object.entries(patterns)) {
    if (ids.length > maxSamePattern)
      warnings.push(`${label}${ids.length} Thesen mit identischem Lager-Muster "${pattern}" (max. ${maxSamePattern}): ${ids.join(', ')}`);
  }
  for (const t of thesisStats) if (t.splitPairs === 0) warnings.push(`${label}These ${t.thesisId} unterscheidet keine Parteien`);

  return { parties, theses: thesisStats, pairs, patterns, warnings };
}

/** Menschenlesbarer Bericht für die Konsole */
export function formatDiscriminationReport(r: DiscriminationReport, title: string): string {
  const lines: string[] = [`\n=== Trennschärfe: ${title} (${r.theses.length} Thesen) ===`];
  lines.push(`Parteien: ${r.parties.join(', ')}`);
  lines.push('\nSpiegel-Übereinstimmung (Zeile antwortet exakt wie Partei → % mit Spalte):');
  const w = Math.max(...r.parties.map((p) => p.length), 6);
  lines.push(' '.repeat(w + 1) + r.parties.map((p) => p.padStart(w)).join(' '));
  for (const a of r.parties) {
    const cells = r.parties.map((c) => {
      if (a === c) return '—'.padStart(w);
      const p = r.pairs.find((x) => x.a === a && x.b === c);
      return `${p?.mirrorMatch ?? '?'}`.padStart(w);
    });
    lines.push(a.padEnd(w + 1) + cells.join(' '));
  }
  lines.push('\nThesen (Muster in Parteireihenfolge, getrennte Paare):');
  for (const t of r.theses) lines.push(`  ${t.pattern}  ${String(t.splitPairs).padStart(2)}  ${t.core ? '★' : ' '} ${t.thesisId}`);
  if (r.warnings.length) {
    lines.push('\nWarnungen:');
    for (const x of r.warnings) lines.push(`  ⚠ ${x}`);
  } else lines.push('\n✔ keine Warnungen');
  return lines.join('\n');
}
