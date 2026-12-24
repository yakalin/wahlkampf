import type { ShowdownEvent, ShowdownScript } from '@wk/game-logic';
import { formatPercent, formatRank } from '@wk/game-logic';
import type { ResolvedFighter } from './Arena';
import { Card } from '../../ui';

/** Sieger-Info aus dem Content (fighter.victory), sofern aufgelöst vorhanden. */
export interface ReducedVictoryInfo {
  template: string;
  caption: string;
  shout?: string;
  shout_source?: string;
  satire?: boolean;
}

interface ReducedSequenceProps {
  script: ShowdownScript;
  fighters: Array<ResolvedFighter & { victory?: ReducedVictoryInfo }>;
}

function eventToLine(ev: ShowdownEvent, nameOf: (id: string) => string): string | null {
  switch (ev.type) {
    case 'finale':
      return `${ev.text} – die Lebenspunkte werden auf das Gesamtergebnis korrigiert.`;
    case 'ko': {
      const rankText = ev.rank === null ? 'ohne Wertung' : `Platz ${formatRank({ rank: ev.rank, tie: false })}`;
      return `${ev.text} ${nameOf(ev.fighterId)} scheidet aus (${rankText}, ${formatPercent(ev.percent)}).`;
    }
    case 'tie':
      return `Gleichstand: ${ev.fighterIds.map(nameOf).join(' & ')} – ${ev.text}${
        ev.rank ? ` (Platz ${ev.rank})` : ''
      }`;
    case 'victory':
      return `Sieger-Ehrung: ${ev.winnerIds.map(nameOf).join(' & ')} – ${ev.text}`;
    case 'commentary':
      return ev.text;
    default:
      return null;
  }
}

/** Statische Abfolge von Rundenkarten für `prefers-reduced-motion`. */
export function ReducedSequence({ script, fighters }: ReducedSequenceProps) {
  const nameById = new Map(fighters.map((f) => [f.partyId, f.name]));
  const shortById = new Map(fighters.map((f) => [f.partyId, f.short]));
  const nameOf = (id: string) => nameById.get(id) ?? id;
  const tie = script.winnerIds.length > 1;
  const winnerFighter =
    !tie && script.winnerIds.length === 1
      ? fighters.find((f) => f.partyId === script.winnerIds[0])
      : undefined;
  const victory = winnerFighter?.victory;
  const satire = Boolean(victory && victory.satire !== false);

  return (
    <section aria-label="Wahlkampf in statischen Rundenkarten" className="mt-6 space-y-4">
      <Card>
        <p className="font-arcade text-[0.6rem] uppercase tracking-[0.2em] text-accent">
          Wahlkampf – reduzierte Bewegung
        </p>
        <p className="mt-2 font-semibold">{script.events[0]?.text ?? 'Der parlamentarische Schlagabtausch beginnt!'}</p>
        <p className="mt-1 text-sm text-muted">
          Intro-Reihenfolge (per Seed gemischt, nicht nach Ergebnis):{' '}
          {script.introOrder.map(nameOf).join(' · ')}
        </p>
        <p className="mt-1 text-sm text-muted">
          Lebensbalken = Übereinstimmung: Alle starten bei 100. Jede Runde kostet so viel, wie
          beim Thema an Übereinstimmung fehlt – nach der letzten Runde steht jeder Balken genau
          auf dem Gesamtergebnis.
        </p>
      </Card>

      <ol className="space-y-4">
        {script.rounds.map((round) => {
          const attack = round.events.find((e) => e.type === 'attack');
          const tie = round.events.find((e) => e.type === 'tie');
          const neutral = round.events.find((e) => e.type === 'commentary');
          let outcome: string;
          if (round.hits.length > 0 && attack) {
            const list = round.hits
              .map((h) => `${nameOf(h.attackerId)} trifft ${nameOf(h.defenderId)} (−${h.damage})`)
              .join(', ');
            outcome = `${attack.text} ${list}.`;
          } else if (tie) {
            outcome = tie.text;
          } else if (neutral) {
            outcome = neutral.text;
          } else {
            outcome = 'Kein Treffer in dieser Runde.';
          }
          return (
            <li key={round.round}>
              <Card>
                <h3 className="font-arcade text-xs leading-relaxed text-accent sm:text-sm">
                  ROUND {round.round} – {round.topicTitle.toUpperCase()}
                </h3>
                <p className="mt-2 text-sm font-semibold">{outcome}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[28rem] text-left text-sm">
                    <thead>
                      <tr className="text-xs uppercase tracking-wider text-muted">
                        <th scope="col" className="py-1.5 pr-3">
                          Partei
                        </th>
                        <th scope="col" className="py-1.5 pr-3 text-right">
                          {round.topicTitle}
                        </th>
                        <th scope="col" className="py-1.5 pr-3 text-right">
                          Gesamt
                        </th>
                        <th scope="col" className="py-1.5 text-right">
                          Balken danach
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {script.introOrder.map((id) => (
                        <tr key={id} className="border-t border-line">
                          <td className="py-1.5 pr-3">
                            <span className="mr-2 font-arcade text-[0.55rem] text-muted">
                              {shortById.get(id) ?? id}
                            </span>
                            {nameOf(id)}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">
                            {formatPercent(round.topicValues[id] ?? null)}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">
                            {formatPercent(round.overall[id] ?? null)}
                          </td>
                          <td className="py-1.5 text-right tabular-nums">
                            {round.hpAfter[id] ?? 100}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      <Card>
        <h3 className="font-arcade text-xs leading-relaxed text-accent sm:text-sm">FINALE</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {script.finale.events
            .map((ev) => eventToLine(ev, nameOf))
            .filter((line): line is string => Boolean(line))
            .map((line, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden="true" className="text-accent">
                  ▸
                </span>
                <span>{line}</span>
              </li>
            ))}
        </ul>
      </Card>

      {(tie || victory) && (
        <Card>
          <h3 className="font-arcade text-xs leading-relaxed text-accent sm:text-sm">
            SIEGER-ANIMATION
          </h3>
          {tie ? (
            <p className="mt-2 text-sm font-semibold">
              Gleichstand – KOALITIONSVERHANDLUNGEN! Gemeinsamer Siegertanz.
            </p>
          ) : (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">
                  {script.winnerIds.map(nameOf).join(' & ')}
                </span>
                {satire && (
                  <span className="rounded-md border border-[#0b1020] bg-accent px-1.5 py-0.5 font-arcade text-[0.55rem] leading-none text-[#1a1405]">
                    ! SATIRE
                  </span>
                )}
              </div>
              {victory?.caption && (
                <p className="mt-1 font-arcade text-[0.68rem] leading-relaxed text-accent">
                  {victory.caption}
                </p>
              )}
              {victory?.shout && (
                <p className="mt-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm font-semibold">
                  Ausruf: „{victory.shout}“
                </p>
              )}
              {victory?.shout_source && (
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Beleg: {victory.shout_source}
                </p>
              )}
              {satire && (
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  Satire: überspitzte, rein visuelle Darstellung ohne reale Personen-Zitate; der
                  tatsächliche Ausgang stammt aus den Übereinstimmungswerten.
                </p>
              )}
            </>
          )}
        </Card>
      )}
    </section>
  );
}
