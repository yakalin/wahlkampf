import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useParams } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { selectTheses } from '@wk/protocol';
import type { Topic } from '@wk/content-schema';
import { useContent } from '../lib/content';
import { useSolo } from '../lib/soloStore';
import { Button, Page, cx } from '../ui';
import { IntroPlayer } from '../features/intro-player/IntroPlayer';
import { QuizCard } from '../features/questions/QuizCard';
import { ThesisCard } from '../features/questions/ThesisCard';
import { TopicComplete } from '../features/room/TopicComplete';
import { RoomHotspotBubble } from '../features/room/immersion/RoomImmersion';
import { useImmersion } from '../features/room/immersion/store';
import { useRoomImmersionSync } from '../features/room/immersion/useRoomSync';
import {
  roomHotspotAnchor,
  roomHotspotSide,
  roomQuizProp,
} from '../features/world3d/rooms/viewpoints';
import { getNextOpenFrom, getTourTopics } from '../features/hall/tour';
import { topicGlyph } from '../features/hall/topicIcon';
import { useStation, useWorld } from '../features/world3d/store';
import { useArrived } from '../features/world3d/transition';
import { TravelButtonLink, TravelLink } from '../features/world3d/TravelLink';

type Phase = 'intro' | 'quiz' | 'theses' | 'weight' | 'done';

export default function Room() {
  const { topicId } = useParams();
  const { topic } = useContent();
  const current = topicId ? topic(topicId) : undefined;
  const station = useMemo(
    () => (current ? ({ kind: 'room', topicId: current.id } as const) : ({ kind: 'none' } as const)),
    [current],
  );
  useStation(station);
  const worldOn = useWorld((s) => s.enabled);
  const arrived = useArrived(station);
  if (!current) return <RoomNotFound />;
  if (worldOn && !arrived) {
    // Route ist bereits gewechselt, Kamera fährt aber noch: Inhalt (inkl. Intro) erst
    // rendern, wenn der Raum erreicht ist. Kein Seitenrahmen mit Kopf-/Fußzeile, damit
    // während der Fahrt nur die 3D-Szene (mit Papier-Wipe) zu sehen ist.
    return <div className="wk-overlay-root fixed inset-0" aria-hidden="true" />;
  }
  return <RoomContent key={current.id} topic={current} />;
}

function RoomNotFound() {
  return (
    <Page>
      <div className="mt-16 text-center">
        <p className="text-6xl" aria-hidden="true">
          🏛️
        </p>
        <h1 className="mt-4 font-display text-3xl font-semibold">Diesen Raum gibt es nicht.</h1>
        <p className="mt-2 text-muted">
          Vielleicht wurde der Themenraum umbenannt oder es hat sich ein Tippfehler eingeschlichen.
        </p>
        <TravelButtonLink to="/tour" className="mt-6">
          Zur Eingangshalle
        </TravelButtonLink>
      </div>
    </Page>
  );
}

function RoomContent({ topic }: { topic: Topic }) {
  const { bundle, thesis: getThesis, quiz: getQuiz } = useContent();
  const reduced = useReducedMotion() ?? false;
  const worldOn = useWorld((s) => s.enabled);

  const answers = useSolo((s) => s.answers);
  const completedTopics = useSolo((s) => s.completedTopics);
  const weights = useSolo((s) => s.weights);
  const tourOrder = useSolo((s) => s.tourOrder);
  const thesisSet = useSolo((s) => s.thesisSet);
  const setAnswer = useSolo((s) => s.setAnswer);
  const toggleWeight = useSolo((s) => s.toggleWeight);
  const completeTopic = useSolo((s) => s.completeTopic);

  const [phase, setPhase] = useState<Phase>('intro');
  const [quizIndex, setQuizIndex] = useState(0);
  const [thesisIndex, setThesisIndex] = useState(0);
  const [quizRevealed, setQuizRevealed] = useState(false);
  const activeHotspot = useImmersion((s) => s.activeHotspot);
  const headerRef = useRef<HTMLElement>(null);

  const theses = useMemo(
    () =>
      selectTheses(bundle, topic, thesisSet)
        .map((id) => getThesis(id))
        .filter((t): t is NonNullable<ReturnType<typeof getThesis>> => !!t),
    [bundle, topic, thesisSet, getThesis],
  );
  const quizzes = useMemo(
    () =>
      topic.quiz
        .map((id) => getQuiz(id))
        .filter((q): q is NonNullable<ReturnType<typeof getQuiz>> => !!q),
    [topic.quiz, getQuiz],
  );

  // Meldet Phase/Szene/Thesenfortschritt an die 3D-Szene (unabhängig von 3D/2D).
  const { sceneIndex } = useRoomImmersionSync({
    topic,
    phase,
    quizIndex,
    thesisIndex,
  });

  // Der globale Entwurfs-Hinweis (DraftBanner) liegt über der 3D-Bühne; seine Höhe
  // als CSS-Variable bereitstellen, damit Kopfzeile/Panel darunter beginnen.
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

  // Adaptives Panel: Szenen ohne Requisite, Thesen und Quizfrage (vor der Antwort)
  // laufen im großen Modus; Szenen/Quiz mit Requisite (und aktive Hotspots) im
  // Fokus-Modus: Panel rückt kompakt auf die Gegenseite der Requisite.
  const introSceneHotspot =
    phase === 'intro' ? topic.hotspots.find((h) => h.scene === sceneIndex) : undefined;
  const quizProp = phase === 'quiz' ? roomQuizProp(topic.id) : null;
  const focusProp =
    activeHotspot ??
    (phase === 'intro' && introSceneHotspot ? introSceneHotspot.prop : null) ??
    (phase === 'quiz' && quizRevealed ? quizProp : null);
  const focus = Boolean(focusProp && roomHotspotAnchor(topic.id, focusProp));
  const focusPropSide = focusProp ? roomHotspotSide(topic.id, focusProp) : null;
  const panelSide: 'left' | 'right' =
    focusPropSide === 'left' ? 'right' : focusPropSide === 'right' ? 'left' : 'right';
  const compact = worldOn && focus;

  // Kopfzeilenhöhe als CSS-Variable (Panel-Abstand, unabhängig von Fensterbreite/Schrift).
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!worldOn || !el) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty('--wk-room-top-bottom', `${Math.round(el.getBoundingClientRect().bottom)}px`);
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
  }, [worldOn]);

  const orderedTopics = useMemo(() => getTourTopics(bundle, tourOrder), [bundle, tourOrder]);

  // Abschluss inklusive des aktuellen Raums (der Store-Effekt läuft erst nach dem Render).
  const nextTopic = useMemo(
    () => getNextOpenFrom(topic, bundle, orderedTopics, [...completedTopics, topic.id]),
    [topic, bundle, orderedTopics, completedTopics],
  );
  const allDone = useMemo(() => {
    const done = new Set([...completedTopics, topic.id]);
    return bundle.topics.every((t) => done.has(t.id));
  }, [bundle.topics, completedTopics, topic.id]);

  const weighted = Boolean(weights[topic.id]);
  const currentQuiz = quizzes[quizIndex];
  const currentThesis = theses[thesisIndex];

  const handleIntroDone = () => {
    setQuizRevealed(false);
    if (quizzes.length > 0) {
      setQuizIndex(0);
      setPhase('quiz');
    } else {
      setThesisIndex(0);
      setPhase('theses');
    }
  };

  const handleQuizDone = () => {
    setQuizRevealed(false);
    if (quizIndex + 1 < quizzes.length) {
      setQuizIndex((i) => i + 1);
    } else {
      setThesisIndex(0);
      setPhase('theses');
    }
  };

  const handleThesisNext = () => {
    if (thesisIndex + 1 < theses.length) {
      setThesisIndex((i) => i + 1);
    } else {
      setPhase('weight');
    }
  };

  const handleThesisPrev = () => {
    if (thesisIndex > 0) setThesisIndex((i) => i - 1);
  };

  const finishRoom = () => {
    completeTopic(topic.id);
    setPhase('done');
  };

  const style = { '--topic': topic.color } as CSSProperties;

  const phaseRank = phase === 'intro' ? 0 : phase === 'quiz' ? 1 : phase === 'theses' || phase === 'weight' ? 2 : 3;
  const steps: Array<{ label: string; rank: number }> = [
    { label: 'Einführung', rank: 0 },
    ...(quizzes.length > 0 ? [{ label: 'Wissensfragen', rank: 1 }] : []),
    { label: 'Thesen', rank: 2 },
  ];

  const phaseMotion = reduced
    ? {
        initial: false as const,
        animate: { opacity: 1 },
        exit: { opacity: 1 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0, y: 18 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -14 },
        transition: { duration: 0.28, ease: 'easeOut' as const },
      };

  const stepList = (small: boolean) => (
    <ol
      aria-label="Fortschritt im Raum"
      className={cx(
        'flex max-w-full flex-wrap items-center rounded-xl border-[3px] border-ink bg-[#fffbf0] text-[0.68rem] shadow-[4px_4px_0_0_#1a140e]',
        small ? 'w-fit gap-0.5 px-1 py-1' : 'mb-5 w-fit gap-1 px-2 py-2 sm:mb-6 sm:gap-2 sm:px-3 sm:text-xs',
      )}
    >
      {steps.map((step, i) => {
        const active = phaseRank === step.rank;
        const passed = phaseRank > step.rank || phase === 'done';
        return (
          <li key={step.label} className={cx('flex items-center', small ? 'gap-0.5' : 'gap-1 sm:gap-2')}>
            {i > 0 && (
              <span
                aria-hidden="true"
                className={cx('h-0.5 rounded-full bg-ink/40', small ? 'w-1.5' : 'w-2 sm:w-5')}
              />
            )}
            <span
              aria-current={active ? 'step' : undefined}
              title={step.label}
              className={cx(
                'inline-flex items-center rounded-lg border-2 font-bold transition',
                small ? 'gap-1 px-1.5 py-0.5 text-[0.62rem] sm:px-2' : 'gap-1 px-2 py-1 sm:gap-1.5 sm:px-3',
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
              <span className={cx(small && 'sr-only md:not-sr-only md:inline')}>{step.label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );

  const phaseContent = (
    <AnimatePresence mode="wait" initial={false}>
      {phase === 'intro' && (
        <motion.div key="intro" {...phaseMotion}>
          <IntroPlayer
            scenes={topic.intro.scenes}
            color={topic.color}
            autoplay
            compact={compact}
            hotspots={topic.hotspots}
            onDone={handleIntroDone}
          />
        </motion.div>
      )}

      {phase === 'quiz' && currentQuiz && (
        <motion.div key={`quiz-${currentQuiz.id}`} {...phaseMotion}>
          {quizzes.length > 1 && (
            <p className="mb-3 inline-block rounded-md border-2 border-ink bg-pop-yellow px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-ink shadow-[2px_2px_0_0_#1a140e]">
              Wissensfrage {quizIndex + 1} von {quizzes.length}
            </p>
          )}
          <QuizCard
            quiz={currentQuiz}
            color={topic.color}
            compact={compact}
            onDone={handleQuizDone}
            onRevealChange={setQuizRevealed}
          />
        </motion.div>
      )}

      {phase === 'theses' && currentThesis && (
        <motion.div key={`thesis-${currentThesis.id}`} {...phaseMotion}>
          <ThesisCard
            thesis={currentThesis}
            index={thesisIndex}
            total={theses.length}
            value={answers[currentThesis.id]}
            onChange={(v) => setAnswer(currentThesis.id, v)}
            onNext={handleThesisNext}
            onPrev={thesisIndex > 0 ? handleThesisPrev : undefined}
            nextLabel={thesisIndex + 1 >= theses.length ? 'Zur Gewichtung' : 'Nächste These'}
            compact={compact}
          />
        </motion.div>
      )}

      {phase === 'weight' && (
        <motion.div key="weight" {...phaseMotion}>
          <section
            className={cx(
              'wk-card relative',
              compact ? 'rounded-[1.25rem] p-4 sm:p-5' : 'rounded-[1.4rem] p-5 sm:p-8',
            )}
          >
            <div
              aria-hidden="true"
              className="wk-tape pointer-events-none absolute -top-3 left-6 h-5 w-16 -rotate-3 rounded-[2px] border-2 border-ink"
            />
            <p className="wk-sticker inline-flex items-center rounded-md px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.14em]">
              Fast geschafft
            </p>
            <h2
              className={cx(
                'mt-3 font-display text-ink',
                compact ? 'text-[1.6rem] sm:text-[1.85rem]' : 'text-[clamp(1.8rem,2.8vw,2.6rem)]',
              )}
            >
              Themengewichtung
            </h2>
            <p
              className={cx(
                'mt-2 font-medium leading-relaxed text-muted',
                compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl',
              )}
            >
              Du hast alle Thesen zu „{topic.title}“ beantwortet. Optional kannst du dieses Thema
              für deine Auswertung stärker gewichten.
            </p>

            <button
              type="button"
              role="switch"
              aria-checked={weighted}
              onClick={() => toggleWeight(topic.id)}
              className={cx(
                'mt-6 flex w-full items-center justify-between gap-4 rounded-xl border-[2.5px] border-ink bg-surface text-left shadow-[4px_4px_0_0_#1a140e] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_0_#1a140e]',
                compact ? 'px-4 py-3.5' : 'px-5 py-5 sm:px-6',
              )}
              style={
                weighted
                  ? {
                      background: 'color-mix(in srgb, var(--topic) 18%, var(--color-surface))',
                      boxShadow: '5px 5px 0 0 #1a140e',
                    }
                  : undefined
              }
            >
              <span>
                <span
                  className={cx(
                    'block font-bold text-ink',
                    compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl',
                  )}
                >
                  Dieses Thema ist mir besonders wichtig
                </span>
                <span
                  className={cx(
                    'mt-1 block font-bold text-muted',
                    compact ? 'text-xs' : 'text-sm sm:text-base',
                  )}
                >
                  Zählt bei der Auswertung doppelt.
                </span>
              </span>
              <span
                aria-hidden="true"
                className="relative h-7 w-12 shrink-0 rounded-full border-2 border-ink transition-colors"
                style={{ background: weighted ? 'var(--topic)' : 'var(--color-bg-2)' }}
              >
                <span
                  className={cx(
                    'absolute top-0.5 h-5 w-5 rounded-full border-2 border-ink bg-surface shadow-[1.5px_1.5px_0_0_#1a140e] transition-all',
                    weighted ? 'left-6' : 'left-0.5',
                  )}
                />
              </span>
            </button>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setThesisIndex(Math.max(0, theses.length - 1));
                  setPhase('theses');
                }}
                className={cx('rounded-xl', compact ? 'min-h-11' : 'min-h-12')}
              >
                <span aria-hidden="true">←</span> Zurück zu den Thesen
              </Button>
              <Button
                type="button"
                size={compact ? 'md' : 'lg'}
                onClick={finishRoom}
                className={cx('rounded-xl', compact ? 'min-h-11' : 'min-h-12')}
              >
                Raum abschließen <span aria-hidden="true">→</span>
              </Button>
            </div>
          </section>
        </motion.div>
      )}

      {phase === 'done' && (
        <motion.div key="done" {...phaseMotion}>
          <TopicComplete topic={topic} nextTopic={nextTopic} allDone={allDone} dense={worldOn} />
        </motion.div>
      )}
    </AnimatePresence>
  );

  /* ---------------------------------------------------------------- */
  /* 3D-Modus: 3D-Raum sichtbar, Inhalte in rechter Seitenspalte bzw.  */
  /* unterem Sheet (Mobil). Die 3D-Ansicht bleibt links/oben frei.     */
  /* ---------------------------------------------------------------- */
  if (worldOn) {
    return (
      <div
        className="wk-overlay-root wk-room-shell fixed inset-0 overflow-hidden"
        data-room-phase={phase}
        data-panel-mode={focus ? 'focus' : 'big'}
        data-panel-side={focus ? panelSide : undefined}
        style={style}
      >
        {/* Kompakte Kopfzeile oben: Zurück, Thema, Fortschritt */}
        <header
          ref={headerRef}
          data-world-block
          aria-label={`Themenraum ${topic.title}`}
          className="wk-room-top wk-poster-panel"
        >
          <TravelLink
            to="/tour"
            className="wk-room-back inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border-2 border-ink bg-surface px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.05em] text-ink shadow-[2px_2px_0_0_#1a140e] transition hover:-translate-y-0.5 hover:bg-surface-2 hover:shadow-[3px_3px_0_0_#1a140e] sm:min-h-9 sm:text-xs"
          >
            <span aria-hidden="true">←</span>
            <span className="hidden sm:inline">Eingangshalle</span>
            <span className="sm:hidden">Halle</span>
          </TravelLink>
          <span
            aria-hidden="true"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border-2 border-ink text-lg shadow-[2px_2px_0_0_#1a140e] sm:h-9 sm:w-9"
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
              {thesisSet === 'core' ? ' · Express (Kernthesen)' : ''}
            </p>
          </div>
          <div className="ml-auto shrink-0">{stepList(true)}</div>
        </header>

        {/* Hauptinfo: großer Modus zentriert/überdeckend, Fokus-Modus kompakt
            auf der Seite gegenüber der Requisite (mobil: unteres Sheet). */}
        <div
          className={cx(
            'wk-room-panel-layer',
            focus ? 'is-focus' : 'is-big',
            focus && (panelSide === 'left' ? 'is-side-left' : 'is-side-right'),
          )}
        >
          <motion.div
            layout={!reduced}
            transition={
              reduced
                ? { duration: 0 }
                : {
                    layout: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
                    duration: 0.25,
                  }
            }
            data-world-block
            data-mode={focus ? 'focus' : 'big'}
            data-side={focus ? panelSide : undefined}
            data-tail={focus ? 'focus' : undefined}
            className="wk-room-panel wk-poster-panel"
          >
            <div className="wk-room-scroll">{phaseContent}</div>
          </motion.div>
        </div>
        <RoomHotspotBubble topic={topic} floating />
      </div>
    );
  }

  /* ---------------------------------------------------------------- */
  /* 2D-Fallback: einspaltiges Layout wie bisher                       */
  /* ---------------------------------------------------------------- */
  return (
    <Page wide className="pb-16">
      <div
        style={style}
        data-world-block={worldOn ? '' : undefined}
        className={cx(
          'wk-room-2d mx-auto max-w-5xl',
          worldOn && 'pointer-events-auto pt-3',
        )}
      >
        {/* Kopfzeile */}
        <div className="wk-poster-panel mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 sm:px-4">
          <TravelLink
            to="/tour"
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-ink bg-surface px-2.5 py-1 text-xs font-bold uppercase tracking-[0.1em] text-ink shadow-[2px_2px_0_0_#1a140e] transition hover:-translate-y-0.5 hover:bg-surface-2 hover:shadow-[4px_4px_0_0_#1a140e]"
          >
            <span aria-hidden="true">←</span> Eingangshalle
          </TravelLink>
          <span className="hidden text-[0.66rem] font-bold uppercase tracking-[0.18em] text-muted sm:inline">
            Rundgang · Themenraum
          </span>
        </div>

        <div className="wk-poster-panel mb-4 flex items-center gap-3.5 rounded-2xl px-4 py-3">
          <span
            aria-hidden="true"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border-[2.5px] border-ink text-2xl shadow-[2px_2px_0_0_#1a140e]"
            style={{ background: 'color-mix(in srgb, var(--topic) 28%, var(--color-surface))' }}
          >
            {topicGlyph(topic.icon)}
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-[clamp(2rem,4vw,3rem)] leading-tight tracking-tight text-ink">
              {topic.title}
            </h1>
            <p className="text-base font-bold text-muted sm:text-lg">
              {topic.subtitle}
              {thesisSet === 'core' ? ' · Express (Kernthesen)' : ''}
            </p>
          </div>
        </div>

        {/* Phasen-Schritte */}
        {stepList(false)}

        {phaseContent}
      </div>
    </Page>
  );
}
