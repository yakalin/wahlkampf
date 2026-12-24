import { cx } from '../../ui';
import { formatPercent } from './format';

export interface SeatLegendItem {
  partyId: string;
  /** kurzer Anzeigename (z. B. „CDU/CSU“) */
  short: string;
  /** vollständiger Parteiname (screen reader / Titel) */
  name: string;
  color: string;
  /** Übereinstimmung im gewählten Bereich (0–100) oder null */
  percent: number | null;
}

export interface SeatLegendProps {
  items: SeatLegendItem[];
  scopeLabel?: string;
  ariaLabel?: string;
  className?: string;
  /** kompakte Darstellung (z. B. in der „Saal ansehen“-Ansicht) */
  compact?: boolean;
}

/**
 * Legende der Sitzverteilung im Plenarsaal: Parteifarbe, Kurzname, Prozent und ein
 * neutraler Balken. So ist die Einfärbung nicht allein über Farbe lesbar.
 */
export function SeatLegend({
  items,
  scopeLabel,
  ariaLabel = 'Legende der Sitzverteilung: Parteifarbe, Kurzname und Übereinstimmung',
  className,
  compact = false,
}: SeatLegendProps) {
  if (items.length === 0) {
    return <p className="text-sm text-muted">Noch keine vergleichbaren Werte vorhanden.</p>;
  }
  return (
    <ul
      aria-label={ariaLabel}
      className={cx(
        'grid gap-x-5 gap-y-2',
        compact ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5' : 'sm:grid-cols-2 xl:grid-cols-3',
        className,
      )}
    >
      {items.map((item) => {
        const pct = item.percent;
        const width = pct === null ? 0 : Math.max(0, Math.min(100, pct));
        return (
          <li key={item.partyId} className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 shrink-0 rounded-[4px] ring-1 ring-white/25"
                style={{ background: item.color }}
              />
              <span className={cx('truncate font-semibold', compact ? 'text-sm' : 'text-sm')} title={item.name}>
                <span aria-hidden="true">{item.short}</span>
                <span className="sr-only">{item.name}</span>
              </span>
              <span className="ml-auto shrink-0 tabular-nums text-sm font-semibold">
                {pct === null ? <span className="text-xs font-normal text-muted">nicht vergleichbar</span> : formatPercent(pct)}
              </span>
            </div>
            <div
              aria-hidden="true"
              className={cx(
                'mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2 ring-1 ring-line',
                pct === null && 'opacity-40',
              )}
            >
              {pct !== null && (
                <div
                  className="h-full rounded-full bg-ink/75"
                  style={{ width: `${width}%`, transition: 'width 500ms ease-out' }}
                />
              )}
            </div>
          </li>
        );
      })}
      {scopeLabel && (
        <li className={cx('col-span-full text-xs text-muted', compact && 'mt-0.5')}>
          {scopeLabel}
        </li>
      )}
    </ul>
  );
}

export default SeatLegend;
