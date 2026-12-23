import { useId, useState } from 'react';
import { Link } from 'react-router';
import {
  ANSWER_OPTIONS,
  type AnswerValue,
  type ProgramPositionValue,
  type Thesis,
} from '@wk/content-schema';
import {
  MAX_POINTS_PER_THESIS,
  partyPosition,
  programValue,
  thesisPoints,
  type PositionSource,
} from '@wk/matching';
import { useContent } from '../../lib/content';
import { ANSWER_COLOR, AnswerScale, SourceRef, cx } from '../../ui';
import { formatDate, formatNumber, formatSigned } from './format';

export interface ThesisBreakdownProps {
  thesis: Thesis;
  answer: AnswerValue | null | undefined;
  /** Gewichtung dieses Themas: 1 oder 2 */
  weight: number;
  source: PositionSource;
  /** Anzeige-Reihenfolge der Parteien (z. B. passend zur Sortierung der Balken) */
  partyIds: string[];
  onAnswerChange: (thesisId: string, value: AnswerValue | null) => void;
  forceOpen?: boolean;
  defaultOpen?: boolean;
}

const PROGRAM_LABEL: Record<ProgramPositionValue, string> = {
  agree: 'stimmt zu',
  neutral: 'neutral',
  disagree: 'stimmt nicht zu',
  no_statement: 'keine Aussage im Programm',
};

const PROGRAM_SYMBOL: Record<ProgramPositionValue, string> = {
  agree: '✓',
  neutral: '~',
  disagree: '✗',
  no_statement: '·',
};

function programColor(value: ProgramPositionValue): string {
  switch (value) {
    case 'agree':
      return ANSWER_COLOR[2];
    case 'neutral':
      return ANSWER_COLOR[0];
    case 'disagree':
      return ANSWER_COLOR[-2];
    case 'no_statement':
      return 'var(--color-muted)';
  }
}

function voteSymbol(position: number): string {
  if (position >= 0.5) return '✓';
  if (position <= -0.5) return '✗';
  return '~';
}

function voteLabel(position: number): string {
  if (position >= 0.5) return 'eher Zustimmung';
  if (position <= -0.5) return 'eher Ablehnung';
  return 'neutral / gespalten';
}

function voteColor(position: number): string {
  if (position >= 0.5) return ANSWER_COLOR[2];
  if (position <= -0.5) return ANSWER_COLOR[-2];
  return ANSWER_COLOR[0];
}

function answerLabel(value: AnswerValue | null | undefined): string {
  if (value === null || value === undefined) return 'nicht beantwortet';
  return ANSWER_OPTIONS.find((o) => o.value === value)?.label ?? String(value);
}

/**
 * Aufklappbare Einzelthese: eigene Antwort (änderbar, wirkt sofort) im Vergleich
 * zur Position jeder Partei inkl. Begründung, Quelle, Punkte-Beitrag und Gewichtung.
 */
export function ThesisBreakdown({
  thesis,
  answer,
  weight,
  source,
  partyIds,
  onAnswerChange,
  forceOpen = false,
  defaultOpen = false,
}: ThesisBreakdownProps) {
  const { bundle, party } = useContent();
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const isOpen = forceOpen || open;

  const positionDoc = bundle.positions.find((p) => p.thesis === thesis.id);
  const user = answer === null || answer === undefined ? null : answer;
  const skipped = answer === null;
  const notAnswered = answer === undefined;

  return (
    <article className="rounded-2xl bg-surface ring-1 ring-line">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start gap-3 rounded-2xl p-4 text-left transition hover:bg-surface-2/50"
      >
        <span aria-hidden="true" className="mt-0.5 shrink-0 text-muted">
          {isOpen ? '▾' : '▸'}
        </span>
        <span className="flex-1">
          <span className="block font-semibold leading-snug">{thesis.statement}</span>
          <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            {user !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 font-semibold text-ink">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: ANSWER_COLOR[user] }}
                />
                Deine Antwort: {answerLabel(user)}
              </span>
            ) : (
              <span className="rounded-full bg-surface-2 px-2.5 py-1">
                {skipped ? 'Übersprungen – zählt nicht' : 'Noch nicht beantwortet'}
              </span>
            )}
            {weight > 1 && (
              <span className="rounded-full bg-accent/15 px-2.5 py-1 font-semibold text-accent">
                gewichtet ×{formatNumber(weight)}
              </span>
            )}
            {notAnswered && <span>Zum Beantworten aufklappen</span>}
          </span>
        </span>
      </button>

      {isOpen && (
        <div id={panelId} className="border-t border-line p-4 pt-3">
          <p className="text-sm text-muted">{thesis.explainer}</p>

          <div className="mt-4 rounded-xl bg-surface-2/50 p-3 ring-1 ring-line/60">
            <h4 className="text-sm font-semibold">Deine Antwort</h4>
            <p className="mt-0.5 text-xs text-muted">
              {user === null
                ? skipped
                  ? 'Du hast diese These übersprungen – sie fällt aus dem Vergleich heraus.'
                  : 'Du hast diese These noch nicht beantwortet – sie zählt noch nicht mit.'
                : 'Ändere deine Antwort hier – das Ergebnis wird sofort neu berechnet.'}
            </p>
            <div className="mt-3">
              <AnswerScale value={answer} onChange={(v) => onAnswerChange(thesis.id, v)} />
            </div>
          </div>

          <div className="mt-5">
            <h4 className="text-sm font-semibold">
              Positionen der Parteien{' '}
              <span className="font-normal text-muted">
                ({source === 'program' ? 'laut Wahlprogramm' : 'laut Abstimmungsverhalten im Bundestag'})
              </span>
            </h4>
            <ul className="mt-2 space-y-2">
              {partyIds.map((partyId) => {
                const p = party(partyId);
                const entry = positionDoc?.program.find((e) => e.party === partyId);
                const numeric = partyPosition(bundle, thesis.id, partyId, source);
                const contribution =
                  user !== null && numeric !== null ? thesisPoints(user, numeric) : null;

                return (
                  <li key={partyId} className="rounded-xl bg-bg-2/50 p-3 ring-1 ring-line/60">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                      <span className="flex items-center gap-2 font-semibold">
                        <span
                          aria-hidden="true"
                          className="inline-block h-3.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: p?.color ?? 'var(--color-muted)' }}
                        />
                        {p?.name ?? partyId}
                      </span>

                      {source === 'program' ? (
                        entry ? (
                          <span className="flex items-center gap-2 text-sm">
                            <span
                              aria-hidden="true"
                              className="grid h-6 w-6 place-items-center rounded-full text-base font-bold ring-1 ring-line"
                              style={{ color: programColor(entry.position) }}
                            >
                              {PROGRAM_SYMBOL[entry.position]}
                            </span>
                            <span className="font-medium">
                              {PROGRAM_LABEL[entry.position]}
                              {entry.position !== 'no_statement' && (
                                <span className="ml-1 text-muted">
                                  ({formatSigned(programValue(entry.position) ?? 0)})
                                </span>
                              )}
                            </span>
                          </span>
                        ) : (
                          <span className="text-sm text-muted">Keine Position hinterlegt</span>
                        )
                      ) : numeric !== null ? (
                        <span className="flex items-center gap-2 text-sm">
                          <span
                            aria-hidden="true"
                            className="grid h-6 w-6 place-items-center rounded-full text-base font-bold ring-1 ring-line"
                            style={{ color: voteColor(numeric) }}
                          >
                            {voteSymbol(numeric)}
                          </span>
                          <span className="font-medium">
                            {voteLabel(numeric)}{' '}
                            <span className="tabular-nums text-muted">({formatSigned(numeric)})</span>
                          </span>
                        </span>
                      ) : (
                        <span className="text-sm text-muted">Keine Abstimmungsdaten</span>
                      )}
                    </div>

                    {source === 'program' && entry && (
                      <div className="mt-2 text-sm">
                        <p className="text-ink/90">{entry.justification}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <SourceRef id={entry.source} />
                          <span className="text-xs text-muted">Stand: {formatDate(entry.last_updated)}</span>
                        </div>
                      </div>
                    )}

                    <p className="mt-2 text-xs text-muted">
                      {contribution !== null ? (
                        <>
                          Beitrag: <strong className="text-ink">{formatNumber(contribution * weight)}</strong> von{' '}
                          {formatNumber(MAX_POINTS_PER_THESIS * weight)} Punkten
                          {weight > 1 ? ` (×${formatNumber(weight)} gewichtet)` : ' (ungewichtet)'}
                        </>
                      ) : user === null ? (
                        'Kein Punkte-Beitrag: Diese These zählt nicht (nicht beantwortet oder übersprungen).'
                      ) : (
                        'Kein Punkte-Beitrag: Für diese Partei liegt keine vergleichbare Position vor.'
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>

          {source === 'votes' && (
            <div className="mt-4 rounded-xl bg-surface-2/50 p-3 text-sm ring-1 ring-line/60">
              <h4 className="text-sm font-semibold">Zugrunde liegende Abstimmungen</h4>
              {positionDoc && positionDoc.votes.length > 0 ? (
                <ul className="mt-2 space-y-3">
                  {positionDoc.votes.map((link) => {
                    const vote = bundle.votes.find((v) => v.id === link.vote);
                    if (!vote) return null;
                    return (
                      <li key={`${link.vote}-${link.polarity}`} className="rounded-lg bg-bg-2/50 p-2.5 text-xs ring-1 ring-line/50">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-sm font-medium text-ink">{vote.title}</span>
                          <span className="text-muted">{formatDate(vote.date)}</span>
                        </div>
                        <p className="mt-1 text-muted">
                          Polarität:{' '}
                          {link.polarity === 'same'
                            ? 'Ja-Stimme = Zustimmung zur These'
                            : 'Ja-Stimme = Ablehnung der These (invers)'}{' '}
                          · Formel: (Ja − Nein) / (Ja + Nein + Enthaltung) × 2
                        </p>
                        <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                          {partyIds.map((pid) => {
                            const res = vote.results[pid];
                            const p = party(pid);
                            return (
                              <li key={pid} className="tabular-nums">
                                <span className="text-muted">{p?.short ?? pid}:</span>{' '}
                                {res ? (
                                  <span>
                                    Ja {formatNumber(res.yes)} · Nein {formatNumber(res.no)} · Enth.{' '}
                                    {formatNumber(res.abstain)}
                                  </span>
                                ) : (
                                  <span className="text-muted">–</span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <SourceRef id={vote.source} />
                          {vote.url && (
                            <a
                              href={vote.url}
                              target="_blank"
                              rel="noreferrer"
                              className="underline decoration-dotted hover:text-ink"
                            >
                              Abstimmung ansehen ↗
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted">Zu dieser These sind keine Abstimmungen hinterlegt.</p>
              )}
            </div>
          )}

          <p className="mt-4 text-xs text-muted">
            Punkte je These: 4 − |deine Antwort − Parteiposition|. Themen, die als wichtig markiert sind,
            zählen doppelt. <Link to="/methodik" className="underline decoration-dotted hover:text-ink">So wird gerechnet</Link>
          </p>
        </div>
      )}
    </article>
  );
}
