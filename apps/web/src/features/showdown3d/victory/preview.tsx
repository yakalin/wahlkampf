/**
 * Eigenständige Dev-Vorschau der Satire-Sieger-Animationen (/victory-preview.html).
 *
 * Query-Parameter:
 *   ?template=deportation_flight|money_rain|pirate_patch|heat_pump_rain|rent_cap_smash
 *   &party=afd|cdu-csu|spd|gruene|linke   (alternativ zur Vorlage)
 *   &quality=low|high                     (Standard: low)
 *   &t=<sekunden>                         (optional: eingefrorener Zeitpunkt für Dev-Screenshots)
 *
 * Startet direkt in der Victory-Phase mit einem Sieger aus dem Content-Pack.
 */
import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import '@fontsource-variable/inter';
import '@fontsource-variable/fraunces';
import '@fontsource/press-start-2p';
import '../../../styles.css';
import type { BrawlTimeline, BrawlVictoryEvent } from '@wk/game-logic';
import type { ContentBundle, VictoryTemplate } from '@wk/content-schema';
import { ShowdownWorld, VICTORY_ANIM_SEC, type RagdollConfig } from '../stage';
import { StageScene } from '../StageScene';
import { MODEL_SCALE, type StageQuality, type StagedFighter } from '../resolve';
import { SatireBadge, ShoutBubble } from './VictorySpeech';

const TEMPLATE_TO_PARTY: Record<string, string> = {
  deportation_flight: 'afd',
  money_rain: 'cdu-csu',
  pirate_patch: 'spd',
  heat_pump_rain: 'gruene',
  rent_cap_smash: 'linke',
};

const params = new URLSearchParams(window.location.search);
const requestedTemplate = params.get('template') ?? 'money_rain';
const requestedParty = params.get('party');
const quality: StageQuality = params.get('quality') === 'high' ? 'high' : 'low';
const frozenTimeParam = params.get('t');
const frozenTime = frozenTimeParam !== null && Number.isFinite(Number(frozenTimeParam)) ? Math.max(0, Number(frozenTimeParam)) : null;

function toStaged(bundle: ContentBundle): StagedFighter[] {
  const partyById = new Map(bundle.parties.map((p) => [p.id, p]));
  return bundle.fighters.map((f) => {
    const p = partyById.get(f.party);
    return {
      partyId: f.party,
      name: f.display_name,
      short: p?.short ?? f.party.toUpperCase(),
      partyName: p?.name ?? f.party,
      color: f.color ?? p?.color ?? '#f5c542',
      textColor: p?.text_color ?? '#ffffff',
      catchphrases: f.catchphrases.map((c) => c.text),
      logoOnly: f.mode === 'logo',
      appearance: f.appearance,
      victory: f.victory,
    };
  });
}

function buildPreviewWorld(bundle: ContentBundle): { world: ShowdownWorld; winner: StagedFighter } | null {
  const staged = toStaged(bundle);
  const wantedParty = requestedParty ?? TEMPLATE_TO_PARTY[requestedTemplate];
  const winner =
    staged.find((f) => f.partyId === wantedParty) ??
    staged.find((f) => f.victory.template === (requestedTemplate as VictoryTemplate)) ??
    staged[0];
  if (!winner) return null;
  const victoryEvent: BrawlVictoryEvent = {
    type: 'victory',
    time: 0,
    winnerIds: [winner.partyId],
    rank: 1,
    percent: 47.3,
    text: 'Sieger-Ehrung',
  };
  const timeline: BrawlTimeline = {
    seed: `victory-preview:${winner.partyId}`,
    introOrder: staged.map((f) => f.partyId),
    introMs: 0,
    roundMs: 0,
    roundsEndMs: 0,
    finaleAt: 0,
    victoryAt: 0,
    durationMs: 60_000,
    events: [victoryEvent],
    hpTracks: {},
  };
  const world = new ShowdownWorld(staged, `victory-preview:${winner.partyId}`, timeline);
  // Dev-Vorschau: minimale Gait-Felder setzen, falls die Bühne sie erst im Spielverlauf initialisiert.
  for (const rt of world.fighters.values()) {
    (rt as unknown as { gait: Record<string, number> }).gait = {
      phase: 0,
      speed: 0,
      runBlend: 0,
      dirX: 0,
      dirZ: 1,
      turnPhase: 0,
      turnAmt: 0,
      bounce: rt.phase,
      scale: (rt.data.appearance.height || 1) * 1.2,
      hipX: 0.12,
    };
  }
  // Endzustand der Runde 5 simulieren: Nur die Sieger:in steht, alle anderen liegen als
  // Ragdoll am Boden (so lassen sich auch die gegnerbezogenen Requisiten prüfen).
  const orbitStart = 0.55;
  const cosA = Math.cos(orbitStart);
  const sinA = Math.sin(orbitStart);
  const loserSlots: Array<[number, number]> = [
    [-2.35, -0.45],
    [2.3, -0.35],
    [-1.6, 0.65],
    [1.65, 0.72],
  ];
  let loserIdx = 0;
  for (const rt of world.fighters.values()) {
    if (rt.data.partyId === winner.partyId) continue;
    const slot = loserSlots[loserIdx % loserSlots.length] ?? [-2, -0.4];
    const lx = slot[0];
    const lz = slot[1];
    const wx = lx * cosA + lz * sinA;
    const wz = -lx * sinA + lz * cosA;
    const scale = (rt.data.appearance.height || 1) * MODEL_SCALE;
    const cfg: RagdollConfig = {
      token: 900 + loserIdx,
      x: wx,
      z: wz,
      yaw: 0.3 + loserIdx * 1.15,
      vx: 0,
      vy: 0.4,
      vz: 0,
      style: 'ko_crumple',
      getUpAt: null,
      seed: 4711 + loserIdx * 97,
      scale,
      startedAt: 0,
    };
    rt.pos = { x: wx, z: wz };
    rt.yaw = cfg.yaw;
    rt.targetYaw = cfg.yaw;
    rt.ko = true;
    rt.action = { type: 'down', start: 0 };
    rt.ragdoll = cfg;
    rt.ragdollPelvis = [wx, 0.35, wz];
    rt.ragdollYaw = cfg.yaw;
    loserIdx++;
  }
  if (frozenTime !== null) {
    // Exakter Zeitpunkt für reproduzierbare Dev-Screenshots: Zustand vorab durchrechnen,
    // dann die Weltuhr anhalten (Physik/Ragdolls laufen weiter und kommen zur Ruhe).
    world.advance(0.001);
    const startSec = world.victory?.startSec ?? 0;
    let remaining = Math.max(0, frozenTime - (world.time - startSec));
    while (remaining > 1e-4) {
      const step = Math.min(0.05, remaining);
      world.advance(step);
      remaining -= step;
    }
    if (world.victory) world.time = world.victory.startSec + frozenTime;
    world.lastRate = 1;
    world.advance = (deltaReal: number) => {
      const real = Math.min(Math.max(deltaReal, 0), 0.2);
      world.camera.shake = Math.max(0, world.camera.shake - real * 2.35);
    };
    // In der eingefrorenen Vorschau bleiben die Nicht-Sieger unsichtbar (K.O.-Pose),
    // damit die Requisiten der Sieger-Animation frei geprüft werden können.
    let hiddenIdx = 0;
    for (const rt of world.fighters.values()) {
      if (rt.data.partyId === winner.partyId) continue;
      const slot = loserSlots[hiddenIdx % loserSlots.length] ?? [-2, -0.4];
      const lx = slot[0];
      const lz = slot[1];
      const wx = lx * cosA + lz * sinA;
      const wz = -lx * sinA + lz * cosA;
      rt.ragdoll = null;
      rt.ko = true;
      rt.action = { type: 'down', start: 0 };
      rt.pos = { x: wx, z: wz };
      rt.ragdollPelvis = [wx, 0.28, wz];
      rt.yaw = 0.3 + hiddenIdx * 1.15;
      hiddenIdx++;
    }
  }
  return { world, winner };
}

function PreviewOverlay({ world, winner }: { world: ShowdownWorld; winner: StagedFighter }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setTick((n) => (n + 1) % 1_000_000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const v = world.victory;
  const elapsed = v ? Math.max(0, world.time - v.startSec) : 0;
  const triumph = elapsed >= VICTORY_ANIM_SEC || world.triumphStarted;
  const victory = winner.victory;
  const satire = victory.satire !== false;
  const views =
    victory.template === 'rent_cap_smash' && !triumph
      ? Math.round(12400 + Math.pow(Math.max(0, elapsed), 2.2) * 186000)
      : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden font-sans text-ink">
      {!triumph ? (
        <div className="absolute inset-x-0 top-[max(10%,calc(env(safe-area-inset-top,0px)+0.75rem))] z-20 flex justify-center px-3 sm:top-[14%]">
          <div className="max-w-[92%] rounded-2xl border border-accent/50 bg-[#060b1b]/85 px-4 py-2 text-center shadow-[0_0_42px_-10px_var(--color-accent)] backdrop-blur-sm sm:px-5 sm:py-2.5">
            <div className="text-sm font-semibold sm:text-lg">{winner.name}</div>
            <div className="mt-0.5 font-arcade text-[clamp(0.55rem,1.5vw,1rem)] leading-relaxed text-accent">
              {victory.caption}
            </div>
          </div>
        </div>
      ) : (
        <div className="absolute inset-x-0 top-[max(10%,calc(env(safe-area-inset-top,0px)+0.75rem))] z-20 flex justify-center px-3 sm:top-[15%]">
          <div className="rounded-2xl border border-accent/55 bg-[#060b1b]/82 px-5 py-2.5 text-center shadow-[0_0_50px_-10px_var(--color-accent)] backdrop-blur-sm sm:px-6 sm:py-3">
            <div className="font-arcade text-[clamp(0.7rem,2vw,1.25rem)] leading-relaxed text-accent">
              SIEGER!
            </div>
            <div className="mt-1 text-sm font-semibold sm:text-lg">{winner.name}</div>
          </div>
        </div>
      )}
      <SatireBadge show={satire} subtle={triumph} />
      {!triumph && <ShoutBubble shout={victory.shout} source={victory.shout_source} />}
      {views !== null && (
        <div className="absolute right-3 top-[27%] z-20 rounded-xl border border-pink-300/50 bg-[#1b0a19]/85 px-3 py-2 text-right shadow-[0_0_26px_-8px_#ff5d8f] backdrop-blur-sm sm:right-4 sm:top-20">
          <div className="font-arcade text-[0.45rem] uppercase tracking-widest text-pink-200 sm:text-[0.52rem]">
            Views
          </div>
          <div className="font-arcade text-base tabular-nums text-pink-100 sm:text-2xl">
            {views.toLocaleString('de-DE')}
          </div>
          <div className="mt-0.5 text-[0.58rem] font-semibold text-pink-200/90 sm:text-[0.6rem]">
            ♥ Mietendeckel geht viral
          </div>
        </div>
      )}
    </div>
  );
}

function App() {
  const [data, setData] = useState<{ world: ShowdownWorld; winner: StagedFighter } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/content/btw2025.json')
      .then((r) => {
        if (!r.ok) throw new Error(`Content konnte nicht geladen werden (${r.status})`);
        return r.json() as Promise<ContentBundle>;
      })
      .then((bundle) => {
        if (cancelled) return;
        const built = buildPreviewWorld(bundle);
        if (!built) setError('Keine Kämpfer:innen im Content-Pack gefunden.');
        else setData(built);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const preview = useMemo(() => data, [data]);

  if (error) {
    return (
      <div className="grid h-full place-items-center p-6 text-center text-sm text-ink">
        <div>
          <p className="font-semibold text-accent">Vorschau nicht verfügbar</p>
          <p className="mt-2 text-muted">{error}</p>
        </div>
      </div>
    );
  }
  if (!preview) {
    return (
      <div className="grid h-full place-items-center text-sm text-muted">
        Sieger-Animation wird geladen …
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="absolute inset-0">
        <Canvas
          shadows={quality === 'high' ? 'percentage' : false}
          dpr={[1, 1.5]}
          camera={{ fov: 42, position: [0, 4.15, 11.25], near: 0.1, far: 90 }}
          gl={{ antialias: quality === 'high', powerPreference: 'high-performance', alpha: false }}
          onCreated={({ gl }) => {
            gl.setClearColor('#070d1f');
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.02;
          }}
        >
          <StageScene world={preview.world} quality={quality} seed={12345} />
        </Canvas>
      </div>
      <PreviewOverlay world={preview.world} winner={preview.winner} />
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
