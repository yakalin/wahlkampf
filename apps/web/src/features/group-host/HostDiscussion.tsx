/**
 * Diskussionsphase des Gruppen-Hosts (2D-Ansicht und 3D-Raum-Panel).
 *
 * Runde 12: Gestufte Moderationshilfe. Die Unterschritte (Leitfrage/Positionslinie →
 * Argumentpaare → Rollenkarten) werden mit derselben Taste wie das Intro durchblättert
 * (`hostDiscussionController`, `routes/Host.tsx`). „Alles zeigen“ blendet alle Schritte
 * auf einmal ein; der nächste Tastendruck schaltet die Session weiter. Timer, Methode
 * und Inhalt (Einfache Sprache über `useContent`) laufen unabhängig von den Teilschritten.
 *
 * Datenschutz: Die Verteilungs-Erinnerung kommt aus `aggregate.distributions` und
 * erscheint nur, wenn der Eintrag nicht `suppressed` ist (k-Anonymität). Keine Namen.
 */
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ANSWER_OPTIONS, toArgument, type Perspective, type Thesis } from '@wk/content-schema';
import type { Distribution } from '@wk/matching';
import type { Phase } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { ANSWER_COLOR, KindBadge, SourceRef, cx } from '../../ui';
import { useWorld } from '../world3d/store';
import { useHostStore } from './hostStore';
import { formatClock, useCountdown } from './useCountdown';
import {
  DISCUSSION_METHODS,
  buildDiscussionPlan,
  discussionDistribution,
  hostDiscussionController,
  revealedArguments,
  type DiscussionController,
  type DiscussionMethod,
  type DiscussionPlan,
} from './discussionControl';

type DiscussionPhase = Extract<Phase, { type: 'discussion' }>;

const ORDER = [2, 1, 0, -1, -2] as const;

const SIDE_META = {
  pro: { label: 'Dafür', sign: '+', heading: 'text-[var(--color-ans-p2)]', mark: '✓' },
  contra: { label: 'Dagegen', sign: '−', heading: 'text-[var(--color-ans-m2)]', mark: '✕' },
} as const;

function StepBadge({ children }: { children: ReactNode }) {
  return (
    <span className="wk-sticker inline-flex items-center rounded-md px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.16em]">
      {children}
    </span>
  );
}

function DistributionReminder({
  distribution,
  compact,
  minimal = false,
}: {
  distribution: Distribution;
  compact: boolean;
  minimal?: boolean;
}) {
  const counts = distribution.counts;
  const answered = ORDER.reduce<number>(
    (sum, v) => sum + counts[String(v) as keyof typeof counts],
    0,
  );
  if (answered === 0) return null;
  const parts = ORDER.map((v) => {
    const opt = ANSWER_OPTIONS.find((o) => o.value === v);
    const count = counts[String(v) as keyof typeof counts];
    return `${opt?.label ?? v}: ${Math.round((count / answered) * 100)} Prozent`;
  });

  return (
    <div
      data-testid="discussion-distribution"
      className={cx(
        'rounded-xl border-2 border-ink/70 bg-surface shadow-[2px_2px_0_0_rgba(26,20,14,0.25)]',
        minimal ? 'mt-1.5 p-1.5' : compact ? 'mt-2 p-2' : 'mt-4 max-w-2xl p-3',
      )}
    >
      <div
        className={cx(
          'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 font-bold uppercase tracking-[0.14em] text-muted',
          minimal ? 'text-[0.55rem]' : 'text-[0.64rem]',
        )}
      >
        <span>So hat die Gruppe vorhin abgestimmt</span>
        <span className="tabular-nums">{answered} Antworten</span>
      </div>
      <div
        role="img"
        aria-label={`Erinnerung an die Verteilung der Gruppe: ${parts.join(', ')}`}
        className={cx(
          'flex w-full overflow-hidden rounded-full border-2 border-ink bg-surface-2',
          minimal ? 'mt-1 h-3' : 'mt-1.5',
          compact ? (minimal ? '' : 'h-3.5') : 'h-6',
        )}
      >
        {ORDER.map((v) => {
          const count = counts[String(v) as keyof typeof counts];
          if (count <= 0) return null;
          const opt = ANSWER_OPTIONS.find((o) => o.value === v);
          return (
            <div
              key={v}
              className="h-full"
              style={{ width: `${(count / answered) * 100}%`, background: ANSWER_COLOR[v] }}
              title={`${opt?.label ?? v}: ${count}`}
            />
          );
        })}
      </div>
      {!minimal && (
        <div className="mt-1 flex justify-between gap-2 text-[0.56rem] font-bold uppercase tracking-wide text-muted">
          <span>Stimme voll zu</span>
          <span className="text-right">Stimme gar nicht zu</span>
        </div>
      )}
    </div>
  );
}

function QuestionStep({
  questions,
  distribution,
  compact,
  overview = false,
}: {
  questions: string[];
  distribution: Distribution | null;
  compact: boolean;
  overview?: boolean;
}) {
  const first = questions[0];
  const dense = compact || overview;
  return (
    <section data-testid="discussion-question" aria-label={first ? 'Leitfrage' : 'Diskussionsimpuls'}>
      {first ? (
        <>
          <StepBadge>Leitfrage</StepBadge>
          <p
            className={cx(
              'mt-1.5 font-semibold leading-snug text-ink',
              compact
                ? overview
                  ? 'text-sm leading-[1.3] sm:text-base 2xl:text-lg'
                  : 'text-[1.4rem] sm:text-[1.55rem]'
                : overview
                  ? 'text-base leading-[1.3] md:text-lg'
                  : 'text-2xl md:text-4xl',
            )}
          >
            {first}
          </p>
          {questions.length > 1 && (
            <ul
              className={cx(
                'space-y-1 border-t-2 border-dashed border-ink/25',
                overview
                  ? compact
                    ? 'mt-1 pt-1'
                    : 'mt-1.5 pt-1.5'
                  : dense
                    ? 'mt-2 pt-2'
                    : 'mt-2.5 space-y-1.5 pt-2.5',
              )}
            >
              {questions.slice(1).map((q, i) => (
                <li
                  key={i}
                  className={cx(
                    'flex gap-2 font-medium leading-snug text-ink/80',
                    compact
                      ? overview
                        ? 'text-[0.65rem] sm:text-xs'
                        : 'text-sm sm:text-[0.95rem]'
                      : overview
                        ? 'text-xs md:text-sm'
                        : 'text-lg md:text-xl',
                  )}
                >
                  <span aria-hidden="true" className="font-bold text-accent">
                    {i + 2}.
                  </span>
                  <span>{q}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className="rounded-2xl bg-accent/10 p-3 ring-1 ring-accent/40 md:p-4">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent md:text-sm">
            Diskussionsimpuls
          </p>
          <p
            className={cx(
              'mt-1.5 font-semibold leading-snug text-ink',
              compact
                ? overview
                  ? 'text-xs leading-[1.3] sm:text-sm'
                  : 'text-base sm:text-lg'
                : overview
                  ? 'text-sm md:text-base'
                  : 'text-xl md:text-2xl',
            )}
          >
            Welche Argumente überzeugen euch – und welche Bedenken habt ihr? Vergleicht eure
            Einschätzungen in der Gruppe.
          </p>
        </div>
      )}
      {distribution && (
        <DistributionReminder
          distribution={distribution}
          compact={dense}
          minimal={compact && overview}
        />
      )}
    </section>
  );
}

function LineStep({
  question,
  compact,
  overview = false,
}: {
  question?: string;
  compact: boolean;
  overview?: boolean;
}) {
  const dense = compact || overview;
  return (
    <section data-testid="discussion-line" aria-label="Positionslinie">
      <StepBadge>Positionslinie</StepBadge>
      <div className={overview ? 'mt-2' : 'mt-3'}>
        <div className="flex items-end justify-between gap-3">
          <span
            className={cx(
              'font-bold leading-tight text-[var(--color-ans-p2)]',
              dense ? 'text-sm sm:text-base' : 'text-lg md:text-xl',
            )}
          >
            Stimme voll zu
          </span>
          <span
            className={cx(
              'text-right font-bold leading-tight text-[var(--color-ans-m2)]',
              dense ? 'text-sm sm:text-base' : 'text-lg md:text-xl',
            )}
          >
            Stimme gar nicht zu
          </span>
        </div>
        <div
          role="img"
          aria-label="Positionslinie: Stimme voll zu bis Stimme gar nicht zu"
          className={cx(
            'relative mt-2 w-full rounded-full border-[3px] border-ink shadow-[3px_3px_0_0_#1a140e]',
            dense ? 'h-5 sm:h-6' : 'h-8',
          )}
          style={{
            background:
              'linear-gradient(90deg, var(--color-ans-p2) 0%, var(--color-ans-0) 50%, var(--color-ans-m2) 100%)',
          }}
        >
          <span className="pointer-events-none absolute inset-0 flex items-center justify-between px-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} aria-hidden="true" className="block h-2 w-px bg-ink/40" />
            ))}
          </span>
        </div>
      </div>
      {!overview && (
        <p
          className={cx(
            'mt-3 font-semibold leading-snug text-ink',
            compact ? 'text-base sm:text-lg' : 'text-xl md:text-2xl',
          )}
        >
          Stellt euch im Raum auf die Linie – je nachdem, wie sehr ihr der These zustimmt. Tauscht
          kurz aus, warum ihr dort steht.
        </p>
      )}
      {question && (
        <p
          className={cx(
            'rounded-xl bg-surface px-3 py-2 font-medium leading-snug ring-1 ring-line',
            overview ? 'mt-2' : 'mt-2.5',
            dense ? 'text-sm sm:text-base' : 'text-lg md:text-xl',
          )}
        >
          <span className="mr-1.5 font-bold uppercase tracking-wide text-accent">Leitfrage:</span>
          {question}
        </p>
      )}
    </section>
  );
}

function ArgumentCard({
  arg,
  side,
  compact,
  reduced,
  overview = false,
}: {
  arg: ReturnType<typeof toArgument>;
  side: 'pro' | 'contra';
  compact: boolean;
  reduced: boolean;
  overview?: boolean;
}) {
  const meta = SIDE_META[side];
  const dense = compact || overview;
  return (
    <motion.li
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.22, ease: 'easeOut' }}
      className={cx(
        'rounded-xl border-2 border-ink bg-surface shadow-[2px_2px_0_0_rgba(26,20,14,0.25)]',
        compact && overview
          ? 'p-1'
          : overview
            ? 'p-2'
            : compact
              ? 'p-2'
              : 'p-2.5 md:p-3',
      )}
    >
      <div className="flex gap-2">
        <span aria-hidden="true" className={cx('mt-0.5 shrink-0 font-bold', meta.heading)}>
          {meta.sign}
        </span>
        <div className="min-w-0">
          <p
            className={cx(
              'font-medium text-ink',
              compact
                ? overview
                  ? 'text-[0.68rem] leading-[1.25] sm:text-xs 2xl:text-sm'
                  : 'text-[0.98rem] leading-[1.32] sm:text-[1.05rem] 2xl:text-[1.15rem]'
                : overview
                  ? 'text-sm leading-snug md:text-base'
                  : 'text-lg leading-snug md:text-2xl',
            )}
          >
            {arg.text}
          </p>
          {(arg.kind || arg.source) && (
            <div className={cx('flex flex-wrap items-center gap-1.5', dense ? 'mt-1' : 'mt-1.5')}>
              {arg.kind && <KindBadge kind={arg.kind} />}
              {arg.source && <SourceRef id={arg.source} />}
            </div>
          )}
        </div>
      </div>
    </motion.li>
  );
}

function ArgumentsBlock({
  thesis,
  plan,
  visible,
  compact,
  reduced,
  stepLabel,
  overview = false,
  singleColumn = false,
}: {
  thesis: Thesis | undefined;
  plan: DiscussionPlan;
  visible: { pro: number[]; contra: number[] };
  compact: boolean;
  reduced: boolean;
  stepLabel?: string;
  overview?: boolean;
  /** Im schmalen 3D-Überblick: Dafür/Dagegen untereinander statt nebeneinander */
  singleColumn?: boolean;
}) {
  const firstId = useId();
  const secondId = useId();
  const dense = compact || overview;
  const sideOrder: Array<'pro' | 'contra'> =
    plan.firstSide === 'pro' ? ['pro', 'contra'] : ['contra', 'pro'];
  const argsOf = (side: 'pro' | 'contra') => (side === 'pro' ? thesis?.pro : thesis?.contra) ?? [];

  return (
    <section data-testid="discussion-arguments" aria-label="Argumente">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StepBadge>Argumente</StepBadge>
        {stepLabel && (
          <span
            data-testid="discussion-arguments-progress"
            className="text-xs font-bold uppercase tracking-[0.12em] text-muted"
          >
            {stepLabel}
          </span>
        )}
      </div>
      <div
        className={cx(
          'grid',
          singleColumn ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2',
          dense
            ? compact && overview
              ? 'mt-1 gap-1'
              : overview
                ? 'mt-1.5 gap-1.5'
                : 'mt-2 gap-2'
            : 'mt-2.5 gap-2.5 md:gap-3',
        )}
      >
        {sideOrder.map((side, col) => {
          const meta = SIDE_META[side];
          const indices = side === 'pro' ? visible.pro : visible.contra;
          const source = argsOf(side);
          return (
            <section key={side} aria-labelledby={col === 0 ? firstId : secondId} className="min-w-0">
              <h3
                id={col === 0 ? firstId : secondId}
                className={cx(
                  'flex items-center gap-1.5 font-display font-semibold leading-none',
                  overview ? 'mb-0.5' : 'mb-1.5',
                  compact
                    ? overview
                      ? 'text-xs sm:text-[0.8rem]'
                      : 'text-base sm:text-[1.05rem]'
                    : overview
                      ? 'text-sm md:text-base'
                      : 'text-lg sm:text-xl',
                  meta.heading,
                )}
              >
                <span aria-hidden="true">{meta.mark}</span> {meta.label}
              </h3>
              <ul
                className={cx(
                  compact && overview
                    ? 'space-y-0.5'
                    : overview
                      ? 'space-y-1.5'
                      : dense
                        ? 'space-y-1.5'
                        : 'space-y-2',
                )}
              >
                {indices.map((index) => {
                  const raw = source[index];
                  if (raw === undefined) return null;
                  return (
                    <ArgumentCard
                      key={`${side}-${index}`}
                      arg={toArgument(raw)}
                      side={side}
                      compact={compact}
                      reduced={reduced}
                      overview={overview}
                    />
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

function PerspectivesBlock({
  perspectives,
  compact,
  overview = false,
}: {
  perspectives: readonly Perspective[];
  compact: boolean;
  overview?: boolean;
}) {
  if (perspectives.length === 0) return null;
  const dense = compact || overview;
  return (
    <section data-testid="discussion-perspectives" aria-label="Perspektivwechsel">
      <StepBadge>Perspektivwechsel</StepBadge>
      {!(compact && overview) && (
        <p
          className={cx(
            'font-medium leading-snug text-muted',
            overview
              ? 'mt-1.5 text-xs sm:text-sm'
              : dense
                ? 'mt-2 text-sm sm:text-[0.95rem]'
                : 'mt-2 text-lg md:text-xl',
          )}
        >
          Schlüpft in eine andere Rolle: Wie würdet ihr aus dieser Sicht argumentieren?
        </p>
      )}
      {/* Wichtig: `grid` mit !-Spaltenzahl, damit die Host-Verteilungsregel (`ul.grid` im
          3D-Panel) die Rollenkarten nicht auf fünf Spalten drückt. */}
      <ul
        className={cx(
          'grid grid-cols-1!',
          overview ? (compact ? '' : 'sm:grid-cols-2!') : 'sm:grid-cols-2!',
          overview
            ? compact
              ? 'mt-1 gap-1'
              : 'mt-1.5 gap-1.5'
            : dense
              ? 'mt-2 gap-2'
              : 'mt-2.5 gap-2.5',
        )}
      >
        {perspectives.map((p, i) =>
          overview ? (
            <li
              key={i}
              className={cx(
                'rounded-lg border-2 border-ink bg-surface leading-snug shadow-[2px_2px_0_0_rgba(26,20,14,0.2)]',
                compact
                  ? 'px-1.5 py-0.5 text-[0.65rem] leading-[1.25] sm:text-xs 2xl:text-[0.8rem]'
                  : 'px-2 py-1.5 text-xs md:text-sm',
              )}
            >
              <span className="font-semibold text-ink">{p.role}:</span>{' '}
              <span className="text-ink/85">{p.prompt}</span>
            </li>
          ) : (
            <li
              key={i}
              className={cx(
                'rounded-xl border-2 border-ink bg-surface shadow-[3px_3px_0_0_#1a140e]',
                dense ? 'p-2.5' : 'p-3',
              )}
            >
              <p className="text-[0.6rem] font-bold uppercase tracking-[0.16em] text-accent">
                Rolle {i + 1}
              </p>
              <p
                className={cx(
                  'mt-0.5 font-semibold leading-snug text-ink',
                  compact
                    ? 'text-base sm:text-[1.05rem] 2xl:text-[1.15rem]'
                    : 'text-xl md:text-2xl',
                )}
              >
                {p.role}
              </p>
              <p
                className={cx(
                  'mt-1 leading-snug text-ink/85',
                  compact ? 'text-sm sm:text-[0.95rem] 2xl:text-base' : 'text-lg md:text-xl',
                )}
              >
                {p.prompt}
              </p>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

export function HostDiscussion({ phase }: { phase: DiscussionPhase }) {
  const { thesis: getThesis, topic: getTopic } = useContent();
  const thesis = getThesis(phase.thesisId);
  const topic = getTopic(phase.topicId);
  const countdown = useCountdown(phase.endsAt);
  const session = useHostStore((s) => s.session);
  const aggregate = useHostStore((s) => s.aggregate);
  const setOptions = useHostStore((s) => s.setOptions);
  const inWorld = useWorld((s) => s.enabled);
  const reduced = useReducedMotion() ?? false;
  // 3D: schmales Nebenpanel neben dem Raum → kompakte, aber große Schrift;
  // 2D: breite Beamer-Fläche → große Schrift.
  const compact = inWorld;

  const method: DiscussionMethod = session?.options.discussionMethod ?? 'open';
  const sessionCode = session?.code ?? '';
  const questions = thesis?.discussion?.questions ?? [];
  const perspectives = thesis?.discussion?.perspectives ?? [];
  const hasPerspectives = perspectives.length > 0;
  const proCount = thesis?.pro.length ?? 0;
  const contraCount = thesis?.contra.length ?? 0;

  const plan = useMemo(
    () =>
      buildDiscussionPlan({
        method,
        sessionCode,
        thesisId: phase.thesisId,
        hasPerspectives,
        proCount,
        contraCount,
      }),
    [method, sessionCode, phase.thesisId, hasPerspectives, proCount, contraCount],
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [allShown, setAllShown] = useState(false);
  const stepRef = useRef(0);
  const allShownRef = useRef(false);

  // Neuer Plan (andere Methode/These): wieder bei Teilschritt 1 beginnen.
  useEffect(() => {
    stepRef.current = 0;
    allShownRef.current = false;
    setStepIndex(0);
    setAllShown(false);
  }, [plan]);

  const showAll = useCallback(() => {
    allShownRef.current = true;
    setAllShown(true);
  }, []);

  useEffect(() => {
    const controller: DiscussionController = {
      next() {
        if (allShownRef.current) return false;
        if (stepRef.current >= plan.steps.length - 1) return false;
        stepRef.current += 1;
        setStepIndex(stepRef.current);
        return true;
      },
      prev() {
        let changed = false;
        if (allShownRef.current) {
          allShownRef.current = false;
          setAllShown(false);
          changed = true;
        }
        if (stepRef.current > 0) {
          stepRef.current -= 1;
          setStepIndex(stepRef.current);
          changed = true;
        }
        return changed;
      },
      showAll,
    };
    hostDiscussionController.current = controller;
    return () => {
      if (hostDiscussionController.current === controller) hostDiscussionController.current = null;
    };
  }, [plan, showAll]);

  const safeIndex = Math.min(stepIndex, Math.max(0, plan.steps.length - 1));
  const step = plan.steps[safeIndex];
  const distribution = discussionDistribution(aggregate, phase.thesisId);
  const visible = revealedArguments(plan, safeIndex, allShown);
  const pairs = Math.min(proCount, contraCount);
  const argumentNumber = plan.steps
    .slice(0, safeIndex + 1)
    .filter((s) => s.kind === 'arguments').length;
  const argumentLabel =
    step?.kind === 'arguments'
      ? argumentNumber > pairs
        ? 'Übrige Argumente'
        : `Paar ${argumentNumber} von ${Math.max(1, pairs)}`
      : undefined;

  const changeMethod = (next: DiscussionMethod) => {
    if (next === method) return;
    void setOptions({ discussionMethod: next });
  };

  const showPerspectivesFirst = plan.steps[0]?.kind === 'perspectives' && hasPerspectives;
  const showLineStep = plan.steps.some((s) => s.kind === 'line');
  const showQuestionStep = plan.steps.some((s) => s.kind === 'question');
  const overviewPerspectives = hasPerspectives ? (
    <PerspectivesBlock perspectives={perspectives} compact={compact} overview />
  ) : null;
  const overviewLine = showLineStep ? (
    <LineStep question={questions[0]} compact={compact} overview />
  ) : null;
  const overviewQuestion = showQuestionStep ? (
    <QuestionStep questions={questions} distribution={distribution} compact={compact} overview />
  ) : null;
  const overviewArguments = (
    <ArgumentsBlock
      thesis={thesis}
      plan={plan}
      visible={revealedArguments(plan, 0, true)}
      compact={compact}
      reduced={reduced}
      overview
      singleColumn={compact}
    />
  );
  const overviewLabel = (
    <p className="mb-1 text-[0.6rem] font-bold uppercase tracking-[0.16em] text-muted">
      Alles auf einen Blick
    </p>
  );

  const body = allShown ? (
    <div data-testid="discussion-overview">
      {!compact && overviewLabel}
      <div className={cx('grid grid-cols-1 sm:grid-cols-2', compact ? 'gap-2' : 'gap-2.5')}>
        <div className="min-w-0 space-y-2.5">
          {showPerspectivesFirst && overviewPerspectives}
          {overviewLine}
          {overviewQuestion}
          {!showPerspectivesFirst && overviewPerspectives}
        </div>
        <div className="min-w-0">{overviewArguments}</div>
      </div>
    </div>
  ) : step?.kind === 'line' ? (
    <LineStep question={questions[0]} compact={compact} />
  ) : step?.kind === 'perspectives' ? (
    <PerspectivesBlock perspectives={perspectives} compact={compact} />
  ) : step?.kind === 'arguments' ? (
    <ArgumentsBlock
      thesis={thesis}
      plan={plan}
      visible={visible}
      compact={compact}
      reduced={reduced}
      stepLabel={argumentLabel}
    />
  ) : (
    <QuestionStep questions={questions} distribution={distribution} compact={compact} />
  );

  return (
    <div
      data-testid="discussion-panel"
      data-discussion-step={allShown ? 'all' : (step?.kind ?? 'question')}
      data-discussion-index={allShown ? 'all' : String(safeIndex)}
      data-discussion-all={allShown ? 'true' : 'false'}
      data-discussion-method={method}
      className={cx(
        compact
          ? 'mx-auto max-w-6xl'
          : allShown
            ? 'wk-card mx-auto my-2 max-w-6xl rounded-[1.4rem] p-3'
            : 'wk-card mx-auto my-2 max-w-6xl rounded-[1.4rem] p-4 md:p-4 2xl:p-6',
      )}
      style={compact ? { paddingTop: 0, paddingBottom: 0 } : undefined}
    >
      <div
        className={cx(
          'flex flex-wrap items-start justify-between gap-2.5 sm:flex-nowrap sm:gap-3',
          compact ? 'mb-2' : 'mb-2.5',
        )}
      >
        <div className="min-w-0">
          <p
            className={cx(
              'font-semibold uppercase tracking-[0.18em] text-accent',
              compact ? 'text-sm' : 'text-base md:text-lg',
            )}
          >
            Diskussion {topic ? `· ${topic.title}` : ''}
          </p>
          {thesis && (
            <h2
              className={cx(
                'mt-1 font-semibold leading-snug text-ink',
                compact
                  ? allShown
                    ? 'text-sm sm:text-base'
                    : 'text-base sm:text-lg'
                  : allShown
                    ? 'text-lg md:text-xl'
                    : 'text-xl md:text-2xl 2xl:text-3xl',
              )}
            >
              {thesis.statement}
            </h2>
          )}
        </div>
        {countdown.active ? (
          <div
            role="timer"
            aria-label={`Verbleibende Diskussionszeit: ${countdown.seconds} Sekunden`}
            className={cx(
              'shrink-0 rounded-2xl font-display font-semibold tabular-nums ring-1',
              compact ? 'px-3 py-0.5 text-2xl' : 'px-4 py-1.5 text-2xl md:text-4xl',
              countdown.expired
                ? 'bg-kind-demand/15 text-kind-demand ring-kind-demand/40'
                : 'bg-surface text-accent ring-line',
            )}
          >
            {countdown.expired ? 'Zeit um' : formatClock(countdown.seconds)}
          </div>
        ) : (
          <span
            className={cx(
              'shrink-0 rounded-full bg-surface px-3 py-1.5 text-muted ring-1 ring-line',
              compact ? 'text-xs sm:text-sm' : 'text-sm md:text-base',
            )}
          >
            Ohne Zeitlimit
          </span>
        )}
      </div>

      {body}

      <div
        className={cx(
          'flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 border-t-2 border-dashed border-ink/25',
          compact ? 'mt-2 pt-1' : 'mt-3.5 pt-2.5',
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cx(
              'font-bold uppercase tracking-[0.14em] text-muted',
              compact ? 'text-[0.6rem]' : 'text-[0.68rem]',
            )}
          >
            Methode
          </span>
          <div
            role="group"
            aria-label="Diskussionsmethode"
            className="inline-flex flex-wrap rounded-full border-2 border-ink bg-surface p-0.5 shadow-[2px_2px_0_0_#1a140e]"
          >
            {DISCUSSION_METHODS.map((m) => {
              const active = method === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={active}
                  title={m.roomHint ? `${m.hint} ${m.roomHint}` : m.hint}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    changeMethod(m.value);
                  }}
                  className={cx(
                    'rounded-full font-bold transition',
                    compact ? 'px-2 py-0.5 text-[0.67rem]' : 'px-2.5 py-1 text-xs',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                    active
                      ? 'bg-accent text-accent-ink shadow-[2px_2px_0_0_#1a140e]'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {m.short}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cx('font-semibold text-muted', compact ? 'text-[0.62rem]' : 'text-xs')}
            aria-live="polite"
          >
            {allShown
              ? compact
                ? 'Alles · Weiter → nächste Phase'
                : 'Alles gezeigt · Weiter → nächste Phase'
              : compact
                ? `${safeIndex + 1}/${plan.steps.length} · → · ←`
                : `Teilschritt ${safeIndex + 1} von ${plan.steps.length} · → weiter · ← zurück`}
          </span>
          {!allShown && (
            <button
              type="button"
              data-testid="discussion-show-all"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                showAll();
              }}
              className={cx(
                'rounded-full border-2 border-ink bg-pop-yellow font-bold text-ink shadow-[2px_2px_0_0_#1a140e] transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                compact ? 'px-2.5 py-0.5 text-[0.68rem]' : 'px-3 py-1 text-xs',
              )}
            >
              Alles zeigen
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
