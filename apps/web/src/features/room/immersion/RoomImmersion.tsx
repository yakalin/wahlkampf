/**
 * Overlay-Teil der Raum-Immersion (Runde 6):
 * - meldet Phase/Intro-Szene/Thesenfortschritt an den Immersions-Store (für die 3D-Szene)
 * - bietet die Hotspots als Tastatur-/2D-Alternative an (kommt ohne 3D aus)
 * - zeigt die Comic-Sprechblase mit Inhalt einer vorhandenen Intro-Szene (inkl. Quelle)
 * - zeigt den neutralen Raumfortschritt (beantwortete Thesen, unabhängig vom Antwortwert)
 *
 * Runde 6b: In der 3D-Ansicht wird die Leiste kompakt und einklappbar gerendert; die
 * Sprechblase schwebt dann separat am Rand der 3D-Fläche (`RoomHotspotBubble`) und
 * verdeckt nicht den Hauptinhalt. Im 2D-Fallback bleibt die bisherige Karte erhalten.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Topic } from '@wk/content-schema';
import { selectTheses } from '@wk/protocol';
import { useContent } from '../../../lib/content';
import { useSolo } from '../../../lib/soloStore';
import { cx } from '../../../ui';
import { useWorld } from '../../world3d/store';
import { SceneSnippet } from './SceneSnippet';
import { useImmersion, type RoomPhase } from './store';
import { useIntroSceneIndex } from './useIntroScene';

/** Schwebende Comic-Sprechblase zu einem geöffneten Hotspot (3D-Ansicht). */
export function RoomHotspotBubble({ topic, floating = false }: { topic: Topic; floating?: boolean }) {
  const activeHotspot = useImmersion((s) => s.activeHotspot);
  const setActiveHotspot = useImmersion((s) => s.setActiveHotspot);

  const active = topic.hotspots.find((h) => h.prop === activeHotspot);
  const activeScene = active ? topic.intro.scenes[active.scene] : undefined;

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveHotspot(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, setActiveHotspot]);

  if (!active || !activeScene) return null;

  return (
    <div
      id="hotspot-bubble"
      role="region"
      aria-live="polite"
      aria-label={`Sprechblase: ${active.label}`}
      data-world-block={floating ? '' : undefined}
      className={cx(
        'wk-bubble relative p-4',
        floating ? 'wk-room-bubble' : 'mt-4',
      )}
      style={{ '--topic': topic.color } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-muted">
            Fundstück · {active.label}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Inhalt aus der Einführung dieses Raums
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveHotspot(null)}
          aria-label="Sprechblase schließen"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-surface text-base font-bold leading-none text-ink shadow-[2px_2px_0_0_var(--color-ink)] transition hover:bg-surface-2 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="mt-3 text-ink">
        <SceneSnippet scene={activeScene} />
      </div>
      <p className="mt-2.5 text-[0.68rem] font-semibold text-muted">
        Kein neuer Inhalt – dieselbe Szene wie im Intro (mit Quelle und Kennzeichnung).
      </p>
    </div>
  );
}

export function RoomImmersion({
  topic,
  phase,
  quizIndex,
  thesisIndex,
  variant = 'card',
}: {
  topic: Topic;
  phase: RoomPhase;
  quizIndex: number;
  thesisIndex: number;
  /** 'card' = bisherige Karte (2D-Fallback), 'strip' = kompakte Leiste in der Seitenspalte */
  variant?: 'card' | 'strip';
}) {
  const { bundle } = useContent();
  const thesisSet = useSolo((s) => s.thesisSet);
  const answers = useSolo((s) => s.answers);
  const worldOn = useWorld((s) => s.enabled);
  const [open, setOpen] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.matchMedia('(min-width: 1024px)').matches,
  );

  const thesisIds = useMemo(
    () => selectTheses(bundle, topic, thesisSet),
    [bundle, topic, thesisSet],
  );
  const answeredCount = useMemo(
    () => thesisIds.filter((id) => answers[id] !== undefined).length,
    [thesisIds, answers],
  );

  const sceneIndex = useIntroSceneIndex(phase === 'intro', topic.intro.scenes);

  const sync = useImmersion((s) => s.sync);
  useEffect(() => {
    sync({
      topicId: topic.id,
      phase,
      sceneIndex,
      quizIndex,
      thesisIndex,
      thesisTotal: thesisIds.length,
      answeredCount,
    });
  }, [sync, topic.id, phase, sceneIndex, quizIndex, thesisIndex, thesisIds.length, answeredCount]);

  useEffect(
    () => () => {
      useImmersion.getState().clear(topic.id);
    },
    [topic.id],
  );

  const activeHotspot = useImmersion((s) => s.activeHotspot);
  const discovered = useImmersion((s) => s.discovered);
  const toggleHotspot = useImmersion((s) => s.toggleHotspot);

  const hotspots = topic.hotspots;
  const discoveredCount = hotspots.filter((h) => discovered.includes(h.prop)).length;
  const total = thesisIds.length;

  if (hotspots.length === 0 && total === 0) return null;

  const progressDots =
    total > 0 ? (
      <span className="flex items-center gap-1.5 text-[0.68rem] font-semibold text-muted">
        <span>Raumfortschritt</span>
        <span
          className="flex items-center gap-1"
          role="img"
          aria-label={`${answeredCount} von ${total} Thesen beantwortet`}
        >
          {Array.from({ length: total }, (_, i) => {
            const done = i < answeredCount;
            return (
              <span
                key={i}
                aria-hidden="true"
                className={cx(
                  'inline-block h-2.5 w-2.5 rounded-full border-2 border-ink',
                  done ? '' : 'bg-surface',
                )}
                style={done ? { background: 'var(--topic)' } : undefined}
              />
            );
          })}
        </span>
        <span className="tabular-nums" aria-hidden="true">
          {answeredCount}/{total} Thesen
        </span>
      </span>
    ) : null;

  const hotspotChips = (compact: boolean) => (
    <div
      role="group"
      aria-label="Requisiten zum Entdecken"
      className={cx('flex flex-wrap gap-2', compact && 'gap-1.5')}
    >
      {hotspots.map((h) => {
        const isActive = activeHotspot === h.prop;
        const isFound = discovered.includes(h.prop);
        return (
          <button
            key={h.prop}
            type="button"
            aria-pressed={isActive}
            onClick={() => toggleHotspot(h.prop)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-full border-2 border-ink font-bold transition active:translate-x-[1px] active:translate-y-[1px]',
              compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
              isActive
                ? 'bg-pop-yellow text-[#1a140e] shadow-none'
                : 'bg-surface text-ink shadow-[3px_3px_0_0_var(--color-ink)] hover:bg-surface-2',
            )}
          >
            <span aria-hidden="true">{isFound ? '✓' : '✦'}</span>
            {h.label}
          </button>
        );
      })}
    </div>
  );

  if (variant === 'strip') {
    const listId = `entdecken-liste-${topic.id}`;
    return (
      <section
        aria-label="Entdecken im Raum"
        data-room-phase={phase}
        data-room-scene={sceneIndex}
        data-room-answered={answeredCount}
        className="wk-room-immersion rounded-xl border-2 border-ink/70 bg-surface/85 px-2.5 py-2"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="font-display text-base uppercase leading-none tracking-wide text-ink">
            Entdecken
          </h2>
          {hotspots.length > 0 && (
            <span className="wk-sticker rounded-full px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wide">
              {discoveredCount}/{hotspots.length} entdeckt
            </span>
          )}
          {progressDots && <span className="ml-auto hidden sm:inline-flex">{progressDots}</span>}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            aria-label={open ? 'Entdecken einklappen' : 'Entdecken ausklappen'}
            onClick={() => setOpen((v) => !v)}
            className={cx(
              'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-surface text-xs font-bold text-ink shadow-[2px_2px_0_0_var(--color-ink)] transition hover:bg-surface-2',
              progressDots ? 'ml-1' : 'ml-auto',
            )}
          >
            <span aria-hidden="true" className={cx('transition-transform', open && 'rotate-180')}>
              ▾
            </span>
          </button>
        </div>

        {open && (
          <div id={listId} className="mt-2 space-y-2">
            {hotspots.length > 0 && (
              <>
                <p className="text-[0.66rem] font-semibold leading-snug text-muted">
                  {worldOn
                    ? 'Klick auf eine Requisite im Raum oder auf einen Fund:'
                    : 'Tippe auf einen Fund:'}
                </p>
                {hotspotChips(true)}
              </>
            )}
            {progressDots && (
              <div className="flex sm:hidden">{progressDots}</div>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Entdecken im Raum"
      data-room-phase={phase}
      data-room-scene={sceneIndex}
      data-room-answered={answeredCount}
      className={cx('mb-5 rounded-2xl p-3.5 sm:p-4', worldOn ? 'wk-poster-panel' : 'wk-card')}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="font-display text-xl uppercase leading-none tracking-wide text-ink">
          Entdecken
        </h2>
        {hotspots.length > 0 && (
          <span className="text-xs font-semibold text-muted">
            {worldOn
              ? 'Klick auf eine Requisite im Raum oder auf einen Fund:'
              : 'Tippe auf einen Fund:'}
          </span>
        )}
        {hotspots.length > 0 && (
          <span className="wk-sticker ml-auto rounded-full px-2.5 py-0.5 text-[0.68rem] font-bold uppercase tracking-wide">
            {discoveredCount}/{hotspots.length} entdeckt
          </span>
        )}
      </div>

      {hotspots.length > 0 && <div className="mt-3">{hotspotChips(false)}</div>}

      {progressDots && <div className="mt-3 flex flex-wrap items-center gap-2">{progressDots}</div>}

      <RoomHotspotBubble topic={topic} />
    </section>
  );
}
