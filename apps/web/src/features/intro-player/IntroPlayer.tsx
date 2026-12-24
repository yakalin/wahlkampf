import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion } from 'motion/react';
import type { Scene } from '@wk/content-schema';
import { KindBadge, SourceRef, cx } from '../../ui';
import { ChartView } from './charts';

export interface IntroPlayerProps {
  scenes: Scene[];
  /** Themenfarbe als CSS-Farbe (z. B. #2f8f6b) */
  color: string;
  /** Automatisches Weiterschalten (wird bei prefers-reduced-motion deaktiviert) */
  autoplay?: boolean;
  /** Kompakte Darstellung für die Seitenspalte im 3D-Themenraum */
  compact?: boolean;
  onDone: () => void;
}

/* ------------------------------------------------------------------ */
/* Zahlen-Animation für Stat-Szenen                                    */
/* ------------------------------------------------------------------ */

interface ParsedNumber {
  prefix: string;
  suffix: string;
  target: number;
  decimals: number;
  /** Zahl hatte Tausenderpunkte (z. B. 236.000) → mit Tausendertrennzeichen formatieren */
  grouped: boolean;
}

function parseFirstNumber(value: string): ParsedNumber | null {
  const match = /-?\d+(?:[.,]\d+)*/.exec(value);
  if (!match || match.index === undefined) return null;
  const raw = match[0];
  let normalized = raw;
  let decimals = 0;
  let grouped = false;

  if (raw.includes(',')) {
    const [intPart = '', fracPart = ''] = raw.split(',');
    normalized = `${intPart.replace(/\./g, '')}.${fracPart}`;
    decimals = fracPart.length;
    grouped = intPart.includes('.');
  } else if (/\.\d{3}(?:\.\d{3})*$/.test(raw)) {
    normalized = raw.replace(/\./g, '');
    grouped = true;
  } else if (raw.includes('.')) {
    decimals = raw.split('.')[1]?.length ?? 0;
  }

  const target = Number(normalized.replace('−', '-'));
  if (!Number.isFinite(target)) return null;
  return {
    prefix: value.slice(0, match.index),
    suffix: value.slice(match.index + raw.length),
    target,
    decimals,
    grouped,
  };
}

function formatNumber(v: number, decimals: number, grouped: boolean): string {
  if (grouped) {
    return v.toLocaleString('de-DE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  return v.toFixed(decimals).replace('.', ',');
}

function useCountUp(parsed: ParsedNumber | null, reduced: boolean): string | null {
  const target = parsed?.target ?? 0;
  const decimals = parsed?.decimals ?? 0;
  const grouped = parsed?.grouped ?? false;
  const [display, setDisplay] = useState(() => (reduced ? target : 0));

  useEffect(() => {
    if (!parsed) return;
    if (reduced) {
      setDisplay(parsed.target);
      return;
    }
    let raf = 0;
    let start: number | null = null;
    const duration = 1300;
    const tick = (ts: number) => {
      if (start === null) start = ts;
      const t = Math.min(1, (ts - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(parsed.target * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setDisplay(parsed.target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, decimals, reduced]);

  if (!parsed) return null;
  return formatNumber(display, decimals, grouped);
}

const POSITION_MARKERS = [
  'var(--color-pop-yellow)',
  'var(--color-pop-cyan)',
  'var(--color-pop-magenta)',
];

function StatSceneView({
  scene,
  reduced,
  compact,
}: {
  scene: Extract<Scene, { type: 'stat' }>;
  reduced: boolean;
  compact: boolean;
}) {
  const parsed = useMemo(() => parseFirstNumber(scene.value), [scene.value]);
  const count = useCountUp(parsed, reduced);
  const shown = parsed && count !== null ? `${parsed.prefix}${count}${parsed.suffix}` : scene.value;
  return (
    <div className="text-center">
      <KindBadge kind={scene.kind} />
      <div className="wk-starburst mx-auto mt-4 -rotate-1">
        <p
          className={cx(
            'font-display leading-none tracking-wide tabular-nums text-[#1a140e]',
            compact ? 'text-3xl' : 'text-4xl sm:text-6xl lg:text-7xl',
          )}
        >
          {shown}
        </p>
      </div>
      <p
        className={cx(
          'mx-auto mt-4 max-w-xl font-bold leading-snug text-ink',
          compact ? 'text-sm' : 'text-base sm:text-lg',
        )}
      >
        {scene.label}
      </p>
      <SourceRef id={scene.source} className={compact ? 'mt-2.5' : 'mt-3'} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Szenen-Darstellung                                                   */
/* ------------------------------------------------------------------ */

function SceneBody({
  scene,
  reduced,
  compact,
}: {
  scene: Scene;
  reduced: boolean;
  compact: boolean;
}) {
  switch (scene.type) {
    case 'title':
      return (
        <div className="text-center">
          <p className="wk-sticker inline-flex items-center gap-2 rounded-md px-3 py-1 text-[0.68rem] font-bold uppercase tracking-[0.2em]">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rotate-45 rounded-[2px] border border-ink"
              style={{ background: 'var(--topic)' }}
            />
            Themenraum
          </p>
          <h2
            className={cx(
              'font-display leading-[1.02] text-ink',
              compact ? 'mt-3 text-2xl' : 'mt-4 text-4xl sm:text-5xl lg:text-6xl',
            )}
          >
            {scene.title}
          </h2>
          {scene.subtitle && (
            <p
              className={cx(
                'mx-auto max-w-xl font-bold text-muted',
                compact ? 'mt-2 text-sm' : 'mt-3 text-lg sm:text-xl',
              )}
            >
              {scene.subtitle}
            </p>
          )}
        </div>
      );

    case 'text':
      return (
        <div>
          <KindBadge kind={scene.kind} />
          <div className={compact ? 'mt-2 space-y-1.5' : 'mt-3 space-y-2.5'}>
            {scene.heading && (
              <h2
                className={cx(
                  'font-display leading-tight text-ink',
                  compact ? 'text-xl' : 'text-2xl sm:text-3xl',
                )}
              >
                {scene.heading}
              </h2>
            )}
            <p
              className={cx(
                'font-medium leading-relaxed text-ink',
                compact ? 'text-sm' : 'text-base sm:text-lg',
              )}
            >
              {scene.text}
            </p>
          </div>
          {scene.source && <SourceRef id={scene.source} className={compact ? 'mt-2.5' : 'mt-4'} />}
        </div>
      );

    case 'stat':
      return <StatSceneView scene={scene} reduced={reduced} compact={compact} />;

    case 'chart':
      return (
        <div>
          <h2
            className={cx(
              'font-display leading-tight text-ink',
              compact ? 'text-xl' : 'text-2xl sm:text-3xl',
            )}
          >
            {scene.title}
          </h2>
          {scene.unit && (
            <p className="mt-1 inline-block rounded-md border-2 border-ink/40 bg-surface px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-[0.12em] text-muted">
              {scene.unit}
            </p>
          )}
          <div
            className={cx(
              'mt-3 rounded-xl border-[2.5px] border-ink bg-[#fff7e0] shadow-[3px_3px_0_0_#1a140e]',
              compact ? 'p-2.5' : 'p-3 sm:p-4',
            )}
          >
            <ChartView scene={scene} reduced={reduced} />
          </div>
          <SourceRef id={scene.source} className={compact ? 'mt-2.5' : 'mt-3'} />
        </div>
      );

    case 'positions': {
      const cols = compact ? 'grid-cols-1 gap-2' : scene.items.length >= 3 ? 'sm:grid-cols-3 gap-3' : 'sm:grid-cols-2 gap-3';
      return (
        <div>
          <h2
            className={cx(
              'font-display leading-tight text-ink',
              compact ? 'text-xl' : 'text-2xl sm:text-3xl',
            )}
          >
            {scene.heading}
          </h2>
          <ul className={cx('grid', compact ? 'mt-3' : 'mt-4', cols)}>
            {scene.items.map((item, i) => (
              <li key={`${item.label}-${i}`} className={cx('wk-bubble flex h-full flex-col', compact ? 'p-3' : 'p-4')}>
                <p
                  className={cx(
                    'flex items-center gap-2 font-display leading-tight text-ink',
                    compact ? 'text-base' : 'text-xl',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-3.5 w-3.5 shrink-0 rotate-6 rounded-[3px] border-2 border-ink"
                    style={{ background: POSITION_MARKERS[i % POSITION_MARKERS.length] }}
                  />
                  {item.label}
                </p>
                <p
                  className={cx(
                    'mt-1.5 font-medium leading-snug text-ink/90',
                    compact ? 'text-xs' : 'text-sm sm:text-base',
                  )}
                >
                  {item.text}
                </p>
              </li>
            ))}
          </ul>
        </div>
      );
    }
  }
}

/* ------------------------------------------------------------------ */
/* Transkript                                                           */
/* ------------------------------------------------------------------ */

function sceneLabel(scene: Scene): string {
  switch (scene.type) {
    case 'title':
      return scene.title;
    case 'text':
      return scene.heading ?? scene.text;
    case 'stat':
      return `${scene.value} – ${scene.label}`;
    case 'chart':
      return scene.title;
    case 'positions':
      return scene.heading;
  }
}

function transcriptText(scene: Scene): string {
  switch (scene.type) {
    case 'title':
      return scene.subtitle ? `${scene.title} – ${scene.subtitle}` : scene.title;
    case 'text':
      return scene.heading ? `${scene.heading}: ${scene.text}` : scene.text;
    case 'stat':
      return `${scene.value} – ${scene.label}`;
    case 'chart':
      return `${scene.title}: ${scene.data
        .map((d) => {
          const val = d.value.toLocaleString('de-DE', { maximumFractionDigits: 2 });
          return `${d.label} ${val}${scene.unit ? ` ${scene.unit}` : ''}`;
        })
        .join(', ')}`;
    case 'positions':
      return `${scene.heading}: ${scene.items.map((i) => `${i.label} – ${i.text}`).join(' ')}`;
  }
}

/* ------------------------------------------------------------------ */
/* Intro-Player                                                         */
/* ------------------------------------------------------------------ */

export function IntroPlayer({
  scenes,
  color,
  autoplay = true,
  compact = false,
  onDone,
}: IntroPlayerProps) {
  const reduced = useReducedMotion() ?? false;
  const count = scenes.length;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => Boolean(autoplay) && !reduced);

  // Falls prefers-reduced-motion erst nach dem ersten Render erkannt wird: Autoplay stoppen.
  useEffect(() => {
    if (reduced) setPlaying(false);
  }, [reduced]);

  const progressMv = useMotionValue(0);
  const progressRef = useRef(0);
  const lastTsRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const onDoneRef = useRef(onDone);
  const prevScenesRef = useRef(scenes);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  // Wiederverwendung mit neuen Szenen (z. B. Host-Bildschirm): von vorn beginnen.
  useEffect(() => {
    if (prevScenesRef.current === scenes) return;
    prevScenesRef.current = scenes;
    finishedRef.current = false;
    setIndex(0);
    progressRef.current = 0;
    progressMv.set(0);
    setPlaying(Boolean(autoplay) && !reduced);
  }, [scenes, autoplay, reduced, progressMv]);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onDoneRef.current();
  }, []);

  // Leere Szenenliste: sofort weiter.
  useEffect(() => {
    if (count === 0) finish();
  }, [count, finish]);

  // Bei Szenenwechsel Fortschritt zurücksetzen.
  useEffect(() => {
    progressRef.current = 0;
    progressMv.set(0);
    lastTsRef.current = null;
  }, [index, progressMv]);

  // Autoplay-Schleife: läuft nur, wenn playing && !reduced.
  useEffect(() => {
    if (!playing || reduced || count === 0) return;
    const scene = scenes[index];
    if (!scene) return;
    const durationMs = Math.max(200, scene.duration * 1000);
    let raf = 0;

    const tick = (ts: number) => {
      const last = lastTsRef.current;
      lastTsRef.current = ts;
      if (last !== null) {
        const dt = Math.min(250, Math.max(0, ts - last));
        progressRef.current = Math.min(1, progressRef.current + dt / durationMs);
        progressMv.set(progressRef.current);
      }
      if (progressRef.current >= 1) {
        if (index < count - 1) {
          setIndex((i) => Math.min(i + 1, count - 1));
        } else {
          finish();
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      lastTsRef.current = null;
    };
  }, [playing, reduced, index, count, scenes, finish, progressMv]);

  const goTo = useCallback(
    (i: number) => {
      if (count === 0) return;
      setIndex(Math.max(0, Math.min(count - 1, i)));
    },
    [count],
  );

  const goPrev = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    if (index < count - 1) setIndex(index + 1);
    else finish();
  }, [index, count, finish]);

  const togglePlay = useCallback(() => setPlaying((p) => !p), []);

  // Tastatur: Leertaste = Pause/Abspielen, Pfeiltasten = Szene wechseln.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const interactive = tag === 'button' || tag === 'a' || tag === 'summary';
      if (e.code === 'Space' || e.key === ' ') {
        if (interactive) return;
        e.preventDefault();
        if (!e.repeat) togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!e.repeat) goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (!e.repeat) goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, goNext, goPrev]);

  if (count === 0) return null;
  const scene = scenes[index];
  if (!scene) return null;
  const style = { '--topic': color } as CSSProperties;

  const sceneMotion = reduced
    ? {
        initial: false as const,
        animate: { opacity: 1 },
        exit: { opacity: 1 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0, y: 18, scale: 0.985 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: -14, scale: 0.99 },
        transition: { duration: 0.32, ease: 'easeOut' as const },
      };

  return (
    <section
      role="region"
      aria-label="Filmische Einführung"
      style={style}
      className={cx(
        'wk-intro relative flex flex-col overflow-hidden',
        compact
          ? 'wk-intro-compact min-h-[420px] rounded-[1.35rem]'
          : 'min-h-[500px] rounded-[1.75rem] sm:min-h-[560px]',
      )}
    >
      {/* Hintergrund-Deko: Punktraster + Comic-Strahlen (reine Optik) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="wk-halftone absolute -right-16 -top-16 h-64 w-64 opacity-70" />
        <div className="wk-halftone absolute -bottom-20 -left-16 h-64 w-64 opacity-50" />
      </div>

      <div className={cx('relative z-10 flex flex-1 flex-col', compact ? 'p-2.5' : 'p-3 sm:p-5')}>
        {/* Fortschrittssegmente oben wie im Comic-Strip */}
        <div className="flex items-center gap-1.5" role="group" aria-label="Szenenfortschritt">
          {scenes.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Szene ${i + 1} von ${count}: ${sceneLabel(s)}`}
              aria-current={i === index ? 'step' : undefined}
              className="group flex h-7 min-w-0 flex-1 cursor-pointer items-center rounded-full focus-visible:outline-offset-4"
            >
              <span className="block h-2.5 w-full overflow-hidden rounded-full border-2 border-ink bg-surface transition-colors group-hover:bg-surface-2">
                {i < index ? (
                  <span className="block h-full w-full rounded-full bg-pop-yellow" />
                ) : i === index ? (
                  <motion.span
                    className="block h-full w-full origin-left rounded-full"
                    style={{ scaleX: progressMv, background: 'var(--topic)' }}
                  />
                ) : null}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span aria-live="polite" className="font-bold uppercase tracking-[0.14em] text-muted">
            Szene {index + 1} von {count}
          </span>
          <button
            type="button"
            onClick={finish}
            className="wk-btn wk-btn-secondary rounded-lg px-3 py-1.5 text-xs"
          >
            Intro überspringen
          </button>
        </div>

        {/* Bühne: Comic-Panel */}
        <div className={cx('flex flex-1 items-center justify-center', compact ? 'py-2' : 'py-3')}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={index} {...sceneMotion} className="w-full max-w-3xl">
              <div
                className={cx(
                  'wk-comic-panel flex flex-col justify-center rounded-xl',
                  compact ? 'min-h-[180px] p-3' : 'min-h-[230px] p-4 sm:min-h-[270px] sm:p-6',
                )}
              >
                <SceneBody scene={scene} reduced={reduced} compact={compact} />
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Erzählbox + Transkript + Steuerung */}
        <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
          <div
            aria-live="polite"
            aria-atomic="true"
            className={cx(
              'wk-caption flex items-center justify-center rounded-lg text-center font-bold leading-snug',
              compact
                ? 'min-h-[2.8rem] px-2.5 py-1.5 text-[0.85rem]'
                : 'min-h-[3.2rem] px-3 py-2 text-[0.95rem] sm:px-4 sm:text-base',
            )}
          >
            {scene.narration ? <p>{scene.narration}</p> : null}
          </div>

          <details className="group rounded-lg border-[2.5px] border-ink bg-surface text-sm shadow-[3px_3px_0_0_#1a140e]">
            <summary
              className={cx(
                'flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg font-bold text-ink transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden',
                compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5',
              )}
            >
              <span>Transkript</span>
              <span aria-hidden="true" className="text-xs text-muted transition group-open:rotate-180">
                ▾
              </span>
            </summary>
            <div className="max-h-48 overflow-y-auto border-t-2 border-dashed border-ink/30 px-4 py-3">
              <ol className="list-decimal space-y-2 pl-5 text-ink/80 marker:font-bold marker:text-ink">
                {scenes.map((s, i) => (
                  <li key={i} className={cx(i === index && 'font-bold text-ink')}>
                    <span className="font-bold">{transcriptText(s)}</span>
                    {s.narration && <span className="mt-0.5 block text-xs font-normal text-muted">{s.narration}</span>}
                  </li>
                ))}
              </ol>
            </div>
          </details>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={index === 0}
              className={cx(
                'wk-btn wk-btn-secondary inline-flex items-center gap-1.5 rounded-xl disabled:cursor-not-allowed disabled:opacity-35',
                compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm',
              )}
            >
              <span aria-hidden="true">←</span> Zurück
            </button>

            <button
              type="button"
              onClick={togglePlay}
              className={cx(
                'wk-btn wk-btn-primary inline-flex items-center gap-2 rounded-xl',
                compact ? 'px-3.5 py-2 text-xs' : 'px-5 py-2.5 text-sm',
              )}
            >
              <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
              {playing ? 'Pause' : 'Abspielen'}
            </button>

            <button
              type="button"
              onClick={goNext}
              className={cx(
                'wk-btn wk-btn-secondary inline-flex items-center gap-1.5 rounded-xl',
                compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm',
              )}
            >
              Weiter <span aria-hidden="true">→</span>
            </button>
          </div>

          <p className="hidden text-center text-[0.7rem] font-bold text-muted sm:block">
            Leertaste: Pause/Abspielen · Pfeiltasten: Szene wechseln
          </p>
        </div>
      </div>
    </section>
  );
}

