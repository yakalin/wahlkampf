import { useMemo, useState, type CSSProperties } from 'react';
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
    // rendern, wenn der Raum erreicht ist.
    return (
      <Page wide className="pb-16">
        <div aria-hidden="true" />
      </Page>
    );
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
    if (quizzes.length > 0) {
      setQuizIndex(0);
      setPhase('quiz');
    } else {
      setThesisIndex(0);
      setPhase('theses');
    }
  };

  const handleQuizDone = () => {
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

  return (
    <Page wide className="pb-16">
      <div
        style={style}
        data-world-block={worldOn ? '' : undefined}
        className={cx(
          'mx-auto max-w-4xl',
          worldOn && 'pointer-events-auto pt-3',
        )}
      >
        {/* Kopfzeile */}
        <div
          className={cx(
            'mb-4 flex flex-wrap items-center justify-between gap-3',
            worldOn &&
              'rounded-2xl bg-bg-2/65 px-4 py-2.5 ring-1 ring-white/10 backdrop-blur-md',
          )}
        >
          <TravelLink
            to="/tour"
            className="inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-ink"
          >
            <span aria-hidden="true">←</span> Eingangshalle
          </TravelLink>
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
            Rundgang · Themenraum
          </span>
        </div>

        <div
          className={cx(
            'mb-5 flex items-center gap-3.5',
            worldOn &&
              'rounded-2xl bg-bg-2/60 px-4 py-3 ring-1 ring-white/10 backdrop-blur-md',
          )}
        >
          <span
            aria-hidden="true"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl ring-1 ring-line"
            style={{ background: 'color-mix(in srgb, var(--topic) 22%, transparent)' }}
          >
            {topicGlyph(topic.icon)}
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">
              {topic.title}
            </h1>
            <p className="text-sm text-muted">
              {topic.subtitle}
              {thesisSet === 'core' ? ' · Express (Kernthesen)' : ''}
            </p>
          </div>
        </div>

        {/* Phasen-Schritte */}
        <ol
          className={cx(
            'mb-6 flex flex-wrap items-center gap-1.5 text-xs sm:gap-2',
            worldOn && 'w-fit rounded-full bg-bg-2/55 px-3 py-2 ring-1 ring-white/10 backdrop-blur-md',
          )}
          aria-label="Fortschritt im Raum"
        >
          {steps.map((step, i) => {
            const active = phaseRank === step.rank;
            const passed = phaseRank > step.rank || phase === 'done';
            return (
              <li key={step.label} className="flex items-center gap-1.5 sm:gap-2">
                {i > 0 && <span aria-hidden="true" className="h-px w-3 bg-line sm:w-5" />}
                <span
                  aria-current={active ? 'step' : undefined}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ring-1 transition sm:px-3',
                    active
                      ? 'text-[#0b1020] ring-transparent'
                      : passed
                        ? 'bg-surface text-ink ring-line'
                        : 'text-muted ring-line',
                  )}
                  style={active ? { background: 'var(--topic)' } : undefined}
                >
                  {passed ? <span aria-hidden="true">✓</span> : <span aria-hidden="true">{i + 1}</span>}
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>

        <AnimatePresence mode="wait" initial={false}>
          {phase === 'intro' && (
            <motion.div key="intro" {...phaseMotion}>
              <IntroPlayer
                scenes={topic.intro.scenes}
                color={topic.color}
                autoplay
                onDone={handleIntroDone}
              />
            </motion.div>
          )}

          {phase === 'quiz' && currentQuiz && (
            <motion.div key={`quiz-${currentQuiz.id}`} {...phaseMotion}>
              {quizzes.length > 1 && (
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[var(--topic)]">
                  Wissensfrage {quizIndex + 1} von {quizzes.length}
                </p>
              )}
              <QuizCard quiz={currentQuiz} color={topic.color} onDone={handleQuizDone} />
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
              />
            </motion.div>
          )}

          {phase === 'weight' && (
            <motion.div key="weight" {...phaseMotion}>
              <section className="rounded-[var(--radius-card)] bg-bg-2/75 p-5 ring-1 ring-line backdrop-blur-md sm:p-7">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--topic)]">
                  Fast geschafft
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-ink sm:text-3xl">
                  Themengewichtung
                </h2>
                <p className="mt-2 leading-relaxed text-muted">
                  Du hast alle Thesen zu „{topic.title}“ beantwortet. Optional kannst du dieses Thema
                  für deine Auswertung stärker gewichten.
                </p>

                <button
                  type="button"
                  role="switch"
                  aria-checked={weighted}
                  onClick={() => toggleWeight(topic.id)}
                  className="mt-6 flex w-full items-center justify-between gap-4 rounded-2xl bg-bg-2/60 px-5 py-4 text-left ring-1 ring-line transition hover:bg-white/5"
                  style={
                    weighted
                      ? {
                          boxShadow: '0 0 0 1px var(--topic), 0 0 32px -14px var(--topic)',
                          background: 'color-mix(in srgb, var(--topic) 14%, transparent)',
                        }
                      : undefined
                  }
                >
                  <span>
                    <span className="block font-semibold text-ink">
                      Dieses Thema ist mir besonders wichtig
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      Zählt bei der Auswertung doppelt.
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
                    style={{ background: weighted ? 'var(--topic)' : 'rgba(255,255,255,0.16)' }}
                  >
                    <span
                      className={cx(
                        'absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all',
                        weighted ? 'left-6' : 'left-1',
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
                  >
                    <span aria-hidden="true">←</span> Zurück zu den Thesen
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    onClick={finishRoom}
                    style={{
                      background: 'var(--topic)',
                      color: '#0b1020',
                      boxShadow: '0 0 28px -8px var(--topic)',
                    }}
                  >
                    Raum abschließen <span aria-hidden="true">→</span>
                  </Button>
                </div>
              </section>
            </motion.div>
          )}

          {phase === 'done' && (
            <motion.div key="done" {...phaseMotion}>
              <TopicComplete topic={topic} nextTopic={nextTopic} allDone={allDone} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Page>
  );
}
