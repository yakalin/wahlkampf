import { useMemo, useState } from 'react';
import { computeMatches } from '@wk/matching';
import { selectTheses } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { Card, cx } from '../../ui';
import { PartyMatchBars } from '../results';
import { localAnswersForMatching, usePlayerStore } from './playerStore';

type Source = 'program' | 'votes';

/**
 * Persönliches Ergebnis am Ende der Session – ausschließlich aus den lokal auf diesem
 * Gerät gespeicherten Antworten berechnet. Verwendet die gemeinsamen PartyMatchBars.
 */
export function PlayerResult({ heading = 'Dein persönliches Ergebnis' }: { heading?: string }) {
  const { bundle } = useContent();
  const answers = usePlayerStore((s) => s.answers);
  const self = usePlayerStore((s) => s.self);
  const sessionOptions = usePlayerStore((s) => s.session?.options ?? null);
  const [source, setSource] = useState<Source>('program');

  // Nur die Thesen berücksichtigen, die in dieser Session tatsächlich gespielt wurden
  // (Themenauswahl + thesisSet der Session).
  const allowedTheses = useMemo<Set<string> | null>(() => {
    if (!sessionOptions) return null;
    const selectedTopics = sessionOptions.topics?.length
      ? sessionOptions.topics
          .map((id) => bundle.topics.find((t) => t.id === id))
          .filter((t): t is NonNullable<typeof t> => !!t)
      : bundle.topics;
    const ids = new Set<string>();
    for (const topic of selectedTopics) {
      for (const id of selectTheses(bundle, topic, sessionOptions.thesisSet)) ids.add(id);
    }
    return ids;
  }, [bundle, sessionOptions]);

  const match = useMemo(() => {
    const local = localAnswersForMatching(answers);
    const filtered = allowedTheses
      ? Object.fromEntries(Object.entries(local).filter(([thesisId]) => allowedTheses.has(thesisId)))
      : local;
    return computeMatches(bundle, filtered, {});
  }, [bundle, answers, allowedTheses]);
  const matches = source === 'program' ? match.program : match.votes;
  const items = [...matches]
    .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1))
    .map((m) => ({ partyId: m.partyId, percent: m.percent, counted: m.counted, total: match.answered }));

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Auswertung</p>
        <h2 className="mt-1 text-2xl font-semibold">{heading}</h2>
        <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-xs font-semibold text-ink ring-1 ring-line">
          <span aria-hidden="true">🔒</span> Nur du siehst das – bleibt auf deinem Gerät
        </p>
      </div>

      {match.answered === 0 ? (
        <Card className="text-muted">
          Du hast keine Thesen beantwortet. Deshalb lässt sich keine Übereinstimmung berechnen.
        </Card>
      ) : (
        <>
          <div>
            <div className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line" role="group" aria-label="Datenquelle">
              {(
                [
                  { value: 'program', label: 'Wahlprogramm' },
                  { value: 'votes', label: 'Abstimmungen' },
                ] as const
              ).map((o) => (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={source === o.value}
                  onClick={() => setSource(o.value)}
                  className={cx(
                    'rounded-full px-4 py-2 text-sm font-semibold transition',
                    source === o.value ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink',
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <PartyMatchBars
                items={items}
                ariaLabel="Deine Übereinstimmung je Partei"
              />
            </div>

            {source === 'votes' && match.votes.every((m) => m.percent == null) && (
              <p className="mt-3 text-xs text-muted">
                Zu deinen beantworteten Thesen liegen keine Abstimmungsdaten vor.
              </p>
            )}
            <p className="mt-3 text-xs text-muted">
              Grundlage: {match.answered} deiner Antworten (Zweitabstimmung zählt, falls vorhanden). Keine
              Wahlempfehlung – die Übereinstimmung ist eine methodische Einordnung.
            </p>
          </div>

          {self && self.quizPoints > 0 && (
            <p className="text-sm text-muted">
              Quizpunkte: <strong className="text-ink">{self.quizPoints}</strong>
            </p>
          )}
        </>
      )}
    </div>
  );
}
