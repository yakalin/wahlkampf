import { motion, useReducedMotion } from 'motion/react';
import { useContent } from '../../lib/content';
import { cx } from '../../ui';
import { formatPercent } from './format';

export interface PartyMatchBarItem {
  partyId: string;
  /** 0–100 oder null, wenn keine vergleichbare These vorliegt */
  percent: number | null;
  /** Anzahl in den Vergleich eingeflossener Thesen */
  counted?: number;
  /** Anzahl maximal vergleichbarer Thesen */
  total?: number;
}

export interface PartyMatchBarsProps {
  items: PartyMatchBarItem[];
  ariaLabel?: string;
  /** Zusätzliche CSS-Klassen für die Liste */
  className?: string;
}

/**
 * Animierte Übereinstimmungsbalken je Partei. Wiederverwendbar für Solo- und
 * Gruppenergebnisse (z. B. GroupPartyMatch: { partyId, percent }).
 *
 * Alle Balken sind identisch gestaltet; die Parteifarbe erscheint nur als schmaler
 * Akzent neben dem Namen – nie als großflächige Wertung.
 */
export function PartyMatchBars({ items, ariaLabel = 'Übereinstimmung je Partei', className }: PartyMatchBarsProps) {
  const { party } = useContent();
  const reduceMotion = useReducedMotion() === true;

  if (items.length === 0) {
    return <p className="text-sm text-muted">Noch keine Vergleichsdaten vorhanden.</p>;
  }

  return (
    <ul aria-label={ariaLabel} className={cx('space-y-4', className)}>
      {items.map((item, index) => {
        const p = party(item.partyId);
        const name = p?.name ?? item.partyId;
        const pct = item.percent;
        const width = pct === null ? 0 : Math.max(0, Math.min(100, pct));
        const percentText = pct === null ? 'nicht vergleichbar' : formatPercent(pct);
        const countText =
          item.counted !== undefined && item.total !== undefined
            ? `${item.counted} von ${item.total} Thesen verglichen`
            : null;

        return (
          <li key={item.partyId}>
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="flex items-center gap-2 font-semibold">
                <span
                  aria-hidden="true"
                  className="inline-block h-4 w-1.5 shrink-0 rounded-full"
                  style={{ background: p?.color ?? 'var(--color-muted)' }}
                />
                <span>{name}</span>
              </span>
              <span className="tabular-nums text-sm font-semibold" style={pct === null ? { color: 'var(--color-muted)' } : undefined}>
                {percentText}
              </span>
            </div>
            <div
              {...(pct === null
                ? { role: 'img', 'aria-label': `${name}: nicht vergleichbar` }
                : {
                    role: 'progressbar',
                    'aria-label': `${name}: Übereinstimmung`,
                    'aria-valuemin': 0,
                    'aria-valuemax': 100,
                    'aria-valuenow': Math.round(pct),
                    'aria-valuetext': percentText,
                  })}
              className="print-bar-track h-3.5 overflow-hidden rounded-full bg-surface-2 ring-1 ring-line"
            >
              {pct !== null && (
                <motion.div
                  className="print-bar-fill h-full rounded-full bg-ink/80"
                  initial={reduceMotion ? false : { width: 0 }}
                  animate={{ width: `${width}%` }}
                  transition={{ duration: reduceMotion ? 0 : 0.7, delay: reduceMotion ? 0 : index * 0.06, ease: 'easeOut' }}
                />
              )}
            </div>
            {countText && <p className="mt-1 text-xs text-muted">{countText}</p>}
          </li>
        );
      })}
    </ul>
  );
}
