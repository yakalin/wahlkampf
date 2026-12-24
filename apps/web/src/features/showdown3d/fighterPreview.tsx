/**
 * Eigenständige Dev-Vorschau einzelner Karikaturen (/fighter-preview.html).
 *
 * Query-Parameter:
 *   ?id=merz|weidel|scholz|habeck|reichinnek   Figur aus dem Content-Pack
 *   &angle=0..8        0 vorne, 1 45°, 2 Seite, 3 135°, 4 hinten, 5–7 links, 8 von oben
 *   &pose=idle|run     Haltung
 *   &zoom=head|full    Nahaufnahme Kopf/Oberkörper oder ganze Figur (Standard: full)
 *   &quality=low|high  Qualitätsstufe (Standard: low)
 *   &hud=0|1           Bedienleiste (Standard: 1)
 */
import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import '@fontsource-variable/inter';
import '@fontsource/press-start-2p';
import type { ContentBundle } from '@wk/content-schema';
import type { FighterRuntime, ShowdownWorld } from './stage';
import type { StageQuality, StagedFighter } from './resolve';
import { MODEL_SCALE } from './resolve';
import { BUILD_WIDTH, RIG_DIMS, type AnimAction } from './rig';
import { StageAssetsProvider } from './assets';
import { FighterRig } from './Caricature';

const params = new URLSearchParams(window.location.search);
const fighterId = params.get('id') ?? 'weidel';
const angleParam = params.get('angle');
const angleIndex = Math.max(0, Math.min(8, Number.isFinite(Number(angleParam)) ? Math.round(Number(angleParam)) : 0));
const poseParam = params.get('pose') === 'run' ? 'run' : 'idle';
const zoomParam = params.get('zoom') === 'head' ? 'head' : 'full';
const quality: StageQuality = params.get('quality') === 'high' ? 'high' : 'low';
const showHud = params.get('hud') !== '0';

const ANGLE_NAMES = [
  'vorne',
  '45° vorne rechts',
  'Seite rechts',
  '135° hinten rechts',
  'hinten',
  '225° hinten links',
  'Seite links',
  '315° vorne links',
  'von oben',
];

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

function buildRuntime(fighter: StagedFighter, index: number): FighterRuntime {
  const heightScale = fighter.appearance.height * MODEL_SCALE;
  const buildW = BUILD_WIDTH[fighter.appearance.build] ?? 1;
  const action: AnimAction =
    poseParam === 'run'
      ? { type: 'run', start: -100 }
      : { type: 'idle', start: -100 };
  const rt: FighterRuntime = {
    data: fighter,
    index,
    home: { x: 0, z: 0 },
    homeYaw: 0,
    pos: { x: 0, z: 0 },
    yaw: 0,
    targetYaw: 0,
    yHop: 0,
    phase: 0,
    action,
    actionEnd: null,
    ragdoll: null,
    ragdollPelvis: [0, 0.72 * heightScale, 0],
    ragdollYaw: 0,
    travel: null,
    moveStart: null,
    returnStarted: false,
    lastHitDir: null,
    showPilotGear: false,
    ko: false,
    tumble: null,
    approachFor: null,
    idleAngle: 0,
    idleRadius: 1.5,
    idleSpeed: 0,
    velX: 0,
    velZ: 0,
    friction: 24,
    goal: null,
    pending: [],
    defenses: [],
    gait: {
      phase: poseParam === 'run' ? 0.12 : 0,
      speed: poseParam === 'run' ? 2.4 : 0,
      runBlend: poseParam === 'run' ? 1 : 0,
      dirX: 0,
      dirZ: 1,
      turnPhase: 0,
      turnAmt: 0,
      bounce: 0,
      scale: heightScale,
      hipX: RIG_DIMS.hipX * buildW,
    },
    idleWanderTimer: 10,
    wanderCount: 0,
  };
  return rt;
}

function PreviewClock({
  runtime,
  world,
}: {
  runtime: FighterRuntime;
  world: ShowdownWorld;
}) {
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    world.time = t + 100;
    if (runtime.action.type === 'idle') runtime.gait.bounce = t * 2.4;
  });
  return null;
}

function FighterPreviewScene({ fighter }: { fighter: StagedFighter }) {
  const runtime = useMemo(() => buildRuntime(fighter, 0), [fighter]);
  const world = useMemo(() => ({ time: 100 }) as unknown as ShowdownWorld, []);
  const scale = fighter.appearance.height * MODEL_SCALE;

  const targetY = zoomParam === 'head' ? 1.27 * scale : 0.86 * scale;
  const radius = zoomParam === 'head' ? 1.95 : 4.4;
  const isTop = angleIndex === 8;
  const elev = isTop ? 1.25 : 0.1;
  const theta = (Math.min(angleIndex, 7) * Math.PI) / 4;
  const cameraPos: [number, number, number] = isTop
    ? [0.05, targetY + 2.35, 0.85]
    : [Math.sin(theta) * radius, targetY + elev * radius + 0.05, Math.cos(theta) * radius];

  return (
    <>
      <hemisphereLight args={['#e4efff', '#8e8476', 0.96]} />
      <ambientLight intensity={0.1} color="#ffffff" />
      <directionalLight position={[9, 17, 11]} intensity={1.0} color="#fff3e0" />
      <spotLight
        position={[0, 17.5, -1]}
        angle={0.95}
        penumbra={0.75}
        intensity={132}
        distance={44}
        decay={1.8}
        color="#eef5ff"
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}>
        <circleGeometry args={[6, 48]} />
        <meshStandardMaterial color="#59616f" roughness={0.95} />
      </mesh>
      <PreviewClock runtime={runtime} world={world} />
      <FighterRig runtime={runtime} world={world} quality={quality} />
      <CameraSetter position={cameraPos} target={[0, targetY, 0]} />
    </>
  );
}

function CameraSetter({
  position,
  target,
}: {
  position: [number, number, number];
  target: [number, number, number];
}) {
  useFrame(({ camera }) => {
    camera.position.set(...position);
    camera.lookAt(...target);
  });
  return null;
}

function App() {
  const [fighter, setFighter] = useState<StagedFighter | null>(null);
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
        const staged = toStaged(bundle);
        const raw =
          bundle.fighters.find((f) => f.id === fighterId || f.party === fighterId) ??
          bundle.fighters[0];
        setFighter(staged.find((f) => f.partyId === raw?.party) ?? staged[0] ?? null);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', color: '#fff' }}>
        Vorschau nicht verfügbar: {error}
      </div>
    );
  }
  if (!fighter) {
    return (
      <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', color: '#fff' }}>
        Figur wird geladen …
      </div>
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#6f7785' }}>
      <Canvas
        shadows={false}
        dpr={[1, 1.5]}
        camera={{ fov: 32, near: 0.05, far: 100, position: [0, 1.6, 4] }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
        onCreated={({ gl }) => {
          gl.setClearColor('#6f7785');
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.02;
        }}
      >
        <StageAssetsProvider>
          <FighterPreviewScene fighter={fighter} />
        </StageAssetsProvider>
      </Canvas>
      {showHud && (
        <div
          style={{
            position: 'fixed',
            left: 14,
            top: 12,
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            padding: '6px 10px',
            borderRadius: 999,
            background: 'rgba(10,16,30,0.72)',
            border: '1px solid rgba(255,255,255,0.14)',
            fontFamily: 'ui-sans-serif, system-ui, sans-serif',
            fontSize: 12,
            color: '#e7edf9',
          }}
        >
          <strong>{fighter.name}</strong>
          <span>
            {angleIndex}: {ANGLE_NAMES[angleIndex]}
          </span>
          <span>· {poseParam}</span>
          <span>· {zoomParam}</span>
        </div>
      )}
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
