import type { Phase, PublicSessionState } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { ProgressRing } from './ProgressRing';

type ThesisPhase = Extract<Phase, { type: 'thesis' }>;

export function HostThesis({ phase, session }: { phase: ThesisPhase; session: PublicSessionState }) {
  const { thesis: getThesis, topic: getTopic } = useContent();
  const thesis = getThesis(phase.thesisId);
  const topic = getTopic(phase.topicId);
  const total = session.participants.length;
  const answered = session.answeredCount;

  return (
    <div className="mx-auto max-w-6xl py-4">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">
          These {topic ? `· ${topic.title}` : ''}
        </p>
        {phase.round === 2 && (
          <span className="rounded-full bg-accent/15 px-4 py-1.5 text-base font-semibold text-accent ring-1 ring-accent/40">
            Zweite Abstimmung nach der Diskussion
          </span>
        )}
      </div>

      <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
        <div>
          <h2 className="text-3xl font-semibold leading-snug md:text-5xl">
            {thesis?.statement ?? 'These nicht gefunden'}
          </h2>
          {phase.round === 2 && (
            <p className="mt-5 text-xl text-muted md:text-2xl">
              Hat sich eure Meinung nach der Diskussion geändert? Stimmt jetzt noch einmal ab.
            </p>
          )}
        </div>

        <div className="flex flex-col items-center gap-3 justify-self-center">
          <ProgressRing value={answered} max={total} label="Abgegebene Antworten" size={220} />
          <p className="text-lg text-muted" aria-live="polite">
            <span className="font-semibold text-ink">{answered}</span> von {total} haben geantwortet
          </p>
        </div>
      </div>
    </div>
  );
}
