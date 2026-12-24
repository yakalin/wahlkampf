import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion } from 'motion/react';
import type { Scene } from '@wk/content-schema';
import { KindBadge, SourceRef, cx } from '../../ui';
import { ChartView } from './charts';

export interface IntroPlayerProps {
  scenes: Scene[];
  /** Themenfarbe als CSS-Farbe (z. B. #2f8f6b) */
  color: string;
  /** Automatisches Weiterschalten (bei prefers-reduced-motion als Schnitt ohne Animation) */
  autoplay?: boolean;
  /** Kompakte Fokus-Darstellung (Seitenspalte/Sheet im 3D-Themenraum); false = großer Modus */
  compact?: boolean;
  /** Requisiten-Zuordnung der Szenen (nur Anzeige der Kapitelnamen) */
  hotspots?: ReadonlyArray<{ prop: string; label: string; scene: number }>;
  onDone: () => void;
  /**
   * Externe Steuerung (Host-Bildschirm): Die Seite fängt Pfeiltasten selbst ab und blättert
   * über diesen Controller erst durch die Szenen, bevor sie die Session weiterschaltet.
   */
  controllerRef?: { current: IntroPlayerController | null };
}

export interface IntroPlayerController {
  /** Nächste Szene; false, wenn bereits die letzte Szene aktiv ist (nichts passiert) */
  next(): boolean;
  /** Vorherige Szene; false, wenn bereits die erste aktiv ist */
  prev(): boolean;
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

function formatValue(v: number): string {
  return v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
}

/** Kompakte, gut lesbare Balkenliste für Diagramm-Szenen im Fokus-Modus. */
function CompactChart({
  scene,
}: {
  scene: Extract<Scene, { type: 'chart' }>;
}) {
  const max = Math.max(1, ...scene.data.map((d) => Math.abs(d.value)));
  return (
    <ul aria-label={scene.title} className="space-y-1">
      {scene.data.map((d) => {
        const pct = Math.max(4, Math.round((Math.abs(d.value) / max) * 100));
        return (
          <li key={d.label} className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1">
            <span className="text-sm font-bold text-muted sm:text-base">{d.label}</span>
            <span className="text-right font-display text-lg leading-none tabular-nums text-ink">
              {formatValue(d.value)}
              {scene.unit ? <span className="ml-1 text-sm text-ink/70">{scene.unit}</span> : null}
            </span>
            <span
              aria-hidden="true"
              className="col-span-2 block h-3 overflow-hidden rounded-full border-2 border-ink bg-surface"
            >
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${pct}%`,
                  background: 'color-mix(in srgb, var(--topic) 78%, #1a140e)',
                }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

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
      <div className={cx('wk-starburst mx-auto -rotate-1', compact ? 'mt-3' : 'mt-4')}>
        <p
          className={cx(
            'font-display leading-none tracking-wide tabular-nums text-[#1a140e]',
            compact
              ? 'text-[2.3rem] sm:text-[3rem]'
              : 'text-[clamp(3.25rem,6.5vw,5.5rem)]',
          )}
        >
          {shown}
        </p>
      </div>
      <p
        className={cx(
          'mx-auto mt-3 max-w-2xl font-bold leading-snug text-ink',
          compact ? 'text-lg' : 'text-[clamp(1.2rem,1.6vw,1.5rem)]',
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
          <p
            className={cx(
              'wk-sticker inline-flex items-center gap-2 rounded-md font-bold uppercase tracking-[0.2em]',
              compact ? 'px-2.5 py-1 text-[0.68rem]' : 'px-3 py-1.5 text-xs sm:text-sm',
            )}
          >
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
              compact
                ? 'mt-2.5 text-[1.75rem] sm:text-[2rem]'
                : 'mt-4 text-[clamp(2.25rem,4vw,3.75rem)]',
            )}
          >
            {scene.title}
          </h2>
          {scene.subtitle && (
            <p
              className={cx(
                'mx-auto max-w-2xl font-bold text-muted',
                compact ? 'mt-2 text-lg' : 'mt-3 text-[clamp(1.2rem,1.8vw,1.75rem)]',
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
          <div className={compact ? 'mt-2 space-y-1.5' : 'mt-3 space-y-3'}>
            {scene.heading && (
              <h2
                className={cx(
                  'font-display leading-tight text-ink',
                  compact
                    ? 'text-[1.5rem] sm:text-[1.75rem]'
                    : 'text-[clamp(1.75rem,2.8vw,2.75rem)]',
                )}
              >
                {scene.heading}
              </h2>
            )}
            <p
              className={cx(
                'font-medium leading-relaxed text-ink',
                compact ? 'text-lg' : 'text-[clamp(1.25rem,1.6vw,1.5rem)]',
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
      if (compact) {
        return (
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <h2 className="font-display text-[1.35rem] leading-tight text-ink sm:text-[1.5rem]">
                {scene.title}
              </h2>
              {scene.unit && (
                <p className="inline-block rounded-md border-2 border-ink/40 bg-surface px-2 py-0.5 text-xs font-bold uppercase tracking-[0.12em] text-muted">
                  {scene.unit}
                </p>
              )}
            </div>
            <div className="wk-chart-box mt-2 rounded-xl border-[2.5px] border-ink bg-[#fff7e0] p-2.5 shadow-[3px_3px_0_0_#1a140e]">
              <CompactChart scene={scene} />
            </div>
            <SourceRef id={scene.source} className="mt-2" />
          </div>
        );
      }
      return (
        <div>
          <h2 className="font-display text-[clamp(1.75rem,2.8vw,2.75rem)] leading-tight text-ink">
            {scene.title}
          </h2>
          {scene.unit && (
            <p className="mt-1.5 inline-block rounded-md border-2 border-ink/40 bg-surface px-2.5 py-1 text-sm font-bold uppercase tracking-[0.12em] text-muted">
              {scene.unit}
            </p>
          )}
          <div className="wk-chart-box wk-room-chart-box mx-auto mt-3 w-full rounded-xl border-[2.5px] border-ink bg-[#fff7e0] p-3 shadow-[3px_3px_0_0_#1a140e] sm:p-4">
            <ChartView scene={scene} reduced={reduced} />
          </div>
          <SourceRef id={scene.source} className="mt-3" />
        </div>
      );

    case 'positions': {
      const cols = compact
        ? 'grid-cols-1 gap-2.5'
        : scene.items.length >= 3
          ? 'sm:grid-cols-3 gap-4'
          : 'sm:grid-cols-2 gap-4';
      return (
        <div>
          <h2
            className={cx(
              'font-display leading-tight text-ink',
              compact
                ? 'text-[1.5rem] sm:text-[1.75rem]'
                : 'text-[clamp(1.75rem,2.8vw,2.75rem)]',
            )}
          >
            {scene.heading}
          </h2>
          <ul className={cx('grid', compact ? 'mt-3' : 'mt-3 sm:mt-3.5', cols)}>
            {scene.items.map((item, i) => (
              <li
                key={`${item.label}-${i}`}
                className={cx('wk-bubble flex h-full flex-col', compact ? 'p-3.5' : 'p-4 sm:p-3.5 xl:p-4')}
              >
                <p
                  className={cx(
                    'flex items-center gap-2 font-display leading-tight text-ink',
                    compact ? 'text-xl' : 'text-[clamp(1.2rem,1.75vw,1.55rem)]',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-4 w-4 shrink-0 rotate-6 rounded-[3px] border-2 border-ink"
                    style={{ background: POSITION_MARKERS[i % POSITION_MARKERS.length] }}
                  />
                  {item.label}
                </p>
                <p
                  className={cx(
                    'mt-1.5 font-medium leading-snug text-ink/90',
                    compact ? 'text-lg' : 'text-[clamp(1.2rem,1.5vw,1.4rem)]',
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

/** Kurzer Kapitelname für die Szenen-Chips (Requisite hat Vorrang). */
function chapterLabel(scene: Scene, index: number, hotspots?: ReadonlyArray<{ label: string; scene: number }>): string {
  const hotspot = hotspots?.find((h) => h.scene === index);
  if (hotspot) return hotspot.label;
  switch (scene.type) {
    case 'title':
      return 'Einstieg';
    case 'text':
      return scene.heading ?? 'Text';
    case 'stat':
      return 'Zahl';
    case 'chart':
      return 'Diagramm';
    case 'positions':
      return scene.heading ?? 'Positionen';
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
  hotspots,
  onDone,
  controllerRef,
}: IntroPlayerProps) {
  const reduced = useReducedMotion() ?? false;
  const count = scenes.length;
  const [index, setIndex] = useState(0);
  // Automatische Führung auch bei reduzierter Bewegung: Die Szenen wechseln ohne
  // Animation (Schnitt statt Fahrt); Pause/Zurück/Weiter/Überspringen bleiben.
  const [playing, setPlaying] = useState(() => Boolean(autoplay));

  const progressMv = useMotionValue(0);
  const progressRef = useRef(0);
  const lastTsRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const onDoneRef = useRef(onDone);
  const prevScenesRef = useRef(scenes);
  const chipRowRef = useRef<HTMLDivElement>(null);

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
    setPlaying(Boolean(autoplay));
  }, [scenes, autoplay, progressMv]);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onDoneRef.current();
  }, []);

  // Leere Szenenliste: sofort weiter.
  useEffect(() => {
    if (count === 0) finish();
  }, [count, finish]);

  // Bei Szenenwechsel Fortschritt zurücksetzen und Raum-Sync sofort informieren
  // (Panel-Layout/Kamera reagieren ohne 180-ms-Verzögerung).
  useEffect(() => {
    progressRef.current = 0;
    progressMv.set(0);
    lastTsRef.current = null;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('wk-intro-scene-change', { detail: { index } }));
    }
  }, [index, progressMv]);

  // Aktiven Kapitel-Chip in der horizontal scrollenden Leiste sichtbar halten
  // (minimal scrollen, damit möglichst viele Nachbar-Chips im Bild bleiben).
  useEffect(() => {
    const row = chipRowRef.current;
    if (!row || row.scrollWidth <= row.clientWidth + 1) return;
    const btn = row.querySelector<HTMLElement>(`[data-scene-index="${index}"]`);
    if (!btn) return;
    const pad = 8;
    const viewLeft = row.scrollLeft;
    const viewRight = viewLeft + row.clientWidth;
    const btnLeft = btn.offsetLeft;
    const btnRight = btnLeft + btn.offsetWidth;
    let target = viewLeft;
    if (btnLeft < viewLeft + pad) target = Math.max(0, btnLeft - pad);
    else if (btnRight > viewRight - pad) target = btnRight - row.clientWidth + pad;
    if (Math.abs(target - viewLeft) > 1) {
      row.scrollTo({ left: target, behavior: reduced ? 'auto' : 'smooth' });
    }
  }, [index, reduced, count, compact]);

  // Autoplay-Schleife: läuft, solange playing (Dauer je Szene aus dem Content).
  useEffect(() => {
    if (!playing || count === 0) return;
    const scene = scenes[index];
    if (!scene) return;
    const durationMs = Math.max(200, scene.duration * 1000);
    let raf = 0;

    const tick = (ts: number) => {
      const last = lastTsRef.current;
      lastTsRef.current = ts;
      if (last !== null) {
        const dt = Math.min(1000, Math.max(0, ts - last));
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
  }, [playing, index, count, scenes, finish, progressMv]);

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

  // Externe Steuerung: aktuelle Position über Refs, damit der Controller stabil bleibt
  const indexRef = useRef(index);
  indexRef.current = index;
  useEffect(() => {
    if (!controllerRef) return;
    const controller: IntroPlayerController = {
      next: () => {
        if (indexRef.current >= count - 1) return false;
        setIndex(indexRef.current + 1);
        return true;
      },
      prev: () => {
        if (indexRef.current <= 0) return false;
        setIndex(indexRef.current - 1);
        return true;
      },
    };
    controllerRef.current = controller;
    return () => {
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [controllerRef, count]);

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
          ? 'wk-intro-compact rounded-[1.25rem]'
          : 'min-h-[480px] rounded-[1.75rem] sm:min-h-[520px]',
      )}
    >
      {/* Hintergrund-Deko: Punktraster + Comic-Strahlen (reine Optik) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="wk-halftone absolute -right-16 -top-16 h-64 w-64 opacity-70" />
        <div className="wk-halftone absolute -bottom-20 -left-16 h-64 w-64 opacity-50" />
      </div>

      <div
        className={cx(
          'wk-intro-inner relative z-10 flex flex-1 flex-col',
          compact ? 'p-0' : 'p-1.5 sm:p-2.5',
        )}
      >
        {/* Kapitel-/Szenenfortschritt: Szene anklicken = direkt dorthin springen */}
        <div
          ref={chipRowRef}
          role="group"
          aria-label="Szenenfortschritt"
          className={cx(
            'wk-chips-scroll wk-chips-row relative flex items-center gap-1.5',
            compact ? 'flex-nowrap overflow-x-auto pb-1' : 'flex-wrap gap-1',
          )}
        >
          {scenes.map((s, i) => {
            const current = i === index;
            const done = i < index;
            return (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Szene ${i + 1} von ${count}: ${sceneLabel(s)}`}
                aria-current={current ? 'step' : undefined}
                data-scene-index={i}
                className={cx(
                  'group relative flex min-h-11 min-w-0 max-w-full shrink-0 items-center gap-1.5 overflow-hidden rounded-full border-2 border-ink font-bold leading-none transition focus-visible:outline-offset-2',
                  !compact && 'sm:min-h-9',
                  compact
                    ? 'px-2.5 py-1.5 text-[0.82rem]'
                    : 'px-2 py-1.5 text-[0.78rem] sm:px-2.5 sm:text-[0.8rem]',
                  current
                    ? 'bg-ink text-[#fff6e0] shadow-[2px_2px_0_0_var(--color-accent)]'
                    : done
                      ? 'bg-pop-yellow text-[#1a140e] hover:bg-[#ffe27a]'
                      : 'bg-surface/90 text-muted hover:bg-surface-2 hover:text-ink',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    'inline-grid shrink-0 place-items-center rounded-full border border-ink/40 font-display',
                    compact ? 'h-5 w-5 text-[0.68rem]' : 'h-5 w-5 text-[0.7rem] sm:h-6 sm:w-6 sm:text-xs',
                    current && 'border-[#fff6e05c] text-[#fff6e0]',
                  )}
                >
                  {done ? '✓' : i + 1}
                </span>
                <span
                  className={cx(
                    'truncate',
                    compact ? 'max-w-[8.5rem]' : 'max-w-[10rem] sm:max-w-[13rem]',
                  )}
                >
                  {chapterLabel(s, i, hotspots)}
                </span>
                {current && (
                  <motion.span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[3px] origin-left"
                    style={{ scaleX: progressMv, background: 'var(--topic)' }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div
          className={cx(
            'flex flex-wrap items-center justify-between gap-2',
            compact ? 'mt-1.5' : 'mt-1.5 sm:mt-2',
          )}
        >
          <span
            aria-live="polite"
            className={cx(
              'font-bold uppercase tracking-[0.14em] text-muted',
              compact ? 'text-[0.72rem]' : 'text-xs sm:text-sm',
            )}
          >
            Szene {index + 1} von {count}
          </span>
          <button
            type="button"
            onClick={finish}
            className={cx(
              'wk-btn wk-btn-secondary inline-flex min-h-11 items-center rounded-lg font-bold',
              compact ? 'px-3.5 py-1.5 text-sm' : 'px-4 py-1.5 text-sm sm:min-h-9 sm:text-base',
            )}
          >
            Intro überspringen
          </button>
        </div>

        {/* Bühne: Comic-Panel */}
        <div className={cx('flex flex-1 items-center justify-center', compact ? 'py-1' : 'py-1.5')}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={index} {...sceneMotion} className="w-full">
              <div
                className={cx(
                  'wk-comic-panel flex flex-col justify-center rounded-xl',
                  compact
                    ? 'min-h-[120px] p-3 sm:p-3.5'
                    : 'min-h-[clamp(160px,24vh,280px)] p-4 sm:p-5',
                )}
              >
                <SceneBody scene={scene} reduced={reduced} compact={compact} />
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Erzählbox + Transkript + Steuerung */}
        <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
          <div
            aria-live="polite"
            aria-atomic="true"
            className={cx(
              'wk-caption flex items-center justify-center rounded-lg text-center font-bold leading-snug',
              compact
                ? 'min-h-[2.5rem] px-3 py-1.5 text-lg'
                : 'min-h-[2.75rem] px-4 py-1.5 text-[clamp(1.15rem,1.45vw,1.45rem)] sm:px-6',
            )}
          >
            {scene.narration ? <p>{scene.narration}</p> : null}
          </div>

          <details className="group rounded-lg border-[2.5px] border-ink bg-surface text-sm shadow-[3px_3px_0_0_#1a140e]">
            <summary
              className={cx(
                'flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg font-bold text-ink transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden',
                compact ? 'px-3.5 py-2 text-sm' : 'min-h-11 px-4 py-1.5 text-base sm:px-5 sm:text-lg',
              )}
            >
              <span>Transkript</span>
              <span aria-hidden="true" className="text-xs text-muted transition group-open:rotate-180">
                ▾
              </span>
            </summary>
            <div className="max-h-56 overflow-y-auto border-t-2 border-dashed border-ink/30 px-4 py-3">
              <ol
                className={cx(
                  'list-decimal space-y-2 pl-5 text-ink/80 marker:font-bold marker:text-ink',
                  compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg',
                )}
              >
                {scenes.map((s, i) => (
                  <li key={i} className={cx(i === index && 'font-bold text-ink')}>
                    <span className="font-bold">{transcriptText(s)}</span>
                    {s.narration && (
                      <span className="mt-0.5 block text-xs font-normal text-muted">{s.narration}</span>
                    )}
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
                'wk-btn wk-btn-secondary inline-flex min-h-11 items-center gap-1.5 rounded-xl disabled:cursor-not-allowed disabled:opacity-35',
                compact ? 'px-3.5 py-2 text-sm sm:text-base' : 'min-h-12 px-5 py-2.5 text-base sm:px-6 sm:text-lg',
              )}
            >
              <span aria-hidden="true">←</span> Zurück
            </button>

            <button
              type="button"
              onClick={togglePlay}
              className={cx(
                'wk-btn wk-btn-primary inline-flex min-h-11 items-center gap-2 rounded-xl',
                compact ? 'px-4 py-2 text-sm sm:text-base' : 'min-h-12 px-6 py-2.5 text-base sm:px-8 sm:text-lg',
              )}
            >
              <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
              {playing ? 'Pause' : 'Abspielen'}
            </button>

            <button
              type="button"
              onClick={goNext}
              className={cx(
                'wk-btn wk-btn-secondary inline-flex min-h-11 items-center gap-1.5 rounded-xl',
                compact ? 'px-3.5 py-2 text-sm sm:text-base' : 'min-h-12 px-5 py-2.5 text-base sm:px-6 sm:text-lg',
              )}
            >
              Weiter <span aria-hidden="true">→</span>
            </button>
          </div>

          <p
            className={cx(
              'wk-intro-hint text-center font-bold text-muted',
              compact ? 'hidden' : 'hidden text-xs sm:block sm:text-sm',
            )}
          >
            Leertaste: Pause/Abspielen · Pfeiltasten: Szene wechseln
          </p>
        </div>
      </div>
    </section>
  );
}
