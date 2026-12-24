import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { selectTheses } from '@wk/protocol';
import { useContent } from '../lib/content';
import { useSolo } from '../lib/soloStore';
import { Page, cx } from '../ui';
import { PlenaryDome } from '../features/hall/PlenaryDome';
import {
  completedCount,
  formatDate,
  getNextSuggestion,
  getResumePath,
  getTourTopics,
  hasSoloProgress,
} from '../features/hall/tour';
import { useStation, useWorld } from '../features/world3d/store';
import { TravelButtonLink } from '../features/world3d/TravelLink';

const STEPS = [
  {
    title: 'Raum öffnen',
    text: 'In der Eingangshalle wählst du einen Themenraum. Die Reihenfolge bestimmst du selbst – jede Tür steht offen.',
  },
  {
    title: 'Einführung, Quiz & Thesen',
    text: 'Kurze filmische Szenen führen ins Thema ein. Danach beantwortest du Fakten- und Schätzfragen (ohne Einfluss auf dein Ergebnis) und positionierst dich zu Thesen auf einer 5er-Skala.',
  },
  {
    title: 'Auswertung & Wahlkampf',
    text: 'Du siehst, wie stark deine Antworten mit den Parteien übereinstimmen – getrennt nach Wahlprogramm und Abstimmungsverhalten. Im Plenarsaal wartet zum Abschluss der Wahlkampf als humorvoller Höhepunkt.',
  },
];

export default function Landing() {
  useStation({ kind: 'entrance' });

  const { bundle } = useContent();
  const reduced = useReducedMotion() ?? false;

  // Lesbarkeits-Verlauf auf der 3D-Ebene nur auf der Startseite (siehe world.css)
  useEffect(() => {
    document.documentElement.classList.add('wk-landing');
    return () => document.documentElement.classList.remove('wk-landing');
  }, []);
  const worldOn = useWorld((s) => s.enabled);

  const answers = useSolo((s) => s.answers);
  const completedTopics = useSolo((s) => s.completedTopics);
  const quizPoints = useSolo((s) => s.quizPoints);
  const weights = useSolo((s) => s.weights);
  const tourOrder = useSolo((s) => s.tourOrder);
  const thesisSet = useSolo((s) => s.thesisSet);
  const setThesisSet = useSolo((s) => s.setThesisSet);

  const ordered = useMemo(() => getTourTopics(bundle, tourOrder), [bundle, tourOrder]);
  const total = bundle.topics.length;
  const completed = completedCount(bundle, completedTopics);
  const allDone = total > 0 && completed >= total;
  const suggestion = useMemo(
    () => getNextSuggestion(bundle, ordered, completedTopics),
    [bundle, ordered, completedTopics],
  );
  const hasProgress =
    hasSoloProgress(answers, completedTopics, quizPoints) || Object.keys(weights).length > 0;
  const resumePath = useMemo(
    () => getResumePath(bundle, ordered, completedTopics, answers, quizPoints),
    [bundle, ordered, completedTopics, answers, quizPoints],
  );

  // Thesenanzahl & Richtwert-Dauer je Umfang (Komplett = alle Thesen, Express = Kernthesen).
  // Richtwert ~50 s pro These inkl. Intro-/Quizanteil.
  const { allCount, coreCount, allMinutes, coreMinutes } = useMemo(() => {
    let all = 0;
    let core = 0;
    for (const t of bundle.topics) {
      all += selectTheses(bundle, t, 'all').length;
      core += selectTheses(bundle, t, 'core').length;
    }
    return {
      allCount: all,
      coreCount: core,
      allMinutes: Math.max(1, Math.round(all * 0.82)),
      coreMinutes: Math.max(1, Math.round(core * 0.82)),
    };
  }, [bundle]);

  const fadeUp = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 22 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.65, delay, ease: 'easeOut' as const },
        };

  const stepMotion = (i: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 20 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, margin: '-40px' },
          transition: { duration: 0.5, delay: i * 0.08, ease: 'easeOut' as const },
        };

  return (
    <Page wide className="pb-16">
      {/* Hero – bei aktiver 3D-Welt als Overlay über dem Vorplatz */}
      <section
        data-world-block
        className={cx(
          'relative overflow-hidden pt-4 sm:pt-8 lg:pt-10',
          worldOn && 'flex min-h-[calc(100dvh-8rem)] flex-col justify-center pb-10 pt-2 sm:pt-4 lg:pt-4',
        )}
      >
        {worldOn && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-24 bg-gradient-to-t from-bg/85 to-transparent"
            />
          </>
        )}
        {!worldOn && (
          <>
            <div
              aria-hidden="true"
              className="wk-halftone pointer-events-none absolute -right-10 -top-10 -z-10 h-72 w-72 rotate-6 opacity-70"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-32 -top-24 -z-10 h-[460px] w-[460px] rounded-full bg-accent/10 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-40 top-60 -z-10 h-[420px] w-[420px] rounded-full bg-accent/[0.05] blur-3xl"
            />
          </>
        )}

        <div
          className={cx(
            'relative z-10 grid items-center gap-10',
            worldOn ? 'lg:grid-cols-[minmax(0,42rem)_1fr]' : 'lg:grid-cols-[1.05fr_0.95fr] lg:gap-12',
          )}
        >
          <div>
            <motion.p
              {...fadeUp(0)}
              className={cx(
                'inline-flex items-center gap-2.5 rounded-full border-2 px-3.5 py-1.5 text-[0.68rem] font-bold uppercase tracking-[0.14em] backdrop-blur-sm',
                worldOn
                  ? 'border-accent/80 bg-bg/85 text-accent'
                  : 'border-ink bg-surface text-accent shadow-[2px_2px_0_0_var(--color-ink)]',
              )}
            >
              <span aria-hidden="true" className="wk-tape h-3 w-6 rounded-[2px]" />
              Wahlkampf<span className="hidden sm:inline"> · Interaktiver Rundgang</span> ·{' '}
              {bundle.pack.title}
            </motion.p>

            <motion.h1
              {...fadeUp(0.06)}
              className="mt-4 font-display text-[2.5rem] font-normal uppercase leading-[0.94] tracking-wide text-ink sm:text-[3.7rem] lg:text-[4.05rem] xl:text-[4.35rem]"
              style={
                worldOn
                  ? { textShadow: '0 2px 0 rgba(0,0,0,0.55), 0 10px 38px rgba(0,0,0,0.6)' }
                  : undefined
              }
            >
              Politik nicht nur lesen.
              <br />
              <span className="wk-highlight mt-1.5 inline-block -rotate-[1.2deg] px-2 pb-0.5 pt-1 text-accent-ink sm:px-3">
                Politik erleben.
              </span>
            </motion.h1>

            <motion.p
              {...fadeUp(0.12)}
              className={cx('mt-4 max-w-xl text-base leading-relaxed sm:text-lg', worldOn ? 'text-ink/90' : 'text-muted')}
              style={worldOn ? { textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 5px 22px rgba(0,0,0,0.75)' } : undefined}
            >
              Ein virtueller Rundgang durch den Bundestag: In {total} Themenräumen schaust du dir
              kurze Einführungen an, beantwortest Wissensfragen und positionierst dich zu Thesen.
              Anschließend siehst du, wie deine Antworten zu den Parteien passen – ohne
              Wahlempfehlung.
            </motion.p>

            {hasProgress && (
              <motion.div
                {...fadeUp(0.18)}
                className="mt-5 flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border-2 border-accent/60 bg-accent/10 p-4 backdrop-blur-md"
              >
                <TravelButtonLink to={resumePath} size="lg">
                  Weitermachen <span aria-hidden="true">→</span>
                </TravelButtonLink>
                <p className="text-sm text-ink/85">
                  {allDone
                    ? 'Dein Rundgang ist vollständig – zur Auswertung.'
                    : suggestion
                      ? `Weiter mit „${suggestion.title}“ · `
                      : 'Fortschritt fortsetzen · '}
                  {!allDone && `${completed} von ${total} Räumen abgeschlossen`}
                </p>
              </motion.div>
            )}

            {/* Die zwei großen CTAs */}
            <motion.div {...fadeUp(0.22)} className="mt-5 grid gap-4 sm:grid-cols-2">
              <div
                className={cx(
                  'relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] p-5 pt-6 sm:p-5 sm:pt-6 xl:p-6 xl:pt-6',
                  worldOn ? 'wk-poster-panel' : 'wk-card',
                )}
              >
                <span aria-hidden="true" className="wk-tape absolute inset-x-0 top-0 h-2" />
                <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-accent">Solo-Rundgang</p>
                <p className="mt-1 font-display text-3xl uppercase leading-none tracking-[0.04em] text-ink">
                  Ring frei.
                </p>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">
                  Ohne Anmeldung, jederzeit und in deinem Tempo. Deine Antworten bleiben lokal auf
                  diesem Gerät.
                </p>

                <div
                  role="group"
                  aria-label="Umfang des Solo-Rundgangs"
                  className="mt-4 grid gap-2 sm:grid-cols-2"
                >
                  {(
                    [
                      { set: 'all', title: 'Komplett', count: allCount, minutes: allMinutes, unit: 'Thesen' },
                      { set: 'core', title: 'Express', count: coreCount, minutes: coreMinutes, unit: 'Kernthesen' },
                    ] as const
                  ).map((opt) => {
                    const active = thesisSet === opt.set;
                    return (
                      <button
                        key={opt.set}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setThesisSet(opt.set)}
                        className={cx(
                          'rounded-xl border-2 px-3 py-2.5 text-left transition',
                          active
                            ? 'border-ink bg-accent text-accent-ink shadow-[3px_3px_0_0_var(--color-ink)]'
                            : 'border-ink/30 bg-surface hover:border-ink/70 hover:bg-surface-2',
                        )}
                      >
                        <span
                          className={cx(
                            'flex items-center gap-1.5 text-sm font-bold',
                            active ? 'text-accent-ink' : 'text-ink',
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cx(
                              'grid h-4 w-4 place-items-center rounded-full text-[9px]',
                              active ? 'bg-accent-ink text-accent' : 'bg-white/10 text-transparent',
                            )}
                          >
                            ✓
                          </span>
                          {opt.title}
                        </span>
                        <span
                          className={cx(
                            'mt-0.5 block whitespace-nowrap text-xs',
                            active ? 'text-accent-ink/80' : 'text-muted',
                          )}
                        >
                          {opt.count} {opt.unit} · ~{opt.minutes} min
                        </span>
                      </button>
                    );
                  })}
                </div>

                <TravelButtonLink
                  to="/tour"
                  size="lg"
                  variant={hasProgress ? 'secondary' : 'primary'}
                  className="mt-4 w-full"
                >
                  Rundgang starten <span aria-hidden="true">→</span>
                </TravelButtonLink>
              </div>

              <div
                className={cx(
                  'relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] p-5 pt-6 sm:p-5 sm:pt-6 xl:p-6 xl:pt-6',
                  worldOn ? 'wk-poster-panel' : 'wk-card',
                )}
              >
                <span aria-hidden="true" className="wk-tape absolute inset-x-0 top-0 h-2" />
                <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-sky">Gruppenspiel</p>
                <p className="mt-1 font-display text-3xl uppercase leading-none tracking-[0.04em] text-ink">
                  Alle im Ring.
                </p>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">
                  Gemeinsam im Raum: Präsentation am Beamer, alle stimmen anonym auf dem
                  Smartphone ab.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <TravelButtonLink to="/host" variant="secondary" className="w-full whitespace-nowrap">
                    Host werden
                  </TravelButtonLink>
                  <TravelButtonLink to="/join" variant="secondary" className="w-full">
                    Beitreten
                  </TravelButtonLink>
                </div>
              </div>
            </motion.div>

            <motion.p
              {...fadeUp(0.28)}
              className={cx('mt-4 text-xs leading-relaxed', worldOn ? 'pl-24 text-ink/75' : 'text-muted')}
              style={worldOn ? { textShadow: '0 1px 3px rgba(0,0,0,0.9)' } : undefined}
            >
              Keine Wahlempfehlung. Die Inhalte dienen der politischen Orientierung; deine Meinung
              wird nicht bewertet.
            </motion.p>
          </div>

          {/* Kuppel-Illustration (nur im 2D-Fallback; bei 3D zeigt die Szene die echte Kuppel) */}
          {!worldOn && (
            <motion.div
              className="relative mx-auto w-full max-w-[560px]"
              {...(reduced
                ? {}
                : {
                    initial: { opacity: 0, scale: 0.94 },
                    animate: { opacity: 1, scale: 1 },
                    transition: { duration: 0.9, ease: 'easeOut' as const },
                  })}
            >
              <div
                aria-hidden="true"
                className="absolute inset-10 -z-10 rounded-full bg-accent/15 blur-3xl"
              />
              <div className="wk-card relative rounded-[var(--radius-card)] p-4 pt-7 sm:p-6 sm:pt-8">
                <span
                  aria-hidden="true"
                  className="wk-tape absolute -top-2.5 left-1/2 z-10 h-5 w-28 -translate-x-1/2 -rotate-2 rounded-[2px] shadow-[2px_2px_0_0_rgba(0,0,0,0.45)]"
                />
                <div aria-hidden="true" className="wk-halftone absolute inset-0 rounded-[var(--radius-card)] opacity-40" />
                <motion.div
                  className="relative"
                  {...(reduced
                    ? {}
                    : {
                        animate: { y: [0, -10, 0], rotate: [0, 0.5, 0] },
                        transition: { duration: 10, repeat: Infinity, ease: 'easeInOut' as const },
                      })}
                >
                  <PlenaryDome className="h-auto w-full drop-shadow-[0_24px_60px_rgba(0,0,0,0.45)]" />
                </motion.div>
              </div>

              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {[`${total} Themenräume`, 'Filmische Intros', 'Lokal gespeichert'].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border-2 border-ink bg-surface px-3.5 py-1.5 text-[0.7rem] font-bold uppercase tracking-[0.1em] text-ink shadow-[2px_2px_0_0_var(--color-ink)]"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </section>

      {/* Unterer Seitenbereich – über der 3D-Welt als dunkle Glasfläche lesbar */}
      <div
        data-world-block
        className={cx(
          worldOn && 'mt-6 rounded-[2rem] border-2 border-line bg-bg/85 p-5 backdrop-blur-xl sm:p-8',
        )}
      >
        {/* In 3 Schritten */}
        <section aria-labelledby="how-title" className={worldOn ? '' : 'mt-20'}>
          <p className="inline-flex items-center gap-2.5 text-[0.7rem] font-bold uppercase tracking-[0.18em] text-accent">
            <span aria-hidden="true" className="wk-tape h-3 w-6 rounded-[2px]" />
            So läuft dein Rundgang
          </p>
          <h2
            id="how-title"
            className="mt-2 flex flex-wrap items-center gap-3 font-display text-3xl font-normal uppercase leading-[1.02] tracking-[0.04em] text-ink sm:text-4xl"
          >
            In drei Runden zum Ergebnis.
            <span aria-hidden="true" className="wk-burst h-16 w-16 -rotate-6 text-xl leading-none sm:h-20 sm:w-20 sm:text-2xl">
              Zack!
            </span>
          </h2>
          <ol className="mt-6 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, i) => {
              const burstColors = ['var(--color-pop-yellow)', 'var(--color-pop-cyan)', 'var(--color-pop-magenta)'];
              return (
                <motion.li key={step.title} {...stepMotion(i)} className="h-full">
                  <div
                    className={cx(
                      'relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] p-6 pt-7',
                      worldOn ? 'wk-poster-panel' : 'wk-card',
                    )}
                  >
                    <span aria-hidden="true" className="wk-tape absolute inset-x-0 top-0 h-2" />
                    <div className="flex items-center gap-3">
                      <span
                        className="wk-burst h-12 w-12 shrink-0 text-xl leading-none"
                        style={{ background: burstColors[i % 3], transform: `rotate(${i % 2 === 0 ? -5 : 4}deg)` }}
                        aria-hidden="true"
                      >
                        0{i + 1}
                      </span>
                      <span className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-muted">
                        Runde {i + 1}
                      </span>
                    </div>
                    <h3 className="mt-3 font-display text-2xl uppercase leading-tight tracking-[0.03em] text-ink">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
                  </div>
                </motion.li>
              );
            })}
          </ol>
        </section>

        {/* Keine Wahlempfehlung + Stand der Inhalte */}
        <section className="mt-16 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <div role="note" className="wk-sheet wk-bubble relative p-6 sm:p-7">
            <span
              aria-hidden="true"
              className="wk-tape absolute -top-2.5 left-7 h-5 w-24 -rotate-2 rounded-[2px]"
            />
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-paper-ink/65">
              Fair bleibt fair
            </p>
            <h2 className="mt-1 font-display text-3xl font-normal uppercase leading-none tracking-[0.04em] text-paper-ink">
              Keine Wahlempfehlung
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-paper-ink/85">{bundle.pack.disclaimer}</p>
            <p className="mt-2 text-sm leading-relaxed text-paper-ink/85">
              Die Auswertung zeigt ausschließlich Übereinstimmungen mit dokumentierten Positionen aus
              Wahlprogrammen und namentlichen Abstimmungen. Sie ist keine Empfehlung, eine bestimmte
              Partei zu wählen.
            </p>
            <Link
              to="/methodik"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-paper-ink underline decoration-2 underline-offset-4 transition hover:decoration-paper-ink/50"
            >
              So funktioniert die Auswertung <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div
            className={cx(
              'relative overflow-hidden rounded-[var(--radius-card)] p-6',
              worldOn ? 'wk-poster-panel' : 'wk-card',
            )}
          >
            <span aria-hidden="true" className="wk-tape absolute inset-x-0 top-0 h-2" />
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-muted">Stand der Inhalte</p>
            <p className="mt-1.5 font-display text-2xl uppercase leading-none tracking-[0.04em] text-ink">
              {bundle.pack.title}
            </p>
            <p className="mt-2 text-sm text-muted">
              Zuletzt aktualisiert:{' '}
              <time dateTime={bundle.pack.updated}>{formatDate(bundle.pack.updated)}</time>
            </p>
            <p className="mt-0.5 text-xs text-muted">{bundle.pack.election}</p>
            <nav aria-label="Weitere Informationen" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <Link to="/methodik" className="font-semibold text-accent underline-offset-4 hover:underline">
                Methodik
              </Link>
              <Link to="/quellen" className="font-semibold text-accent underline-offset-4 hover:underline">
                Quellen
              </Link>
              <Link to="/datenschutz" className="font-semibold text-accent underline-offset-4 hover:underline">
                Datenschutz
              </Link>
            </nav>
          </div>
        </section>
      </div>
    </Page>
  );
}
