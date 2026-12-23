import { useContent } from '../../lib/content';
import { formatPercent, formatNumber } from './format';

export interface HeatmapTopic {
  id: string;
  title: string;
  color?: string;
}

export interface HeatmapPartySeries {
  partyId: string;
  /** Optionaler Anzeigename, falls keine Partei im Content-Pack gefunden wird */
  label?: string;
  /** Übereinstimmung je Thema (0–100 oder null) */
  byTopic: Record<string, number | null>;
}

export interface TopicHeatmapProps {
  topics: HeatmapTopic[];
  series: HeatmapPartySeries[];
  ariaLabel?: string;
  showInsights?: boolean;
}

const clampPercent = (value: number): number => Math.max(0, Math.min(100, value));

function cellBackground(percent: number | null): string | undefined {
  if (percent === null) return undefined;
  const alpha = 0.05 + (clampPercent(percent) / 100) * 0.45;
  return `rgba(92, 200, 255, ${alpha.toFixed(3)})`;
}

/**
 * Themen × Parteien als barrierefreie Tabelle mit neutraler Farbskala.
 * Akzeptiert `byTopic` sowohl als Zahlen (GroupPartyMatch) als auch vorbereitet
 * als `Record<string, number | null>`.
 */
export function TopicHeatmap({ topics, series, ariaLabel = 'Übereinstimmung je Thema und Partei', showInsights = true }: TopicHeatmapProps) {
  const { party } = useContent();

  const partyLabel = (s: HeatmapPartySeries): string => {
    const p = party(s.partyId);
    return p?.name ?? s.label ?? s.partyId;
  };

  // Kennzahlen je Thema für die Hinweise „besonders gut“ / „größere Unterschiede“.
  const topicStats = topics
    .map((topic) => {
      const values = series
        .map((s) => s.byTopic[topic.id] ?? null)
        .filter((v): v is number => v !== null);
      if (values.length === 0) return null;
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const range = Math.max(...values) - Math.min(...values);
      return { topic, mean, range, count: values.length };
    })
    .filter((x): x is { topic: HeatmapTopic; mean: number; range: number; count: number } => x !== null);

  const best = topicStats.length
    ? topicStats.reduce((a, b) => (b.mean > a.mean ? b : a))
    : null;
  const comparable = topicStats.filter((stat) => stat.count > 1);
  const widest = comparable.length
    ? comparable.reduce((a, b) => (b.range > a.range ? b : a))
    : null;

  return (
    <div>
      <div className="overflow-x-auto rounded-xl ring-1 ring-line">
        <table className="w-full min-w-[560px] border-collapse text-left text-sm">
          <caption className="sr-only">{ariaLabel}</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="sticky left-0 z-10 bg-bg px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted">
                Thema
              </th>
              {series.map((s) => (
                <th key={s.partyId} scope="col" className="px-3 py-2.5 text-center align-bottom text-xs font-semibold">
                  <span className="inline-flex flex-col items-center gap-1">
                    <span
                      aria-hidden="true"
                      className="inline-block h-3 w-1.5 rounded-full"
                      style={{ background: party(s.partyId)?.color ?? 'var(--color-muted)' }}
                    />
                    <span>{partyLabel(s)}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {topics.map((topic) => (
              <tr key={topic.id} className="border-b border-line/60 last:border-b-0">
                <th scope="row" className="sticky left-0 z-10 bg-bg px-3 py-2.5 font-medium">
                  <span className="flex items-center gap-2">
                    {topic.color && (
                      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: topic.color }} />
                    )}
                    <span>{topic.title}</span>
                  </span>
                </th>
                {series.map((s) => {
                  const value = s.byTopic[topic.id] ?? null;
                  return (
                    <td
                      key={s.partyId}
                      className="px-3 py-2.5 text-center tabular-nums"
                      style={{ backgroundColor: cellBackground(value) }}
                    >
                      {value === null ? (
                        <span className="text-muted" aria-label="keine vergleichbaren Daten">–</span>
                      ) : (
                        <span className="font-semibold">{formatPercent(value)}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="flex items-center gap-2">
          <span>0 %</span>
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-24 rounded-full ring-1 ring-line"
            style={{ background: 'linear-gradient(to right, rgba(92,200,255,0.05), rgba(92,200,255,0.5))' }}
          />
          <span>100 %</span>
        </span>
        <span>Farbskala nur nach Übereinstimmung – keine Parteifarben.</span>
      </div>

      {showInsights && topicStats.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {best && (
            <div className="rounded-xl bg-surface-2 px-4 py-3 text-sm ring-1 ring-line">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Besonders gut</p>
              <p className="mt-0.5">
                <strong>{best.topic.title}</strong> · Ø {formatPercent(best.mean)}
              </p>
            </div>
          )}
          {widest && (
            <div className="rounded-xl bg-surface-2 px-4 py-3 text-sm ring-1 ring-line">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Größere Unterschiede</p>
              {widest.range > 0.05 ? (
                <p className="mt-0.5">
                  <strong>{widest.topic.title}</strong> · Spanne {formatNumber(widest.range)} Prozentpunkte zwischen den Parteien
                </p>
              ) : (
                <p className="mt-0.5">In allen Themen liegen die Parteien nah beieinander.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
