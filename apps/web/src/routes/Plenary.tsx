import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { computeMatches } from '@wk/matching';
import { fromPartyMatches } from '@wk/game-logic';
import { useContent } from '../lib/content';
import { useSolo } from '../lib/soloStore';
import { Button, Page, cx } from '../ui';
import { ShowdownStage } from '../features/showdown3d';
import { useStation, useWorld } from '../features/world3d/store';
import { useArrived, useTravelNavigate } from '../features/world3d/transition';
import { TravelButtonLink, TravelLink } from '../features/world3d/TravelLink';

const MIN_ANSWERED = 3;

export default function Plenary() {
  const [searchParams] = useSearchParams();
  const replay = searchParams.get('replay') === '1';
  const travelTo = useTravelNavigate();
  const { bundle } = useContent();
  const worldOn = useWorld((s) => s.enabled);

  const answers = useSolo((s) => s.answers);
  const weights = useSolo((s) => s.weights);
  const showdownSeen = useSolo((s) => s.showdownSeen);
  const setShowdownSeen = useSolo((s) => s.setShowdownSeen);

  const [phase, setPhase] = useState<'arrival' | 'arena'>(() => (replay ? 'arena' : 'arrival'));
  // Neuer Seed pro Show: Ausgang bleibt identisch (kommt aus den Übereinstimmungen),
  // aber Choreografie und Kommentar variieren bei jedem Ansehen.
  const [seed, setSeed] = useState(() => `plenum-solo-${Date.now()}`);
  const finishedRef = useRef(false);

  const stationView: 'arrival' | 'arena' = phase === 'arena' ? 'arena' : 'arrival';
  const station = useMemo(
    () => ({ kind: 'plenary' as const, view: stationView }),
    [stationView],
  );
  useStation(station);
  const arrived = useArrived(station);
  const boardStation = useMemo(() => ({ kind: 'plenary' as const, view: 'board' as const }), []);

  useEffect(() => {
    if (replay) {
      finishedRef.current = false;
      setPhase('arena');
    }
  }, [replay]);

  const inputs = useMemo(() => {
    const matches = computeMatches(bundle, answers, weights).program;
    return fromPartyMatches(matches);
  }, [bundle, answers, weights]);

  const answered = useMemo(
    () => Object.values(answers).filter((v) => v !== null && v !== undefined).length,
    [answers],
  );
  const enough = answered >= MIN_ANSWERED;

  const handleFinished = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setShowdownSeen(true);
    travelTo('/ergebnis', boardStation);
  }, [travelTo, boardStation, setShowdownSeen]);

  const startShowdown = () => {
    setSeed(`plenum-solo-${Date.now()}`);
    finishedRef.current = false;
    setPhase('arena');
  };

  const topBar = (
    <div className="flex items-center justify-between gap-3">
      <TravelLink
        to="/tour"
        className={cx(
          'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition',
          worldOn ? 'wk-glass text-ink/85 ring-1 ring-white/10 hover:text-ink' : 'text-muted hover:text-ink',
        )}
      >
        <span aria-hidden="true">←</span> Eingangshalle
      </TravelLink>
      <span
        className={cx(
          'rounded-full px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em]',
          worldOn ? 'wk-glass text-accent ring-1 ring-white/10' : 'text-accent',
        )}
      >
        Plenarsaal · Wahlkampf
      </span>
    </div>
  );

  const insufficient = (
    <section className={cx('w-full max-w-xl p-6 text-center sm:p-8', worldOn ? 'wk-glass-strong rounded-[2rem] ring-1 ring-white/10' : 'rounded-[2rem] bg-bg-2/80 ring-1 ring-line backdrop-blur-md')}>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Plenarsaal</p>
      <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">
        Noch zu wenige Thesen beantwortet.
      </h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
        Beantworte mindestens {MIN_ANSWERED} Thesen im Rundgang, damit der Wahlkampf deine
        Übereinstimmung mit den Parteien abbilden kann. Bisher hast du{' '}
        <strong className="text-ink">{answered}</strong> These{answered === 1 ? '' : 'n'} beantwortet.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <TravelButtonLink to="/tour" size="lg">
          Zurück zur Tour <span aria-hidden="true">→</span>
        </TravelButtonLink>
      </div>
    </section>
  );

  const arrival = (
    <section className={cx('w-full max-w-xl p-5 sm:p-7', worldOn ? 'wk-glass-strong rounded-[2rem] ring-1 ring-white/10' : 'rounded-[2rem] bg-bg-2/80 ring-1 ring-line backdrop-blur-md')}>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
        Plenarsaal · Einzug
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
        Der Bundestag ist versammelt.
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-ink/85 sm:text-base">
        Deine Antworten zu <strong className="text-ink">{answered}</strong> Thesen sind ausgewertet.
        Die Parteien ziehen in den Saal ein – gleich treten ihre Positionen im Ring gegeneinander
        an. Der Wahlkampf ist der humorvolle Höhepunkt vor deiner Auswertung.
      </p>

      <div
        role="note"
        className="mt-4 rounded-2xl bg-accent/10 px-4 py-3 ring-1 ring-accent/35"
      >
        <p className="text-sm font-semibold text-accent">
          Humorvolle Visualisierung, keine Wahlempfehlung.
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink/75">
          Der Wahlkampf ist ein spielerischer Vergleich deiner Übereinstimmung mit dokumentierten
          Parteipositionen aus den Wahlprogrammen (die Auswertung danach zeigt auch das Abstimmungsverhalten). Er ist keine Prognose und keine
          Empfehlung, eine bestimmte Partei zu wählen.
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="button" size="lg" onClick={startShowdown}>
          <span aria-hidden="true">▶</span>{' '}
          {showdownSeen || replay ? 'Wahlkampf nochmal starten' : 'Wahlkampf starten'}
        </Button>
        <TravelButtonLink to="/ergebnis" variant="secondary" size="lg">
          Direkt zur Auswertung
        </TravelButtonLink>
      </div>
      <p className="mt-3 text-xs text-muted">
        Mit dem Start wird der Ton eingeschaltet. Du kannst den Wahlkampf jederzeit überspringen.
      </p>
    </section>
  );

  const arena = (
    <section
      className={cx(
        'w-full max-w-5xl p-3 sm:p-5',
        worldOn
          ? 'wk-glass-strong rounded-[2rem] ring-1 ring-white/10'
          : 'rounded-[2rem] bg-bg-2/80 ring-1 ring-line backdrop-blur-md',
      )}
      aria-label="Wahlkampf im Plenarsaal"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
          Wahlkampf · Grand Reveal
        </p>
        <p className="text-xs text-muted">
          Keine Wahlempfehlung – humorvolle Visualisierung deiner Übereinstimmung.
        </p>
      </div>
      <ShowdownStage
        inputs={inputs}
        seed={seed}
        fighterMode="person"
        sound
        controls
        onFinished={handleFinished}
      />
    </section>
  );

  if (worldOn) {
    return (
      <div className="wk-overlay-root fixed inset-0 overflow-hidden">
        <div
          data-world-block
          className="pointer-events-auto absolute inset-x-4 top-[3.25rem] z-20 sm:inset-x-6 sm:top-[3.5rem]"
        >
          {topBar}
        </div>
        <div className="absolute inset-0 z-10 flex items-center justify-center px-4 pb-4 pt-16 sm:px-6">
          <div
            data-world-block
            className={cx(
              'pointer-events-auto flex w-full justify-center',
              phase === 'arrival' || !enough ? 'items-end pb-1 sm:pb-0' : 'items-center',
            )}
          >
            {!enough ? insufficient : phase === 'arrival' ? arrival : arrived ? arena : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Page wide className="pb-16">
      <div className="pt-2 sm:pt-6">
        {topBar}
        <div className="mt-8 flex justify-center">
          {!enough ? insufficient : phase === 'arrival' ? arrival : arrived ? arena : null}
        </div>
      </div>
    </Page>
  );
}
