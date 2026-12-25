/**
 * Runde 10: Themenraum-Phasen des Gruppen-Hosts als Comic-Panels über der 3D-Welt.
 *
 * Der Host bleibt auf `/host`; diese Komponente portalt die Panels an `<body>` (außerhalb
 * von `#main`, das in 3D `will-change: transform` trägt und sonst zum Containing-Block
 * für `position: fixed` würde). Struktur und Datenattribute entsprechen dem Solo-Raum
 * (`routes/Room.tsx`): `.wk-room-shell`, `.wk-room-top`, `.wk-room-panel` mit
 * `data-mode`/`data-side` liest die CameraRig für die Bildkomposition.
 *
 * 2D-Fallback (3D aus / reduzierte Bewegung): HostStage rendert weiterhin die alte Ansicht.
 */
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { HostAggregate, Phase, PublicSessionState } from '@wk/protocol';
import type { Topic } from '@wk/content-schema';
import { useContent } from '../../../lib/content';
import { cx } from '../../../ui';
import { IntroPlayer } from '../../intro-player/IntroPlayer';
import { hostIntroController } from '../introControl';
import { useIntroSceneIndex } from '../../room/immersion/useIntroScene';
import { roomHotspotAnchor, roomHotspotSide } from '../../world3d/rooms/viewpoints';
import { useArrived } from '../../world3d/transition';
import { useFrameInset } from '../../world3d/useFrameInset';
import { stationForHostPhase } from '../useHostWorld';
import { topicGlyph } from '../../hall/topicIcon';
import { HostDiscussion } from '../HostDiscussion';
import { HostQuiz } from '../HostQuiz';
import { HostReveal } from '../HostReveal';
import { HostThesis } from '../HostThesis';

export type HostRoomPhase = Extract<
  Phase,
  { type: 'intro' | 'quiz' | 'quiz-reveal' | 'thesis' | 'reveal' | 'discussion' }
>;

const EMPTY_SCENES: Topic['intro']['scenes'] = [];

function phaseKey(phase: HostRoomPhase): string {
  switch (phase.type) {
    case 'intro':
      return `intro:${phase.topicId}`;
    case 'quiz':
    case 'quiz-reveal':
      return `${phase.type}:${phase.quizId}`;
    case 'thesis':
    case 'reveal':
      return `${phase.type}:${phase.thesisId}:${phase.round}`;
    case 'discussion':
      return `discussion:${phase.thesisId}`;
  }
}

function phaseRank(phase: HostRoomPhase): number {
  switch (phase.type) {
    case 'intro':
      return 0;
    case 'quiz':
    case 'quiz-reveal':
      return 1;
    case 'thesis':
    case 'reveal':
      return 2;
    case 'discussion':
      return 3;
  }
}

function HostSteps({ phase, showQuiz }: { phase: HostRoomPhase; showQuiz: boolean }) {
  const steps: Array<{ label: string; rank: number }> = [
    { label: 'Einführung', rank: 0 },
    ...(showQuiz ? [{ label: 'Wissensfragen', rank: 1 }] : []),
    { label: 'Thesen', rank: 2 },
    { label: 'Diskussion', rank: 3 },
  ];
  const rank = phaseRank(phase);
  return (
    <ol
      aria-label="Fortschritt im Raum"
      className="flex w-fit max-w-full flex-wrap items-center gap-0.5 rounded-xl border-[3px] border-ink bg-[#fffbf0] px-1 py-1 text-[0.68rem] shadow-[4px_4px_0_0_#1a140e]"
    >
      {steps.map((step, i) => {
        const active = rank === step.rank;
        const passed = rank > step.rank;
        return (
          <li key={step.label} className="flex items-center gap-0.5">
            {i > 0 && <span aria-hidden="true" className="h-0.5 w-1.5 rounded-full bg-ink/40" />}
            <span
              aria-current={active ? 'step' : undefined}
              title={step.label}
              className={cx(
                'inline-flex items-center gap-1 rounded-lg border-2 px-1.5 py-0.5 text-[0.62rem] font-bold transition sm:px-2',
                active
                  ? 'border-ink bg-pop-yellow text-ink shadow-[2px_2px_0_0_#1a140e]'
                  : passed
                    ? 'border-ink bg-surface text-ink shadow-[2px_2px_0_0_rgba(26,20,14,0.35)]'
                    : 'border-ink/35 bg-surface/70 text-muted',
              )}
            >
              {passed ? (
                <span aria-hidden="true">✓</span>
              ) : (
                <span aria-hidden="true" className="font-display leading-none">
                  {i + 1}
                </span>
              )}
              <span className="sr-only md:not-sr-only md:inline">{step.label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function HostWorldStage({
  session,
  aggregate,
  phase,
}: {
  session: PublicSessionState;
  aggregate: HostAggregate | null;
  phase: HostRoomPhase;
}) {
  const { topic: getTopic } = useContent();
  const reduced = useReducedMotion() ?? false;
  const topic = getTopic(phase.topicId);
  const arrived = useArrived(stationForHostPhase(phase));
  const scenes = topic?.intro.scenes ?? EMPTY_SCENES;
  const introActive = phase.type === 'intro' && !!topic && arrived;
  const sceneIndex = useIntroSceneIndex(introActive, scenes);
  const headerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  /* Entwurfs-Hinweis oben (wie im Solo-Raum) und Kopfzeilenhöhe als CSS-Variablen */
  useEffect(() => {
    const root = document.documentElement;
    const measure = () => {
      const banner = document.querySelector<HTMLElement>('#root > [role="note"]');
      const h = banner ? banner.getBoundingClientRect().height : 0;
      root.style.setProperty('--wk-room-banner-h', `${Math.max(0, Math.round(h))}px`);
    };
    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--wk-room-banner-h');
    };
  }, []);

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty(
        '--wk-room-top-bottom',
        `${Math.round(el.getBoundingClientRect().bottom)}px`,
      );
    };
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
      root.style.removeProperty('--wk-room-top-bottom');
    };
  }, [topic?.id, arrived]);

  /* Adaptives Panel: Intro-Szenen mit Requisite im Fokus-Modus zur Gegenseite,
     alles andere im großen Modus (Beamer: volle Breite für Verteilungen/Quiz). */
  const introHotspot =
    phase.type === 'intro' && topic
      ? topic.hotspots.find((h) => h.scene === sceneIndex)
      : undefined;
  const focusProp = introHotspot?.prop ?? null;
  const focus = Boolean(topic && focusProp && roomHotspotAnchor(topic.id, focusProp));
  const focusPropSide = topic && focusProp ? roomHotspotSide(topic.id, focusProp) : null;
  const panelSide: 'left' | 'right' =
    focusPropSide === 'left' ? 'right' : focusPropSide === 'right' ? 'left' : 'right';

  /* Runde 12: Die Diskussionsphase nutzt ein Nebenpanel rechts; die 3D-Welt rückt per
     Frame-Inset in den freien Bereich links, damit die Raum-Requisiten sichtbar bleiben. */
  const isDiscussion = phase.type === 'discussion';
  const sidePanel = focus || isDiscussion;
  const side: 'left' | 'right' = focus ? panelSide : 'right';
  useFrameInset(panelRef, 'right', isDiscussion && arrived);

  const phaseMotion = reduced
    ? {
        initial: false as const,
        animate: { opacity: 1 },
        exit: { opacity: 1 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -10 },
        transition: { duration: 0.22, ease: 'easeOut' as const },
      };

  const content = !topic ? (
    <p className="py-6 text-center text-2xl text-muted">Thema nicht gefunden.</p>
  ) : phase.type === 'intro' ? (
    <IntroPlayer
      scenes={topic.intro.scenes}
      color={topic.color}
      autoplay
      compact={focus}
      hotspots={topic.hotspots}
      onDone={() => {}}
      controllerRef={hostIntroController}
    />
  ) : phase.type === 'quiz' || phase.type === 'quiz-reveal' ? (
    <div className="wk-host-embed">
      <HostQuiz phase={phase} session={session} aggregate={aggregate} />
    </div>
  ) : phase.type === 'thesis' ? (
    <div className="wk-host-embed">
      <HostThesis phase={phase} session={session} />
    </div>
  ) : phase.type === 'reveal' ? (
    <div className="wk-host-embed">
      <HostReveal phase={phase} session={session} aggregate={aggregate} />
    </div>
  ) : (
    <div className="wk-host-embed">
      <HostDiscussion phase={phase} />
    </div>
  );

  const themeStyle = topic ? ({ '--topic': topic.color } as CSSProperties) : undefined;

  // Erst nach der Kamerafahrt mounten (wie im Solo-Raum): Intro startet nicht schon
  // während des Übergangs, Panels erscheinen sauber nach der Ankunft.
  if (!arrived) return null;

  return createPortal(
    <div
      className="wk-overlay-root wk-room-shell wk-host-shell fixed inset-0 overflow-hidden"
      data-room-phase={phase.type}
      data-panel-mode={sidePanel ? 'focus' : 'big'}
      data-panel-side={sidePanel ? side : undefined}
      data-host-phase={phase.type}
      style={themeStyle}
    >
      {topic && (
        <header
          ref={headerRef}
          data-world-block
          aria-label={`Themenraum ${topic.title}`}
          className="wk-room-top wk-host-top wk-poster-panel"
        >
          <span
            aria-hidden="true"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border-2 border-ink text-lg shadow-[2px_2px_0_0_#1a140e]"
            style={{ background: 'color-mix(in srgb, var(--topic) 28%, var(--color-surface))' }}
          >
            {topicGlyph(topic.icon)}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-lg leading-none tracking-tight text-ink sm:text-xl">
              {topic.title}
            </h1>
            <p className="mt-0.5 hidden truncate text-[0.68rem] font-bold leading-tight text-muted sm:block">
              {topic.subtitle}
            </p>
          </div>
          <div className="ml-auto shrink-0">
            <HostSteps
              phase={phase}
              showQuiz={Boolean(session.options.quiz) && topic.quiz.length > 0}
            />
          </div>
        </header>
      )}

      <div
        className={cx(
          'wk-room-panel-layer',
          sidePanel ? 'is-focus' : 'is-big',
          sidePanel && (side === 'left' ? 'is-side-left' : 'is-side-right'),
        )}
      >
        <motion.div
          ref={panelRef}
          layout={!reduced}
          style={
            isDiscussion ? { width: 'min(100%, clamp(500px, 48vw, 800px))' } : undefined
          }
          transition={
            reduced
              ? { duration: 0 }
              : {
                  layout: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
                  duration: 0.22,
                }
          }
          data-world-block
          data-mode={sidePanel ? 'focus' : 'big'}
          data-side={sidePanel ? side : undefined}
          data-tail={focus ? 'focus' : undefined}
          className="wk-room-panel wk-host-panel wk-poster-panel"
        >
          <div className="wk-room-scroll">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={phaseKey(phase)} {...phaseMotion}>
                {content}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </div>,
    document.body,
  );
}
