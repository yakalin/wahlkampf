import type { ShowdownFighterInput, ShowdownScript } from '@wk/game-logic';
import { formatPercent, formatRank } from '@wk/game-logic';
import type { ResolvedFighter } from './Arena';
import { Button, ButtonLink, Card, cx } from '../../ui';

interface ResultBoardProps {
  script: ShowdownScript;
  /** Alle Parteien (aufgelöste Fighter-Daten) */
  fighters: ResolvedFighter[];
  inputs: ShowdownFighterInput[];
  mode: 'solo' | 'group';
  onReplay: () => void;
  variant?: 'overlay' | 'inline';
}

export function ResultBoard({
  script,
  fighters,
  inputs,
  mode,
  onReplay,
  variant = 'overlay',
}: ResultBoardProps) {
  const fighterById = new Map(fighters.map((f) => [f.partyId, f]));
  const inputById = new Map(inputs.map((i) => [i.partyId, i]));
  const winnerNames = script.winnerIds.map((id) => fighterById.get(id)?.name ?? id);
  const topPlacement = script.placements.find((p) => p.rank === 1);
  const topPercent = topPlacement?.percent ?? null;
  const winnerFighter =
    script.winnerIds.length === 1 ? fighterById.get(script.winnerIds[0] ?? '') : undefined;
  const winnerVictory = (
    winnerFighter as
      | (ResolvedFighter & {
          victory?: { template?: string; caption?: string; shout?: string; shout_source?: string; satire?: boolean };
        })
      | undefined
  )?.victory;
  const winnerSatire = Boolean(winnerVictory && winnerVictory.satire !== false);

  let subline: string;
  if (winnerNames.length > 1) {
    subline = `Gleichstand an der Spitze: ${winnerNames.join(' & ')} (${formatPercent(topPercent)}) – KOALITIONSVERHANDLUNGEN!`;
  } else if (winnerNames.length === 1) {
    subline = `Höchste Übereinstimmung: ${winnerNames[0]} (${formatPercent(topPercent)})`;
  } else {
    subline = 'Keine Partei hat eine Wertung – beantworte zuerst die Thesen im Rundgang.';
  }

  const table = (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
      <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
        <caption className="sr-only">
          Übersicht aller Parteien mit Gesamtübereinstimmung und Werten je Thema
        </caption>
        <thead>
          <tr className="bg-surface-2 text-xs uppercase tracking-wider text-muted">
            <th scope="col" className="px-3 py-2.5">
              Platz
            </th>
            <th scope="col" className="px-3 py-2.5">
              Partei
            </th>
            <th scope="col" className="px-3 py-2.5 text-right">
              Gesamt
            </th>
            {script.topics.map((topic) => (
              <th key={topic.id} scope="col" className="px-3 py-2.5 text-right">
                {topic.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {script.placements.map((placement) => {
            const info = fighterById.get(placement.partyId);
            const input = inputById.get(placement.partyId);
            const unranked = placement.status === 'unranked';
            const winner = placement.rank === 1;
            return (
              <tr
                key={placement.partyId}
                className={cx(
                  'border-t border-line align-top',
                  unranked && 'text-muted',
                  winner && 'bg-accent/10',
                )}
              >
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold">
                  {unranked ? (
                    <span className="text-muted">ohne Wertung</span>
                  ) : (
                    <span className={cx(winner && 'text-accent')}>{formatRank(placement)}</span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="inline-block size-3.5 shrink-0 rounded-sm ring-1 ring-black/40"
                      style={{ background: info?.color ?? 'var(--color-accent)' }}
                    />
                    <span className={cx('font-semibold', unranked && 'text-muted')}>
                      {info?.name ?? placement.partyId}
                    </span>
                    {info && info.partyName && info.partyName !== info.name && (
                      <span className="text-xs text-muted">({info.partyName})</span>
                    )}
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 font-arcade text-[0.55rem] text-muted">
                      {info?.short ?? placement.partyId}
                    </span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">
                  {formatPercent(placement.percent)}
                </td>
                {script.topics.map((topic) => {
                  const value =
                    topic.id === 'gesamt'
                      ? (input?.percent ?? null)
                      : (input?.byTopic[topic.id] ?? null);
                  return (
                    <td
                      key={topic.id}
                      className={cx(
                        'whitespace-nowrap px-3 py-2.5 text-right tabular-nums',
                        value === null && 'text-muted',
                      )}
                    >
                      {formatPercent(value)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const content = (
    <Card className="w-full bg-bg/95 p-5 ring-line sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-arcade text-[0.6rem] uppercase tracking-[0.2em] text-accent">
            Wahlkampf – {mode === 'group' ? 'Gruppenergebnis' : 'Dein Ergebnis'}
          </p>
          <h2 id="showdown-result-title" className="mt-2 text-2xl sm:text-3xl">
            Die Stimme des Volkes hat gesprochen!
          </h2>
          <p className="mt-2 text-sm text-muted sm:text-base">{subline}</p>
          {script.winnerIds.length === 1 && (winnerVictory?.caption || winnerVictory?.shout) && (
            <div className="mt-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                {winnerSatire && (
                  <span className="rounded-md border border-[#0b1020] bg-accent px-1.5 py-0.5 font-arcade text-[0.52rem] leading-none text-[#1a1405]">
                    ! SATIRE
                  </span>
                )}
                {winnerVictory?.caption && (
                  <span className="font-semibold text-ink">{winnerVictory.caption}</span>
                )}
              </div>
              {winnerVictory?.shout && (
                <p className="mt-1 text-ink">Ausruf: „{winnerVictory.shout}“</p>
              )}
              {winnerVictory?.shout_source && (
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Beleg: {winnerVictory.shout_source}
                </p>
              )}
            </div>
          )}
        </div>
        <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent ring-1 ring-accent/40">
          Visualisierung, keine Empfehlung
        </span>
      </div>

      <div className="mt-5">{table}</div>

      <p className="mt-4 text-xs leading-relaxed text-muted sm:text-sm">
        Humorvolle Visualisierung der Übereinstimmungen – kein politischer Wettkampf, keine
        Wahlempfehlung. Die Werte entsprechen den berechneten Übereinstimmungen; bei gleichem
        Prozentwert wird der Rang geteilt. Parteien ohne Wertung sind neutral dargestellt.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <ButtonLink to="/ergebnis" variant="secondary">
          Zur Ergebnis-Auswertung
        </ButtonLink>
        <ButtonLink to="/methodik" variant="secondary">
          Methodik
        </ButtonLink>
        <Button onClick={onReplay} className="ml-auto">
          Nochmal abspielen
        </Button>
      </div>
    </Card>
  );

  if (variant === 'inline') {
    return (
      <section aria-labelledby="showdown-result-title" className="mt-6">
        {content}
      </section>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="showdown-result-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-bg/90 p-3 backdrop-blur-md sm:p-6"
    >
      <div className="mx-auto flex min-h-full w-full max-w-5xl items-center">{content}</div>
    </div>
  );
}
