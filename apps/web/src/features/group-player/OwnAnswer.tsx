import { ANSWER_OPTIONS, type AnswerValue } from '@wk/content-schema';
import { ANSWER_COLOR, cx } from '../../ui';

/**
 * Zeigt die eigene Antwort nur auf dem eigenen Gerät an.
 * `value === undefined` = keine Antwort vorhanden, `null` = übersprungen.
 */
export function OwnAnswer({
  value,
  round,
  thesisStatement,
  className,
}: {
  value: AnswerValue | null | undefined;
  round?: 1 | 2;
  thesisStatement?: string;
  className?: string;
}) {
  const opt = value == null ? undefined : ANSWER_OPTIONS.find((o) => o.value === value);
  return (
    <div className={cx('rounded-2xl bg-surface p-4 ring-1 ring-line', className)}>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
        Deine Antwort{round === 2 ? ' (Runde 2)' : ''} · nur für dich sichtbar
      </p>
      {thesisStatement && <p className="mt-2 text-base font-semibold leading-snug">{thesisStatement}</p>}
      {value === undefined ? (
        <p className="mt-3 text-muted">Keine Antwort abgegeben.</p>
      ) : value === null ? (
        <p className="mt-3 text-muted">These übersprungen – zählt nicht in die Auswertung.</p>
      ) : (
        <p className="mt-3 flex items-center gap-3 text-lg font-semibold">
          <span
            aria-hidden="true"
            className="inline-block h-4 w-4 shrink-0 rounded-full"
            style={{ background: ANSWER_COLOR[value] }}
          />
          {opt?.label ?? String(value)}
        </p>
      )}
    </div>
  );
}
