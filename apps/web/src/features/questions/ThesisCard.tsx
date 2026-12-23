import { useId } from 'react';
import type { AnswerValue, Thesis } from '@wk/content-schema';
import { AnswerScale, Button, SourceRef } from '../../ui';

export function ThesisCard({
  thesis,
  index,
  total,
  value,
  onChange,
  onNext,
  onPrev,
  nextLabel,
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
}) {
  const answered = value !== undefined;
  const detailsId = useId();

  return (
    <section
      aria-labelledby={`thesis-statement-${thesis.id}`}
      className="rounded-[var(--radius-card)] bg-bg-2/75 p-5 ring-1 ring-line backdrop-blur-md sm:p-7"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--topic,var(--color-accent))]">
          These {index + 1} von {total}
        </p>
        {answered && (
          <span className="text-xs font-medium text-muted" aria-live="polite">
            {value === null ? 'Übersprungen' : 'Antwort gespeichert'}
          </span>
        )}
      </div>

      <h2
        id={`thesis-statement-${thesis.id}`}
        className="mt-3 font-display text-2xl font-semibold leading-snug tracking-tight text-ink sm:text-3xl lg:text-[2.15rem]"
      >
        {thesis.statement}
      </h2>

      {/* Hintergrund ausklappbar */}
      <details className="group mt-5 rounded-2xl bg-bg-2/60 ring-1 ring-line open:bg-bg-2/80">
        <summary
          className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-ink/90 transition hover:bg-white/5 [&::-webkit-details-marker]:hidden"
          aria-controls={detailsId}
        >
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true">📖</span> Hintergrund
          </span>
          <span aria-hidden="true" className="text-muted transition-transform duration-200 group-open:rotate-180">
            ▾
          </span>
        </summary>

        <div id={detailsId} className="space-y-5 border-t border-line px-4 py-4">
          <p className="text-sm leading-relaxed text-ink/85 sm:text-base">{thesis.explainer}</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-ans-p2/10 p-4 ring-1 ring-ans-p2/25">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-ans-p2">Dafür</h3>
              <ul className="mt-2.5 space-y-2 text-sm leading-snug text-ink/85">
                {thesis.pro.map((arg, i) => (
                  <li key={i} className="flex gap-2">
                    <span aria-hidden="true" className="mt-0.5 text-ans-p2">
                      +
                    </span>
                    <span>{arg}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-ans-m2/10 p-4 ring-1 ring-ans-m2/25">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-ans-m2">Dagegen</h3>
              <ul className="mt-2.5 space-y-2 text-sm leading-snug text-ink/85">
                {thesis.contra.map((arg, i) => (
                  <li key={i} className="flex gap-2">
                    <span aria-hidden="true" className="mt-0.5 text-ans-m2">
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
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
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
      <div className="mt-6">
        <p className="mb-3 text-sm font-semibold text-ink">Wie stehst du zu dieser These?</p>
        <AnswerScale value={value} onChange={onChange} />
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Deine Antwort wird nur lokal gespeichert und nicht bewertet – sie dient dem Vergleich mit den
          Parteipositionen. Du kannst sie jederzeit ändern.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        {onPrev ? (
          <Button type="button" variant="secondary" onClick={onPrev}>
            <span aria-hidden="true">←</span> Zurück
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          onClick={onNext}
          disabled={!answered}
          size="lg"
          style={{
            background: 'var(--topic, var(--color-accent))',
            color: '#0b1020',
            boxShadow: '0 0 28px -8px var(--topic, var(--color-accent))',
          }}
        >
          {nextLabel ?? 'Weiter'} <span aria-hidden="true">→</span>
        </Button>
      </div>
    </section>
  );
}
