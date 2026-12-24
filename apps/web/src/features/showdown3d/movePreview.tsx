/**
 * Debug-Vorschau einzelner Moves und der K.O.-Zeitlupensequenz (/move-preview.html).
 *
 * Query-Parameter:
 *   ?move=roundhouse|backflip_kick|flying_knee|spinning_backfist|dropkick|
 *         superman_punch|suplex|uppercut|spin_kick|body_slam|taunt|dodge   (Standard: roundhouse)
 *   &ko=1            K.O.-Sequenz (Launch, Zeitlupe, Kamera-Orbit) statt normalem Treffer
 *   &speed=1          Spieltempo (z. B. 0.4 für langsame Screenshots)
 *   &quality=low|high (Standard: low)
 *   &loop=1           automatisch wiederholen (Standard: 1)
 *   &loopAt=5.0       Weltzeit (s), ab der neu gestartet wird
 *   &hud=0            Overlay ausblenden
 */
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import '@fontsource-variable/inter';
import '@fontsource/press-start-2p';
import {
  SHOWDOWN_MOVES,
  type BrawlTimeline,
  type BrawlTimelineEvent,
  type ShowdownMove,
} from '@wk/game-logic';
import type { StageQuality, StagedFighter } from './resolve';
import { FALLBACK_APPEARANCE } from './resolve';
import { ShowdownWorld } from './stage';
import { StageScene } from './StageScene';

const params = new URLSearchParams(window.location.search);
const rawMove = params.get('move') ?? 'roundhouse';
type PreviewMove = ShowdownMove | 'taunt' | 'dodge';
const move: PreviewMove = (SHOWDOWN_MOVES as readonly string[]).includes(rawMove)
  ? (rawMove as ShowdownMove)
  : rawMove === 'taunt' || rawMove === 'dodge'
    ? rawMove
    : 'roundhouse';
const koMode = params.get('ko') === '1';
const speedParam = Number(params.get('speed') ?? '1');
const speed = Number.isFinite(speedParam) && speedParam > 0 ? Math.max(0.25, Math.min(2, speedParam)) : 1;
const quality: StageQuality = params.get('quality') === 'high' ? 'high' : 'low';
const loopEnabled = params.get('loop') !== '0';
const loopAtParam = Number(params.get('loopAt') ?? (koMode ? '6.2' : '5.1'));
const loopAt = Number.isFinite(loopAtParam) && loopAtParam > 0 ? loopAtParam : koMode ? 6.2 : 5.1;
const showHud = params.get('hud') !== '0';
const SEED = `move-preview:${move}:${koMode ? 'ko' : 'normal'}`;

const FIGHTERS: StagedFighter[] = [
  {
    partyId: 'a',
    name: 'Angreifer A',
    short: 'A',
    partyName: 'Team A',
    color: '#f5c542',
    textColor: '#1a1405',
    catchphrases: [],
    logoOnly: false,
    appearance: {
      ...FALLBACK_APPEARANCE,
      height: 1.04,
      build: 'average',
      outfit: 'suit',
      outfit_color: '#1f4f9a',
      hair_color: '#3b2a1c',
      hair_style: 'short',
      tie: true,
    },
    victory: { template: 'generic_dance', caption: 'Sieg!' },
  },
  {
    partyId: 'b',
    name: 'Verteidiger B',
    short: 'B',
    partyName: 'Team B',
    color: '#e85d4a',
    textColor: '#ffffff',
    catchphrases: [],
    logoOnly: false,
    appearance: {
      ...FALLBACK_APPEARANCE,
      height: 0.98,
      build: 'slim',
      outfit: 'blazer',
      outfit_color: '#7a2743',
      hair_color: '#1f2937',
      hair_style: 'bob',
      glasses: 'round',
    },
    victory: { template: 'generic_dance', caption: 'Sieg!' },
  },
];

function buildPreviewTimeline(): BrawlTimeline {
  const events: BrawlTimelineEvent[] = [
    { type: 'intro', time: 0, order: ['a', 'b'], text: 'Vorschau' },
  ];
  if (koMode) {
    events.push({
      type: 'ko',
      time: 2400,
      fighterId: 'b',
      attackerId: 'a',
      rank: 2,
      percent: 41,
      koStyle: params.get('crumple') === '1' ? 'ko_crumple' : 'ko_launch',
      move: move === 'taunt' || move === 'dodge' ? 'roundhouse' : move,
      hpAfter: { a: 74, b: 0 },
      text: 'Ausgezählt!',
    });
  } else if (move === 'taunt') {
    events.push(
      { type: 'taunt', time: 2200, round: 1, topicId: 'klima', topicTitle: 'Klima', fighterId: 'b' },
      { type: 'taunt', time: 3900, round: 1, topicId: 'klima', topicTitle: 'Klima', fighterId: 'a' },
    );
  } else if (move === 'dodge') {
    events.push(
      {
        type: 'dodge',
        time: 2200,
        round: 1,
        topicId: 'klima',
        topicTitle: 'Klima',
        attackerId: 'a',
        defenderId: 'b',
        move: 'hook',
      },
      {
        type: 'dodge',
        time: 3900,
        round: 1,
        topicId: 'klima',
        topicTitle: 'Klima',
        attackerId: 'b',
        defenderId: 'a',
        move: 'kick',
      },
    );
  } else {
    events.push(
      {
        type: 'hit',
        time: 2200,
        round: 1,
        topicId: 'klima',
        topicTitle: 'Klima',
        attackerId: 'a',
        defenderId: 'b',
        move,
        damage: 4,
        reaction: 'stagger',
        big: false,
        counter: false,
        comboId: 1,
        comboIndex: 0,
        comboLength: 1,
        hpAfter: { a: 100, b: 96 },
        text: 'Treffer',
      },
      {
        type: 'hit',
        time: 3900,
        round: 1,
        topicId: 'klima',
        topicTitle: 'Klima',
        attackerId: 'b',
        defenderId: 'a',
        move,
        damage: 4,
        reaction: 'stagger',
        big: false,
        counter: false,
        comboId: 2,
        comboIndex: 0,
        comboLength: 1,
        hpAfter: { a: 96, b: 96 },
        text: 'Treffer',
      },
    );
  }
  return {
    seed: SEED,
    introOrder: ['a', 'b'],
    introMs: 1400,
    roundMs: 0,
    roundsEndMs: 0,
    finaleAt: 999_999,
    victoryAt: null,
    durationMs: 999_999,
    events,
    hpTracks: {
      a: [{ time: 0, hp: 100 }],
      b: [{ time: 0, hp: 100 }],
    },
  };
}

function LoopWatcher({ world, onLoop }: { world: ShowdownWorld; onLoop: () => void }) {
  const fired = useRef(false);
  useFrame(() => {
    if (fired.current || !loopEnabled) return;
    if (world.time >= loopAt) {
      fired.current = true;
      onLoop();
    }
  });
  return null;
}

function App() {
  const [loop, setLoop] = useState(0);
  const world = useMemo(() => {
    const timeline = buildPreviewTimeline();
    const w = new ShowdownWorld(FIGHTERS, SEED, timeline);
    w.setSpeed(speed);
    return w;
  }, [loop]);

  useEffect(() => {
    (window as unknown as { __movePreview?: { world: ShowdownWorld; loop: () => void } }).__movePreview = {
      world,
      loop: () => setLoop((l) => l + 1),
    };
  }, [world]);

  const label = `${koMode ? 'K.O.' : move}${speed !== 1 ? ` · ×${speed}` : ''}`;

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#070d1f' }}>
      <Canvas
        shadows={quality === 'high' ? 'percentage' : false}
        dpr={[1, quality === 'high' ? 2 : 1.5]}
        camera={{ fov: 44, position: [0, 4.05, 10.4], near: 0.1, far: 90 }}
        style={{ position: 'absolute', inset: 0 }}
        gl={{ antialias: quality === 'high', powerPreference: 'high-performance', alpha: false }}
        onCreated={({ gl }) => {
          gl.setClearColor('#070d1f');
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.04;
        }}
      >
        <StageScene key={loop} world={world} quality={quality} seed={4242} />
        <LoopWatcher key={`watch-${loop}`} world={world} onLoop={() => setLoop((l) => l + 1)} />
      </Canvas>
      {showHud && (
        <div
          style={{
            position: 'fixed',
            left: 14,
            top: 12,
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            padding: '6px 12px',
            borderRadius: 999,
            background: 'rgba(6,11,27,0.82)',
            border: '1px solid rgba(255,212,59,0.45)',
            fontFamily: '"Press Start 2P", ui-monospace, monospace',
            fontSize: 10,
            color: '#ffd43b',
            zIndex: 10,
          }}
        >
          <span>MOVE-VORSCHAU</span>
          <span style={{ color: '#fff6e0' }}>{label}</span>
          <span style={{ color: 'rgba(255,246,224,0.65)' }}>Loop {loop + 1}</span>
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
