import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Thesis } from '@wk/content-schema';
import { computeMatches, IMPORTANT_WEIGHT, type PositionSource } from '@wk/matching';
import { useContent } from '../lib/content';
import { useSolo } from '../lib/soloStore';
import { Button, ButtonLink, Card, Page, cx } from '../ui';
import {
  PartyMatchBars,
  QuizSummary,
  SeatLegend,
  SoloResetButton,
  ThesisBreakdown,
  TopicHeatmap,
  TopicSwitcher,
  TOTAL_SCOPE,
  buildScopeOptions,
  coloringFromScope,
  rankMatchesByScope,
} from '../features/results';
import { useStation, useWorld } from '../features/world3d/store';

type SortMode = 'match' | 'alpha' | 'random';

const MIN_ANSWERED = 3;

/** Deterministische Fisher-Yates-Mischung, damit „Zufällig“ bei gleichem Seed stabil bleibt. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  const result = [...items];
  let state = ((seed + 1) * 9301 + 49297) % 233280;
  const random = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a !== undefined && b !== undefined) {
      result[i] = b;
      result[j] = a;
    }
  }
  return result;
}

function SortButton({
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
        'rounded-full px-3 py-1.5 text-sm transition',
        active ? 'bg-accent font-semibold text-accent-ink' : 'text-muted hover:bg-surface-2 hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

const PRINT_CSS = `
@media print {
  @page { margin: 14mm; }
  html, body {
    background: #fff !important;
    background-image: none !important;
    color: #111 !important;
  }
  body > #root > div > header,
  body > #root > div > footer { display: none !important; }
  .no-print { display: none !important; }
  main { max-width: none !important; margin: 0 !important; padding: 0 !important; }
  .print-card {
    background: #fff !important;
    color: #111 !important;
    box-shadow: none !important;
    border: 1px solid #c8ccd4 !important;
    backdrop-filter: none !important;
  }
  .print-card * { color: #1a1a1a !important; }
  .print-card .text-muted { color: #444 !important; }
  .print-card a { text-decoration: underline !important; }
  .print-card article { break-inside: avoid; }
  .print-card thead th,
  .print-card tbody th { background: #fff !important; }
  .print-bar-track { background: #e6e8ee !important; box-shadow: none !important; }
  .print-bar-fill { background: #334155 !important; }
}
`;

export default function Results() {
  const [searchParams] = useSearchParams();
  const { bundle, parties } = useContent();
  const answers = useSolo((s) => s.answers);
  const weights = useSolo((s) => s.weights);
  const quizPoints = useSolo((s) => s.quizPoints);
  const setAnswer = useSolo((s) => s.setAnswer);
  const toggleWeight = useSolo((s) => s.toggleWeight);
  const worldOn = useWorld((s) => s.enabled);
  const setPlenaryColoring = useWorld((s) => s.setPlenaryColoring);

  const [source, setSource] = useState<PositionSource>('program');
  const [sortMode, setSortMode] = useState<SortMode>('match');
  const [randomSeed, setRandomSeed] = useState(0);
  const [showAnyway, setShowAnyway] = useState(false);
  const [printMode, setPrintMode] = useState(false);
  const [scopeId, setScopeId] = useState<string>(() => searchParams.get('scope') ?? TOTAL_SCOPE);
  const [hallMode, setHallMode] = useState(false);
  // Ergebnisansicht: Anzeigetafel; „Saal ansehen“ klappt das Overlay ein und wechselt auf die
  // erhöhte Sitze-Perspektive über dem Präsidium, aus der das ganze Halbrund samt allen
  // Abgeordneten links und rechts sichtbar ist.
  const station = useMemo(
    () => ({ kind: 'plenary' as const, view: hallMode ? ('seats' as const) : ('board' as const) }),
    [hallMode],
  );
  useStation(station);

  useEffect(() => {
    const before = () => setPrintMode(true);
    const after = () => setPrintMode(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  const partyById = useMemo(() => new Map(parties.map((p) => [p.id, p])), [parties]);
  const thesesById = useMemo(() => new Map(bundle.theses.map((t) => [t.id, t])), [bundle.theses]);

  const matches = useMemo(() => computeMatches(bundle, answers, weights), [bundle, answers, weights]);
  const votesAvailable = useMemo(() => matches.votes.some((m) => m.counted > 0), [matches]);
  const effectiveSource: PositionSource = source === 'votes' && votesAvailable ? 'votes' : 'program';
  const activeMatches = useMemo(
    () => (effectiveSource === 'program' ? matches.program : matches.votes),
    [effectiveSource, matches],
  );

  const orderedMatches = useMemo(() => {
    const nameOf = (partyId: string) => partyById.get(partyId)?.name ?? partyId;
    const list = [...activeMatches];
    if (sortMode === 'alpha') {
      list.sort((a, b) => nameOf(a.partyId).localeCompare(nameOf(b.partyId), 'de'));
    } else if (sortMode === 'random') {
      return seededShuffle(list, randomSeed);
    } else {
      list.sort((a, b) => {
        const pa = a.percent;
        const pb = b.percent;
        if (pa === null && pb === null) return nameOf(a.partyId).localeCompare(nameOf(b.partyId), 'de');
        if (pa === null) return 1;
        if (pb === null) return -1;
        if (pb !== pa) return pb - pa;
        return nameOf(a.partyId).localeCompare(nameOf(b.partyId), 'de');
      });
    }
    return list;
  }, [activeMatches, sortMode, randomSeed, partyById]);

  const maxCounted = useMemo(() => activeMatches.reduce((max, m) => Math.max(max, m.counted), 0), [activeMatches]);

  const heatmapTopics = useMemo(
    () => bundle.topics.map((t) => ({ id: t.id, title: t.title, color: t.color })),
    [bundle.topics],
  );
  const heatmapSeries = useMemo(
    () =>
      activeMatches.map((m) => ({
        partyId: m.partyId,
        byTopic: Object.fromEntries(
          Object.entries(m.byTopic).map(([topicId, score]) => [topicId, score.percent]),
        ) as Record<string, number | null>,
      })),
    [activeMatches],
  );

  const barItems = orderedMatches.map((m) => ({
    partyId: m.partyId,
    percent: m.percent,
    counted: m.counted,
    total: maxCounted,
  }));

  const orderedPartyIds = orderedMatches.map((m) => m.partyId);
  const belowThreshold = matches.answered < MIN_ANSWERED;

  /* ---------------- Plenarsaal-Reveal: Gesamt / je Raum ---------------- */
  const scopeOptions = useMemo(
    () => buildScopeOptions(bundle, answers, activeMatches),
    [bundle, answers, activeMatches],
  );
  const selectedOption = scopeOptions.find((o) => o.id === scopeId);
  const selectedValid =
    scopeId === TOTAL_SCOPE || (selectedOption !== undefined && !selectedOption.disabled);
  const activeScopeId = selectedValid ? scopeId : TOTAL_SCOPE;
  const selectedTopic =
    activeScopeId === TOTAL_SCOPE ? undefined : bundle.topics.find((t) => t.id === activeScopeId);

  useEffect(() => {
    if (!selectedValid) setScopeId(TOTAL_SCOPE);
  }, [selectedValid]);

  useEffect(() => {
    if (!worldOn) setHallMode(false);
  }, [worldOn]);

  const scopedMatches = useMemo(
    () =>
      rankMatchesByScope(
        activeMatches,
        activeScopeId === TOTAL_SCOPE ? null : activeScopeId,
        (id) => partyById.get(id)?.name ?? id,
      ),
    [activeMatches, activeScopeId, partyById],
  );
  const legendItems = useMemo(
    () =>
      scopedMatches.map(({ partyId, percent }) => {
        const p = partyById.get(partyId);
        return {
          partyId,
          short: p?.short ?? partyId,
          name: p?.name ?? partyId,
          color: p?.color ?? '#6b7280',
          percent,
        };
      }),
    [scopedMatches, partyById],
  );
  const coloring = useMemo(() => {
    if (belowThreshold && !showAnyway) return null;
    return coloringFromScope(
      activeScopeId,
      scopedMatches.map(({ partyId, percent }) => ({
        partyId,
        color: partyById.get(partyId)?.color ?? '#6b7280',
        percent,
      })),
    );
  }, [activeScopeId, scopedMatches, partyById, belowThreshold, showAnyway]);

  useEffect(() => {
    setPlenaryColoring(coloring);
  }, [coloring, setPlenaryColoring]);

  useEffect(
    () => () => {
      setPlenaryColoring(null);
    },
    [setPlenaryColoring],
  );

  const header = (
    <div className="mt-8">
      <p className="text-sm uppercase tracking-widest text-muted">Auswertung · {bundle.pack.title}</p>
      <h1 className="mt-1 text-4xl">Dein Ergebnis</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Hier siehst du, wie stark deine Antworten mit den Positionen der Parteien übereinstimmen – getrennt
        nach Wahlprogramm und Abstimmungsverhalten.
      </p>
    </div>
  );

  const neutralityNotice = (
    <div
      role="note"
      className="mt-6 rounded-2xl bg-accent/10 px-5 py-4 ring-1 ring-accent/40"
    >
      <p className="font-semibold">
        <span aria-hidden="true" className="mr-1.5">⚖️</span>
        Keine Wahlempfehlung – Orientierung.
      </p>
      <p className="mt-1 text-sm text-muted">
        {bundle.pack.disclaimer ||
          'Die Auswertung zeigt nur Übereinstimmungen mit dokumentierten Positionen. Sie bewertet keine Partei und ersetzt keine eigene Meinungsbildung.'}
      </p>
    </div>
  );

  if (belowThreshold && !showAnyway) {
    return (
      <Page className="pb-16">
        {header}
        {neutralityNotice}
        <Card className="mt-8">
          <h2 className="text-2xl">Noch zu wenige Antworten</h2>
          <p className="mt-2 text-muted">
            Du hast bisher <strong className="text-ink">{matches.answered}</strong> von mindestens{' '}
            {MIN_ANSWERED} Thesen beantwortet. Beantworte mindestens {MIN_ANSWERED} Thesen, damit ein
            aussagekräftiger Vergleich mit den Parteien möglich ist.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <ButtonLink to="/tour">Zur Tour – Thesen beantworten</ButtonLink>
            {matches.answered > 0 && (
              <Button type="button" variant="secondary" onClick={() => setShowAnyway(true)}>
                Trotzdem Vorschau anzeigen
              </Button>
            )}
          </div>
        </Card>
      </Page>
    );
  }

  if (hallMode && worldOn) {
    return (
      <div className="wk-overlay-root fixed inset-0 z-10 overflow-hidden">
        <div
          data-world-block
          className="pointer-events-auto wk-glass-strong absolute inset-x-3 top-3 z-20 mx-auto max-w-5xl rounded-2xl p-4 text-ink ring-1 ring-white/10 sm:inset-x-6 sm:top-5 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">
                Plenarsaal · Sitzverteilung
              </p>
              <h1 className="mt-0.5 font-display text-xl font-semibold leading-tight text-ink sm:text-2xl">
                {selectedTopic ? selectedTopic.title : 'Gesamtübereinstimmung'}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setHallMode(false)}
              className="wk-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-ink/90 ring-1 ring-white/15 transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span aria-hidden="true">←</span> Zurück zur Auswertung
            </button>
          </div>
          <div className="mt-3">
            <TopicSwitcher
              options={scopeOptions}
              value={activeScopeId}
              onChange={setScopeId}
              ariaLabel="Sitzverteilung gesamt oder je Themenraum anzeigen"
            />
          </div>
          <div className="mt-3">
            <SeatLegend items={legendItems} compact />
          </div>
          <p className="mt-2 text-[11px] leading-snug text-muted" aria-live="polite">
            {selectedTopic
              ? `Ausgewählt: ${selectedTopic.title} – nur beantwortete Thesen aus diesem Raum.`
              : 'Ausgewählt: Gesamt – alle beantworteten Thesen.'}{' '}
            Blockgröße = Übereinstimmung (normiert), Blöcke absteigend nach Übereinstimmung
            sortiert. Keine Wahlempfehlung, keine Sitzprognose.
          </p>
        </div>
      </div>
    );
  }

  return (
    <Page wide className="pb-16">
      <style>{PRINT_CSS}</style>
      {header}

      {belowThreshold && (
        <div role="note" className="no-print mt-4 rounded-xl bg-kind-demand/15 px-4 py-3 text-sm ring-1 ring-kind-demand/40">
          <p>
            Vorschau: Du hast bisher nur {matches.answered} von mindestens {MIN_ANSWERED} Thesen beantwortet.
            Das Ergebnis ist daher wenig aussagekräftig.{' '}
            <Link to="/tour" className="font-semibold underline decoration-dotted">
              Weitere Thesen beantworten
            </Link>
          </p>
          <button
            type="button"
            onClick={() => setShowAnyway(false)}
            className="mt-1 text-xs text-muted underline decoration-dotted hover:text-ink"
          >
            Vorschau ausblenden
          </button>
        </div>
      )}

      {neutralityNotice}

      <Card className="print-card mt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl">Im Plenarsaal: Übereinstimmung als Sitzverteilung</h2>
            <p className="mt-1.5 text-sm text-muted">
              Die Abgeordneten im Plenarsaal färben sich nach deiner Übereinstimmung mit den
              Parteien und wechseln beim Umschalten die Plätze: Ein größerer Block bedeutet
              höhere Übereinstimmung. Wähle das Gesamtergebnis oder einen einzelnen Raum.
            </p>
          </div>
          {worldOn && (
            <Button
              type="button"
              variant="secondary"
              className="no-print shrink-0"
              onClick={() => setHallMode(true)}
            >
              Saal ansehen
            </Button>
          )}
        </div>
        <div className="no-print mt-4">
          <TopicSwitcher
            options={scopeOptions}
            value={activeScopeId}
            onChange={setScopeId}
            ariaLabel="Sitzverteilung gesamt oder je Themenraum anzeigen"
          />
        </div>
        <p className="mt-2 text-xs text-muted" aria-live="polite">
          {selectedTopic
            ? `Ausgewählt: ${selectedTopic.title} – berücksichtigt nur die beantworteten Thesen aus diesem Raum.`
            : 'Ausgewählt: Gesamt – berücksichtigt alle beantworteten Thesen.'}
          {!worldOn &&
            ' Die 3D-Ansicht ist derzeit aus; die Legende zeigt die Werte für den gewählten Bereich trotzdem an.'}
        </p>
        <div className="mt-4">
          <SeatLegend items={legendItems} />
        </div>
        <p className="mt-3 text-xs text-muted">
          Die Blöcke sind absteigend nach Übereinstimmung sortiert (größter Block zuerst). Die
          Blockgröße ist auf 100 % normiert und keine Sitzprognose oder Wahlempfehlung.
        </p>
      </Card>

      <Card className="print-card mt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl">Übereinstimmung mit den Parteien</h2>
            <p className="mt-1.5 text-sm text-muted">
              Du hast <strong className="text-ink">{matches.answered}</strong> von{' '}
              <strong className="text-ink">{bundle.theses.length}</strong> Thesen beantwortet.
            </p>
            <p className="mt-1 text-sm text-muted">
              {effectiveSource === 'program' ? (
                <>
                  Der Vergleich laut Wahlprogramm berücksichtigt{' '}
                  <strong className="text-ink">{maxCounted}</strong> von {matches.answered} beantworteten Thesen
                  (Parteien ohne Aussage zählen für diese These nicht).
                </>
              ) : (
                <>
                  Der Vergleich laut Abstimmungsverhalten berücksichtigt{' '}
                  <strong className="text-ink">{maxCounted}</strong> von {matches.answered} beantworteten Thesen,
                  für die Abstimmungsdaten vorliegen.
                </>
              )}
            </p>
          </div>

          {votesAvailable && (
            <div
              role="group"
              aria-label="Vergleichsgrundlage"
              className="no-print inline-flex flex-wrap rounded-full bg-surface-2 p-1 ring-1 ring-line"
            >
              <button
                type="button"
                aria-pressed={effectiveSource === 'program'}
                onClick={() => setSource('program')}
                className={cx(
                  'rounded-full px-4 py-1.5 text-sm transition',
                  effectiveSource === 'program'
                    ? 'bg-accent font-semibold text-accent-ink'
                    : 'text-muted hover:text-ink',
                )}
              >
                Laut Wahlprogramm
              </button>
              <button
                type="button"
                aria-pressed={effectiveSource === 'votes'}
                onClick={() => setSource('votes')}
                className={cx(
                  'rounded-full px-4 py-1.5 text-sm transition',
                  effectiveSource === 'votes'
                    ? 'bg-accent font-semibold text-accent-ink'
                    : 'text-muted hover:text-ink',
                )}
              >
                Laut Abstimmungsverhalten im Bundestag
              </button>
            </div>
          )}
        </div>

        {!votesAvailable && (
          <p className="mt-3 text-sm text-muted">
            Für dieses Content-Pack liegen noch keine auswertbaren Abstimmungsdaten vor – angezeigt wird der
            Vergleich laut Wahlprogramm.
          </p>
        )}

        {effectiveSource === 'votes' && (
          <p className="mt-2 text-xs text-muted">
            Abstimmungen werden als Fraktionsanteil (Ja − Nein) / abgegebene Stimmen × 2 ausgewertet, Polarität
            beachtet; mehrere Abstimmungen je These werden gemittelt.{' '}
            <Link to="/methodik" className="underline decoration-dotted hover:text-ink">
              Zur Methodik
            </Link>
          </p>
        )}

        <div className="no-print mt-5 flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-muted">Sortierung:</span>
          <div role="group" aria-label="Sortierung der Parteien" className="flex flex-wrap items-center gap-1">
            <SortButton active={sortMode === 'match'} onClick={() => setSortMode('match')}>
              Nach Übereinstimmung
            </SortButton>
            <SortButton active={sortMode === 'alpha'} onClick={() => setSortMode('alpha')}>
              Alphabetisch
            </SortButton>
            <SortButton
              active={sortMode === 'random'}
              onClick={() => {
                if (sortMode === 'random') setRandomSeed((s) => s + 1);
                else setSortMode('random');
              }}
            >
              {sortMode === 'random' ? 'Zufällig (neu mischen)' : 'Zufällig'}
            </SortButton>
          </div>
        </div>

        <div className="mt-5">
          <PartyMatchBars
            items={barItems}
            ariaLabel={`Übereinstimmung je Partei – ${effectiveSource === 'program' ? 'laut Wahlprogramm' : 'laut Abstimmungsverhalten'}`}
          />
        </div>

        <p className="mt-4 text-xs text-muted">
          Alle Balken sind gleich gestaltet; die Parteifarbe erscheint nur als schmaler Akzent. Die Sortierung
          ändert nichts an den Werten.
        </p>
      </Card>

      <Card className="print-card mt-6">
        <h2 className="text-2xl">Wo stimmst du überein?</h2>
        <p className="mt-1 text-sm text-muted">
          Übereinstimmung je Thema und Partei – so erkennst du, wo du besonders nah an einer Partei liegst und
          wo die Parteien stärker auseinanderliegen.
        </p>
        <div className="mt-4">
          <TopicHeatmap topics={heatmapTopics} series={heatmapSeries} />
        </div>
      </Card>

      <Card className="print-card mt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl">These für These</h2>
            <p className="mt-1 text-sm text-muted">
              Klappe eine These auf, um deine Antwort mit den Positionen der Parteien zu vergleichen. Du kannst
              deine Antwort direkt ändern – das Ergebnis oben aktualisiert sich sofort.
            </p>
          </div>
          <span className="no-print shrink-0 rounded-full bg-surface-2 px-3 py-1 text-xs text-muted ring-1 ring-line">
            Änderungen wirken live
          </span>
        </div>

        <div className="mt-6 space-y-7">
          {bundle.topics.map((topic) => {
            const theses = topic.theses
              .map((id) => thesesById.get(id))
              .filter((t): t is Thesis => t !== undefined);
            if (theses.length === 0) return null;
            const weighted = !!weights[topic.id];

            return (
              <section key={topic.id} aria-labelledby={`results-topic-${topic.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    id={`results-topic-${topic.id}`}
                    className="flex items-center gap-2 text-xl font-semibold"
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ background: topic.color }}
                    />
                    {topic.title}
                  </h3>
                  <button
                    type="button"
                    aria-pressed={weighted}
                    onClick={() => toggleWeight(topic.id)}
                    className={cx(
                      'no-print rounded-full px-3 py-1 text-xs font-semibold ring-1 transition',
                      weighted
                        ? 'bg-accent/15 text-accent ring-accent/50'
                        : 'bg-surface-2 text-muted ring-line hover:text-ink',
                    )}
                  >
                    {weighted ? 'Als wichtig markiert (×2) – aufheben' : 'Als wichtig markieren (×2)'}
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {theses.map((thesis) => (
                    <ThesisBreakdown
                      key={thesis.id}
                      thesis={thesis}
                      answer={answers[thesis.id]}
                      weight={weighted ? IMPORTANT_WEIGHT : 1}
                      source={effectiveSource}
                      partyIds={orderedPartyIds}
                      onAnswerChange={setAnswer}
                      forceOpen={printMode}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </Card>

      <QuizSummary quizPoints={quizPoints} className="print-card mt-6" />

      <div className="no-print mt-8 flex flex-wrap items-center gap-3">
        <ButtonLink to="/plenarsaal" size="lg">
          Zum Wahlkampf
        </ButtonLink>
        <Link
          to="/plenarsaal?replay=1"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-surface-2 px-5 py-2.5 font-semibold text-ink ring-1 ring-line transition hover:bg-white/15"
        >
          Wahlkampf nochmal ansehen
        </Link>
        <ButtonLink to="/tour" variant="secondary">
          Zurück in die Halle
        </ButtonLink>
        <Button type="button" variant="secondary" onClick={() => window.print()}>
          Ergebnis als Bild/Druck
        </Button>
        <SoloResetButton className="sm:ml-auto" />
      </div>
      <p className="no-print mt-2 text-xs text-muted">
        Im Druckdialog kannst du das Ergebnis auch als PDF speichern oder als Bild ausgeben. Deine lokalen
        Daten löschst du mit „Alle Daten löschen“.
      </p>
    </Page>
  );
}
