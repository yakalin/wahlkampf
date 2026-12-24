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
  compact = false,
  onDone,
}: {
  quiz: Quiz;
  color: string;
  /** Kompakte Darstellung für die Seitenspalte im 3D-Themenraum */
  compact?: boolean;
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
      className={cx(
        'wk-card relative',
        compact ? 'rounded-[1.25rem] p-4' : 'rounded-[1.4rem] p-5 sm:p-7',
      )}
    >
      <div
        aria-hidden="true"
        className="wk-tape pointer-events-none absolute -top-3 left-6 h-5 w-16 -rotate-3 rounded-[2px] border-2 border-ink"
      />

      <p
        role="note"
        className={cx(
          'wk-sticker inline-flex items-center gap-2 rounded-md font-bold',
          compact ? 'px-2 py-0.5 text-[0.66rem]' : 'px-3 py-1 text-xs',
        )}
      >
        <span aria-hidden="true">💡</span> Wissensfrage – hat keinen Einfluss auf dein Ergebnis
      </p>

      <h2
        id={`quiz-title-${quiz.id}`}
        className={cx(
          'font-display leading-snug text-ink',
          compact ? 'mt-3 text-xl' : 'mt-4 text-2xl sm:text-3xl',
        )}
      >
        {quiz.question}
      </h2>

      {/* Antwortbereich */}
      <div className={compact ? 'mt-4' : 'mt-6'}>
        {quiz.type === 'choice' ? (
          <div role="group" aria-label="Antwortmöglichkeiten" className={cx('grid', compact ? 'gap-2' : 'gap-3')}>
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
                  data-state={
                    isCorrect ? 'correct' : isWrongPick ? 'wrong' : revealed ? 'muted' : undefined
                  }
                  className={cx(
                    'wk-answer-option flex w-full items-center rounded-xl text-left',
                    compact ? 'min-h-12 gap-2.5 px-3 py-2.5 text-sm' : 'min-h-14 gap-3 px-4 py-3 text-base',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      'grid shrink-0 place-items-center rounded-lg border-2 border-ink font-display leading-none shadow-[2px_2px_0_0_#1a140e]',
                      compact ? 'h-7 w-7 text-sm' : 'h-8 w-8 text-base',
                      isCorrect
                        ? 'bg-ans-p2'
                        : isWrongPick
                          ? 'bg-ans-m2'
                          : selected && !revealed
                            ? ''
                            : 'bg-pop-yellow',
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
            <div
              className={cx(
                'mx-auto w-fit -rotate-1 rounded-2xl border-[3px] border-ink bg-pop-yellow text-center shadow-[5px_5px_0_0_#1a140e]',
                compact ? 'px-4 py-2' : 'px-6 py-3',
              )}
            >
              <output
                htmlFor={sliderId}
                className={cx(
                  'block font-display leading-none tabular-nums text-ink',
                  compact ? 'text-3xl' : 'text-4xl sm:text-5xl',
                )}
              >
                {fmt(estimate)}
                {quiz.unit ? (
                  <span className={cx('ml-1.5 text-ink/70', compact ? 'text-xl' : 'text-2xl sm:text-3xl')}>
                    {quiz.unit}
                  </span>
                ) : null}
              </output>
            </div>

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
              className="wk-range mt-5 w-full"
            />
            <div className="mt-1 flex justify-between text-xs font-bold text-muted">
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
              className={cx(
                'rounded-xl border-[3px] border-ink bg-[#fff3c4] shadow-[4px_4px_0_0_#1a140e]',
                compact ? 'mt-4 p-3.5' : 'mt-6 p-4 sm:p-5',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-4">
                {level === 'correct' ? (
                  <p
                    className={cx(
                      'wk-burst leading-none',
                      compact ? 'h-20 w-24 -rotate-3 text-lg' : 'h-24 w-28 -rotate-3 text-xl sm:text-2xl',
                    )}
                  >
                    RICHTIG!
                  </p>
                ) : (
                  <p
                    className={cx(
                      'wk-sticker inline-block -rotate-2 rounded-lg font-display leading-tight',
                      compact ? 'px-2.5 py-1 text-base' : 'px-3 py-1.5 text-lg sm:text-xl',
                    )}
                    style={{
                      background:
                        level === 'partial' ? 'var(--color-pop-yellow)' : 'var(--color-ans-m2)',
                    }}
                  >
                    {level === 'partial' ? 'KNAPP DANEBEN!' : 'LEIDER FALSCH!'}
                  </p>
                )}
                <p className="wk-sticker rounded-full px-3 py-1 text-sm font-bold tabular-nums">
                  +{earned} von {QUIZ_MAX_POINTS} Punkten
                </p>
              </div>

              {quiz.type === 'choice' ? (
                <p className="mt-3 text-sm font-bold text-muted">
                  Richtige Antwort:{' '}
                  <span className="font-bold text-ink">
                    {quiz.options[quiz.correct] ?? '–'}
                  </span>
                </p>
              ) : (
                <p className="mt-3 text-sm font-bold text-muted">
                  Richtige Antwort:{' '}
                  <span className="font-bold text-ink">
                    {fmt(quiz.answer)}
                    {quiz.unit ? ` ${quiz.unit}` : ''}
                  </span>{' '}
                  · Toleranz ±{fmt(quiz.tolerance)}
                  {quiz.unit ? ` ${quiz.unit}` : ''}
                </p>
              )}

              <p className="mt-2 font-medium leading-relaxed text-ink">{quiz.explanation}</p>
              <SourceRef id={quiz.source} className="mt-3" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={cx('flex flex-wrap items-center justify-end gap-3', compact ? 'mt-4' : 'mt-6')}>
        {!revealed ? (
          <button
            type="button"
            onClick={resolve}
            disabled={!canResolve}
            className={cx(
              'wk-btn wk-btn-primary inline-flex items-center justify-center gap-2 rounded-xl disabled:cursor-not-allowed disabled:opacity-40',
              compact ? 'px-5 py-2.5 text-sm' : 'px-7 py-3 text-base',
            )}
          >
            {quiz.type === 'choice' ? 'Antwort prüfen' : 'Schätzung prüfen'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onDone}
            className={cx(
              'wk-btn wk-btn-primary inline-flex items-center justify-center gap-2 rounded-xl',
              compact ? 'px-5 py-2.5 text-sm' : 'px-7 py-3 text-base',
            )}
          >
            Weiter <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </section>
  );
}
