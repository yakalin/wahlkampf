import { useState } from 'react';
import type { HostAggregate, PublicSessionState } from '@wk/protocol';
import { useContent } from '../../lib/content';
import { Card, cx } from '../../ui';
import { PartyMatchBars, TopicHeatmap } from '../results';
import { useWorld } from '../world3d/store';
import { HostPlenarySummary } from './plenary/HostPlenarySummary';

type Source = 'program' | 'votes';

/**
 * Runde 10: Bei aktiver 3D-Welt erscheint die Gruppenauswertung als Comic-Panels
 * über der Anzeigetafel im 3D-Plenarsaal (Portal, Sitzfärbung über useHostWorld).
 * 2D-Fallback (3D aus / reduzierte Bewegung) bleibt die bisherige Ansicht.
 */
export function HostSummary({
  session,
  aggregate,
}: {
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
  const worldOn = useWorld((s) => s.enabled);
  if (worldOn) return <HostPlenarySummary session={session} aggregate={aggregate} />;
  return <HostSummary2D session={session} aggregate={aggregate} />;
}

function HostSummary2D({
  session,
  aggregate,
}: {
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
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

  const topics = bundle.topics.map((t) => ({ id: t.id, title: t.title, color: t.color }));
  const series = matches.map((m) => ({ partyId: m.partyId, byTopic: m.byTopic }));
  const hasComparable = matches.length > 0 && matches.some((m) => m.percent != null);

  return (
    <div className="mx-auto max-w-6xl py-4">
      <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Gruppenergebnis</p>
      <h2 className="mt-2 text-3xl font-semibold md:text-4xl">So kam das Ergebnis zustande</h2>
      <p className="mt-2 max-w-3xl text-lg text-muted">
        Gemittelt über alle abgegebenen Antworten der Gruppe – getrennt nach Wahlprogramm und
        Abstimmungsverhalten. Anonymisiert: Es werden nur Durchschnittswerte gezeigt, keine einzelnen
        Antworten oder Nicknames.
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
        <div className="mt-6 space-y-8">
          <div>
            <div
              className="mb-5 inline-flex rounded-full bg-surface p-1 ring-1 ring-line"
              role="group"
              aria-label="Datenquelle"
            >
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
            {!hasComparable ? (
              <Card className="text-lg text-muted">
                Für diese Quelle liegen noch keine vergleichbaren Antworten vor.
              </Card>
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

          {hasComparable && (
            <section aria-labelledby="group-heatmap-heading">
              <h3 id="group-heatmap-heading" className="text-2xl font-semibold">
                Übereinstimmung je Thema
              </h3>
              <p className="mb-4 mt-1 text-sm text-muted">
                Durchschnitt über die Antworten aller Teilnehmenden, aufgeschlüsselt nach Themenräumen
                und Parteien.
              </p>
              <TopicHeatmap
                topics={topics}
                series={series}
                ariaLabel="Durchschnittliche Übereinstimmung der Gruppe je Thema und Partei"
              />
            </section>
          )}
        </div>
      )}

      <div className="mt-7 rounded-2xl bg-surface p-5 ring-1 ring-line">
        <p className="text-lg font-semibold">Keine Wahlempfehlung</p>
        <p className="text-sm text-muted">
          Die Übereinstimmung ist eine methodische Einordnung, keine Empfehlung zur Wahl einer Partei.
          Inhalte: {bundle.pack.title}.
        </p>
      </div>
    </div>
  );
}
