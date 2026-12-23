import { motion, useReducedMotion } from 'motion/react';
import { ANSWER_OPTIONS, type AnswerValue } from '@wk/content-schema';
import {
  distKey,
  type HostAggregate,
  type MaybeSuppressed,
  type Phase,
  type PublicSessionState,
  type ShiftAggregate,
} from '@wk/protocol';
import type { Distribution } from '@wk/matching';
import { useContent } from '../../lib/content';
import { ANSWER_COLOR, Card, cx } from '../../ui';

type RevealPhase = Extract<Phase, { type: 'reveal' }>;

const ORDER: AnswerValue[] = [2, 1, 0, -1, -2];

function findShift(
  aggregate: HostAggregate | null,
  thesisId: string,
  round: 1 | 2,
): MaybeSuppressed<ShiftAggregate> | undefined {
  if (!aggregate) return undefined;
  return (
    aggregate.shifts[distKey(thesisId, round)] ??
    aggregate.shifts[distKey(thesisId, 2)] ??
    aggregate.shifts[thesisId]
  );
}

function SpreadMeter({ spread }: { spread: number }) {
  const ratio = Math.min(1, Math.max(0, spread / 1.5));
  const markerPct = ratio * 100;
  const label = spread >= 1.5 ? 'gespalten' : spread <= 0.25 ? 'einig' : 'teils-teils';
  return (
    <div
      role="img"
      aria-label={`Gruppe einig bis gespalten: Streuung ${spread.toFixed(2)}, Tendenz ${label}`}
      className="rounded-2xl bg-surface p-5 ring-1 ring-line"
    >
      <div className="mb-3 flex items-center justify-between gap-4 text-lg font-semibold">
        <span>Gruppe einig</span>
        <span className="text-muted">↔</span>
        <span>gespalten</span>
      </div>
      <div className="relative h-4 rounded-full bg-surface-2">
        <div
          className="absolute inset-0 rounded-full opacity-80"
          style={{
            background:
              'linear-gradient(90deg, var(--color-ans-p2), var(--color-ans-0), var(--color-ans-m2))',
          }}
        />
        <div
          className="absolute top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-bg bg-ink shadow-lg transition-[left] duration-700"
          style={{ left: `${markerPct}%` }}
        />
      </div>
      <div className="mt-3 flex items-center justify-between text-sm text-muted">
        <span>0</span>
        <span>
          Streuung σ = <strong className="text-ink">{spread.toFixed(2)}</strong> · Tendenz: {label}
        </span>
        <span>1,5+</span>
      </div>
    </div>
  );
}

function StackedDistribution({
  distribution,
  reduced,
}: {
  distribution: Distribution;
  reduced: boolean;
}) {
  const counts = distribution.counts;
  const answered = ORDER.reduce<number>(
    (sum, v) => sum + (counts[String(v) as keyof typeof counts] ?? 0),
    0,
  );

  if (answered === 0) {
    return <p className="text-xl text-muted">Keine gültigen Antworten vorhanden.</p>;
  }

  return (
    <div>
      <div
        role="img"
        aria-label={`Verteilung der Antworten: ${ORDER.map((v) => {
          const c = counts[String(v) as keyof typeof counts] ?? 0;
          const opt = ANSWER_OPTIONS.find((o) => o.value === v);
          return `${opt?.short ?? v}: ${Math.round((c / answered) * 100)} Prozent`;
        }).join(', ')}`}
        className="flex h-16 w-full overflow-hidden rounded-2xl ring-1 ring-line md:h-20"
      >
        {ORDER.map((v) => {
          const key = String(v) as keyof typeof counts;
          const count = counts[key] ?? 0;
          const pct = (count / answered) * 100;
          if (count === 0) return null;
          const opt = ANSWER_OPTIONS.find((o) => o.value === v);
          return (
            <motion.div
              key={v}
              initial={reduced ? false : { width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: reduced ? 0 : 0.7, ease: 'easeOut' }}
              style={{ background: ANSWER_COLOR[v] }}
              className="flex h-full items-center justify-center overflow-hidden text-sm font-bold text-bg md:text-base"
              title={`${opt?.label ?? v}: ${count} (${Math.round(pct)} %)`}
            >
              {pct >= 8 ? `${Math.round(pct)} %` : null}
            </motion.div>
          );
        })}
      </div>

      <ul className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {ORDER.map((v) => {
          const key = String(v) as keyof typeof counts;
          const count = counts[key] ?? 0;
          const pct = (count / answered) * 100;
          const opt = ANSWER_OPTIONS.find((o) => o.value === v);
          return (
            <li key={v} className="rounded-xl bg-surface p-3 ring-1 ring-line">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 shrink-0 rounded-full"
                  style={{ background: ANSWER_COLOR[v] }}
                />
                <span className="text-sm text-muted">{opt?.label ?? v}</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className={cx('font-display text-2xl font-semibold tabular-nums')}>
                  {pct.toFixed(1).replace('.', ',')} %
                </span>
                <span className="text-sm tabular-nums text-muted">{count} Stimmen</span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-muted">
        Basis: {answered} Antworten · übersprungen: {distribution.skipped}
      </p>
    </div>
  );
}

function ShiftView({ shift }: { shift: ShiftAggregate }) {
  const before = shift.meanBefore;
  const after = shift.meanAfter;
  return (
    <div className="mt-6 rounded-2xl bg-surface p-5 ring-1 ring-line">
      <p className="mb-2 text-base font-semibold uppercase tracking-[0.15em] text-accent">
        Meinungswandel nach der Diskussion
      </p>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <p className="text-2xl font-semibold md:text-3xl">
          <span className="text-accent">{Math.round(shift.changedShare * 100)} %</span> haben ihre Antwort
          geändert
        </p>
        <p className="flex items-center gap-3 text-2xl md:text-3xl" aria-label="Mittelwert vorher und nachher">
          <span className="tabular-nums">
            Ø {before == null ? '–' : before.toFixed(2).replace('.', ',')}
          </span>
          <span aria-hidden="true" className="text-accent">
            →
          </span>
          <span className="tabular-nums">
            Ø {after == null ? '–' : after.toFixed(2).replace('.', ',')}
          </span>
        </p>
      </div>
    </div>
  );
}

export function HostReveal({
  phase,
  session,
  aggregate,
}: {
  phase: RevealPhase;
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
  const reduced = useReducedMotion() ?? false;
  const { thesis: getThesis, topic: getTopic } = useContent();
  const thesis = getThesis(phase.thesisId);
  const topic = getTopic(phase.topicId);
  const k = session.options.minGroupSize;

  const entry = aggregate?.distributions[distKey(phase.thesisId, phase.round)];
  const distribution = entry && !entry.suppressed ? entry.data : null;

  const shiftEntry = phase.round === 2 ? findShift(aggregate, phase.thesisId, phase.round) : undefined;

  return (
    <div className="mx-auto max-w-6xl py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">
          Ergebnis {topic ? `· ${topic.title}` : ''}
        </p>
        {phase.round === 2 && (
          <span className="rounded-full bg-accent/15 px-4 py-1.5 text-base font-semibold text-accent ring-1 ring-accent/40">
            Zweite Abstimmung nach der Diskussion
          </span>
        )}
      </div>
      {thesis && <h2 className="mb-6 text-2xl font-semibold leading-snug md:text-3xl">{thesis.statement}</h2>}

      {aggregate === null ? (
        <Card className="text-xl text-muted">Auswertung wird geladen …</Card>
      ) : !distribution ? (
        <div className="rounded-[var(--radius-card)] bg-surface p-10 text-center ring-1 ring-line">
          <p className="text-2xl font-semibold md:text-3xl">
            Zu wenige Antworten für eine anonyme Anzeige (mind. {k}).
          </p>
          <p className="mt-3 text-lg text-muted">
            Verteilungen werden erst ab {k} Antworten angezeigt, damit niemand Rückschlüsse auf Einzelpersonen
            ziehen kann.
          </p>
        </div>
      ) : (
        <>
          <StackedDistribution distribution={distribution} reduced={reduced} />
          {distribution.spread != null && (
            <div className="mt-6">
              <SpreadMeter spread={distribution.spread} />
            </div>
          )}
        </>
      )}

      {phase.round === 2 && shiftEntry && (
        <>
          {shiftEntry.suppressed ? (
            <p className="mt-5 text-sm text-muted">
              Zu wenige Antworten für eine anonyme Anzeige des Meinungswandels.
            </p>
          ) : (
            <ShiftView shift={shiftEntry.data} />
          )}
        </>
      )}
    </div>
  );
}
