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
    title: 'Auswertung & Showdown',
    text: 'Du siehst, wie stark deine Antworten mit den Parteien übereinstimmen – getrennt nach Wahlprogramm und Abstimmungsverhalten. Im Plenarsaal tritt der Showdown als humorvoller Höhepunkt an.',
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
          'relative overflow-hidden pt-4 sm:pt-8 lg:pt-12',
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
              className="pointer-events-none absolute -right-40 -top-32 -z-10 h-[520px] w-[520px] rounded-full bg-accent/10 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-40 top-60 -z-10 h-[420px] w-[420px] rounded-full bg-sky/10 blur-3xl"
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
                'inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-accent ring-1 backdrop-blur-sm',
                worldOn ? 'bg-bg-2/70 ring-white/15' : 'bg-surface ring-line',
              )}
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_var(--color-accent)]" />
              Interaktiver Rundgang · {bundle.pack.title}
            </motion.p>

            <motion.h1
              {...fadeUp(0.06)}
              className="mt-5 font-display text-[2.6rem] font-semibold leading-[0.98] tracking-tight text-ink sm:text-6xl xl:text-7xl"
              style={worldOn ? { textShadow: '0 2px 6px rgba(0,0,0,0.8), 0 10px 38px rgba(0,0,0,0.7)' } : undefined}
            >
              Politik nicht nur lesen.
              <br />
              <span className="text-accent">Politik erleben.</span>
            </motion.h1>

            <motion.p
              {...fadeUp(0.12)}
              className={cx(
                'mt-5 max-w-xl text-lg leading-relaxed',
                worldOn ? 'text-ink/85' : 'text-muted',
              )}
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
                className="mt-6 flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] bg-accent/10 p-4 ring-1 ring-accent/30 backdrop-blur-md"
              >
                <TravelButtonLink to={resumePath} size="lg">
                  Weitermachen <span aria-hidden="true">→</span>
                </TravelButtonLink>
                <p className="text-sm text-ink/80">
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
            <motion.div {...fadeUp(0.22)} className="mt-6 grid gap-4 sm:grid-cols-2">
              <div
                className={cx(
                  'flex h-full flex-col rounded-[var(--radius-card)] p-5 ring-1 backdrop-blur-md transition hover:ring-white/25',
                  worldOn ? 'bg-bg-2/85 ring-white/12' : 'bg-surface ring-line',
                )}
              >
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">
                  Solo-Rundgang
                </p>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">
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
                          'rounded-2xl px-3 py-2.5 text-left ring-1 transition',
                          active
                            ? 'bg-accent/15 ring-accent/60'
                            : 'bg-bg-2/60 ring-line hover:bg-white/5',
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                          <span
                            aria-hidden="true"
                            className={cx(
                              'grid h-4 w-4 place-items-center rounded-full text-[9px]',
                              active ? 'bg-accent text-accent-ink' : 'bg-white/10 text-transparent',
                            )}
                          >
                            ✓
                          </span>
                          {opt.title}
                        </span>
                        <span className="mt-0.5 block whitespace-nowrap text-xs text-muted">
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
                  'flex h-full flex-col rounded-[var(--radius-card)] p-5 ring-1 backdrop-blur-md transition hover:ring-white/25',
                  worldOn ? 'bg-bg-2/85 ring-white/12' : 'bg-surface ring-line',
                )}
              >
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky">Gruppenspiel</p>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">
                  Gemeinsam im Raum: Präsentation am Beamer, alle stimmen anonym auf dem
                  Smartphone ab.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <TravelButtonLink to="/host" variant="secondary" className="w-full">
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
              className={cx(
                'mt-4 text-xs leading-relaxed',
                worldOn ? 'pl-24 text-ink/70' : 'text-muted',
              )}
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
              <motion.div
                {...(reduced
                  ? {}
                  : {
                      animate: { y: [0, -10, 0], rotate: [0, 0.5, 0] },
                      transition: { duration: 10, repeat: Infinity, ease: 'easeInOut' as const },
                    })}
              >
                <PlenaryDome className="h-auto w-full drop-shadow-[0_24px_60px_rgba(0,0,0,0.45)]" />
              </motion.div>

              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {[`${total} Themenräume`, 'Filmische Intros', 'Lokal gespeichert'].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full bg-surface px-3 py-1.5 text-xs font-medium text-muted ring-1 ring-line backdrop-blur-sm"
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
          worldOn && 'mt-6 rounded-[2.2rem] bg-bg/80 p-5 ring-1 ring-white/10 backdrop-blur-xl sm:p-8',
        )}
      >
        {/* In 3 Schritten */}
        <section aria-labelledby="how-title" className={worldOn ? '' : 'mt-20'}>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">So funktioniert’s</p>
          <h2
            id="how-title"
            className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl"
          >
            In drei Schritten zum Ergebnis.
          </h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <motion.li key={step.title} {...stepMotion(i)} className="h-full">
                <div
                  className={cx(
                    'flex h-full flex-col rounded-[var(--radius-card)] p-6 ring-1 backdrop-blur-md',
                    worldOn ? 'bg-bg-2/70 ring-white/10' : 'bg-surface ring-line',
                  )}
                >
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/15 font-display text-lg font-semibold text-accent ring-1 ring-accent/30">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 font-display text-xl font-semibold text-ink">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
                </div>
              </motion.li>
            ))}
          </ol>
        </section>

        {/* Keine Wahlempfehlung + Stand der Inhalte */}
        <section className="mt-16 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div role="note" className="rounded-[var(--radius-card)] bg-accent/10 p-6 ring-1 ring-accent/30">
            <h2 className="font-display text-2xl font-semibold text-ink">Keine Wahlempfehlung</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{bundle.pack.disclaimer}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Die Auswertung zeigt ausschließlich Übereinstimmungen mit dokumentierten Positionen aus
              Wahlprogrammen und namentlichen Abstimmungen. Sie ist keine Empfehlung, eine bestimmte
              Partei zu wählen.
            </p>
            <Link
              to="/methodik"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent underline-offset-4 hover:underline"
            >
              So funktioniert die Auswertung <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div
            className={cx(
              'rounded-[var(--radius-card)] p-6 ring-1 backdrop-blur-md',
              worldOn ? 'bg-bg-2/70 ring-white/10' : 'bg-surface ring-line',
            )}
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">Stand der Inhalte</p>
            <p className="mt-2 font-display text-xl font-semibold text-ink">{bundle.pack.title}</p>
            <p className="mt-1 text-sm text-muted">
              Zuletzt aktualisiert:{' '}
              <time dateTime={bundle.pack.updated}>{formatDate(bundle.pack.updated)}</time>
            </p>
            <p className="mt-0.5 text-xs text-muted">{bundle.pack.election}</p>
            <nav aria-label="Weitere Informationen" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <Link to="/methodik" className="text-muted underline-offset-4 hover:text-ink hover:underline">
                Methodik
              </Link>
              <Link to="/quellen" className="text-muted underline-offset-4 hover:text-ink hover:underline">
                Quellen
              </Link>
              <Link to="/datenschutz" className="text-muted underline-offset-4 hover:text-ink hover:underline">
                Datenschutz
              </Link>
            </nav>
          </div>
        </section>
      </div>
    </Page>
  );
}
