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

function StatSceneView({ scene, reduced }: { scene: Extract<Scene, { type: 'stat' }>; reduced: boolean }) {
  const parsed = useMemo(() => parseFirstNumber(scene.value), [scene.value]);
  const count = useCountUp(parsed, reduced);
  const shown = parsed && count !== null ? `${parsed.prefix}${count}${parsed.suffix}` : scene.value;
  return (
    <div className="text-center">
      <KindBadge kind={scene.kind} />
      <p
        className="mt-5 font-display text-5xl font-semibold leading-none tracking-tight tabular-nums text-[var(--topic)] sm:text-7xl lg:text-8xl"
        style={{ textShadow: '0 0 48px color-mix(in srgb, var(--topic) 45%, transparent)' }}
      >
        {shown}
      </p>
      <p className="mx-auto mt-5 max-w-xl text-lg leading-snug text-ink/90 sm:text-xl">{scene.label}</p>
      <SourceRef id={scene.source} className="mt-4 inline-block" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Szenen-Darstellung                                                   */
/* ------------------------------------------------------------------ */

function SceneBody({ scene, reduced }: { scene: Scene; reduced: boolean }) {
  switch (scene.type) {
    case 'title':
      return (
        <div className="text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-black/30 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-white/70 backdrop-blur-sm">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: 'var(--topic)', boxShadow: '0 0 10px var(--topic)' }}
            />
            Themenraum
          </p>
          <h2 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-6xl">
            {scene.title}
          </h2>
          {scene.subtitle && (
            <p className="mx-auto mt-4 max-w-xl text-lg text-muted sm:text-xl">{scene.subtitle}</p>
          )}
        </div>
      );

    case 'text':
      return (
        <div>
          <KindBadge kind={scene.kind} />
          <div className="mt-4 space-y-3">
            {scene.heading && (
              <h2 className="font-display text-2xl font-semibold leading-tight text-ink sm:text-3xl">
                {scene.heading}
              </h2>
            )}
            <p className="text-lg leading-relaxed text-ink/90 sm:text-xl">{scene.text}</p>
          </div>
          {scene.source && <SourceRef id={scene.source} className="mt-4 block" />}
        </div>
      );

    case 'stat':
      return <StatSceneView scene={scene} reduced={reduced} />;

    case 'chart':
      return (
        <div>
          <h2 className="font-display text-2xl font-semibold leading-tight text-ink sm:text-3xl">
            {scene.title}
          </h2>
          {scene.unit && <p className="mt-1 text-xs text-muted">{scene.unit}</p>}
          <div className="mt-4">
            <ChartView scene={scene} reduced={reduced} />
          </div>
          <SourceRef id={scene.source} className="mt-2 inline-block" />
        </div>
      );

    case 'positions':
      return (
        <div>
          <h2 className="font-display text-2xl font-semibold leading-tight text-ink sm:text-3xl">
            {scene.heading}
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {scene.items.map((item, i) => (
              <li
                key={`${item.label}-${i}`}
                className="rounded-2xl bg-black/25 p-4 ring-1 ring-white/10 backdrop-blur-sm"
                style={{ borderLeft: '3px solid var(--topic)' }}
              >
                <p
                  className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--topic)]"
                >
                  {item.label}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink/90 sm:text-base">{item.text}</p>
              </li>
            ))}
          </ul>
        </div>
      );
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

export function IntroPlayer({ scenes, color, autoplay = true, onDone }: IntroPlayerProps) {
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
      data-dark-scope=""
      style={style}
      className="relative flex min-h-[560px] flex-col overflow-hidden rounded-[2rem] bg-bg-2/85 ring-1 ring-white/10 backdrop-blur-xl sm:min-h-[660px]"
    >
      {/* Hintergrund mit Themenfarbe + Ken-Burns-Kamerafahrt */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 62% at 50% 12%, color-mix(in srgb, var(--topic) 44%, transparent), transparent 70%), radial-gradient(ellipse 70% 55% at 85% 90%, color-mix(in srgb, var(--topic) 20%, transparent), transparent 75%), linear-gradient(180deg, rgb(17 26 51 / 0.76) 0%, rgb(11 16 32 / 0.82) 100%)',
          }}
        />
        <motion.div
          className="absolute -inset-[10%]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, transparent 0 78px, color-mix(in srgb, var(--topic) 11%, transparent) 78px 79px), repeating-linear-gradient(0deg, transparent 0 78px, color-mix(in srgb, var(--topic) 8%, transparent) 78px 79px)',
            maskImage: 'radial-gradient(ellipse 75% 70% at 50% 35%, black 20%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse 75% 70% at 50% 35%, black 20%, transparent 80%)',
          }}
          animate={
            reduced
              ? undefined
              : {
                  scale: [1.04, 1.13, 1.06],
                  x: ['-1%', '1.6%', '-0.6%'],
                  y: ['0%', '-1.4%', '0.7%'],
                }
          }
          transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* Lichtkegel aus der Kuppel */}
        <div
          className="absolute inset-x-0 top-0 h-[55%] opacity-60"
          style={{
            background:
              'conic-gradient(from 160deg at 50% -10%, transparent 0deg, color-mix(in srgb, var(--topic) 26%, transparent) 35deg, transparent 70deg, transparent 290deg, color-mix(in srgb, var(--topic) 20%, transparent) 325deg, transparent 360deg)',
          }}
        />
      </div>

      <div className="relative z-10 flex flex-1 flex-col p-4 sm:p-6">
        {/* Fortschrittssegmente oben (wie Stories) */}
        <div className="flex items-center gap-1.5" role="group" aria-label="Szenenfortschritt">
          {scenes.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Szene ${i + 1} von ${count}: ${sceneLabel(s)}`}
              aria-current={i === index ? 'step' : undefined}
              className="group h-6 min-w-0 flex-1 cursor-pointer rounded-full py-2.5 focus-visible:outline-offset-4"
            >
              <span className="block h-1.5 overflow-hidden rounded-full bg-white/15 transition-colors group-hover:bg-white/25">
                {i < index ? (
                  <span className="block h-full w-full rounded-full bg-white/85" />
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

        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-white/60">
          <span aria-live="polite" className="font-medium uppercase tracking-[0.16em]">
            Szene {index + 1} von {count}
          </span>
          <button
            type="button"
            onClick={finish}
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/75 ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white"
          >
            Intro überspringen
          </button>
        </div>

        {/* Bühne */}
        <div className="flex flex-1 items-center justify-center py-6 sm:py-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={index} {...sceneMotion} className="w-full max-w-3xl">
              <SceneBody scene={scene} reduced={reduced} />
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Untertitel + Transkript + Steuerung */}
        <div className="space-y-2.5">
          <div
            aria-live="polite"
            aria-atomic="true"
            className="flex min-h-[3.4rem] items-center justify-center rounded-2xl bg-black/35 px-4 py-2.5 text-center text-base leading-snug text-white/90 backdrop-blur-sm sm:text-lg"
          >
            {scene.narration ? <p>{scene.narration}</p> : null}
          </div>

          <details className="group rounded-2xl bg-black/25 text-sm ring-1 ring-white/10 backdrop-blur-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-4 py-2.5 font-medium text-white/75 transition hover:text-white [&::-webkit-details-marker]:hidden">
              <span>Transkript</span>
              <span aria-hidden="true" className="text-xs text-white/50 transition group-open:rotate-180">
                ▾
              </span>
            </summary>
            <div className="max-h-48 overflow-y-auto border-t border-white/10 px-4 py-3">
              <ol className="list-decimal space-y-2 pl-5 text-white/80">
                {scenes.map((s, i) => (
                  <li key={i} className={cx(i === index && 'text-white')}>
                    <span className="font-medium">{transcriptText(s)}</span>
                    {s.narration && <span className="mt-0.5 block text-xs text-white/55">{s.narration}</span>}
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
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2.5 text-sm font-semibold text-ink ring-1 ring-white/10 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <span aria-hidden="true">←</span> Zurück
            </button>

            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-[#0b1020] shadow-lg transition hover:brightness-110"
              style={{ background: 'var(--topic)' }}
            >
              <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
              {playing ? 'Pause' : 'Abspielen'}
            </button>

            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2.5 text-sm font-semibold text-ink ring-1 ring-white/10 transition hover:bg-white/15"
            >
              Weiter <span aria-hidden="true">→</span>
            </button>
          </div>

          <p className="hidden text-center text-[0.7rem] text-white/40 sm:block">
            Leertaste: Pause/Abspielen · Pfeiltasten: Szene wechseln
          </p>
        </div>
      </div>
    </section>
  );
}
