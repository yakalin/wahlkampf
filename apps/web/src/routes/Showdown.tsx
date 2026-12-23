import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useReducedMotion } from 'motion/react';
import { computeMatches, type GroupPartyMatch } from '@wk/matching';
import {
  buildShowdownScript,
  fromGroupMatches,
  fromPartyMatches,
  type ShowdownFighterInput,
} from '@wk/game-logic';
import { useContent } from '../lib/content';
import { useSolo } from '../lib/soloStore';
import { Button, ButtonLink, Card, Page, cx } from '../ui';
import type { ResolvedFighter } from '../features/showdown/Arena';
import { ShowdownPlayer } from '../features/showdown/ShowdownPlayer';
import { ResultBoard } from '../features/showdown/ResultBoard';
import { ReducedSequence } from '../features/showdown/ReducedSequence';
import { ShowdownSfx } from '../features/showdown/sfx';

type FighterStyle = 'person' | 'logo';

interface GroupShowdownData {
  program: GroupPartyMatch[];
  fighterMode: FighterStyle;
}

/** Liest `plenum-group-showdown` defensiv aus der sessionStorage. */
function parseGroupShowdown(raw: string): GroupShowdownData {
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object') throw new Error('ungültiges Format');
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.program)) throw new Error('ungültiges Format');
  const program: GroupPartyMatch[] = obj.program.map((item) => {
    if (!item || typeof item !== 'object') throw new Error('ungültiger Eintrag');
    const e = item as Record<string, unknown>;
    if (typeof e.partyId !== 'string' || e.partyId.length === 0) throw new Error('ungültige Partei');
    const percent =
      typeof e.percent === 'number' && Number.isFinite(e.percent) ? e.percent : null;
    const rawByTopic =
      e.byTopic && typeof e.byTopic === 'object' ? (e.byTopic as Record<string, unknown>) : {};
    const byTopic: Record<string, number | null> = {};
    for (const [topicId, value] of Object.entries(rawByTopic)) {
      byTopic[topicId] = typeof value === 'number' && Number.isFinite(value) ? value : null;
    }
    const n = typeof e.n === 'number' && Number.isFinite(e.n) ? e.n : 0;
    return { partyId: e.partyId, percent, byTopic, n };
  });
  if (program.length === 0) throw new Error('keine Parteien');
  const fighterMode: FighterStyle = obj.fighterMode === 'logo' ? 'logo' : 'person';
  return { program, fighterMode };
}

export default function Showdown() {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') === 'group' ? 'group' : 'solo';
  const reducedMotion = useReducedMotion() ?? false;
  const { bundle, party } = useContent();
  const answers = useSolo((s) => s.answers);
  const weights = useSolo((s) => s.weights);

  const [groupState, setGroupState] = useState<{
    status: 'idle' | 'loading' | 'ok' | 'error';
    data?: GroupShowdownData;
  }>({ status: mode === 'group' ? 'loading' : 'idle' });
  const [fighterStyle, setFighterStyle] = useState<FighterStyle>('person');
  const [soundOn, setSoundOn] = useState(true);
  const [phase, setPhase] = useState<'preview' | 'playing' | 'done'>('preview');
  const [replayKey, setReplayKey] = useState(0);
  const [wasReduced, setWasReduced] = useState(false);

  const sfxRef = useRef<ShowdownSfx | null>(null);
  if (!sfxRef.current) sfxRef.current = new ShowdownSfx(true);
  const sfx = sfxRef.current;

  // Gruppenmodus: Daten aus der sessionStorage laden (vom Host abgelegt)
  useEffect(() => {
    setPhase('preview');
    if (mode !== 'group') {
      setGroupState({ status: 'idle' });
      return;
    }
    setGroupState({ status: 'loading' });
    try {
      const raw = sessionStorage.getItem('plenum-group-showdown');
      if (!raw) throw new Error('keine Daten');
      const data = parseGroupShowdown(raw);
      setGroupState({ status: 'ok', data });
      setFighterStyle(data.fighterMode);
    } catch {
      setGroupState({ status: 'error' });
    }
  }, [mode]);

  // Audio-Instanz aufräumen + Ton-Schalter synchron halten
  useEffect(() => {
    const instance = sfxRef.current;
    return () => instance?.dispose();
  }, []);
  useEffect(() => {
    sfx.setEnabled(soundOn);
  }, [soundOn, sfx]);

  const matches = useMemo(
    () => computeMatches(bundle, answers, weights),
    [bundle, answers, weights],
  );

  const groupData = groupState.status === 'ok' ? groupState.data : undefined;
  const inputs = useMemo<ShowdownFighterInput[]>(() => {
    if (mode === 'group') {
      return groupData ? fromGroupMatches(groupData.program) : [];
    }
    return fromPartyMatches(matches.program);
  }, [mode, groupData, matches]);

  const answered = useMemo(
    () => Object.values(answers).filter((v) => v !== null && v !== undefined).length,
    [answers],
  );

  const topicInputs = useMemo(
    () => bundle.topics.map((t) => ({ id: t.id, title: t.title })),
    [bundle.topics],
  );

  const script = useMemo(() => {
    if (inputs.length === 0) return null;
    return buildShowdownScript(inputs, topicInputs, {
      seed: mode === 'group' ? 'plenum-group-showdown' : 'plenum-solo-showdown',
    });
  }, [inputs, topicInputs, mode]);

  const resolvedFighters = useMemo<ResolvedFighter[]>(
    () =>
      inputs.map((input) => {
        const p = party(input.partyId);
        const fighter = bundle.fighters.find((f) => f.party === input.partyId);
        return {
          partyId: input.partyId,
          name: fighter?.display_name ?? p?.name ?? input.partyId,
          short: p?.short ?? input.partyId.toUpperCase().slice(0, 4),
          partyName: p?.name ?? input.partyId,
          color: fighter?.color ?? p?.color ?? '#f5c542',
          textColor: p?.text_color ?? '#ffffff',
          catchphrases: fighter?.catchphrases.map((c) => c.text) ?? [],
          logoOnly: fighterStyle === 'logo' || !fighter || fighter.mode === 'logo',
        };
      }),
    [inputs, bundle.fighters, party, fighterStyle],
  );

  const arenaFighters = useMemo<ResolvedFighter[]>(() => {
    if (!script) return [];
    const byId = new Map(resolvedFighters.map((f) => [f.partyId, f]));
    return script.introOrder
      .map((id) => byId.get(id))
      .filter((f): f is ResolvedFighter => Boolean(f));
  }, [resolvedFighters, script]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    if (next) sfx.unlock();
    sfx.setEnabled(next);
  };

  const start = () => {
    if (!script) return;
    sfx.unlock();
    sfx.setEnabled(soundOn);
    setWasReduced(reducedMotion);
    setReplayKey((k) => k + 1);
    setPhase(reducedMotion ? 'done' : 'playing');
  };

  const replay = () => {
    if (!script) return;
    sfx.unlock();
    sfx.setEnabled(soundOn);
    setWasReduced(reducedMotion);
    setReplayKey((k) => k + 1);
    setPhase(reducedMotion ? 'done' : 'playing');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  };

  const finish = () => {
    setPhase('done');
  };

  const groupError = mode === 'group' && groupState.status === 'error';
  const loadingGroup = mode === 'group' && (groupState.status === 'loading' || groupState.status === 'idle');

  return (
    <Page bare wide className="py-5 sm:py-8">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        {loadingGroup && (
          <Card>
            <h1 className="text-2xl">Showdown</h1>
            <p className="mt-2 text-muted" role="status">
              Gruppenergebnis wird geladen …
            </p>
          </Card>
        )}

        {groupError && (
          <Card>
            <h1 className="text-2xl">Showdown</h1>
            <p className="mt-2 text-muted">
              Es liegen keine Gruppenergebnisse für den Showdown vor. Der Host startet den Showdown
              aus der Gruppenrunde heraus.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <ButtonLink to="/host">Zum Host-Bereich</ButtonLink>
              <ButtonLink to="/tour" variant="secondary">
                Zum Rundgang
              </ButtonLink>
            </div>
          </Card>
        )}

        {script && !groupError && !loadingGroup && (
          <>
            {phase === 'preview' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="font-arcade text-[0.6rem] uppercase tracking-[0.2em] text-accent">
                      {mode === 'group' ? 'Gruppenmodus' : 'Solo-Modus'}
                    </p>
                    <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                      Finaler Showdown
                    </h1>
                  </div>
                  <Link
                    to="/ergebnis"
                    className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
                  >
                    Zur Ergebnis-Auswertung
                  </Link>
                </div>

                <Card className="overflow-hidden">
                  <div className="flex flex-col gap-5">
                    <div role="note" className="rounded-2xl bg-accent/10 p-4 ring-1 ring-accent/35">
                      <p className="text-base font-semibold text-ink sm:text-lg">
                        Humorvolle Visualisierung deiner/eurer Übereinstimmungen – kein politischer
                        Wettkampf, keine Wahlempfehlung.
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-muted">
                        In der Arcade-Arena treten die Parteien in einem Battle-Royale an: Jede
                        Runde gehört zu einem Thema, die Figur mit höherer Themenübereinstimmung
                        trifft, und der Schaden wächst mit dem Unterschied. Im Finale entscheidet
                        das Gesamtranking – Gleichstände teilen sich den Rang. Es werden keine
                        Fotos und keine nachgebauten Figuren verwendet; alle Figuren sind
                        prozedural gezeichnete, stilisierte 2D-Charaktere.
                      </p>
                    </div>

                    {mode === 'solo' && answered === 0 && (
                      <div className="rounded-2xl bg-surface-2 p-4 text-sm text-muted ring-1 ring-line">
                        Du hast noch keine Thesen beantwortet – deshalb starten alle Parteien
                        „ohne Wertung“.{' '}
                        <Link to="/tour" className="text-ink underline underline-offset-4">
                          Jetzt den Rundgang starten
                        </Link>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="lg" onClick={start}>
                        Showdown starten
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={toggleSound}
                        aria-pressed={soundOn}
                        aria-label={soundOn ? 'Ton ausschalten' : 'Ton einschalten'}
                      >
                        <span aria-hidden="true">{soundOn ? '🔊' : '🔇'}</span>
                        Ton {soundOn ? 'an' : 'aus'}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setFighterStyle((s) => (s === 'logo' ? 'person' : 'logo'))}
                        aria-pressed={fighterStyle === 'logo'}
                      >
                        Figuren: {fighterStyle === 'logo' ? 'Nur Logos' : 'Personen'}
                      </Button>
                    </div>

                    <div>
                      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
                        Teilnehmende Parteien
                      </h2>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {script.placements.map((placement) => {
                          const info = resolvedFighters.find((f) => f.partyId === placement.partyId);
                          return (
                            <li
                              key={placement.partyId}
                              className={cx(
                                'inline-flex items-center gap-2 rounded-full bg-surface-2 px-3 py-1.5 text-sm ring-1 ring-line',
                                placement.status === 'unranked' && 'text-muted',
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className="inline-block size-3 rounded-sm ring-1 ring-black/40"
                                style={{ background: info?.color ?? 'var(--color-accent)' }}
                              />
                              <span>{info?.name ?? placement.partyId}</span>
                              <span className="font-arcade text-[0.55rem] text-muted">
                                {info?.short ?? placement.partyId}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      {mode === 'group' && groupData && (
                        <p className="mt-3 text-xs text-muted">
                          Grundlage: durchschnittliche Gruppenübereinstimmung je Partei und Thema
                          (Programm-Positionen).
                        </p>
                      )}
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {phase !== 'preview' && !wasReduced && (
              <ShowdownPlayer
                key={replayKey}
                script={script}
                fighters={arenaFighters}
                sfx={sfx}
                soundOn={soundOn}
                onToggleSound={toggleSound}
                onFinish={finish}
              />
            )}

            {phase !== 'preview' && wasReduced && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                    Finaler Showdown
                  </h1>
                  <span className="rounded-full bg-surface-2 px-3 py-1 text-xs text-muted ring-1 ring-line">
                    Reduzierte Bewegung – statische Rundenkarten
                  </span>
                </div>
                <ReducedSequence key={replayKey} script={script} fighters={resolvedFighters} />
                <ResultBoard
                  script={script}
                  fighters={resolvedFighters}
                  inputs={inputs}
                  mode={mode}
                  onReplay={replay}
                  variant="inline"
                />
              </>
            )}

            {phase === 'done' && !wasReduced && (
              <ResultBoard
                script={script}
                fighters={resolvedFighters}
                inputs={inputs}
                mode={mode}
                onReplay={replay}
                variant="overlay"
              />
            )}
          </>
        )}
      </div>
    </Page>
  );
}
