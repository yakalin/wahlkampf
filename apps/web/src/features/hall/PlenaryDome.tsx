import { useId } from 'react';
import { cx } from '../../ui';

/**
 * Abstrakte Glas-Kuppel / Plenarsaal-Illustration als SVG.
 * Bewusst rein geometrisch (keine Wappen, keine Adler, keine realen Personen).
 */
export function PlenaryDome({
  className,
  accent = 'var(--color-accent)',
}: {
  className?: string;
  accent?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const glowId = `dome-glow-${uid}`;
  const glassId = `dome-glass-${uid}`;
  const beamId = `dome-beam-${uid}`;
  const clipId = `dome-clip-${uid}`;

  const seatRows = [
    { baseY: 448, depth: 26, rx: 220, n: 15 },
    { baseY: 481, depth: 30, rx: 260, n: 18 },
    { baseY: 515, depth: 32, rx: 300, n: 21 },
  ];

  const seats: Array<{ x: number; y: number; lit: boolean; row: number; idx: number }> = [];
  seatRows.forEach((row, r) => {
    for (let i = 0; i < row.n; i++) {
      const t = -1 + (2 * i) / (row.n - 1);
      const x = 400 + t * row.rx;
      const y = row.baseY + row.depth * Math.sqrt(Math.max(0, 1 - t * t));
      seats.push({ x, y, lit: (i + r) % 5 === 0, row: r, idx: i });
    }
  });

  return (
    <svg
      viewBox="0 0 800 600"
      role="presentation"
      aria-hidden="true"
      className={cx('h-auto w-full select-none', className)}
      style={{ color: accent }}
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="42%" r="58%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
          <stop offset="55%" stopColor={accent} stopOpacity="0.1" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={glassId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
          <stop offset="45%" stopColor="#5cc8ff" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#f3f5fa" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id={beamId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.32" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
        <clipPath id={clipId}>
          <path d="M 130 430 A 270 300 0 0 1 670 430 Z" />
        </clipPath>
      </defs>

      {/* Lichtschein */}
      <ellipse cx="400" cy="300" rx="330" ry="300" fill={`url(#${glowId})`} />

      {/* Lichtstrahlen aus der Kuppelöffnung */}
      <g opacity="0.55">
        <path d="M 400 100 L 140 432 L 230 432 Z" fill={`url(#${beamId})`} />
        <path d="M 400 100 L 570 432 L 660 432 Z" fill={`url(#${beamId})`} />
        <path d="M 400 100 L 320 432 L 480 432 Z" fill={`url(#${beamId})`} opacity="0.5" />
      </g>

      {/* Kuppelschale */}
      <path
        d="M 130 430 A 270 300 0 0 1 670 430 Z"
        fill={`url(#${glassId})`}
        stroke={accent}
        strokeOpacity="0.62"
        strokeWidth="2.5"
      />

      <g clipPath={`url(#${clipId})`} fill="none" stroke={accent}>
        {/* Längsrippen */}
        <path d="M 400 128 L 400 430" strokeOpacity="0.34" strokeWidth="1.6" />
        <path d="M 400 128 Q 330 240 300 430" strokeOpacity="0.28" strokeWidth="1.4" />
        <path d="M 400 128 Q 470 240 500 430" strokeOpacity="0.28" strokeWidth="1.4" />
        <path d="M 400 128 Q 250 225 195 430" strokeOpacity="0.34" strokeWidth="1.6" />
        <path d="M 400 128 Q 550 225 605 430" strokeOpacity="0.34" strokeWidth="1.6" />
        <path d="M 400 128 Q 175 260 148 430" strokeOpacity="0.22" strokeWidth="1.3" />
        <path d="M 400 128 Q 625 260 652 430" strokeOpacity="0.22" strokeWidth="1.3" />

        {/* Breitengrade */}
        <path d="M 178 250 Q 400 214 622 250" strokeOpacity="0.22" strokeWidth="1.3" />
        <path d="M 150 330 Q 400 290 650 330" strokeOpacity="0.22" strokeWidth="1.3" />
        <path d="M 136 390 Q 400 350 664 390" strokeOpacity="0.24" strokeWidth="1.3" />
      </g>

      {/* Lichtreflex auf dem Glas */}
      <ellipse cx="335" cy="205" rx="105" ry="78" fill="#ffffff" opacity="0.045" clipPath={`url(#${clipId})`} />

      {/* Krone / Laterne */}
      <circle cx="400" cy="128" r="13" fill="none" stroke={accent} strokeOpacity="0.55" strokeWidth="2" />
      <circle cx="400" cy="128" r="4" fill={accent} fillOpacity="0.8" />

      {/* Sockel / Bodenlinie */}
      <path d="M 78 431 H 722" stroke={accent} strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
      <path d="M 110 440 H 690" stroke={accent} strokeOpacity="0.12" strokeWidth="1.5" strokeLinecap="round" />

      {/* Rednerpult (abstrakt) */}
      <path d="M 388 430 L 412 430 L 407 407 L 393 407 Z" fill={accent} fillOpacity="0.55" />
      <circle cx="400" cy="402" r="4.5" fill={accent} fillOpacity="0.85" />

      {/* Sitzreihen im Halbrund */}
      <g>
        {seats.map((s) => (
          <g key={`${s.row}-${s.idx}`}>
            <rect
              x={s.x - 7}
              y={s.y}
              width="14"
              height="8"
              rx="3"
              fill={s.lit ? accent : '#f3f5fa'}
              fillOpacity={s.lit ? 0.55 : 0.15 - s.row * 0.025}
            />
            <rect
              x={s.x - 5}
              y={s.y - 4.5}
              width="10"
              height="3"
              rx="1.5"
              fill={s.lit ? accent : '#f3f5fa'}
              fillOpacity={s.lit ? 0.36 : 0.09 - s.row * 0.015}
            />
          </g>
        ))}
      </g>
    </svg>
  );
}
