import { useMemo, useState } from 'react';
import type { HostAggregate, PublicSessionState } from '@wk/protocol';
import { fromGroupMatches } from '@wk/game-logic';
import { Button, Card } from '../../ui';
import { ShowdownStage } from '../showdown3d';
import { useHostStore } from './hostStore';

type Stage = 'gate' | 'running' | 'finished';

/** Kurzer Audio-Unlock aus der Nutzer-Geste (Start-Button) für die Showdown-Sounds. */
function unlockAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const w = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    void ctx.resume().catch(() => undefined);
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Audio ist optional.
  }
}

/**
 * Grand Reveal im Plenarsaal: Einzug-Screen → eingebetteter Showdown → Hinweis zur Auswertung.
 * Der Showdown nutzt ausschließlich das deterministische ShowdownScript aus @wk/game-logic.
 */
export function HostShowdown({
  session,
  aggregate,
}: {
  session: PublicSessionState;
  aggregate: HostAggregate | null;
}) {
  const advance = useHostStore((s) => s.advance);
  const acting = useHostStore((s) => s.acting);
  const [stage, setStage] = useState<Stage>('gate');

  const k = session.options.minGroupSize;
  const gm = aggregate?.groupMatches ?? null;
  const data = gm && !gm.suppressed ? gm.data : null;
  const inputs = useMemo(() => (data ? fromGroupMatches(data.program) : []), [data]);

  if (!aggregate || gm == null) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center py-12 text-center">
        <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Finaler Wahlkampf</p>
        <h2 className="mt-3 text-4xl font-semibold md:text-5xl">Gleich geht es los</h2>
        <Card className="mt-6 w-full text-lg text-muted">Das Gruppenergebnis wird noch berechnet …</Card>
      </div>
    );
  }

  if (gm.suppressed) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center py-12 text-center">
        <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Finaler Wahlkampf</p>
        <h2 className="mt-3 text-4xl font-semibold md:text-5xl">Wahlkampf nicht möglich</h2>
        <Card className="mt-6 w-full space-y-3 border-0 p-8 text-lg ring-1 ring-line">
          <p className="text-2xl font-semibold text-ink">
            Zu wenige Antworten für eine anonyme Anzeige (mind. {k}).
          </p>
          <p className="text-muted">
            Der Wahlkampf kann nicht berechnet werden. Die Session geht direkt weiter zur Auswertung – dort
            erscheint ein Hinweis zur Anonymität.
          </p>
        </Card>
        <Button
          size="lg"
          onClick={() => void advance()}
          disabled={acting}
          className="mt-7 min-w-64 text-lg"
        >
          {acting ? '…' : 'Weiter zur Auswertung →'}
        </Button>
      </div>
    );
  }

  if (stage === 'gate') {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center py-12 text-center">
        <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Einzug</p>
        <h2 className="mt-3 text-4xl font-semibold md:text-6xl">Auf in den Plenarsaal!</h2>
        <p className="mt-4 max-w-xl text-xl text-muted">
          Gleich treten die Parteien im Grand Reveal gegeneinander an – eine humorvolle Visualisierung
          der Gruppenübereinstimmung, keine Wahlempfehlung.
        </p>
        <p className="mt-2 text-base text-muted">
          Figuren: {session.options.fighterMode === 'logo' ? 'Nur Parteilogos' : 'Stilisierte Personen'}
        </p>
        <Button
          size="lg"
          onClick={() => {
            unlockAudio();
            setStage('running');
          }}
          className="mt-7 min-w-64 text-xl"
        >
          Einzug starten →
        </Button>
      </div>
    );
  }

  if (stage === 'running') {
    return (
      <div className="mx-auto max-w-6xl py-2">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Finaler Wahlkampf</p>
          <Button variant="ghost" onClick={() => setStage('finished')}>
            Wahlkampf vorzeitig beenden
          </Button>
        </div>
        <ShowdownStage
          inputs={inputs}
          seed={`plenum-group-${session.code}`}
          fighterMode={session.options.fighterMode}
          controls
          onFinished={() => setStage('finished')}
          className="w-full"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center py-14 text-center">
      <p className="text-lg font-semibold uppercase tracking-[0.2em] text-accent">Wahlkampf beendet</p>
      <h2 className="mt-3 text-4xl font-semibold md:text-5xl">Weiter zur Auswertung</h2>
      <p className="mt-4 max-w-xl text-xl text-muted">
        Auf der Anzeigetafel siehst du transparent, wie das Gruppenergebnis zustande kam – getrennt nach
        Wahlprogramm und Abstimmungsverhalten.
      </p>
      <Button
        size="lg"
        onClick={() => void advance()}
        disabled={acting}
        className="mt-7 min-w-64 text-xl"
      >
        {acting ? '…' : 'Weiter zur Auswertung →'}
      </Button>
    </div>
  );
}
