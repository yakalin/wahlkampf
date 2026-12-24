import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { HostAggregate, PublicSessionState } from '@wk/protocol';
import { fromGroupMatches } from '@wk/game-logic';
import { Button, Card, cx } from '../../ui';
import { ShowdownStage } from '../showdown3d';
import { useArrived } from '../world3d/transition';
import { useWorld, type Station } from '../world3d/store';
import { useHostStore } from './hostStore';
import { HostPlenaryPortal } from './plenary/HostPlenaryPortal';

type Stage = 'gate' | 'running' | 'finished';

/** Station der Showdown-Phase (identisch zu `stationForHostPhase` in useHostWorld). */
const ARENA_STATION: Station = { kind: 'plenary', view: 'arena' };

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

/** Karte über der 3D-Welt (Wahlkampf-Einzug, Hinweise, Abschluss). */
function Showdown3DCard({
  eyebrow,
  title,
  children,
  center = false,
  status,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  center?: boolean;
  status?: boolean;
}) {
  return (
    <HostPlenaryPortal phase="showdown">
      <div className={cx('wk-host-showdown-layer', center && 'is-center')}>
        <section
          aria-label={title}
          aria-busy={status ? true : undefined}
          className="wk-host-showdown-card wk-glass-strong pointer-events-auto"
        >
          <p className="text-base font-bold uppercase tracking-[0.2em] text-accent md:text-lg">
            {eyebrow}
          </p>
          <h2 className="mt-1.5 font-display text-4xl font-semibold leading-tight md:text-5xl">
            {title}
          </h2>
          {children}
        </section>
      </div>
    </HostPlenaryPortal>
  );
}

/**
 * Grand Reveal im Plenarsaal: Einzug-Screen → eingebetteter Showdown → Hinweis zur Auswertung.
 * Der Showdown nutzt ausschließlich das deterministische ShowdownScript aus @wk/game-logic.
 *
 * Runde 10: Bei aktiver 3D-Welt läuft zuerst die Kamerafahrt in den Plenarsaal
 * (Station `{plenary, arena}` aus useHostWorld); der Start-Button erscheint nach
 * Ankunft (`useArrived`). Die Bühne füllt wie im Solo den Platz über der festen
 * Host-Leiste, damit „Weiter →“ jederzeit bedienbar bleibt. Der 2D-Fallback bleibt
 * unverändert; `onFinished` blockiert nie den Fortschritt der Session.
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
  const worldOn = useWorld((s) => s.enabled);
  const arrived = useArrived(ARENA_STATION);

  const k = session.options.minGroupSize;
  const gm = aggregate?.groupMatches ?? null;
  const data = gm && !gm.suppressed ? gm.data : null;
  const inputs = useMemo(() => (data ? fromGroupMatches(data.program) : []), [data]);

  // Bühne im 3D-Modus über der festen Host-Leiste enden lassen (siehe world.css).
  useEffect(() => {
    if (!worldOn || stage !== 'running') return;
    const root = document.documentElement;
    root.classList.add('wk-host-plenary-stage');
    return () => root.classList.remove('wk-host-plenary-stage');
  }, [worldOn, stage]);

  /* ------------------------- 3D-Welt: Overlays über dem Saal ------------------------- */
  if (worldOn) {
    if (!aggregate || gm == null) {
      return (
        <Showdown3DCard eyebrow="Finaler Wahlkampf" title="Gleich geht es los" center status>
          <p className="mt-3 text-lg text-muted md:text-xl">
            Das Gruppenergebnis wird noch berechnet …
          </p>
        </Showdown3DCard>
      );
    }

    if (gm.suppressed) {
      return (
        <Showdown3DCard eyebrow="Finaler Wahlkampf" title="Wahlkampf nicht möglich" center>
          <p className="mt-3 text-xl font-semibold leading-snug md:text-2xl">
            Zu wenige Antworten für eine anonyme Anzeige (mind. {k}).
          </p>
          <p className="mt-2 text-base text-muted md:text-lg">
            Der Wahlkampf kann nicht berechnet werden. Die Session geht direkt weiter zur Auswertung –
            dort erscheint ein Hinweis zur Anonymität.
          </p>
          <Button
            size="lg"
            onClick={() => void advance()}
            disabled={acting}
            className="mt-5 min-w-64 text-lg"
          >
            {acting ? '…' : 'Weiter zur Auswertung →'}
          </Button>
        </Showdown3DCard>
      );
    }

    if (stage === 'gate') {
      return (
        <Showdown3DCard eyebrow="Plenarsaal · Einzug" title="Auf in den Plenarsaal!">
          <p className="mt-3 text-lg leading-snug text-muted md:text-xl">
            Gleich treten die Parteien im Grand Reveal gegeneinander an – eine humorvolle Visualisierung
            der Gruppenübereinstimmung, keine Wahlempfehlung.
          </p>
          <p className="mt-1.5 text-base text-muted md:text-lg">
            Figuren: {session.options.fighterMode === 'logo' ? 'Nur Parteilogos' : 'Stilisierte Personen'}
          </p>
          {arrived ? (
            <Button
              size="lg"
              onClick={() => {
                unlockAudio();
                setStage('running');
              }}
              className="mt-5 min-w-64 text-lg md:text-xl"
            >
              Einzug starten →
            </Button>
          ) : (
            <p role="status" className="mt-4 text-lg font-semibold text-accent md:text-xl">
              Die Kamera fährt in den Plenarsaal … Du kannst auch direkt mit „Weiter →“ zur Auswertung.
            </p>
          )}
        </Showdown3DCard>
      );
    }

    if (stage === 'running') {
      if (!arrived) {
        return (
          <Showdown3DCard eyebrow="Plenarsaal · Einzug" title="Auf in den Plenarsaal!" status>
            <p role="status" className="mt-3 text-lg font-semibold text-accent md:text-xl">
              Die Kamera fährt in den Plenarsaal …
            </p>
          </Showdown3DCard>
        );
      }
      // Wie im Solo: Vollbild-Bühne (eigene Steuerleiste inkl. Überspringen); per CSS endet sie
      // über der Host-Leiste, die dadurch sichtbar und klickbar bleibt.
      return (
        <ShowdownStage
          inputs={inputs}
          seed={`plenum-group-${session.code}`}
          fighterMode={session.options.fighterMode}
          controls
          onFinished={() => setStage('finished')}
          className="w-full"
        />
      );
    }

    return (
      <Showdown3DCard eyebrow="Wahlkampf beendet" title="Weiter zur Auswertung" center>
        <p className="mt-3 text-lg text-muted md:text-xl">
          Auf der Anzeigetafel siehst du transparent, wie das Gruppenergebnis zustande kam – getrennt
          nach Wahlprogramm und Abstimmungsverhalten.
        </p>
        <Button
          size="lg"
          onClick={() => void advance()}
          disabled={acting}
          className="mt-5 min-w-64 text-lg md:text-xl"
        >
          {acting ? '…' : 'Weiter zur Auswertung →'}
        </Button>
      </Showdown3DCard>
    );
  }

  /* ------------------------ 2D-Fallback (unverändert) ------------------------ */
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
    // Die Bühne füllt im Vollbild das ganze Fenster (eigene Steuerleiste inkl. Überspringen).
    return (
      <ShowdownStage
        inputs={inputs}
        seed={`plenum-group-${session.code}`}
        fighterMode={session.options.fighterMode}
        controls
        onFinished={() => setStage('finished')}
        className="w-full"
      />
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
