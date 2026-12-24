import { useId } from 'react';
import { motion } from 'motion/react';
import type { Scene } from '@wk/content-schema';

type ChartScene = Extract<Scene, { type: 'chart' }>;

const W = 640;
const H = 300;
const PAD_L = 46;
const PAD_R = 18;
const PAD_T = 26;
const PAD_B = 58;
const PLOT_W = W - PAD_L - PAD_R;
const PLOT_H = H - PAD_T - PAD_B;

const fmt = (v: number) =>
  v.toLocaleString('de-DE', { maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 });

function splitLabel(label: string, maxChars = 12): string[] {
  const words = label.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w.length > maxChars ? `${w.slice(0, maxChars - 1)}…` : w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}

function XLabel({ x, label }: { x: number; label: string }) {
  const lines = splitLabel(label);
  return (
    <>
      <title>{label}</title>
      {lines.map((line, i) => (
        <text
          key={i}
          x={x}
          y={H - 34 + i * 14}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="#1a140e"
        >
          {line}
        </text>
      ))}
    </>
  );
}

function BarChart({ scene, reduced, uid }: { scene: ChartScene; reduced: boolean; uid: string }) {
  const values = scene.data.map((d) => d.value);
  const maxV = Math.max(0, ...values);
  const minV = Math.min(0, ...values);
  const span = maxV - minV || 1;
  const yOf = (v: number) => PAD_T + ((maxV - v) / span) * PLOT_H;
  const baseline = yOf(0);
  const slot = PLOT_W / scene.data.length;
  const barW = Math.max(8, Math.min(62, slot * 0.58));

  const ticks = Array.from(new Set([maxV, (maxV + minV) / 2, minV]));

  return (
    <g>
      <defs>
        <pattern
          id={`bar-${uid}`}
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="9" height="9" fill="var(--topic)" />
          <line x1="0" y1="0" x2="0" y2="9" stroke="#1a140e" strokeOpacity="0.22" strokeWidth="3" />
        </pattern>
      </defs>

      {ticks.map((tick, i) => (
        <g key={i}>
          <line
            x1={PAD_L}
            x2={W - PAD_R}
            y1={yOf(tick)}
            y2={yOf(tick)}
            stroke="#1a140e"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            strokeDasharray={tick === 0 ? undefined : '2 6'}
          />
          <text
            x={PAD_L - 8}
            y={yOf(tick) + 4}
            textAnchor="end"
            fontSize="11.5"
            fontWeight="700"
            fill="#5a4e3e"
          >
            {fmt(tick)}
          </text>
        </g>
      ))}
      <line
        x1={PAD_L}
        x2={W - PAD_R}
        y1={baseline}
        y2={baseline}
        stroke="#1a140e"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {scene.data.map((d, i) => {
        const cx = PAD_L + slot * (i + 0.5);
        const yTop = yOf(d.value);
        const height = Math.max(2, Math.abs(yTop - baseline));
        const y = d.value >= 0 ? yTop : baseline;
        return (
          <g key={`${d.label}-${i}`}>
            <motion.rect
              x={cx - barW / 2}
              width={barW}
              rx={4}
              fill={`url(#bar-${uid})`}
              stroke="#1a140e"
              strokeWidth="3"
              strokeLinejoin="round"
              initial={reduced ? false : { y: baseline, height: 0 }}
              animate={{ y, height }}
              transition={
                reduced ? { duration: 0 } : { duration: 0.85, delay: 0.08 + i * 0.07, ease: [0.22, 1, 0.36, 1] }
              }
            />
            <motion.text
              x={cx}
              textAnchor="middle"
              fontSize="13"
              fontWeight="700"
              fill="#1a140e"
              initial={reduced ? false : { opacity: 0, y: d.value >= 0 ? yTop - 2 : y - 2 }}
              animate={{ opacity: 1, y: d.value >= 0 ? yTop - 9 : y + height + 17 }}
              transition={reduced ? { duration: 0 } : { duration: 0.4, delay: 0.45 + i * 0.07 }}
            >
              {fmt(d.value)}
            </motion.text>
            <XLabel x={cx} label={d.label} />
          </g>
        );
      })}
    </g>
  );
}

function LineChart({ scene, reduced }: { scene: ChartScene; reduced: boolean }) {
  const values = scene.data.map((d) => d.value);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const rawSpan = maxV - minV;
  const padSpan = rawSpan > 0 ? rawSpan * 0.14 : Math.max(Math.abs(maxV) * 0.1, 1);
  const yMin = minV - padSpan;
  const yMax = maxV + padSpan;
  const span = yMax - yMin || 1;

  const xOf = (i: number) =>
    PAD_L + (scene.data.length <= 1 ? PLOT_W / 2 : (i / (scene.data.length - 1)) * PLOT_W);
  const yOf = (v: number) => PAD_T + ((yMax - v) / span) * PLOT_H;

  const points = scene.data.map((d, i) => ({ x: xOf(i), y: yOf(d.value), d }));
  const first = points[0];
  const last = points[points.length - 1];
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaD =
    first && last
      ? `${pathD} L ${last.x.toFixed(1)} ${PAD_T + PLOT_H} L ${first.x.toFixed(1)} ${PAD_T + PLOT_H} Z`
      : '';

  const ticks = [yMax, (yMax + yMin) / 2, yMin];
  const showValueLabels = scene.data.length <= 8;

  return (
    <g>
      {ticks.map((tick, i) => (
        <g key={i}>
          <line
            x1={PAD_L}
            x2={W - PAD_R}
            y1={yOf(tick)}
            y2={yOf(tick)}
            stroke="#1a140e"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            strokeDasharray="2 6"
          />
          <text
            x={PAD_L - 8}
            y={yOf(tick) + 4}
            textAnchor="end"
            fontSize="11.5"
            fontWeight="700"
            fill="#5a4e3e"
          >
            {fmt(tick)}
          </text>
        </g>
      ))}
      <line
        x1={PAD_L}
        x2={W - PAD_R}
        y1={PAD_T + PLOT_H}
        y2={PAD_T + PLOT_H}
        stroke="#1a140e"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {areaD && (
        <motion.path
          d={areaD}
          fill="var(--topic)"
          fillOpacity={0.18}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.9, delay: 0.35 }}
        />
      )}

      <motion.path
        d={pathD}
        fill="none"
        stroke="#1a140e"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduced ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={reduced ? { duration: 0 } : { duration: 1.1, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.path
        d={pathD}
        fill="none"
        stroke="var(--topic)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduced ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={reduced ? { duration: 0 } : { duration: 1.1, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
      />

      {points.map((p, i) => (
        <g key={`${p.d.label}-${i}`}>
          <motion.circle
            cx={p.x}
            cy={p.y}
            fill="#ffd43b"
            stroke="#1a140e"
            strokeWidth="3"
            initial={reduced ? false : { r: 0, opacity: 0 }}
            animate={{ r: 5.5, opacity: 1 }}
            transition={reduced ? { duration: 0 } : { duration: 0.3, delay: 0.45 + i * 0.06 }}
          >
            <title>
              {p.d.label}: {fmt(p.d.value)}
              {scene.unit ? ` ${scene.unit}` : ''}
            </title>
          </motion.circle>
          {showValueLabels && (
            <motion.text
              x={p.x}
              y={p.y - 14}
              textAnchor="middle"
              fontSize="12.5"
              fontWeight="700"
              fill="#1a140e"
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={reduced ? { duration: 0 } : { duration: 0.3, delay: 0.55 + i * 0.06 }}
            >
              {fmt(p.d.value)}
            </motion.text>
          )}
          <XLabel x={p.x} label={p.d.label} />
        </g>
      ))}
    </g>
  );
}

export function ChartView({ scene, reduced }: { scene: ChartScene; reduced: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ariaLabel = `${scene.title}: ${scene.data
    .map((d) => `${d.label} ${fmt(d.value)}${scene.unit ? ` ${scene.unit}` : ''}`)
    .join(', ')}`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={ariaLabel}
      className="wk-chart h-auto w-full overflow-visible"
    >
      <title>{scene.title}</title>
      {scene.chart === 'bar' ? (
        <BarChart scene={scene} reduced={reduced} uid={uid} />
      ) : (
        <LineChart scene={scene} reduced={reduced} />
      )}
    </svg>
  );
}
