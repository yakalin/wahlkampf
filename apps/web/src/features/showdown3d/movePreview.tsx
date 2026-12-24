/**
 * Debug-Vorschau einzelner Moves und der K.O.-Zeitlupensequenz (/move-preview.html).
 *
 * Query-Parameter:
 *   ?move=roundhouse|backflip_kick|flying_knee|spinning_backfist|dropkick|
 *         superman_punch|suplex|uppercut|spin_kick|body_slam|taunt|dodge   (Standard: roundhouse)
 *   &ko=1            K.O.-Sequenz (Launch, Zeitlupe, Kamera-Orbit) statt normalem Treffer
 *   &speed=1          Spieltempo (z. B. 0.4 für langsame Screenshots)
 *   &quality=low|high (Standard: low)
 *   &scene=post|rope|fighter|lying   Zusatz-Szenarien (K.O. Richtung Pfosten/Seil, in stehende dritte Figur, auf liegende Figur)
 *   &knock=1          kräftiger Rückstoß/Tumble-Bogen statt Stagger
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
import { FALLBACK_APPEARANCE, cameraFacingYaw } from './resolve';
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
/** Zusatz-Szenarien für K.O.-Durchdringungen: post|rope|fighter|lying */
const rawScene = params.get('scene') ?? '';
const scene: '' | 'post' | 'rope' | 'fighter' | 'lying' | 'finale' = (
  ['post', 'rope', 'fighter', 'lying', 'finale'] as const
).find((s) => s === rawScene) ?? '';
const finaleMode = scene === 'finale';
/** Nicht-K.O. mit kräftigem Rückstoß/Tumble-Bogen (statt Stagger). */
const knockMode = params.get('knock') === '1';
const speedParam = Number(params.get('speed') ?? '1');
const speed = Number.isFinite(speedParam) && speedParam > 0 ? Math.max(0.25, Math.min(2, speedParam)) : 1;
const quality: StageQuality = params.get('quality') === 'high' ? 'high' : 'low';
const loopEnabled = params.get('loop') !== '0';
const defaultLoopAt = koMode
  ? scene === 'lying'
    ? 8.4
    : scene === 'finale'
      ? 17.4
      : scene === 'fighter' || scene === 'post' || scene === 'rope'
        ? 7.0
        : 6.2
  : knockMode
    ? 5.6
    : 5.1;
const loopAtParam = Number(params.get('loopAt') ?? String(defaultLoopAt));
const loopAt =
  Number.isFinite(loopAtParam) && loopAtParam > 0 ? loopAtParam : defaultLoopAt;
const showHud = params.get('hud') !== '0';
const SEED = `move-preview:${move}:${koMode ? 'ko' : knockMode ? 'knock' : 'normal'}:${scene}`;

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

/** Dritte Figur für Kollisions-Szenarien (steht im Flug-/Tumble-Weg). */
const EXTRA_FIGHTER: StagedFighter = {
  partyId: 'c',
  name: 'Dritte C',
  short: 'C',
  partyName: 'Team C',
  color: '#3f8f6b',
  textColor: '#f4fff8',
  catchphrases: [],
  logoOnly: false,
  appearance: {
    ...FALLBACK_APPEARANCE,
    height: 1.08,
    build: 'broad',
    outfit: 'suit',
    outfit_color: '#2f6b4f',
    hair_color: '#3a2a1c',
    hair_style: 'short',
  },
  victory: { template: 'generic_dance', caption: 'Sieg!' },
};

const FOURTH_FIGHTER: StagedFighter = {
  partyId: 'd',
  name: 'Vierte D',
  short: 'D',
  partyName: 'Team D',
  color: '#6a5acd',
  textColor: '#ffffff',
  catchphrases: [],
  logoOnly: false,
  appearance: {
    ...FALLBACK_APPEARANCE,
    height: 0.97,
    build: 'average',
    outfit: 'suit',
    outfit_color: '#4b3f8f',
    hair_color: '#5b4636',
    hair_style: 'bob',
  },
  victory: { template: 'generic_dance', caption: 'Sieg!' },
};

const FIFTH_FIGHTER: StagedFighter = {
  partyId: 'e',
  name: 'Fünfte E',
  short: 'E',
  partyName: 'Team E',
  color: '#e88a3f',
  textColor: '#1a1405',
  catchphrases: [],
  logoOnly: false,
  appearance: {
    ...FALLBACK_APPEARANCE,
    height: 1.02,
    build: 'broad',
    outfit: 'blazer',
    outfit_color: '#8a4a22',
    hair_color: '#2a211a',
    hair_style: 'short',
    glasses: 'round',
  },
  victory: { template: 'generic_dance', caption: 'Sieg!' },
};

const hasThird = scene === 'fighter' || scene === 'lying';
const sceneFighters = (): StagedFighter[] =>
  finaleMode
    ? [...FIGHTERS, EXTRA_FIGHTER, FOURTH_FIGHTER, FIFTH_FIGHTER]
    : hasThird
      ? [...FIGHTERS, EXTRA_FIGHTER]
      : FIGHTERS;

function placeFighter(world: ShowdownWorld, id: string, x: number, z: number): void {
  const rt = world.fighters.get(id);
  if (!rt) return;
  rt.home = { x, z };
  rt.pos = { x, z };
  rt.homeYaw = cameraFacingYaw(x, z);
  rt.yaw = rt.homeYaw;
  rt.targetYaw = rt.homeYaw;
  rt.ragdollPelvis = [x, 0.72 * rt.gait.scale, z];
}

function applyScene(world: ShowdownWorld): void {
  switch (scene) {
    case 'post':
      // B nahe der Eckpfosten/Seile; A schiebt diagonal in die Ecke.
      placeFighter(world, 'a', -1.2, -0.25);
      placeFighter(world, 'b', 2.7, 2.7);
      break;
    case 'rope':
      // B nahe am rechten Seil; K.O. geht direkt ins Seil.
      placeFighter(world, 'a', -0.4, 0.1);
      placeFighter(world, 'b', 2.85, 0.25);
      break;
    case 'fighter':
      // C steht stehend direkt in der Flugbahn von B (A stößt in Richtung C).
      placeFighter(world, 'a', 0.4, -1.2);
      placeFighter(world, 'b', 0.4, 0.3);
      placeFighter(world, 'c', 1.7, 2.3);
      break;
    case 'lying':
      // C wird zuerst K.O. geschlagen und liegt dann in B's diagonaler Flugbahn
      // (A, B, C auf einer Linie von hinten-links nach vorn-rechts).
      placeFighter(world, 'a', -0.6, -0.4);
      placeFighter(world, 'b', 0.7, 1.0);
      placeFighter(world, 'c', 2.0, 2.4);
      break;
    case 'finale':
      // Komplettes Finale: Sieger A knockt B, C, D, E nacheinander aus.
      placeFighter(world, 'a', -1.7, -1.0);
      placeFighter(world, 'b', 1.6, 1.1);
      placeFighter(world, 'c', -2.1, 1.9);
      placeFighter(world, 'd', 2.3, -1.6);
      placeFighter(world, 'e', 0.1, 2.8);
      break;
    default:
      break;
  }
}

function buildPreviewTimeline(): BrawlTimeline {
  const orderIds = finaleMode
    ? ['a', 'b', 'c', 'd', 'e']
    : hasThird
      ? ['a', 'b', 'c']
      : ['a', 'b'];
  const hitTime = hasThird ? 2600 : 2200;
  const events: BrawlTimelineEvent[] = [
    { type: 'intro', time: 0, order: orderIds, text: 'Vorschau' },
  ];
  if (finaleMode) {
    const koTargets = ['e', 'd', 'c', 'b'];
    const ranks: Record<string, number> = { e: 5, d: 4, c: 3, b: 2 };
    const hpAfter: Record<string, number> = { a: 66, b: 48, c: 52, d: 39, e: 29 };
    events.push({ type: 'finale', time: 3200, hpAfter: { ...hpAfter }, text: 'Die Glocke läutet!' });
    let lastKoTime = 0;
    koTargets.forEach((id, i) => {
      const time = 4800 + i * 2500;
      lastKoTime = time;
      hpAfter[id] = 0;
      events.push({
        type: 'ko',
        time,
        fighterId: id,
        attackerId: 'a',
        rank: ranks[id]!,
        percent: id === 'e' ? 29 : id === 'd' ? 39 : id === 'c' ? 52 : 48,
        koStyle: i % 2 === 0 ? 'ko_launch' : 'ko_crumple',
        move: 'suplex',
        hpAfter: { ...hpAfter },
        text: 'Ausgezählt!',
      });
    });
    const victoryTime = lastKoTime + 1800;
    events.push({
      type: 'victory',
      time: victoryTime,
      winnerIds: ['a'],
      rank: 1,
      percent: 66,
      text: 'Sieg!',
    });
    return {
      seed: SEED,
      introOrder: orderIds,
      introMs: 1400,
      roundMs: 0,
      roundsEndMs: 0,
      finaleAt: 3200,
      victoryAt: victoryTime,
      durationMs: victoryTime + 7200,
      events,
      hpTracks: Object.fromEntries(
        orderIds.map((id) => [id, [{ time: 0, hp: 100 }, { time: 3200, hp: hpAfter[id] ?? 0 }]]),
      ),
    };
  }
  if (koMode) {
    const koStyle = params.get('crumple') === '1' ? 'ko_crumple' : 'ko_launch';
    const koMove = move === 'taunt' || move === 'dodge' ? 'roundhouse' : move;
    if (scene === 'lying') {
      events.push({
        type: 'ko',
        time: 2600,
        fighterId: 'c',
        attackerId: null,
        rank: 3,
        percent: 28,
        koStyle,
        move: koMove,
        hpAfter: { a: 100, b: 100, c: 0 },
        text: 'Ausgezählt!',
      });
      events.push({
        type: 'ko',
        time: 5600,
        fighterId: 'b',
        attackerId: 'a',
        rank: 2,
        percent: 41,
        koStyle,
        move: koMove,
        hpAfter: { a: 100, b: 0, c: 0 },
        text: 'Ausgezählt!',
      });
    } else {
      events.push({
        type: 'ko',
        time: hitTime + 200,
        fighterId: 'b',
        attackerId: 'a',
        rank: 2,
        percent: 41,
        koStyle,
        move: koMove,
        hpAfter: hasThird ? { a: 100, b: 0, c: 100 } : { a: 74, b: 0 },
        text: 'Ausgezählt!',
      });
    }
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
  } else if (knockMode) {
    events.push({
      type: 'hit',
      time: hitTime,
      round: 1,
      topicId: 'klima',
      topicTitle: 'Klima',
      attackerId: 'a',
      defenderId: 'b',
      move,
      damage: 12,
      reaction: 'knockback',
      big: true,
      counter: false,
      comboId: 1,
      comboIndex: 0,
      comboLength: 1,
      hpAfter: hasThird ? { a: 100, b: 88, c: 100 } : { a: 100, b: 88 },
      text: 'Rückstoß',
    });
  } else {
    events.push(
      {
        type: 'hit',
        time: hitTime,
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
        hpAfter: hasThird ? { a: 100, b: 96, c: 100 } : { a: 100, b: 96 },
        text: 'Treffer',
      },
      {
        type: 'hit',
        time: hitTime + 1700,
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
        hpAfter: hasThird ? { a: 96, b: 96, c: 100 } : { a: 96, b: 96 },
        text: 'Treffer',
      },
    );
  }
  const hpTracks: BrawlTimeline['hpTracks'] = {
    a: [{ time: 0, hp: 100 }],
    b: [{ time: 0, hp: 100 }],
  };
  if (hasThird) hpTracks.c = [{ time: 0, hp: 100 }];
  return {
    seed: SEED,
    introOrder: orderIds,
    introMs: 1400,
    roundMs: 0,
    roundsEndMs: 0,
    finaleAt: 999_999,
    victoryAt: null,
    durationMs: 999_999,
    events,
    hpTracks,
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
    const w = new ShowdownWorld(sceneFighters(), SEED, timeline);
    applyScene(w);
    w.setSpeed(speed);
    return w;
  }, [loop]);

  useEffect(() => {
    (window as unknown as { __movePreview?: { world: ShowdownWorld; loop: () => void } }).__movePreview = {
      world,
      loop: () => setLoop((l) => l + 1),
    };
  }, [world]);

  const label = `${finaleMode ? 'Finale' : koMode ? 'K.O.' : knockMode ? 'Rückstoß' : move}${scene && !finaleMode ? ` · ${scene}` : ''}${speed !== 1 ? ` · ×${speed}` : ''}`;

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
