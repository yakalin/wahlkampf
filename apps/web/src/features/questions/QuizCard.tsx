import { useId, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Quiz } from '@wk/content-schema';
import { QUIZ_MAX_POINTS, estimateCorrectness, quizPoints } from '@wk/protocol';
import { SourceRef, cx } from '../../ui';
import { useSolo } from '../../lib/soloStore';

const fmt = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });

function roundToStep(v: number, min: number, step: number): number {
  const n = Math.round((v - min) / step);
  return Number((min + n * step).toFixed(10));
}

function initialGuess(quiz: Extract<Quiz, { type: 'estimate' }>): number {
  const mid = quiz.min + (quiz.max - quiz.min) / 2;
  return Math.min(quiz.max, Math.max(quiz.min, roundToStep(mid, quiz.min, quiz.step)));
}

export function QuizCard({
  quiz,
  color,
  onDone,
}: {
  quiz: Quiz;
  color: string;
  onDone: () => void;
}) {
  const reduced = useReducedMotion() ?? false;
  const setQuizPoints = useSolo((s) => s.setQuizPoints);
  const sliderId = useId();

  const [choice, setChoice] = useState<number | null>(null);
  const [estimate, setEstimate] = useState<number>(() =>
    quiz.type === 'estimate' ? initialGuess(quiz) : 0,
  );
  const [revealed, setRevealed] = useState(false);
  const [earned, setEarned] = useState(0);
  const [level, setLevel] = useState<'correct' | 'partial' | 'wrong'>('wrong');

  const style = { '--topic': color } as CSSProperties;

  const resolve = () => {
    if (revealed) return;
    let correctness = 0;
    if (quiz.type === 'choice') {
      if (choice === null) return;
      correctness = choice === quiz.correct ? 1 : 0;
    } else {
      correctness = estimateCorrectness(estimate, quiz.answer, quiz.tolerance);
    }
    const points = quizPoints({
      correctness,
      elapsedMs: 0, // Solo-Modus ohne Zeitdruck
      timeLimitMs: quiz.time_limit * 1000,
    });
    setEarned(points);
    setLevel(correctness >= 1 ? 'correct' : correctness > 0 ? 'partial' : 'wrong');
    setQuizPoints(quiz.id, points);
    setRevealed(true);
  };

  const canResolve = quiz.type === 'estimate' || choice !== null;

  return (
    <section
      aria-labelledby={`quiz-title-${quiz.id}`}
      style={style}
      className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line backdrop-blur-md sm:p-7"
    >
      <p
        role="note"
        className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold text-[#0b1020]"
        style={{ background: 'var(--topic)' }}
      >
        <span aria-hidden="true">💡</span> Wissensfrage – hat keinen Einfluss auf dein Ergebnis
      </p>

      <h2
        id={`quiz-title-${quiz.id}`}
        className="mt-4 font-display text-2xl font-semibold leading-snug text-ink sm:text-3xl"
      >
        {quiz.question}
      </h2>

      {/* Antwortbereich */}
      <div className="mt-6">
        {quiz.type === 'choice' ? (
          <div role="group" aria-label="Antwortmöglichkeiten" className="grid gap-2.5">
            {quiz.options.map((option, i) => {
              const selected = choice === i;
              const isCorrect = revealed && i === quiz.correct;
              const isWrongPick = revealed && selected && i !== quiz.correct;
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={selected}
                  disabled={revealed}
                  onClick={() => setChoice(i)}
                  className={cx(
                    'flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-medium transition',
                    'ring-1',
                    !revealed && selected && 'bg-surface-2 text-ink ring-[var(--topic)]',
                    !revealed && !selected && 'bg-bg-2/60 text-ink/90 ring-line hover:bg-surface-2',
                    revealed && isCorrect && 'bg-ans-p2/20 text-ink ring-ans-p2',
                    revealed && isWrongPick && 'bg-ans-m2/20 text-ink ring-ans-m2',
                    revealed && !isCorrect && !isWrongPick && 'bg-bg-2/40 text-muted ring-line',
                    'disabled:cursor-default',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      'grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold',
                      isCorrect
                        ? 'bg-ans-p2 text-[#0b1020]'
                        : isWrongPick
                          ? 'bg-ans-m2 text-[#0b1020]'
                          : selected
                            ? 'text-[#0b1020]'
                            : 'bg-white/10 text-muted',
                    )}
                    style={selected && !revealed ? { background: 'var(--topic)' } : undefined}
                  >
                    {isCorrect ? '✓' : isWrongPick ? '✗' : String.fromCharCode(65 + i)}
                  </span>
                  <span className="flex-1">{option}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div>
            <label htmlFor={sliderId} className="sr-only">
              Deine Schätzung
            </label>
            <output
              htmlFor={sliderId}
              className="block text-center font-display text-5xl font-semibold tabular-nums text-[var(--topic)] sm:text-6xl"
            >
              {fmt(estimate)}
              {quiz.unit ? <span className="ml-1.5 text-2xl text-muted sm:text-3xl">{quiz.unit}</span> : null}
            </output>

            <input
              id={sliderId}
              type="range"
              min={quiz.min}
              max={quiz.max}
              step={quiz.step}
              value={estimate}
              disabled={revealed}
              onChange={(e) => setEstimate(Number(e.target.value))}
              aria-valuetext={`${fmt(estimate)}${quiz.unit ? ` ${quiz.unit}` : ''}`}
              className="mt-5 h-2 w-full cursor-pointer accent-[var(--topic)] disabled:cursor-default disabled:opacity-60"
            />
            <div className="mt-1 flex justify-between text-xs text-muted">
              <span>
                {fmt(quiz.min)}
                {quiz.unit ? ` ${quiz.unit}` : ''}
              </span>
              <span>
                {fmt(quiz.max)}
                {quiz.unit ? ` ${quiz.unit}` : ''}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Auflösung */}
      <AnimatePresence initial={false}>
        {revealed && (
          <motion.div
            key="resolution"
            initial={reduced ? false : { opacity: 0, height: 0, y: 8 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0 }}
            transition={reduced ? { duration: 0 } : { duration: 0.3, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div
              role="status"
              aria-live="polite"
              className="mt-6 rounded-2xl bg-bg-2/70 p-5 ring-1 ring-line"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p
                  className={cx(
                    'font-display text-xl font-semibold',
                    level === 'correct' && 'text-ans-p2',
                    level === 'partial' && 'text-kind-demand',
                    level === 'wrong' && 'text-ans-m2',
                  )}
                >
                  {level === 'correct'
                    ? 'Richtig!'
                    : level === 'partial'
                      ? 'Knapp daneben – teilweise Punkte.'
                      : 'Leider nicht richtig.'}
                </p>
                <p className="rounded-full bg-white/10 px-3 py-1 text-sm font-bold tabular-nums text-ink">
                  +{earned} von {QUIZ_MAX_POINTS} Punkten
                </p>
              </div>

              {quiz.type === 'choice' ? (
                <p className="mt-3 text-sm text-muted">
                  Richtige Antwort:{' '}
                  <span className="font-semibold text-ink">
                    {quiz.options[quiz.correct] ?? '–'}
                  </span>
                </p>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  Richtige Antwort:{' '}
                  <span className="font-semibold text-ink">
                    {fmt(quiz.answer)}
                    {quiz.unit ? ` ${quiz.unit}` : ''}
                  </span>{' '}
                  · Toleranz ±{fmt(quiz.tolerance)}
                  {quiz.unit ? ` ${quiz.unit}` : ''}
                </p>
              )}

              <p className="mt-3 leading-relaxed text-ink/90">{quiz.explanation}</p>
              <SourceRef id={quiz.source} className="mt-3 inline-block" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
        {!revealed ? (
          <button
            type="button"
            onClick={resolve}
            disabled={!canResolve}
            className="inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-base font-bold text-[#0b1020] shadow-[0_0_28px_-8px_var(--topic)] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: 'var(--topic)' }}
          >
            {quiz.type === 'choice' ? 'Antwort prüfen' : 'Schätzung prüfen'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onDone}
            className="inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-base font-bold text-[#0b1020] shadow-[0_0_28px_-8px_var(--topic)] transition hover:brightness-110 active:scale-[0.98]"
            style={{ background: 'var(--topic)' }}
          >
            Weiter <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </section>
  );
}
