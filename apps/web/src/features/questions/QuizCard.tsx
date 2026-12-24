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
      className="wk-card relative rounded-[1.4rem] p-5 sm:p-7"
    >
      <div
        aria-hidden="true"
        className="wk-tape pointer-events-none absolute -top-3 left-6 h-5 w-16 -rotate-3 rounded-[2px] border-2 border-ink"
      />

      <p
        role="note"
        className="wk-sticker inline-flex items-center gap-2 rounded-md px-3 py-1 text-xs font-bold"
      >
        <span aria-hidden="true">💡</span> Wissensfrage – hat keinen Einfluss auf dein Ergebnis
      </p>

      <h2
        id={`quiz-title-${quiz.id}`}
        className="mt-4 font-display text-2xl leading-snug text-ink sm:text-3xl"
      >
        {quiz.question}
      </h2>

      {/* Antwortbereich */}
      <div className="mt-6">
        {quiz.type === 'choice' ? (
          <div role="group" aria-label="Antwortmöglichkeiten" className="grid gap-3">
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
                  className="wk-answer-option flex min-h-14 w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-base"
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      'grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-ink font-display text-base leading-none shadow-[2px_2px_0_0_#1a140e]',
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
            <div className="mx-auto w-fit -rotate-1 rounded-2xl border-[3px] border-ink bg-pop-yellow px-6 py-3 text-center shadow-[5px_5px_0_0_#1a140e]">
              <output
                htmlFor={sliderId}
                className="block font-display text-4xl leading-none tabular-nums text-ink sm:text-5xl"
              >
                {fmt(estimate)}
                {quiz.unit ? (
                  <span className="ml-1.5 text-2xl text-ink/70 sm:text-3xl">{quiz.unit}</span>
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
              className="mt-6 rounded-xl border-[3px] border-ink bg-[#fff3c4] p-4 shadow-[4px_4px_0_0_#1a140e] sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-4">
                {level === 'correct' ? (
                  <p className="wk-burst h-24 w-28 -rotate-3 text-xl leading-none sm:text-2xl">
                    RICHTIG!
                  </p>
                ) : (
                  <p
                    className="wk-sticker inline-block -rotate-2 rounded-lg px-3 py-1.5 font-display text-lg leading-tight sm:text-xl"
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

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
        {!revealed ? (
          <button
            type="button"
            onClick={resolve}
            disabled={!canResolve}
            className="wk-btn wk-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3 text-base disabled:cursor-not-allowed disabled:opacity-40"
          >
            {quiz.type === 'choice' ? 'Antwort prüfen' : 'Schätzung prüfen'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onDone}
            className="wk-btn wk-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3 text-base"
          >
            Weiter <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </section>
  );
}
