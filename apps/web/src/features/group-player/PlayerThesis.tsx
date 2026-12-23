import { useMemo } from 'react';
import { ANSWER_OPTIONS } from '@wk/content-schema';
import { selectTheses, type Phase as ProtocolPhase } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { AnswerScale } from '../../ui';
import { answerKey, usePlayerStore } from './playerStore';

type ThesisPhase = Extract<ProtocolPhase, { type: 'thesis' }>;

export function PlayerThesis({ phase }: { phase: ThesisPhase }) {
  const { bundle, thesis: getThesis, topic: getTopic } = useContent();
  const thesis = getThesis(phase.thesisId);
  const topic = getTopic(phase.topicId);
  const answers = usePlayerStore((s) => s.answers);
  const savingKey = usePlayerStore((s) => s.savingKey);
  const error = usePlayerStore((s) => s.error);
  const answer = usePlayerStore((s) => s.answer);
  const self = usePlayerStore((s) => s.self);
  const session = usePlayerStore((s) => s.session);

  const key = answerKey(phase.thesisId, phase.round);
  const current = answers[key];
  const hasAnswer = Object.prototype.hasOwnProperty.call(answers, key);
  const saving = savingKey === key;

  const prevKey = answerKey(phase.thesisId, 1);
  const prev = answers[prevKey];
  const hasPrev = Object.prototype.hasOwnProperty.call(answers, prevKey);
  const prevOpt = prev == null ? undefined : ANSWER_OPTIONS.find((o) => o.value === prev);

  const total = session?.participants.length ?? 0;
  const answeredCount = session?.answeredCount ?? 0;

  const playedTheses = useMemo(() => {
    if (!topic) return [] as string[];
    return selectTheses(bundle, topic, session?.options.thesisSet ?? 'all');
  }, [bundle, topic, session?.options.thesisSet]);
  const thesisIndex = playedTheses.indexOf(phase.thesisId);
  const thesisNumber = thesisIndex >= 0 ? thesisIndex + 1 : 1;
  const thesisTotal = playedTheses.length > 0 ? playedTheses.length : 1;

  if (!thesis) {
    return <p className="text-center text-muted">These nicht gefunden.</p>;
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {phase.round === 2 ? 'Zweite Abstimmung nach der Diskussion' : 'Deine Einschätzung'}
          </p>
          <p className="text-xs font-semibold text-muted">
            These {thesisNumber} von {thesisTotal}
          </p>
        </div>
        <h2 className="mt-2 text-2xl font-semibold leading-snug">{thesis.statement}</h2>
      </div>

      {phase.round === 2 && (
        <div className="rounded-2xl bg-accent/10 p-4 text-sm leading-relaxed ring-1 ring-accent/40">
          {hasPrev ? (
            <>
              Du hast in Runde 1 mit <strong>{prev === null ? 'übersprungen' : (prevOpt?.label ?? '–')}</strong>{' '}
              geantwortet. Hat sich deine Meinung nach der Diskussion geändert? Du kannst deine Antwort ändern –
              oder bei deiner Einschätzung bleiben.
            </>
          ) : (
            <>Nach der Diskussion stimmst du noch einmal ab. Du kannst deine Meinung ändern oder dabei bleiben.</>
          )}
        </div>
      )}

      <AnswerScale
        value={hasAnswer ? current : undefined}
        onChange={(v) => void answer(phase.thesisId, phase.round, v)}
        allowSkip
      />

      <div aria-live="polite" className="min-h-6 text-center text-sm">
        {saving ? (
          <span className="text-muted">Wird gespeichert …</span>
        ) : hasAnswer ? (
          current === null ? (
            <span className="text-muted">These übersprungen – zählt nicht in die Auswertung.</span>
          ) : (
            <span className="font-semibold text-[var(--color-ans-p2)]">Antwort gespeichert ✓</span>
          )
        ) : (
          <span className="text-muted">Wähle eine Antwort – du kannst sie bis zum Phasenende ändern.</span>
        )}
      </div>

      {hasAnswer && !saving && (
        <p className="text-center text-xs text-muted">
          Du kannst deine Antwort ändern, solange diese Phase läuft. Nur du siehst deine Antwort.
        </p>
      )}

      {error && (
        <p role="alert" className="text-center text-sm text-kind-demand">
          {error}
        </p>
      )}

      <p className="text-center text-xs text-muted" aria-live="polite">
        {answeredCount} von {total} haben geantwortet
      </p>

      {self?.answeredCurrent && !hasAnswer && !saving && (
        <p className="text-center text-xs text-muted">Deine Antwort wurde bereits gespeichert.</p>
      )}
    </div>
  );
}
