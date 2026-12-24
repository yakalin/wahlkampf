import { useMemo } from 'react';
import type { ProgramPositionValue, Source } from '@wk/content-schema';
import { useContent } from '../lib/content';
import { Card, Page, SourceRef } from '../ui';
import { formatDate } from '../features/results';

type SourceGroupId = 'program' | 'stats' | 'other';

const GROUPS: Array<{ id: SourceGroupId; title: string; description: string }> = [
  {
    id: 'program',
    title: 'Wahlprogramme und Parteiquellen',
    description: 'Programme, Regierungsprogramme, Grundsatzprogramme und Parteitagsbeschlüsse.',
  },
  {
    id: 'stats',
    title: 'Statistik und Behörden',
    description: 'Amtliche Statistik, Ministerien, Behörden, Bundestag und öffentliche Einrichtungen.',
  },
  {
    id: 'other',
    title: 'Sonstige Quellen',
    description: 'Fachpublikationen, Forschungsinstitute, Plattformen, Rechtsdokumente und weitere Belege.',
  },
];

const PROGRAM_RE =
  /wahlprogramm|regierungsprogramm|grundsatzprogramm|koalitionsvertrag|parteiprogramm|parteitag|programm der/;
const PARTY_URL_RE = /(cdu|csu|spd|gruene|fdp|afd|die-linke|bsw)[a-z0-9-]*\.de/;
const PARTY_PUBLISHER_RE = /^(cdu|csu|spd|bündnis 90|b90|grüne|fdp|afd|die linke|bsw|freie demokraten)/i;
const STATS_RE =
  /destatis|statistische[s]? bundesamt|umweltbundesamt|\buba\b|bundesamt|bundesministerium|bundesregierung|deutscher bundestag|\bbundestag\b|eurostat|bundesbank|bundesnetzagentur|bundesagentur|\bbpb\b|bundeszentrale|behörde|landesamt|statistik|sachverständigenrat|europäische kommission|europäische union|eur-lex|amtsblatt/;

/** Heuristische Gruppierung (Titel, Herausgeber, URL, ID). */
function classifySource(source: Source): SourceGroupId {
  const haystack = `${source.id} ${source.title} ${source.publisher} ${source.url ?? ''}`.toLowerCase();
  if (PROGRAM_RE.test(haystack)) return 'program';
  if (source.url && PARTY_URL_RE.test(source.url.toLowerCase())) return 'program';
  if (PARTY_PUBLISHER_RE.test(source.publisher)) return 'program';
  if (STATS_RE.test(haystack)) return 'stats';
  return 'other';
}

const POSITION_LABEL: Record<ProgramPositionValue, string> = {
  agree: 'stimmt zu (+2)',
  neutral: 'neutral (0)',
  disagree: 'stimmt nicht zu (−2)',
  no_statement: 'keine Aussage im Programm',
};

const POSITION_SYMBOL: Record<ProgramPositionValue, string> = {
  agree: '✓',
  neutral: '~',
  disagree: '✗',
  no_statement: '·',
};

export default function Quellen() {
  const { bundle, parties } = useContent();

  const grouped = useMemo(() => {
    const result: Record<SourceGroupId, Source[]> = { program: [], stats: [], other: [] };
    for (const source of bundle.sources) result[classifySource(source)].push(source);
    return result;
  }, [bundle.sources]);

  const thesesById = useMemo(() => new Map(bundle.theses.map((t) => [t.id, t])), [bundle.theses]);

  return (
    <Page wide className="pb-16">
      <div className="mt-8">
        <p className="inline-flex items-center gap-2.5 text-[0.68rem] font-bold uppercase tracking-[0.22em] text-accent">
          <span aria-hidden="true" className="wk-tape h-3 w-6 rounded-[2px]" />
          Transparenz · Belege
        </p>
        <h1 className="mt-2 text-5xl sm:text-6xl">Quellen</h1>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-muted">
          Alle verwendeten Quellen mit Herausgeber, Abruf-/Prüfdatum und Link – dazu sämtliche
          Programmpositionen je These mit Stand (last_updated) sowie die hinterlegten Abstimmungen mit ihren
          Ergebnissen je Partei.
        </p>
      </div>

      <section className="mt-8" aria-labelledby="quellen-liste">
        <h2 id="quellen-liste" className="text-2xl">
          Quellenverzeichnis
        </h2>
        <p className="mt-1 text-sm text-muted">
          {bundle.sources.length} Quellen, heuristisch nach Art gruppiert. Die Zuordnung dient nur der
          Übersicht; maßgeblich sind Titel, Herausgeber und Link.
        </p>

        <div className="mt-5 space-y-6">
          {GROUPS.map((group) => {
            const sources = grouped[group.id];
            if (sources.length === 0) return null;
            return (
              <Card key={group.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-xl">{group.title}</h3>
                  <span className="text-xs text-muted">{sources.length} Einträge</span>
                </div>
                <p className="mt-1 text-sm text-muted">{group.description}</p>
                <ul className="mt-4 space-y-3">
                  {sources.map((source) => (
                    <li key={source.id} className="rounded-xl bg-surface-2/50 p-4 ring-1 ring-line/70">
                      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                        <div className="min-w-0">
                          <p className="font-semibold">{source.title}</p>
                          <p className="mt-0.5 text-sm text-muted">{source.publisher}</p>
                        </div>
                        {source.url && (
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 text-sm font-semibold text-accent underline decoration-dotted underline-offset-4 hover:brightness-110"
                          >
                            Zur Quelle ↗
                          </a>
                        )}
                      </div>
                      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                        <div className="flex gap-1">
                          <dt>Abgerufen/geprüft:</dt>
                          <dd>{formatDate(source.accessed)}</dd>
                        </div>
                        {source.published && (
                          <div className="flex gap-1">
                            <dt>Veröffentlicht:</dt>
                            <dd>{formatDate(source.published)}</dd>
                          </div>
                        )}
                        <div className="flex gap-1">
                          <dt>Quell-ID:</dt>
                          <dd className="font-mono">{source.id}</dd>
                        </div>
                      </dl>
                      {source.url && (
                        <p className="mt-1 truncate text-xs text-muted" title={source.url}>
                          {source.url}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="mt-12" aria-labelledby="positionen-liste">
        <h2 id="positionen-liste" className="text-2xl">
          Parteipositionen je These
        </h2>
        <p className="mt-1 text-sm text-muted">
          Programmpositionen aller Parteien zu jeder These – mit Begründung, Quelle und dem Datum der letzten
          Aktualisierung (last_updated).
        </p>

        <div className="mt-5 space-y-8">
          {bundle.topics.map((topic) => {
            const theses = topic.theses
              .map((id) => thesesById.get(id))
              .filter((t): t is NonNullable<typeof t> => t !== undefined);
            if (theses.length === 0) return null;
            return (
              <div key={topic.id}>
                <h3 className="flex items-center gap-2 text-xl">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ background: topic.color }}
                  />
                  {topic.title}
                </h3>
                <div className="mt-4 space-y-6">
                  {theses.map((thesis) => {
                    const positionDoc = bundle.positions.find((p) => p.thesis === thesis.id);
                    return (
                      <div key={thesis.id}>
                        <h4 className="font-semibold leading-snug">{thesis.statement}</h4>
                        <p className="mt-1 text-xs text-muted">These: {thesis.id}</p>
                        <div className="mt-2 overflow-x-auto rounded-xl ring-1 ring-line">
                          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                            <caption className="sr-only">
                              Programmpositionen zur These „{thesis.statement}“
                            </caption>
                            <thead>
                              <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
                                <th scope="col" className="px-3 py-2.5">Partei</th>
                                <th scope="col" className="px-3 py-2.5">Position</th>
                                <th scope="col" className="px-3 py-2.5">Begründung</th>
                                <th scope="col" className="px-3 py-2.5">Quelle</th>
                                <th scope="col" className="px-3 py-2.5">Stand (last_updated)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {parties.map((party) => {
                                const entry = positionDoc?.program.find((e) => e.party === party.id);
                                return (
                                  <tr key={party.id} className="border-b border-line/60 align-top last:border-b-0">
                                    <th scope="row" className="px-3 py-2.5 font-medium">
                                      <span className="flex items-center gap-2">
                                        <span
                                          aria-hidden="true"
                                          className="inline-block h-3 w-1.5 shrink-0 rounded-full"
                                          style={{ background: party.color }}
                                        />
                                        {party.name}
                                      </span>
                                    </th>
                                    {entry ? (
                                      <>
                                        <td className="whitespace-nowrap px-3 py-2.5">
                                          <span aria-hidden="true" className="mr-1 font-bold">
                                            {POSITION_SYMBOL[entry.position]}
                                          </span>
                                          {POSITION_LABEL[entry.position]}
                                        </td>
                                        <td className="px-3 py-2.5 text-muted">{entry.justification}</td>
                                        <td className="px-3 py-2.5">
                                          <SourceRef id={entry.source} />
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted">
                                          {formatDate(entry.last_updated)}
                                        </td>
                                      </>
                                    ) : (
                                      <td colSpan={4} className="px-3 py-2.5 text-muted">
                                        Keine Programmposition hinterlegt.
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        {positionDoc && positionDoc.votes.length > 0 && (
                          <p className="mt-1.5 text-xs text-muted">
                            Zusätzlich werden für diese These {positionDoc.votes.length}{' '}
                            {positionDoc.votes.length === 1 ? 'Abstimmung' : 'Abstimmungen'} ausgewertet (siehe
                            unten).
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-12" aria-labelledby="abstimmungen-liste">
        <h2 id="abstimmungen-liste" className="text-2xl">
          Abstimmungen im Bundestag
        </h2>
        <p className="mt-1 text-sm text-muted">
          Namentliche Abstimmungen mit den Ergebnissen je Partei/Fraktion. Fehlende Angaben bedeuten, dass die
          Partei nicht im Bundestag vertreten war oder für die Abstimmung keine Zuordnung vorliegt.
        </p>

        {bundle.votes.length === 0 ? (
          <Card className="mt-5">
            <p className="text-sm text-muted">
              Für dieses Content-Pack sind keine namentlichen Abstimmungen hinterlegt. Die Auswertung „Laut
              Abstimmungsverhalten im Bundestag“ ist daher nicht verfügbar.
            </p>
          </Card>
        ) : (
          <div className="mt-5 space-y-6">
            {bundle.votes.map((vote) => {
              const usedBy = bundle.positions.flatMap((pos) =>
                pos.votes
                  .filter((link) => link.vote === vote.id)
                  .map((link) => ({ thesisId: pos.thesis, polarity: link.polarity })),
              );
              return (
                <Card key={vote.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-xl">{vote.title}</h3>
                    <span className="shrink-0 text-sm tabular-nums text-muted">{formatDate(vote.date)}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <SourceRef id={vote.source} />
                    {vote.url && (
                      <a
                        href={vote.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline decoration-dotted underline-offset-4 hover:text-ink"
                      >
                        Abstimmung ansehen ↗
                      </a>
                    )}
                  </div>
                  {usedBy.length > 0 && (
                    <p className="mt-2 text-xs text-muted">
                      Verwendet für:{' '}
                      {usedBy
                        .map((u) => {
                          const thesis = thesesById.get(u.thesisId);
                          return `${thesis?.statement ?? u.thesisId} (Polarität: ${
                            u.polarity === 'same'
                              ? 'Ja = Zustimmung zur These'
                              : 'Ja = Ablehnung der These, invers'
                          })`;
                        })
                        .join(' · ')}
                    </p>
                  )}
                  <div className="mt-3 overflow-x-auto rounded-xl ring-1 ring-line">
                    <table className="w-full min-w-[620px] border-collapse text-left text-sm">
                      <caption className="sr-only">Ergebnis je Partei: {vote.title}</caption>
                      <thead>
                        <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
                          <th scope="col" className="px-3 py-2.5">Partei</th>
                          <th scope="col" className="px-3 py-2.5 text-right">Ja</th>
                          <th scope="col" className="px-3 py-2.5 text-right">Nein</th>
                          <th scope="col" className="px-3 py-2.5 text-right">Enthaltung</th>
                          <th scope="col" className="px-3 py-2.5 text-right">nicht abgegeben</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parties.map((party) => {
                          const result = vote.results[party.id];
                          return (
                            <tr key={party.id} className="border-b border-line/60 last:border-b-0">
                              <th scope="row" className="px-3 py-2.5 font-medium">
                                <span className="flex items-center gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="inline-block h-3 w-1.5 shrink-0 rounded-full"
                                    style={{ background: party.color }}
                                  />
                                  {party.name}
                                </span>
                              </th>
                              {result ? (
                                <>
                                  <td className="px-3 py-2.5 text-right tabular-nums">{result.yes}</td>
                                  <td className="px-3 py-2.5 text-right tabular-nums">{result.no}</td>
                                  <td className="px-3 py-2.5 text-right tabular-nums">{result.abstain}</td>
                                  <td className="px-3 py-2.5 text-right tabular-nums">{result.absent}</td>
                                </>
                              ) : (
                                <td colSpan={4} className="px-3 py-2.5 text-muted">
                                  keine Angabe / nicht im Bundestag vertreten
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </Page>
  );
}
