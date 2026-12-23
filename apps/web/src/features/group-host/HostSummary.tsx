import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { HostAggregate, PublicSessionState } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { saveStored } from '../../lib/socket';
import { Button, Card, cx } from '../../ui';
import { PartyMatchBars } from '../results';
import { useHostStore } from './hostStore';

type Source = 'program' | 'votes';

export const SHOWDOWN_STORAGE_KEY = 'plenum-group-showdown';

export function HostSummary({
  session,
  aggregate,
}: {
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
  const navigate = useNavigate();
  const advance = useHostStore((s) => s.advance);
  const acting = useHostStore((s) => s.acting);
  const [source, setSource] = useState<Source>('program');
  const { bundle } = useContent();
  const k = session.options.minGroupSize;
  const gm = aggregate?.groupMatches ?? null;
  const data = gm && !gm.suppressed ? gm.data : null;
  const matches = data ? data[source] : [];
  const n = matches[0]?.n ?? 0;
  const items = [...matches]
    .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1))
    .map((m) => ({ partyId: m.partyId, percent: m.percent }));

  const goShowdown = async () => {
    if (!data) return;
    saveStored(SHOWDOWN_STORAGE_KEY, {
      program: data.program,
      fighterMode: session.options.fighterMode,
    });
    // Session in die Showdown-Phase bringen, damit der Host danach sauber abschließen kann.
    await advance();
    void navigate('/showdown?mode=group');
  };

  return (
    <div className="mx-auto max-w-6xl py-4">
      <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Gruppenergebnis</p>
      <h2 className="mt-2 text-3xl font-semibold md:text-4xl">
        Wie nah ist die Gruppe an den Parteien?
      </h2>
      <p className="mt-2 max-w-3xl text-lg text-muted">
        Gemittelt über alle abgegebenen Antworten der Gruppe – getrennt nach Wahlprogramm und
        Abstimmungsverhalten.
      </p>

      {!aggregate || gm == null ? (
        <Card className="mt-6 text-xl text-muted">Gruppenergebnis wird berechnet …</Card>
      ) : gm.suppressed ? (
        <Card className="mt-6 p-10 text-center">
          <p className="text-2xl font-semibold md:text-3xl">
            Zu wenige Antworten für eine anonyme Anzeige (mind. {k}).
          </p>
          <p className="mt-3 text-lg text-muted">
            Das Gruppenergebnis erscheint erst ab {k} Teilnehmenden mit Antworten.
          </p>
        </Card>
      ) : (
        <div className="mt-6">
          <div className="mb-5 inline-flex rounded-full bg-surface p-1 ring-1 ring-line" role="group" aria-label="Datenquelle">
            {(
              [
                { value: 'program', label: 'Wahlprogramm' },
                { value: 'votes', label: 'Abstimmungsverhalten' },
              ] as const
            ).map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={source === o.value}
                onClick={() => setSource(o.value)}
                className={cx(
                  'rounded-full px-5 py-2.5 text-base font-semibold transition',
                  source === o.value ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink',
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
          {matches.length === 0 || matches.every((m) => m.percent == null) ? (
            <Card className="text-lg text-muted">Für diese Quelle liegen noch keine vergleichbaren Antworten vor.</Card>
          ) : (
            <div>
              <PartyMatchBars
                items={items}
                ariaLabel="Durchschnittliche Übereinstimmung der Gruppe je Partei"
                className="text-lg md:text-xl"
              />
              <p className="mt-3 text-sm text-muted">
                Durchschnittliche Übereinstimmung der Gruppe · Basis: {n} Teilnehmende
              </p>
            </div>
          )}
        </div>
      )}

      <div className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-surface p-5 ring-1 ring-line">
        <div>
          <p className="text-lg font-semibold">Keine Wahlempfehlung</p>
          <p className="text-sm text-muted">
            Die Übereinstimmung ist eine methodische Einordnung, keine Empfehlung zur Wahl einer Partei.
            Inhalte: {bundle.pack.title}.
          </p>
        </div>
        <Button size="lg" onClick={() => void goShowdown()} disabled={!data || acting} className="min-w-52 text-lg">
          Zum Showdown →
        </Button>
      </div>
    </div>
  );
}
