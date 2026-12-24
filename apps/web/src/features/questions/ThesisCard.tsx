import { useId } from 'react';
import type { AnswerValue, Thesis } from '@wk/content-schema';
import { AnswerScale, Button, SourceRef, cx } from '../../ui';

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
  /** Kompakte Darstellung für die Seitenspalte im 3D-Themenraum */
  compact?: boolean;
}) {
  const answered = value !== undefined;
  const detailsId = useId();

  return (
    <section
      aria-labelledby={`thesis-statement-${thesis.id}`}
      className={cx(
        'wk-card relative',
        compact ? 'rounded-[1.25rem] p-4' : 'rounded-[1.4rem] p-5 sm:p-7',
      )}
    >
      <div
        aria-hidden="true"
        className="wk-tape pointer-events-none absolute -top-3 left-6 h-5 w-16 -rotate-3 rounded-[2px] border-2 border-ink"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="wk-sticker inline-flex items-center rounded-md px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.14em]">
          These {index + 1} von {total}
        </p>
        {answered && (
          <span className="text-xs font-bold text-muted" aria-live="polite">
            {value === null ? 'Übersprungen' : 'Antwort gespeichert'}
          </span>
        )}
      </div>

      <h2
        id={`thesis-statement-${thesis.id}`}
        className={cx(
          'font-display leading-snug tracking-tight text-ink',
          compact ? 'mt-3 text-lg' : 'mt-4 text-2xl sm:text-3xl lg:text-[2.15rem]',
        )}
      >
        {thesis.statement}
      </h2>

      {/* Hintergrund ausklappbar */}
      <details
        className={cx(
          'group rounded-xl border-[2.5px] border-ink bg-[#fff8e0] shadow-[3px_3px_0_0_#1a140e]',
          compact ? 'mt-3.5' : 'mt-5',
        )}
      >
        <summary
          className={cx(
            'flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl font-bold text-ink transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden',
            compact ? 'px-3 py-2.5 text-xs' : 'px-4 py-3 text-sm',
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
            compact ? 'space-y-3.5 px-3 py-3' : 'space-y-5 px-4 py-4',
          )}
        >
          <p
            className={cx(
              'font-medium leading-relaxed text-ink',
              compact ? 'text-xs' : 'text-sm sm:text-base',
            )}
          >
            {thesis.explainer}
          </p>

          <div className={compact ? 'grid grid-cols-1 gap-2' : 'grid gap-3 sm:grid-cols-2'}>
            <div
              className={cx(
                'rounded-xl border-2 border-ink bg-ans-p2/35 shadow-[2px_2px_0_0_#1a140e]',
                compact ? 'p-3' : 'p-4',
              )}
            >
              <h3 className="inline-block rounded-md border-2 border-ink bg-ans-p2 px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink">
                Dafür
              </h3>
              <ul
                className={cx(
                  'mt-2.5 space-y-2 font-medium leading-snug text-ink',
                  compact ? 'text-xs' : 'text-sm',
                )}
              >
                {thesis.pro.map((arg, i) => (
                  <li key={i} className="flex gap-2">
                    <span aria-hidden="true" className="mt-0.5 font-bold text-ink">
                      +
                    </span>
                    <span>{arg}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div
              className={cx(
                'rounded-xl border-2 border-ink bg-ans-m2/35 shadow-[2px_2px_0_0_#1a140e]',
                compact ? 'p-3' : 'p-4',
              )}
            >
              <h3 className="inline-block rounded-md border-2 border-ink bg-ans-m2 px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink">
                Dagegen
              </h3>
              <ul
                className={cx(
                  'mt-2.5 space-y-2 font-medium leading-snug text-ink',
                  compact ? 'text-xs' : 'text-sm',
                )}
              >
                {thesis.contra.map((arg, i) => (
                  <li key={i} className="flex gap-2">
                    <span aria-hidden="true" className="mt-0.5 font-bold text-ink">
                      −
                    </span>
                    <span>{arg}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {thesis.sources.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">Quellen</h3>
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
      <div className={compact ? 'mt-4' : 'mt-6'}>
        <p className="mb-3 text-sm font-bold text-ink">Wie stehst du zu dieser These?</p>
        <AnswerScale value={value} onChange={onChange} />
        <p className="mt-3 text-xs font-medium leading-relaxed text-muted">
          Deine Antwort wird nur lokal gespeichert und nicht bewertet – sie dient dem Vergleich mit den
          Parteipositionen. Du kannst sie jederzeit ändern.
        </p>
      </div>

      <div className={cx('flex flex-wrap items-center justify-between gap-3', compact ? 'mt-4' : 'mt-6')}>
        {onPrev ? (
          <Button type="button" variant="secondary" onClick={onPrev} className="rounded-xl">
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
          className="rounded-xl"
        >
          {nextLabel ?? 'Weiter'} <span aria-hidden="true">→</span>
        </Button>
      </div>
    </section>
  );
}
