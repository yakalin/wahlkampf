import { useId } from 'react';
import type { AnswerValue, Thesis } from '@wk/content-schema';
import { AnswerScale, Button, KindBadge, SourceRef, cx } from '../../ui';
import { toArgument } from '@wk/content-schema';

export function ThesisCard({
  thesis,
  index,
  total,
  value,
  onChange,
  onNext,
  onPrev,
  nextLabel,
  compact = false,
}: {
  thesis: Thesis;
  /** 0-basierter Index der These */
  index: number;
  total: number;
  /** undefined = noch nicht beantwortet, null = übersprungen */
  value: AnswerValue | null | undefined;
  onChange: (v: AnswerValue | null) => void;
  onNext: () => void;
  onPrev?: () => void;
  nextLabel?: string;
  /** Kompakte Fokus-Darstellung (nur wenn eine Requisite den Fokus übernimmt); false = großer Modus */
  compact?: boolean;
}) {
  const answered = value !== undefined;
  const detailsId = useId();

  return (
    <section
      aria-labelledby={`thesis-statement-${thesis.id}`}
      className={cx(
        'wk-card relative',
        compact ? 'rounded-[1.25rem] p-4 sm:p-5' : 'rounded-[1.4rem] p-5 sm:p-7',
      )}
    >
      <div
        aria-hidden="true"
        className="wk-tape pointer-events-none absolute -top-3 left-6 h-5 w-16 -rotate-3 rounded-[2px] border-2 border-ink"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          className={cx(
            'wk-sticker inline-flex items-center rounded-md font-bold uppercase tracking-[0.14em]',
            compact ? 'px-2.5 py-1 text-[0.7rem]' : 'px-3 py-1.5 text-xs sm:text-sm',
          )}
        >
          These {index + 1} von {total}
        </p>
        {answered && (
          <span
            className={cx('font-bold text-muted', compact ? 'text-sm' : 'text-sm sm:text-base')}
            aria-live="polite"
          >
            {value === null ? 'Übersprungen' : 'Antwort gespeichert'}
          </span>
        )}
      </div>

      <h2
        id={`thesis-statement-${thesis.id}`}
        className={cx(
          'font-display leading-snug tracking-tight text-ink',
          compact
            ? 'mt-3 text-[1.55rem] sm:text-[1.75rem]'
            : 'mt-3.5 text-[clamp(1.75rem,2.8vw,2.65rem)]',
        )}
      >
        {thesis.statement}
      </h2>

      {/* Hintergrund ausklappbar */}
      <details
        className={cx(
          'group rounded-xl border-[2.5px] border-ink bg-[#fff8e0] shadow-[3px_3px_0_0_#1a140e]',
          compact ? 'mt-3.5' : 'mt-4',
        )}
      >
        <summary
          className={cx(
            'flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl font-bold text-ink transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden',
            compact ? 'px-3.5 py-2.5 text-sm' : 'min-h-11 px-4 py-2.5 text-base sm:px-5 sm:text-lg',
          )}
          aria-controls={detailsId}
        >
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true">📖</span> Hintergrund
          </span>
          <span aria-hidden="true" className="text-muted transition-transform duration-200 group-open:rotate-180">
            ▾
          </span>
        </summary>

        <div
          id={detailsId}
          className={cx(
            'border-t-2 border-dashed border-ink/30',
            compact ? 'space-y-3.5 px-3.5 py-3' : 'space-y-5 px-4 py-4 sm:px-5 sm:py-5',
          )}
        >
          <p
            className={cx(
              'font-medium leading-relaxed text-ink',
              compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl',
            )}
          >
            {thesis.explainer}
          </p>

          <div className={compact ? 'grid grid-cols-1 gap-2.5' : 'grid gap-3 sm:grid-cols-2 sm:gap-4'}>
            <div
              className={cx(
                'rounded-xl border-2 border-ink bg-ans-p2/35 shadow-[2px_2px_0_0_#1a140e]',
                compact ? 'p-3' : 'p-4 sm:p-5',
              )}
            >
              <h3 className="inline-block rounded-md border-2 border-ink bg-ans-p2 px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink sm:text-sm">
                Dafür
              </h3>
              <ul
                className={cx(
                  'mt-2.5 space-y-2 font-medium leading-snug text-ink',
                  compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg',
                )}
              >
                {thesis.pro.map((arg, i) => {
                  const a = toArgument(arg);
                  return (
                    <li key={i} className="flex gap-2">
                      <span aria-hidden="true" className="mt-0.5 font-bold text-ink">
                        +
                      </span>
                      <span className="min-w-0">
                        <span>{a.text}</span>
                        {(a.kind || a.source) && (
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            {a.kind && <KindBadge kind={a.kind} />}
                            {a.source && <SourceRef id={a.source} />}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div
              className={cx(
                'rounded-xl border-2 border-ink bg-ans-m2/35 shadow-[2px_2px_0_0_#1a140e]',
                compact ? 'p-3' : 'p-4 sm:p-5',
              )}
            >
              <h3 className="inline-block rounded-md border-2 border-ink bg-ans-m2 px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink sm:text-sm">
                Dagegen
              </h3>
              <ul
                className={cx(
                  'mt-2.5 space-y-2 font-medium leading-snug text-ink',
                  compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg',
                )}
              >
                {thesis.contra.map((arg, i) => {
                  const a = toArgument(arg);
                  return (
                    <li key={i} className="flex gap-2">
                      <span aria-hidden="true" className="mt-0.5 font-bold text-ink">
                        −
                      </span>
                      <span className="min-w-0">
                        <span>{a.text}</span>
                        {(a.kind || a.source) && (
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            {a.kind && <KindBadge kind={a.kind} />}
                            {a.source && <SourceRef id={a.source} />}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {thesis.discussion && thesis.discussion.questions.length > 0 && (
            <details className="group rounded-xl border-[2.5px] border-ink bg-[#fff8e0] shadow-[3px_3px_0_0_#1a140e]">
              <summary
                className={cx(
                  'flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3.5 py-2 font-bold text-ink transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden',
                  compact ? 'text-sm' : 'text-base sm:text-lg',
                )}
              >
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true">💭</span> Zum Weiterdenken
                </span>
                <span
                  aria-hidden="true"
                  className="text-muted transition-transform duration-200 group-open:rotate-180"
                >
                  ▾
                </span>
              </summary>
              <div className="border-t-2 border-dashed border-ink/30 px-3.5 py-3">
                <ul
                  className={cx(
                    'space-y-2 font-medium leading-snug text-ink',
                    compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg',
                  )}
                >
                  {thesis.discussion.questions.map((q, i) => (
                    <li key={i} className="flex gap-2">
                      <span aria-hidden="true" className="font-bold text-accent">
                        {i + 1}.
                      </span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted">
                  Offene Fragen für die Diskussion – es gibt keine richtige Antwort.
                </p>
              </div>
            </details>
          )}

          {thesis.sources.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted sm:text-sm">Quellen</h3>
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-2">
                {thesis.sources.map((id) => (
                  <li key={id}>
                    <SourceRef id={id} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </details>

      {/* 5er-Skala */}
      <div className={compact ? 'mt-4' : 'mt-5'}>
        <p className={cx('mb-3 font-bold text-ink', compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl')}>
          Wie stehst du zu dieser These?
        </p>
        <AnswerScale value={value} onChange={onChange} />
        <p
          className={cx(
            'mt-3 font-medium leading-relaxed text-muted',
            compact ? 'text-sm' : 'text-sm sm:text-base',
          )}
        >
          Deine Antwort wird nur lokal gespeichert und nicht bewertet – sie dient dem Vergleich mit den
          Parteipositionen. Du kannst sie jederzeit ändern.
        </p>
      </div>

      <div className={cx('flex flex-wrap items-center justify-between gap-3', compact ? 'mt-4' : 'mt-5')}>
        {onPrev ? (
          <Button
            type="button"
            variant="secondary"
            onClick={onPrev}
            className={cx('rounded-xl', compact ? 'min-h-11' : 'min-h-12')}
          >
            <span aria-hidden="true">←</span> Zurück
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          onClick={onNext}
          disabled={!answered}
          size={compact ? 'md' : 'lg'}
          className={cx('rounded-xl', compact ? 'min-h-11' : 'min-h-12')}
        >
          {nextLabel ?? 'Weiter'} <span aria-hidden="true">→</span>
        </Button>
      </div>
    </section>
  );
}
