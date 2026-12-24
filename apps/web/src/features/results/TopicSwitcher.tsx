import { cx } from '../../ui';
import type { ScopeOption } from './scopes';

export interface TopicSwitcherProps {
  options: ScopeOption[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Barrierearme Umschaltleiste „Gesamt | Raum 1 | Raum 2 …“ für die Auswertung.
 * Native Buttons mit `aria-pressed`; deaktivierte Räume ohne beantwortete Thesen
 * sind nicht fokussierbar und nennen den Grund im Titel/screen reader-Text.
 */
export function TopicSwitcher({
  options,
  value,
  onChange,
  ariaLabel = 'Übereinstimmung gesamt oder je Themenraum anzeigen',
  className,
}: TopicSwitcherProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cx('flex flex-wrap items-center gap-1.5', className)}
    >
      {options.map((option) => {
        const active = option.id === value && !option.disabled;
        const reason = option.disabledReason;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            disabled={option.disabled}
            title={option.disabled ? reason : undefined}
            aria-label={option.disabled && reason ? `${option.label} – ${reason}` : undefined}
            onClick={() => onChange(option.id)}
            className={cx(
              'rounded-full px-3.5 py-1.5 text-sm font-semibold transition',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              active
                ? 'bg-accent text-accent-ink shadow-[0_0_22px_-8px] shadow-accent/70'
                : 'bg-surface-2 text-muted ring-1 ring-line hover:text-ink',
              option.disabled && 'cursor-not-allowed opacity-40 hover:text-muted',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default TopicSwitcher;
