/**
 * Runde 10: Gruppenauswertung des Hosts als kompakte Comic-Spalte am rechten Rand
 * über der 3D-Sitzansicht des Plenarsaals (Vorbild: Solo-`routes/Results.tsx`,
 * dortige „Saal ansehen“-Sitzansicht). Die Spalte nimmt nur ~30–32 % der Breite ein,
 * damit die nach Gruppenergebnis eingefärbten Abgeordneten im Saal klar sichtbar
 * bleiben. Die Heatmap ist einklappbar und wird nur auf Wunsch angezeigt.
 *
 * Inhalte wie in der 2D-Ansicht (`HostSummary`), ergänzt um die Umschaltung
 * Gesamt / je Thema: Die Sitzfärbung folgt der Auswahl über `useHostSummarySelection`
 * (gelesen in `useHostWorld`). Anonymität bleibt gewahrt: nur Durchschnittswerte der
 * Gruppe, keine Nicknames, keine Einzelantworten. Bei unterdrücktem Ergebnis
 * (`groupMatches.suppressed`) erscheint nur ein kompakter Hinweis; die Abgeordneten
 * bleiben neutral.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { HostAggregate, PublicSessionState } from '@wk/protocol';
import { useContent } from '../../../lib/content';
import { cx } from '../../../ui';
import { PartyMatchBars, SeatLegend, TopicHeatmap, type SeatLegendItem } from '../../results';
import { sessionTopics } from '../useHostWorld';
import { HostPlenaryPortal } from './HostPlenaryPortal';
import { useFrameInset } from '../../world3d/useFrameInset';
import {
  HOST_TOTAL_SCOPE,
  groupTopicComparable,
  scopeGroupMatches,
  useHostSummarySelection,
  type HostSummarySource,
} from './hostSummaryScope';

function SourceButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'rounded-full px-2 py-1 text-xs font-semibold transition md:text-sm',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        active ? 'bg-accent text-accent-ink shadow-[2px_2px_0_0_#1a140e]' : 'text-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

export function HostPlenarySummary({
  session,
  aggregate,
}: {
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
  const { bundle } = useContent();
  const source = useHostSummarySelection((s) => s.source);
  const scopeId = useHostSummarySelection((s) => s.scopeId);
  const setSource = useHostSummarySelection((s) => s.setSource);
  const setScope = useHostSummarySelection((s) => s.setScope);
  const resetSelection = useHostSummarySelection((s) => s.reset);

  const [showHeatmap, setShowHeatmap] = useState(false);
  // Saalbild neben die Spalte rücken, damit keine Abgeordneten verdeckt werden
  const columnRef = useRef<HTMLElement>(null);
  useFrameInset(columnRef, 'right');

  useEffect(() => () => resetSelection(), [resetSelection]);

  const k = session.options.minGroupSize;
  const gm = aggregate?.groupMatches ?? null;
  const data = gm && !gm.suppressed ? gm.data : null;
  // Abstimmungsdaten nur anbieten, wenn Thesen mit namentlichen Abstimmungen verknüpft sind
  // (wie in der Solo-Auswertung); sonst bleibt es beim Vergleich laut Wahlprogramm.
  const votesAvailable = Boolean(data?.votes.some((m) => m.percent !== null));
  useEffect(() => {
    if (!votesAvailable && source === 'votes') setSource('program');
  }, [votesAvailable, source, setSource]);
  const matches = data ? data[votesAvailable ? source : 'program'] : [];

  const nameOf = useMemo(() => {
    const byId = new Map(bundle.parties.map((p) => [p.id, p]));
    return (partyId: string) => byId.get(partyId)?.name ?? partyId;
  }, [bundle.parties]);

  const sessionTopicList = useMemo(
    () => sessionTopics(bundle.topics, session),
    [bundle.topics, session],
  );

  const scopeOptions = useMemo(
    () => [
      { id: HOST_TOTAL_SCOPE, label: 'Gesamt', disabled: false, title: 'Gesamtergebnis der Gruppe' },
      ...sessionTopicList.map((topic) => {
        const comparable = groupTopicComparable(matches, topic.id);
        return {
          id: topic.id,
          label: topic.title,
          disabled: !comparable,
          title: comparable
            ? `Nur Antworten aus dem Raum „${topic.title}“`
            : 'Keine vergleichbaren Gruppenwerte in diesem Raum',
        };
      }),
    ],
    [matches, sessionTopicList],
  );

  const activeScopeId =
    scopeId === HOST_TOTAL_SCOPE || scopeOptions.some((o) => o.id === scopeId && !o.disabled)
      ? scopeId
      : HOST_TOTAL_SCOPE;

  useEffect(() => {
    if (activeScopeId !== scopeId) setScope(activeScopeId);
  }, [activeScopeId, scopeId, setScope]);

  const selectedTopic =
    activeScopeId === HOST_TOTAL_SCOPE
      ? undefined
      : sessionTopicList.find((t) => t.id === activeScopeId);

  const scoped = useMemo(
    () => scopeGroupMatches(matches, activeScopeId, nameOf),
    [matches, activeScopeId, nameOf],
  );
  const items = scoped.map(({ partyId, percent }) => ({ partyId, percent }));
  const hasComparable = scoped.some((m) => m.percent !== null);
  const n = matches.length > 0 ? Math.max(...matches.map((m) => m.n)) : 0;

  const partyById = useMemo(() => new Map(bundle.parties.map((p) => [p.id, p])), [bundle.parties]);
  const legendItems: SeatLegendItem[] = scoped.map(({ partyId, percent }) => {
    const p = partyById.get(partyId);
    return {
      partyId,
      short: p?.short ?? partyId,
      name: p?.name ?? partyId,
      color: p?.color ?? '#6b7280',
      percent,
    };
  });

  const topics = useMemo(
    () => bundle.topics.map((t) => ({ id: t.id, title: t.title, color: t.color })),
    [bundle.topics],
  );
  const series = matches.map((m) => ({ partyId: m.partyId, byTopic: m.byTopic }));

  const sourceToggle = data && votesAvailable ? (
    <div
      className="inline-flex flex-wrap rounded-full border-2 border-ink bg-surface p-0.5 shadow-[2px_2px_0_0_#1a140e]"
      role="group"
      aria-label="Datenquelle"
    >
      {(
        [
          { value: 'program', label: 'Wahlprogramm' },
          { value: 'votes', label: 'Abstimmungsverhalten' },
        ] as const
      ).map((o) => (
        <SourceButton
          key={o.value}
          active={source === o.value}
          onClick={() => setSource(o.value as HostSummarySource)}
        >
          {o.label}
        </SourceButton>
      ))}
    </div>
  ) : null;

  const scopeToggle = data ? (
    <div
      role="group"
      aria-label="Sitzverteilung gesamt oder je Themenraum anzeigen"
      className="flex flex-wrap items-center gap-1"
    >
      {scopeOptions.map((option) => {
        const active = option.id === activeScopeId && !option.disabled;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            disabled={option.disabled}
            title={option.title}
            aria-label={option.disabled ? `${option.label} – ${option.title}` : undefined}
            onClick={() => setScope(option.id)}
            className={cx(
              'rounded-full border-2 px-2 py-1 text-xs font-semibold transition md:text-sm',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              active
                ? 'border-ink bg-pop-yellow text-ink shadow-[2px_2px_0_0_#1a140e]'
                : 'border-ink/40 bg-surface/85 text-muted hover:border-ink hover:text-ink',
              option.disabled && 'cursor-not-allowed opacity-40 hover:border-ink/40 hover:text-muted',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <HostPlenaryPortal phase="summary" hideDuringTravel className="wk-host-plenary wk-host-summary">
      <aside
        ref={columnRef}
        className="wk-host-summary-column wk-poster-panel"
        aria-label="Gruppenauswertung"
      >
        <div className="wk-host-summary-scroll">
          <header className="wk-host-summary-head">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-accent md:text-xs">
              Gruppenergebnis
            </p>
            <h2 className="mt-1 inline-block font-display text-2xl leading-none tracking-tight text-ink">
              So kam das Ergebnis zustande
            </h2>
            <p className="mt-1.5 text-[0.68rem] leading-snug text-muted md:text-xs">
              {votesAvailable
                ? 'Gruppendurchschnitt – Programm und Abstimmung getrennt, anonym.'
                : 'Gruppendurchschnitt laut Wahlprogrammen, anonym. Abstimmungsdaten liegen für dieses Paket noch nicht vor.'}
            </p>
            {data && (
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                {sourceToggle}
                {scopeToggle}
              </div>
            )}
          </header>

          {!aggregate || gm == null ? (
            <section className="wk-host-summary-section text-lg text-muted md:text-xl">
              Gruppenergebnis wird berechnet …
            </section>
          ) : gm.suppressed ? (
            <section className="wk-host-summary-section text-center">
              <p className="text-xl font-semibold leading-snug md:text-2xl">
                Zu wenige Antworten für eine anonyme Anzeige (mind. {k}).
              </p>
              <p className="mt-2 text-sm leading-snug text-muted md:text-base">
                Das Gruppenergebnis erscheint erst ab {k} Teilnehmenden mit Antworten. Die Abgeordneten
                im Plenarsaal bleiben deshalb neutral gefärbt.
              </p>
            </section>
          ) : (
            <>
              <section
                aria-labelledby="host-group-party-heading"
                className="wk-host-summary-section"
              >
                <h3 id="host-group-party-heading" className="text-base font-semibold md:text-lg">
                  Übereinstimmung mit den Parteien
                </h3>
                {!hasComparable ? (
                  <p className="mt-1.5 text-sm text-muted md:text-base">
                    Für diese Quelle liegen noch keine vergleichbaren Antworten vor.
                  </p>
                ) : (
                  <>
                    <div className="mt-2">
                      <PartyMatchBars
                        items={items}
                        ariaLabel="Durchschnittliche Übereinstimmung der Gruppe je Partei"
                        className="wk-match-bars text-sm md:text-base"
                      />
                    </div>
                    <p className="mt-1 text-[0.68rem] leading-snug text-muted md:text-xs">
                      {source === 'program' ? 'Wahlprogramm' : 'Abstimmungsverhalten'} · Basis: {n}{' '}
                      Teilnehmende · {selectedTopic ? selectedTopic.title : 'Gesamt'}
                    </p>
                  </>
                )}
              </section>

              <section
                aria-labelledby="host-seat-legend-heading"
                className="wk-host-summary-section"
              >
                <h3 id="host-seat-legend-heading" className="text-base font-semibold md:text-lg">
                  Sitzfärbung im Plenarsaal
                </h3>
                <p className="mt-1 text-[0.68rem] leading-snug text-muted md:text-xs">
                  {hasComparable
                    ? `Farbe/Größe = Gruppen-Übereinstimmung${
                        selectedTopic ? ` (${selectedTopic.title})` : ' (Gesamt)'
                      }, keine Sitzprognose.`
                    : 'Keine vergleichbaren Werte – die Sitze bleiben neutral.'}
                </p>
                {legendItems.length > 0 && (
                  <div className="mt-1.5">
                    <SeatLegend
                      items={legendItems}
                      compact
                      className="wk-seat-legend"
                      ariaLabel="Legende der Sitzverteilung: Parteifarbe, Kurzname und Gruppen-Übereinstimmung"
                    />
                  </div>
                )}
              </section>

              {hasComparable && (
                <section className="wk-host-summary-section">
                  <button
                    type="button"
                    aria-expanded={showHeatmap}
                    aria-controls="host-group-heatmap"
                    onClick={() => setShowHeatmap((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border-2 border-ink bg-surface px-2 py-0.5 text-[0.68rem] font-semibold text-ink shadow-[2px_2px_0_0_#1a140e] transition hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:text-xs"
                  >
                    <span>Übereinstimmung je Thema</span>
                    <span aria-hidden="true" className="font-display text-sm leading-none">
                      {showHeatmap ? '▲' : '▼'}
                    </span>
                  </button>
                  {showHeatmap && (
                    <div id="host-group-heatmap" className="mt-2 wk-host-heatmap">
                      <p className="mb-1.5 text-[0.7rem] leading-snug text-muted md:text-xs">
                        Durchschnitt über die Antworten aller Teilnehmenden je Themenraum und Partei.
                      </p>
                      <TopicHeatmap
                        topics={topics}
                        series={series}
                        ariaLabel="Durchschnittliche Übereinstimmung der Gruppe je Thema und Partei"
                      />
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          <footer className="wk-host-summary-section">
            <p className="text-[0.68rem] leading-snug text-muted md:text-xs">
              <strong className="font-semibold text-ink">Keine Wahlempfehlung</strong> – methodische
              Einordnung, keine Empfehlung zur Wahl einer Partei. Inhalte: {bundle.pack.title}.
            </p>
          </footer>
        </div>
      </aside>
    </HostPlenaryPortal>
  );
}
