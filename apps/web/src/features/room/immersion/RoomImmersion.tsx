/**
 * Overlay-Teil der Raum-Immersion (Runde 6):
 * - meldet Phase/Intro-Szene/Thesenfortschritt an den Immersions-Store (für die 3D-Szene)
 * - bietet die Hotspots als Tastatur-/2D-Alternative an (kommt ohne 3D aus)
 * - zeigt die Comic-Sprechblase mit Inhalt einer vorhandenen Intro-Szene (inkl. Quelle)
 * - zeigt den neutralen Raumfortschritt (beantwortete Thesen, unabhängig vom Antwortwert)
 */
import { useEffect, useMemo, type CSSProperties } from 'react';
import type { Topic } from '@wk/content-schema';
import { selectTheses } from '@wk/protocol';
import { useContent } from '../../../lib/content';
import { useSolo } from '../../../lib/soloStore';
import { cx } from '../../../ui';
import { useWorld } from '../../world3d/store';
import { SceneSnippet } from './SceneSnippet';
import { useImmersion, type RoomPhase } from './store';
import { useIntroSceneIndex } from './useIntroScene';

export function RoomImmersion({
  topic,
  phase,
  quizIndex,
  thesisIndex,
}: {
  topic: Topic;
  phase: RoomPhase;
  quizIndex: number;
  thesisIndex: number;
}) {
  const { bundle } = useContent();
  const thesisSet = useSolo((s) => s.thesisSet);
  const answers = useSolo((s) => s.answers);
  const worldOn = useWorld((s) => s.enabled);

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
  const setActiveHotspot = useImmersion((s) => s.setActiveHotspot);

  const hotspots = topic.hotspots;
  const active = hotspots.find((h) => h.prop === activeHotspot);
  const activeScene = active ? topic.intro.scenes[active.scene] : undefined;
  const discoveredCount = hotspots.filter((h) => discovered.includes(h.prop)).length;
  const total = thesisIds.length;

  if (hotspots.length === 0 && total === 0) return null;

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

      {hotspots.length > 0 && (
        <div
          role="group"
          aria-label="Requisiten zum Entdecken"
          className="mt-3 flex flex-wrap gap-2"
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
                  'inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3 py-1.5 text-sm font-bold transition active:translate-x-[1px] active:translate-y-[1px]',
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
      )}

      {total > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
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
        </div>
      )}

      {active && activeScene && (
        <div
          id="hotspot-bubble"
          role="region"
          aria-live="polite"
          aria-label={`Sprechblase: ${active.label}`}
          className="wk-bubble relative mt-4 p-4"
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
          <div className="mt-3 text-ink" style={{ '--topic': topic.color } as CSSProperties}>
            <SceneSnippet scene={activeScene} />
          </div>
          <p className="mt-2.5 text-[0.68rem] font-semibold text-muted">
            Kein neuer Inhalt – dieselbe Szene wie im Intro (mit Quelle und Kennzeichnung).
          </p>
        </div>
      )}
    </section>
  );
}
