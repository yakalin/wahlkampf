/**
 * Showdown-Bühne: 3D-Arcade-Boxkampf mit prozeduralen Karikaturen, Moves und
 * Rapier-Ragdolls. Rein visuell – Ausgang, Schaden und Platzierung stammen
 * ausschließlich aus dem deterministischen ShowdownScript (@wk/game-logic).
 *
 * Fallbacks:
 *  - prefers-reduced-motion → statische Rundenkarten (ReducedSequence)
 *  - kein WebGL / Fehler beim 3D-Start → bestehende 2D-PixiJS-Arena
 * `onFinished` wird in allen Fällen genau einmal aufgerufen.
 */
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import { buildShowdownScript, type ShowdownScript } from '@wk/game-logic';
import { useContent } from '../../lib/content';
import { Button } from '../../ui';
import type { ResolvedFighter } from '../showdown/Arena';
import { ReducedSequence } from '../showdown/ReducedSequence';
import { ShowdownPlayer } from '../showdown/ShowdownPlayer';
import { ShowdownSfx } from '../showdown/sfx';
import { Showdown3DPlayer } from './Showdown3DPlayer';
import {
  FALLBACK_APPEARANCE,
  detectStageQuality,
  detectWebGL,
  type StageQuality,
  type StagedFighter,
} from './resolve';
import type { ShowdownStageProps } from './types';

export function useResolvedFighters(
  inputs: ShowdownStageProps['inputs'],
  fighterMode: 'person' | 'logo',
): StagedFighter[] {
  const { bundle, party } = useContent();
  return useMemo<StagedFighter[]>(
    () =>
      inputs.map((input) => {
        const p = party(input.partyId);
        const fighter = bundle.fighters.find((f) => f.party === input.partyId);
        const logoOnly = fighterMode === 'logo' || !fighter || fighter.mode === 'logo';
        return {
          partyId: input.partyId,
          name: fighter?.display_name ?? p?.name ?? input.partyId,
          short: p?.short ?? input.partyId.toUpperCase().slice(0, 4),
          partyName: p?.name ?? input.partyId,
          color: fighter?.color ?? p?.color ?? '#f5c542',
          textColor: p?.text_color ?? '#ffffff',
          catchphrases: fighter?.catchphrases.map((c) => c.text) ?? [],
          logoOnly,
          appearance: fighter?.appearance ?? FALLBACK_APPEARANCE,
          victory: logoOnly
            ? { template: 'generic_dance' as const, caption: 'Siegertanz!', satire: false }
            : fighter?.victory ?? { template: 'generic_dance' as const, caption: 'Siegertanz!', satire: true },
        };
      }),
    [inputs, bundle.fighters, party, fighterMode],
  );
}

interface BoundaryProps {
  children: ReactNode;
  onFail: () => void;
}

class StageErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(): void {
    this.props.onFail();
  }

  render(): ReactNode {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

function ReducedFallback({
  script,
  fighters,
  onFinished,
}: {
  script: ShowdownScript;
  fighters: StagedFighter[];
  onFinished: () => void;
}) {
  const doneRef = useRef(false);
  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onFinished();
  }, [onFinished]);
  useEffect(() => {
    const id = window.setTimeout(finish, 6000);
    return () => window.clearTimeout(id);
  }, [finish]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="rounded-full bg-surface-2 px-3 py-1 text-xs text-muted ring-1 ring-line">
          Reduzierte Bewegung – statische Rundenkarten
        </span>
        <Button variant="secondary" onClick={finish}>
          Weiter zur Auswertung
        </Button>
      </div>
      <ReducedSequence script={script} fighters={fighters} />
    </div>
  );
}

export default function ShowdownStage({
  inputs,
  seed,
  fighterMode,
  onFinished,
  sound = true,
  controls = true,
  fullscreen = true,
  className,
}: ShowdownStageProps) {
  const { bundle } = useContent();
  const reducedMotion = useReducedMotion() ?? false;
  const [webgl] = useState<boolean>(() => detectWebGL());
  const [quality] = useState<StageQuality>(() => detectStageQuality());
  const [failed, setFailed] = useState(false);

  const topics = useMemo(() => bundle.topics.map((t) => ({ id: t.id, title: t.title })), [bundle.topics]);
  const script = useMemo(() => buildShowdownScript(inputs, topics, { seed }), [inputs, topics, seed]);
  const resolved = useResolvedFighters(inputs, fighterMode);
  const ordered = useMemo(() => {
    const byId = new Map(resolved.map((f) => [f.partyId, f]));
    return script.introOrder
      .map((id) => byId.get(id))
      .filter((f): f is StagedFighter => Boolean(f));
  }, [resolved, script]);

  const finishedRef = useRef(false);
  const finishOnce = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinished();
  }, [onFinished]);

  /* 2D-Fallback: eigene Sfx-Instanz + Tonzustand */
  const fallbackSfxRef = useRef<ShowdownSfx | null>(null);
  const [fallbackSound, setFallbackSound] = useState(sound);
  useEffect(() => {
    if (!fallbackSfxRef.current) fallbackSfxRef.current = new ShowdownSfx(sound);
    fallbackSfxRef.current.setEnabled(fallbackSound);
  }, [sound, fallbackSound]);
  useEffect(
    () => () => {
      fallbackSfxRef.current?.dispose();
      fallbackSfxRef.current = null;
    },
    [],
  );

  const use2D = !webgl || failed;

  if (reducedMotion) {
    return (
      <div className={className}>
        <ReducedFallback script={script} fighters={resolved} onFinished={finishOnce} />
      </div>
    );
  }

  if (use2D) {
    let sfx = fallbackSfxRef.current;
    if (!sfx) {
      sfx = new ShowdownSfx(fallbackSound);
      sfx.setEnabled(fallbackSound);
      fallbackSfxRef.current = sfx;
    }
    return (
      <div className={className}>
        <ShowdownPlayer
          script={script}
          fighters={ordered as ResolvedFighter[]}
          sfx={sfx}
          soundOn={fallbackSound}
          onToggleSound={() => {
            const next = !fallbackSound;
            setFallbackSound(next);
            sfx.unlock();
            sfx.setEnabled(next);
          }}
          onFinish={finishOnce}
        />
      </div>
    );
  }

  return (
    <StageErrorBoundary onFail={() => setFailed(true)}>
      <Showdown3DPlayer
        script={script}
        fighters={ordered}
        seed={seed}
        quality={quality}
        sound={sound}
        controls={controls}
        fullscreen={fullscreen}
        commentary={bundle.commentary}
        className={className}
        onFinished={finishOnce}
      />
    </StageErrorBoundary>
  );
}
