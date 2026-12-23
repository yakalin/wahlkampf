import { useEffect, useState } from 'react';
import type { Phase } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { usePlayerStore } from './playerStore';
import { Button, cx } from '../../ui';
import { formatClock, useCountdown } from '../group-host/useCountdown';

type QuizPhase = Extract<Phase, { type: 'quiz' | 'quiz-reveal' }>;

export function PlayerQuiz({ phase }: { phase: QuizPhase }) {
  const { quiz: getQuiz } = useContent();
  const quiz = getQuiz(phase.quizId);
  const self = usePlayerStore((s) => s.self);
  const submittedQuizId = usePlayerStore((s) => s.submittedQuizId);
  const quizAnswer = usePlayerStore((s) => s.quizAnswer);
  const error = usePlayerStore((s) => s.error);
  const countdown = useCountdown(phase.type === 'quiz' ? phase.endsAt : null);

  const [choice, setChoice] = useState<number | null>(null);
  const [estimate, setEstimate] = useState('');
  const [sending, setSending] = useState(false);

  const quizId = phase.quizId;
  useEffect(() => {
    setChoice(null);
    setEstimate('');
    setSending(false);
  }, [quizId]);

  if (!quiz) {
    return <p className="text-center text-muted">Quizfrage nicht gefunden.</p>;
  }

  const feedback = self?.lastQuiz?.quizId === quizId ? self.lastQuiz : null;
  const answered = !!feedback || submittedQuizId === quizId || self?.answeredCurrent === true;

  if (phase.type === 'quiz-reveal') {
    return (
      <div className="space-y-5">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">Auflösung</p>
          <h2 className="mt-2 text-2xl font-semibold leading-snug">{quiz.question}</h2>
        </div>
        {feedback ? (
          <div
            className={cx(
              'rounded-2xl p-5 ring-1',
              feedback.correct
                ? 'bg-[var(--color-ans-p2)]/15 ring-[var(--color-ans-p2)]/60'
                : 'bg-[var(--color-ans-m2)]/15 ring-[var(--color-ans-m2)]/60',
            )}
            role="status"
          >
            <p
              className={cx(
                'text-2xl font-semibold',
                feedback.correct ? 'text-[var(--color-ans-p2)]' : 'text-[var(--color-ans-m2)]',
              )}
            >
              {feedback.correct ? 'Richtig!' : 'Leider nicht richtig'}
            </p>
            <p className="mt-1 text-lg">+{feedback.points} Punkte</p>
          </div>
        ) : (
          <div className="rounded-2xl bg-surface p-5 text-muted ring-1 ring-line">
            Schau auf den großen Bildschirm zur Auflösung.
          </div>
        )}
        <div className="rounded-2xl bg-surface p-4 ring-1 ring-line">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Erklärung</p>
          <p className="mt-2 leading-relaxed">{quiz.explanation}</p>
        </div>
        {typeof self?.quizPoints === 'number' && (
          <p className="text-center text-sm text-muted">
            Deine Quizpunkte: <strong className="text-ink">{self.quizPoints}</strong>
          </p>
        )}
      </div>
    );
  }

  const submitChoice = async (index: number) => {
    if (answered || sending) return;
    setChoice(index);
    setSending(true);
    await quizAnswer(quizId, { choice: index });
    setSending(false);
  };

  const submitEstimate = async () => {
    if (answered || sending) return;
    const value = Number(estimate);
    if (estimate.trim() === '' || !Number.isFinite(value)) return;
    setSending(true);
    await quizAnswer(quizId, { estimate: value });
    setSending(false);
  };

  const estimateNum = Number(estimate);
  const estimateValid = estimate.trim() !== '' && Number.isFinite(estimateNum);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Quizfrage</p>
          <h2 className="mt-1 text-2xl font-semibold leading-snug">{quiz.question}</h2>
        </div>
        <div
          role="timer"
          aria-label={`Verbleibende Zeit: ${countdown.seconds} Sekunden`}
          className={cx(
            'shrink-0 rounded-2xl px-3.5 py-2 font-display text-2xl font-semibold tabular-nums ring-1',
            countdown.expired ? 'bg-kind-demand/15 text-kind-demand ring-kind-demand/40' : 'bg-surface text-accent ring-line',
          )}
        >
          {countdown.expired ? '0' : formatClock(countdown.seconds)}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={cx(
            'rounded-2xl p-5 ring-1',
            feedback.correct
              ? 'bg-[var(--color-ans-p2)]/15 ring-[var(--color-ans-p2)]/60'
              : 'bg-[var(--color-ans-m2)]/15 ring-[var(--color-ans-m2)]/60',
          )}
        >
          <p
            className={cx(
              'text-2xl font-semibold',
              feedback.correct ? 'text-[var(--color-ans-p2)]' : 'text-[var(--color-ans-m2)]',
            )}
          >
            {feedback.correct ? 'Richtig!' : 'Leider nicht richtig'}
          </p>
          <p className="mt-1 text-lg">+{feedback.points} Punkte</p>
        </div>
      )}

      {!feedback && answered && (
        <div role="status" className="rounded-2xl bg-surface p-4 text-center text-lg font-semibold ring-1 ring-line">
          Antwort gespeichert ✓
        </div>
      )}

      {quiz.type === 'choice' ? (
        <ul className="space-y-2.5" aria-label="Antwortmöglichkeiten">
          {quiz.options.map((opt, i) => {
            const selected = choice === i;
            const disabled = answered || sending || countdown.expired;
            return (
              <li key={i}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void submitChoice(i)}
                  className={cx(
                    'flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg font-semibold ring-1 transition',
                    selected
                      ? 'bg-accent text-accent-ink ring-transparent'
                      : 'bg-surface text-ink ring-line hover:bg-surface-2',
                    disabled && !selected && 'opacity-50',
                  )}
                >
                  <span
                    className={cx(
                      'grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-base',
                      selected ? 'bg-accent-ink/15' : 'bg-surface-2 text-accent',
                    )}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span>{opt}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="space-y-4 rounded-2xl bg-surface p-4 ring-1 ring-line">
          <label htmlFor="estimate-input" className="block text-sm text-muted">
            Deine Schätzung ({quiz.min} bis {quiz.max}
            {quiz.unit ? ` ${quiz.unit}` : ''})
          </label>
          <div className="flex items-center gap-2">
            <input
              id="estimate-input"
              type="number"
              inputMode="decimal"
              min={quiz.min}
              max={quiz.max}
              step={quiz.step}
              value={estimate}
              disabled={answered || sending || countdown.expired}
              onChange={(e) => setEstimate(e.target.value)}
              className="w-full rounded-xl bg-bg/60 px-4 py-3 text-2xl font-semibold tabular-nums text-ink ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
            />
            {quiz.unit && <span className="shrink-0 text-lg text-muted">{quiz.unit}</span>}
          </div>
          <input
            type="range"
            aria-label="Schätzwert per Regler"
            min={quiz.min}
            max={quiz.max}
            step={quiz.step}
            value={estimateValid ? Math.min(quiz.max, Math.max(quiz.min, estimateNum)) : Math.round((quiz.min + quiz.max) / 2)}
            disabled={answered || sending || countdown.expired}
            onChange={(e) => setEstimate(e.target.value)}
            className="w-full accent-[var(--color-accent)] disabled:opacity-50"
          />
          <Button
            onClick={() => void submitEstimate()}
            disabled={answered || sending || !estimateValid || countdown.expired}
            className="w-full text-lg"
          >
            {sending ? 'Wird gespeichert …' : 'Schätzung abschicken'}
          </Button>
        </div>
      )}

      {countdown.expired && !answered && (
        <p role="status" className="text-center text-muted">
          Zeit abgelaufen – warte auf die Auflösung.
        </p>
      )}
      {error && (
        <p role="alert" className="text-center text-sm text-kind-demand">
          {error}
        </p>
      )}
    </div>
  );
}
