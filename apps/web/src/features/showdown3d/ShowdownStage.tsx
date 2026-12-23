/**
 * Showdown-Bühne. ÜBERGANGSLÖSUNG: nutzt die bestehende 2D-Arena (PixiJS).
 * Wird vom Showdown-3D-Agent durch die 3D-Ragdoll-Version ersetzt – die Props (ShowdownStageProps)
 * bleiben stabil, damit Plenarsaal-Route und Host-Ansicht unverändert funktionieren.
 */
import { useEffect, useMemo, useRef } from 'react';
import { buildShowdownScript } from '@wk/game-logic';
import { useContent } from '../../lib/content';
import type { ResolvedFighter } from '../showdown/Arena';
import { ShowdownPlayer } from '../showdown/ShowdownPlayer';
import { ShowdownSfx } from '../showdown/sfx';
import type { ShowdownStageProps } from './types';

export function useResolvedFighters(inputs: ShowdownStageProps['inputs'], fighterMode: 'person' | 'logo') {
  const { bundle, party } = useContent();
  return useMemo<ResolvedFighter[]>(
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
          logoOnly: fighterMode === 'logo' || !fighter || fighter.mode === 'logo',
        };
      }),
    [inputs, bundle.fighters, party, fighterMode],
  );
}

export default function ShowdownStage({ inputs, seed, fighterMode, onFinished, sound = true, className }: ShowdownStageProps) {
  const { bundle } = useContent();
  const sfxRef = useRef<ShowdownSfx | null>(null);
  if (!sfxRef.current) sfxRef.current = new ShowdownSfx(sound);
  useEffect(() => {
    const s = sfxRef.current;
    return () => s?.dispose();
  }, []);
  const topics = useMemo(() => bundle.topics.map((t) => ({ id: t.id, title: t.title })), [bundle.topics]);
  const script = useMemo(() => buildShowdownScript(inputs, topics, { seed }), [inputs, topics, seed]);
  const resolved = useResolvedFighters(inputs, fighterMode);
  const ordered = useMemo(() => {
    const byId = new Map(resolved.map((f) => [f.partyId, f]));
    return script.introOrder.map((id) => byId.get(id)).filter((f): f is ResolvedFighter => !!f);
  }, [resolved, script]);

  return (
    <div className={className}>
      <ShowdownPlayer
        script={script}
        fighters={ordered}
        sfx={sfxRef.current}
        soundOn={sound}
        onToggleSound={() => undefined}
        onFinish={onFinished}
      />
    </div>
  );
}
