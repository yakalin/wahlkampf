import { useId } from 'react';

/** Kreisförmiger Fortschrittsring, z. B. „x/n geantwortet“. */
export function ProgressRing({
  value,
  max,
  label,
  size = 160,
  className,
}: {
  value: number;
  max: number;
  label: string;
  size?: number;
  className?: string;
}) {
  const gradId = useId();
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const stroke = Math.max(8, Math.round(size * 0.08));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className={className}
      role="img"
      aria-label={`${label}: ${value} von ${max}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" />
            <stop offset="100%" stopColor="var(--color-sky)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 600ms ease' }}
        />
      </svg>
      <div
        className="pointer-events-none flex flex-col items-center justify-center"
        style={{ width: size, height: size, marginTop: -size }}
      >
        <span className="font-display font-semibold leading-none" style={{ fontSize: size * 0.28 }}>
          {value}
          <span className="text-muted" style={{ fontSize: size * 0.18 }}>
            /{max}
          </span>
        </span>
      </div>
    </div>
  );
}
