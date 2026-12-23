import { useMemo } from 'react';
import { Link } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { useContent } from '../lib/content';
import { useSolo } from '../lib/soloStore';
import { ButtonLink, Page } from '../ui';
import { PlenaryDome } from '../features/hall/PlenaryDome';
import {
  completedCount,
  formatDate,
  getNextSuggestion,
  getResumePath,
  getTourTopics,
  hasSoloProgress,
} from '../features/hall/tour';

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
    text: 'Du siehst, wie stark deine Antworten mit den Parteien übereinstimmen – getrennt nach Wahlprogramm und Abstimmungsverhalten. Im Showdown treten die Positionen spielerisch gegeneinander an.',
  },
];

export default function Landing() {
  const { bundle } = useContent();
  const reduced = useReducedMotion() ?? false;

  const answers = useSolo((s) => s.answers);
  const completedTopics = useSolo((s) => s.completedTopics);
  const quizPoints = useSolo((s) => s.quizPoints);
  const weights = useSolo((s) => s.weights);
  const tourOrder = useSolo((s) => s.tourOrder);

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
      {/* Hero */}
      <section className="relative overflow-hidden pt-4 sm:pt-8 lg:pt-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-32 -z-10 h-[520px] w-[520px] rounded-full bg-accent/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-40 top-60 -z-10 h-[420px] w-[420px] rounded-full bg-sky/10 blur-3xl"
        />

        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div>
            <motion.p
              {...fadeUp(0)}
              className="inline-flex items-center gap-2 rounded-full bg-surface px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-accent ring-1 ring-line backdrop-blur-sm"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_var(--color-accent)]" />
              Interaktiver Rundgang · {bundle.pack.title}
            </motion.p>

            <motion.h1
              {...fadeUp(0.06)}
              className="mt-5 font-display text-[2.6rem] font-semibold leading-[0.98] tracking-tight text-ink sm:text-6xl xl:text-7xl"
            >
              Politik nicht nur lesen.
              <br />
              <span className="text-accent">Politik erleben.</span>
            </motion.h1>

            <motion.p {...fadeUp(0.12)} className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              Ein virtueller Rundgang durch den Bundestag: In {total} Themenräumen schaust du dir
              kurze Einführungen an, beantwortest Wissensfragen und positionierst dich zu Thesen.
              Anschließend siehst du, wie deine Antworten zu den Parteien passen – ohne
              Wahlempfehlung.
            </motion.p>

            {hasProgress && (
              <motion.div
                {...fadeUp(0.18)}
                className="mt-6 flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] bg-accent/10 p-4 ring-1 ring-accent/30"
              >
                <ButtonLink to={resumePath} size="lg">
                  Weitermachen <span aria-hidden="true">→</span>
                </ButtonLink>
                <p className="text-sm text-muted">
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
              <div className="flex h-full flex-col rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line backdrop-blur-md transition hover:ring-white/25">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">
                  Solo-Rundgang
                </p>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">
                  Ohne Anmeldung, jederzeit und in deinem Tempo. Deine Antworten bleiben lokal auf
                  diesem Gerät.
                </p>
                <ButtonLink
                  to="/tour"
                  size="lg"
                  variant={hasProgress ? 'secondary' : 'primary'}
                  className="mt-4 w-full"
                >
                  Rundgang starten <span aria-hidden="true">→</span>
                </ButtonLink>
              </div>

              <div className="flex h-full flex-col rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line backdrop-blur-md transition hover:ring-white/25">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky">Gruppenspiel</p>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">
                  Gemeinsam im Raum: Präsentation am Beamer, alle stimmen anonym auf dem
                  Smartphone ab.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <ButtonLink to="/host" variant="secondary" className="w-full">
                    Host werden
                  </ButtonLink>
                  <ButtonLink to="/join" variant="secondary" className="w-full">
                    Beitreten
                  </ButtonLink>
                </div>
              </div>
            </motion.div>

            <motion.p {...fadeUp(0.28)} className="mt-4 text-xs leading-relaxed text-muted">
              Keine Wahlempfehlung. Die Inhalte dienen der politischen Orientierung; deine Meinung
              wird nicht bewertet.
            </motion.p>
          </div>

          {/* Kuppel-Illustration */}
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
              {[
                `${total} Themenräume`,
                'Filmische Intros',
                'Lokal gespeichert',
              ].map((chip) => (
                <span
                  key={chip}
                  className="rounded-full bg-surface px-3 py-1.5 text-xs font-medium text-muted ring-1 ring-line backdrop-blur-sm"
                >
                  {chip}
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* In 3 Schritten */}
      <section aria-labelledby="how-title" className="mt-20">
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
              <div className="flex h-full flex-col rounded-[var(--radius-card)] bg-surface p-6 ring-1 ring-line backdrop-blur-md">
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

        <div className="rounded-[var(--radius-card)] bg-surface p-6 ring-1 ring-line backdrop-blur-md">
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
    </Page>
  );
}
