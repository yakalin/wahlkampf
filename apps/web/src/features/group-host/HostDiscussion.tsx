import type { Phase } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { formatClock, useCountdown } from './useCountdown';
import { toArgument } from '@wk/content-schema';

type DiscussionPhase = Extract<Phase, { type: 'discussion' }>;

export function HostDiscussion({ phase }: { phase: DiscussionPhase }) {
  const { thesis: getThesis, topic: getTopic } = useContent();
  const thesis = getThesis(phase.thesisId);
  const topic = getTopic(phase.topicId);
  const countdown = useCountdown(phase.endsAt);

  return (
    <div className="mx-auto max-w-6xl py-4">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">
            Diskussion {topic ? `· ${topic.title}` : ''}
          </p>
          {thesis && <h2 className="mt-2 text-2xl font-semibold leading-snug md:text-3xl">{thesis.statement}</h2>}
        </div>
        {countdown.active ? (
          <div
            role="timer"
            aria-label={`Verbleibende Diskussionszeit: ${countdown.seconds} Sekunden`}
            className={`rounded-2xl px-5 py-2 font-display text-3xl font-semibold tabular-nums ring-1 md:text-4xl ${
              countdown.expired
                ? 'bg-kind-demand/15 text-kind-demand ring-kind-demand/40'
                : 'bg-surface text-accent ring-line'
            }`}
          >
            {countdown.expired ? 'Zeit um' : formatClock(countdown.seconds)}
          </div>
        ) : (
          <span className="rounded-full bg-surface px-4 py-2 text-base text-muted ring-1 ring-line">
            Ohne Zeitlimit
          </span>
        )}
      </div>

      <div className="mb-6 rounded-2xl bg-accent/10 p-5 ring-1 ring-accent/40">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Diskussionsimpuls</p>
        <p className="mt-1 text-xl font-semibold md:text-2xl">
          Welche Argumente überzeugen euch – und welche Bedenken habt ihr? Vergleicht eure Einschätzungen in der
          Gruppe.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-[var(--radius-card)] bg-surface p-6 ring-1 ring-line" aria-labelledby="pro-heading">
          <h3 id="pro-heading" className="mb-4 flex items-center gap-2 text-2xl font-semibold text-[var(--color-ans-p2)]">
            <span aria-hidden="true">✓</span> Dafür
          </h3>
          <ul className="space-y-3 text-xl leading-relaxed md:text-2xl">
            {thesis?.pro.map((arg, i) => (
              <li key={i} className="flex gap-3">
                <span aria-hidden="true" className="mt-1 shrink-0 text-[var(--color-ans-p2)]">
                  +
                </span>
                <span>{toArgument(arg).text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-[var(--radius-card)] bg-surface p-6 ring-1 ring-line" aria-labelledby="contra-heading">
          <h3
            id="contra-heading"
            className="mb-4 flex items-center gap-2 text-2xl font-semibold text-[var(--color-ans-m2)]"
          >
            <span aria-hidden="true">✕</span> Dagegen
          </h3>
          <ul className="space-y-3 text-xl leading-relaxed md:text-2xl">
            {thesis?.contra.map((arg, i) => (
              <li key={i} className="flex gap-3">
                <span aria-hidden="true" className="mt-1 shrink-0 text-[var(--color-ans-m2)]">
                  −
                </span>
                <span>{toArgument(arg).text}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
