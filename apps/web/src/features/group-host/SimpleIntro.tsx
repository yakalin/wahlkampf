/**
 * Einfache Fallback-Szenenanzeige für den Host-Bildschirm.
 * Wird aktuell nicht eingebunden – der Host nutzt die gemeinsame `IntroPlayer`-Komponente
 * aus `features/intro-player/IntroPlayer.tsx`. Bleibt als Notfall-Fallback erhalten.
 */
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Scene } from '@wk/content-schema';
import { KindBadge, SourceRef } from '../../ui';

export interface SimpleIntroProps {
  scenes: Scene[];
  color?: string;
  autoplay?: boolean;
  onDone?: () => void;
}

function SceneView({ scene }: { scene: Scene }) {
  switch (scene.type) {
    case 'title':
      return (
        <div className="text-center">
          <h2 className="text-5xl font-semibold leading-tight md:text-7xl">{scene.title}</h2>
          {scene.subtitle && <p className="mt-4 text-2xl text-muted md:text-3xl">{scene.subtitle}</p>}
        </div>
      );
    case 'text':
      return (
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-4 flex justify-center">
            <KindBadge kind={scene.kind} />
          </div>
          {scene.heading && <h2 className="mb-4 text-3xl font-semibold md:text-5xl">{scene.heading}</h2>}
          <p className="text-2xl leading-relaxed md:text-4xl">{scene.text}</p>
          {scene.source && (
            <p className="mt-5">
              <SourceRef id={scene.source} />
            </p>
          )}
        </div>
      );
    case 'stat':
      return (
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-4 flex justify-center">
            <KindBadge kind={scene.kind} />
          </div>
          <p className="font-display text-7xl font-semibold text-accent md:text-9xl">{scene.value}</p>
          <p className="mt-4 text-2xl md:text-4xl">{scene.label}</p>
          <p className="mt-5">
            <SourceRef id={scene.source} />
          </p>
        </div>
      );
    case 'chart': {
      const max = Math.max(...scene.data.map((d) => d.value), 1);
      return (
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-6 text-center text-3xl font-semibold md:text-4xl">{scene.title}</h2>
          <div className="space-y-3">
            {scene.data.map((d) => (
              <div key={d.label} className="grid grid-cols-[minmax(8rem,14rem)_1fr_auto] items-center gap-3">
                <span className="truncate text-right text-lg text-muted md:text-xl">{d.label}</span>
                <div className="h-8 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full rounded-full bg-accent/80 transition-[width] duration-700"
                    style={{ width: `${Math.max(2, (d.value / max) * 100)}%` }}
                  />
                </div>
                <span className="min-w-16 text-right text-lg font-semibold tabular-nums md:text-xl">
                  {d.value}
                  {scene.unit ? ` ${scene.unit}` : ''}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center">
            <SourceRef id={scene.source} />
          </p>
        </div>
      );
    }
    case 'positions':
      return (
        <div className="mx-auto max-w-5xl">
          <h2 className="mb-6 text-center text-3xl font-semibold md:text-4xl">{scene.heading}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {scene.items.map((item) => (
              <div key={item.label} className="rounded-2xl bg-surface p-5 ring-1 ring-line">
                <p className="mb-1 text-lg font-semibold text-accent">{item.label}</p>
                <p className="text-lg leading-relaxed md:text-xl">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      );
  }
}

export function SimpleIntro({ scenes, color, autoplay = false, onDone }: SimpleIntroProps) {
  const reduced = useReducedMotion() ?? false;
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, Math.max(0, scenes.length - 1));
  const scene = scenes[safeIndex];

  useEffect(() => {
    setIndex(0);
  }, [scenes]);

  useEffect(() => {
    if (!autoplay || reduced || !scene) return;
    const timer = window.setTimeout(() => {
      if (safeIndex < scenes.length - 1) setIndex(safeIndex + 1);
      else onDone?.();
    }, scene.duration * 1000);
    return () => window.clearTimeout(timer);
  }, [autoplay, reduced, scene, safeIndex, scenes.length, onDone]);

  if (!scene) return null;

  return (
    <div className="flex flex-col items-center" style={color ? { ['--topic-color' as string]: color } : undefined}>
      <div
        aria-live="polite"
        className="flex min-h-[22rem] w-full items-center justify-center rounded-[var(--radius-card)] bg-surface p-8 ring-1 ring-line md:min-h-[26rem] md:p-12"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={safeIndex}
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -12 }}
            transition={{ duration: 0.35 }}
            className="w-full"
          >
            <SceneView scene={scene} />
            {scene.narration && (
              <p className="mx-auto mt-6 max-w-3xl text-center text-base text-muted">{scene.narration}</p>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-5 flex w-full items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={safeIndex === 0}
          className="rounded-full bg-surface-2 px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-white/15 disabled:opacity-40"
        >
          ← Zurück
        </button>
        <div className="flex items-center gap-2" aria-label={`Szene ${safeIndex + 1} von ${scenes.length}`}>
          {scenes.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Szene ${i + 1}`}
              aria-current={i === safeIndex}
              onClick={() => setIndex(i)}
              className={`h-2.5 rounded-full transition-all ${
                i === safeIndex ? 'w-8 bg-accent' : 'w-2.5 bg-surface-2 hover:bg-white/25'
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setIndex((i) => Math.min(scenes.length - 1, i + 1))}
          disabled={safeIndex >= scenes.length - 1}
          className="rounded-full bg-surface-2 px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-white/15 disabled:opacity-40"
        >
          Weiter →
        </button>
      </div>
    </div>
  );
}
