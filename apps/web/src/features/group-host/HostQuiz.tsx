import type { HostAggregate, Phase, PublicSessionState } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { cx, ProgressBar, SourceRef } from '../../ui';
import { formatClock, useCountdown } from './useCountdown';

type QuizPhase = Extract<Phase, { type: 'quiz' | 'quiz-reveal' }>;

const CORRECT_TEXT = 'text-[var(--color-ans-p2)]';
const CORRECT_BG = 'bg-[var(--color-ans-p2)]';
const CORRECT_SOFT = 'bg-[var(--color-ans-p2)]/15';
const CORRECT_RING = 'ring-[var(--color-ans-p2)]';

export function HostQuiz({
  phase,
  session,
  aggregate,
}: {
  phase: QuizPhase;
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
  const { quiz: getQuiz, topic: getTopic } = useContent();
  const quiz = getQuiz(phase.quizId);
  const topic = getTopic(phase.topicId);
  const isReveal = phase.type === 'quiz-reveal';
  const countdown = useCountdown(phase.type === 'quiz' ? phase.endsAt : null);
  const agg = aggregate?.quiz[phase.quizId];
  const aggData = agg && !agg.suppressed ? agg.data : null;
  const total = session.participants.length;
  const answered = session.answeredCount;
  const k = session.options.minGroupSize;

  if (!quiz) {
    return <p className="text-center text-2xl text-muted">Quizfrage nicht gefunden.</p>;
  }

  return (
    <div className="mx-auto max-w-6xl py-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">
          {isReveal ? 'Auflösung' : 'Quizfrage'} {topic ? `· ${topic.title}` : ''}
        </p>
        {!isReveal && (
          <div
            role="timer"
            aria-label={`Verbleibende Zeit: ${countdown.seconds} Sekunden`}
            className={cx(
              'rounded-2xl px-5 py-2 font-display text-3xl font-semibold tabular-nums ring-1 md:text-4xl',
              countdown.expired
                ? 'bg-kind-demand/15 text-kind-demand ring-kind-demand/40'
                : 'bg-surface text-accent ring-line',
            )}
          >
            {countdown.expired ? 'Zeit um' : formatClock(countdown.seconds)}
          </div>
        )}
      </div>

      <h2 className="mb-6 text-3xl font-semibold leading-snug md:text-5xl">{quiz.question}</h2>

      {!isReveal && quiz.type === 'choice' && (
        <div className="grid gap-4 md:grid-cols-2">
          {quiz.options.map((opt, i) => (
            <div
              key={i}
              className="flex items-center gap-4 rounded-2xl bg-surface p-5 text-xl ring-1 ring-line md:text-2xl"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-2 font-display text-xl font-semibold text-accent">
                {String.fromCharCode(65 + i)}
              </span>
              <span>{opt}</span>
            </div>
          ))}
        </div>
      )}

      {!isReveal && quiz.type === 'estimate' && (
        <div className="rounded-[var(--radius-card)] bg-surface p-8 text-center ring-1 ring-line">
          <p className="text-2xl text-muted">Schätzfrage</p>
          <p className="mt-2 font-display text-4xl font-semibold md:text-5xl">
            {quiz.min} bis {quiz.max}
            {quiz.unit ? ` ${quiz.unit}` : ''}
          </p>
          <p className="mt-3 text-lg text-muted">Schätze den Wert auf dem Smartphone.</p>
        </div>
      )}

      {!isReveal && (
        <div className="mt-8 max-w-2xl">
          <p className="mb-2 text-2xl font-semibold" aria-live="polite">
            <span className="text-accent">{answered}</span> von {total} haben geantwortet
          </p>
          <ProgressBar value={answered} max={Math.max(1, total)} label="Abgegebene Quizantworten" />
        </div>
      )}

      {isReveal && (
        <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="space-y-5">
            {!aggData ? (
              <div className="rounded-2xl bg-surface p-6 text-xl ring-1 ring-line">
                {agg && agg.suppressed ? (
                  <>Zu wenige Antworten für eine anonyme Anzeige (mind. {k}).</>
                ) : (
                  <>Noch keine Auswertung verfügbar.</>
                )}
              </div>
            ) : quiz.type === 'choice' ? (
              <ul className="space-y-3">
                {quiz.options.map((opt, i) => {
                  const count = aggData.optionCounts?.[i] ?? 0;
                  const share = aggData.n > 0 ? count / aggData.n : 0;
                  const correct = i === quiz.correct;
                  return (
                    <li
                      key={i}
                      className={cx(
                        'rounded-2xl p-4 ring-1',
                        correct ? `${CORRECT_SOFT} ${CORRECT_RING}` : 'bg-surface ring-line',
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between gap-4 text-xl">
                        <span className="flex items-center gap-3 font-semibold">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 font-display text-lg">
                            {String.fromCharCode(65 + i)}
                          </span>
                          {opt}
                          {correct && <span className={cx('text-base', CORRECT_TEXT)}>✓ richtig</span>}
                        </span>
                        <span className="tabular-nums text-muted">
                          {count} · {Math.round(share * 100)} %
                        </span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-surface-2">
                        <div
                          className={cx(
                            'h-full rounded-full transition-[width] duration-700',
                            correct ? CORRECT_BG : 'bg-accent/70',
                          )}
                          style={{ width: `${Math.round(share * 100)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-[var(--radius-card)] bg-surface p-6 ring-1 ring-line">
                <p className="text-lg text-muted">Richtige Antwort</p>
                <p className={cx('mt-1 font-display text-4xl font-semibold md:text-5xl', CORRECT_TEXT)}>
                  {quiz.answer}
                  {quiz.unit ? ` ${quiz.unit}` : ''}
                </p>
                <p className="mt-2 text-muted">
                  Toleranz: ± {quiz.tolerance}
                  {quiz.unit ? ` ${quiz.unit}` : ''} · {Math.round(aggData.correctShare * 100)} % lagen im
                  Toleranzbereich
                </p>
                {aggData.estimate && (
                  <dl className="mt-5 grid grid-cols-2 gap-3 text-lg sm:grid-cols-4">
                    {(
                      [
                        ['Mittelwert', aggData.estimate.mean],
                        ['Median', aggData.estimate.median],
                        ['Minimum', aggData.estimate.min],
                        ['Maximum', aggData.estimate.max],
                      ] as const
                    ).map(([label, val]) => (
                      <div key={label} className="rounded-xl bg-surface-2 p-3">
                        <dt className="text-sm text-muted">{label}</dt>
                        <dd className="font-display text-2xl font-semibold tabular-nums">
                          {Math.round(val * 100) / 100}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )}

            <div className="rounded-2xl bg-surface p-5 ring-1 ring-line">
              <p className="text-lg leading-relaxed md:text-xl">{quiz.explanation}</p>
              <p className="mt-3">
                <SourceRef id={quiz.source} />
              </p>
            </div>
          </div>

          <div className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
            <h3 className="mb-3 text-2xl font-semibold">Rangliste</h3>
            {session.leaderboard.length === 0 ? (
              <p className="text-muted">Noch keine Punkte vergeben.</p>
            ) : (
              <ol className="space-y-2">
                {session.leaderboard.slice(0, 5).map((entry, i) => (
                  <li
                    key={`${entry.nickname}-${i}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 text-lg"
                  >
                    <span className="flex items-center gap-3 truncate">
                      <span className="w-6 shrink-0 font-display text-xl font-semibold text-accent">
                        {i + 1}
                      </span>
                      <span className="truncate font-semibold">{entry.nickname}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">{entry.points} P.</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-4 text-xs text-muted">
              Punkte gibt es nur für Quizfragen – Meinungsthesen werden nicht bewertet.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
