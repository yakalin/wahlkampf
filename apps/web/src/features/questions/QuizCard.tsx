import { useEffect, useId, useState, type CSSProperties } from 'react';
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
  onRevealChange,
}: {
  quiz: Quiz;
  color: string;
  /** Kompakte Fokus-Darstellung (Seitenspalte/Sheet im 3D-Themenraum); false = großer Modus */
  compact?: boolean;
  onDone: () => void;
  /** Meldet, ob die Auflösung sichtbar ist (Fokus-Modus rückt dann zur Requisite) */
  onRevealChange?: (revealed: boolean) => void;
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

  useEffect(() => {
    onRevealChange?.(revealed);
  }, [revealed, onRevealChange]);

  useEffect(() => () => onRevealChange?.(false), [onRevealChange]);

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
        compact ? 'rounded-[1.25rem] p-4' : 'rounded-[1.4rem] p-5 sm:p-6',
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
          compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[0.8rem] sm:text-sm',
        )}
      >
        <span aria-hidden="true">💡</span> Wissensfrage – hat keinen Einfluss auf dein Ergebnis
      </p>

      <h2
        id={`quiz-title-${quiz.id}`}
        className={cx(
          'font-display leading-snug text-ink',
          compact
            ? 'mt-3 text-[1.45rem] sm:text-[1.65rem]'
            : 'mt-3.5 text-[clamp(1.55rem,2.6vw,2.5rem)]',
        )}
      >
        {quiz.question}
      </h2>

      {/* Antwortbereich (im kompakten Fokus nach der Auflösung eingeklappt) */}
      {!(compact && revealed) && (
      <div className={compact ? 'mt-3.5' : 'mt-3.5 sm:mt-4'}>
        {quiz.type === 'choice' ? (
          <div
            role="group"
            aria-label="Antwortmöglichkeiten"
            className={cx('grid', compact ? 'gap-2.5' : 'gap-3 sm:gap-4')}
          >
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
                    compact
                      ? 'min-h-12 gap-2.5 px-3 py-2.5 text-base'
                      : 'min-h-14 gap-3 px-4 py-3 text-[clamp(1.1rem,1.45vw,1.4rem)] sm:px-5',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      'grid shrink-0 place-items-center rounded-lg border-2 border-ink font-display leading-none shadow-[2px_2px_0_0_#1a140e]',
                      compact ? 'h-8 w-8 text-base' : 'h-10 w-10 text-lg',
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
                compact ? 'px-3 py-1.5' : 'px-6 py-3',
              )}
            >
              <output
                htmlFor={sliderId}
                className={cx(
                  'block font-display leading-none tabular-nums text-ink',
                  compact ? 'text-3xl' : 'text-[clamp(2.4rem,4.6vw,4.25rem)]',
                )}
              >
                {fmt(estimate)}
                {quiz.unit ? (
                  <span
                    className={cx(
                      'ml-1.5 text-ink/70',
                      compact ? 'text-xl' : 'text-[clamp(1.3rem,2.2vw,2.15rem)]',
                    )}
                  >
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
              className={cx('wk-range w-full', compact ? 'mt-4' : 'mt-5')}
            />
            <div
              className={cx(
                'mt-1 flex justify-between font-bold text-muted',
                compact ? 'text-sm' : 'text-sm sm:text-base',
              )}
            >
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
      )}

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
                compact ? 'mt-3.5 p-3.5' : 'mt-5 p-4 sm:p-5',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-4">
                {level === 'correct' ? (
                  <p
                    className={cx(
                      'wk-burst leading-none',
                      compact
                        ? 'h-20 w-24 -rotate-3 text-xl'
                        : 'h-28 w-36 -rotate-3 text-2xl sm:text-3xl',
                    )}
                  >
                    RICHTIG!
                  </p>
                ) : (
                  <p
                    className={cx(
                      'wk-sticker inline-block -rotate-2 rounded-lg font-display leading-tight',
                      compact ? 'px-2.5 py-1 text-lg' : 'px-3.5 py-1.5 text-xl sm:text-2xl',
                    )}
                    style={{
                      background:
                        level === 'partial' ? 'var(--color-pop-yellow)' : 'var(--color-ans-m2)',
                    }}
                  >
                    {level === 'partial' ? 'KNAPP DANEBEN!' : 'LEIDER FALSCH!'}
                  </p>
                )}
                <p
                  className={cx(
                    'wk-sticker rounded-full font-bold tabular-nums',
                    compact ? 'px-3 py-1 text-sm' : 'px-3.5 py-1.5 text-base sm:text-lg',
                  )}
                >
                  +{earned} von {QUIZ_MAX_POINTS} Punkten
                </p>
              </div>

              {quiz.type === 'choice' ? (
                <p
                  className={cx(
                    'mt-3 font-bold text-muted',
                    compact ? 'text-sm' : 'text-base sm:text-lg',
                  )}
                >
                  Richtige Antwort:{' '}
                  <span className="font-bold text-ink">
                    {quiz.options[quiz.correct] ?? '–'}
                  </span>
                </p>
              ) : (
                <p
                  className={cx(
                    'mt-3 font-bold text-muted',
                    compact ? 'text-sm' : 'text-base sm:text-lg',
                  )}
                >
                  Richtige Antwort:{' '}
                  <span className="font-bold text-ink">
                    {fmt(quiz.answer)}
                    {quiz.unit ? ` ${quiz.unit}` : ''}
                  </span>{' '}
                  · Toleranz ±{fmt(quiz.tolerance)}
                  {quiz.unit ? ` ${quiz.unit}` : ''}
                </p>
              )}

              <p
                className={cx(
                  'mt-2 font-medium leading-relaxed text-ink',
                  compact ? 'text-lg' : 'text-[clamp(1.1rem,1.4vw,1.35rem)]',
                )}
              >
                {quiz.explanation}
              </p>
              <SourceRef id={quiz.source} className="mt-2.5" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className={cx(
          'flex flex-wrap items-center justify-end gap-3',
          compact ? 'mt-3.5' : 'mt-5',
        )}
      >
        {!revealed ? (
          <button
            type="button"
            onClick={resolve}
            disabled={!canResolve}
            className={cx(
              'wk-btn wk-btn-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-xl disabled:cursor-not-allowed disabled:opacity-40',
              compact
                ? 'px-5 py-2.5 text-base'
                : 'px-7 py-3 text-lg',
            )}
          >
            {quiz.type === 'choice' ? 'Antwort prüfen' : 'Schätzung prüfen'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onDone}
            className={cx(
              'wk-btn wk-btn-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-xl',
              compact
                ? 'px-5 py-2.5 text-base'
                : 'px-7 py-3 text-lg',
            )}
          >
            Weiter <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </section>
  );
}
