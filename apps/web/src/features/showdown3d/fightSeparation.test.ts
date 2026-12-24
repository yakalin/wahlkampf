import { describe, expect, it } from 'vitest';
import {
  SHOWDOWN_BIG_MOVES,
  SHOWDOWN_MOVES,
  buildBrawlTimeline,
  buildShowdownScript,
  type BrawlTimeline,
  type ShowdownFighterInput,
  type ShowdownMove,
  type ShowdownTopicInput,
} from '@wk/game-logic';
import { ShowdownWorld } from './stage';
import { FALLBACK_APPEARANCE, cameraFacingYaw, type StagedFighter } from './resolve';
import {
  RING_POST_RADIUS,
  RING_ROPE_HALF,
  RING_ROPE_RADIUS,
  RING_STAND_RADIUS,
  fighterMetrics,
  freePathDistance,
  minFighterSeparation,
  ragdollBodyRadius,
  ragdollClearance,
  ringBoundaryDistance,
  ringPostObstacles,
  standingColliderDims,
  strikeDistance,
} from './rig';
import type { Appearance } from '@wk/content-schema';

const topics: ShowdownTopicInput[] = [
  { id: 'klima', title: 'Klima & Energie' },
  { id: 'wirtschaft', title: 'Wirtschaft' },
  { id: 'soziales', title: 'Soziales' },
  { id: 'bildung', title: 'Bildung' },
  { id: 'digital', title: 'Digitales' },
  { id: 'migration', title: 'Migration' },
];

/** Annähernd die realen Appearance-Werte aus content/packs/btw2025/fighters. */
const APPEARANCES: Appearance[] = [
  { ...FALLBACK_APPEARANCE, height: 1.12, build: 'slim' },
  { ...FALLBACK_APPEARANCE, height: 1.0, build: 'slim' },
  { ...FALLBACK_APPEARANCE, height: 1.0, build: 'average' },
  { ...FALLBACK_APPEARANCE, height: 0.98, build: 'average' },
  { ...FALLBACK_APPEARANCE, height: 0.98, build: 'average' },
];

function makeFighters(
  n: number,
  equal = false,
): { inputs: ShowdownFighterInput[]; staged: StagedFighter[] } {
  const staged: StagedFighter[] = [];
  const inputs: ShowdownFighterInput[] = [];
  for (let i = 0; i < n; i++) {
    const id = `p${i + 1}`;
    const percent = equal ? 50 : 80 - i * 12;
    const byTopic: Record<string, number> = {};
    topics.forEach((t, ti) => {
      byTopic[t.id] = equal ? 50 : Math.max(5, Math.min(98, percent + ((i * 7 + ti * 13) % 31) - 15));
    });
    inputs.push({ partyId: id, percent, byTopic });
    staged.push({
      partyId: id,
      name: `Partei ${i + 1}`,
      short: `P${i + 1}`,
      partyName: `Partei ${i + 1}`,
      color: '#cc3344',
      textColor: '#ffffff',
      catchphrases: [],
      logoOnly: false,
      appearance: APPEARANCES[i]!,
      victory: { template: 'generic_dance', caption: 'Sieg' },
    });
  }
  return { inputs, staged };
}

interface SimResult {
  minStanding: number;
  worstPairGap: number;
  longViolationFrames: number;
  minRagdoll: number;
  hitsChecked: number;
  hitsInRange: number;
  minHitRatio: number;
  maxHitRatio: number;
  frames: number;
  minTumbleObstacle: number;
  tumbleFrames: number;
  koCount: number;
  minKoStartGap: number;
  maxKoStep: number;
  maxKoRingRadius: number;
}

function simulate(n: number, seed: string, equal = false): SimResult {
  const { inputs, staged } = makeFighters(n, equal);
  const script = buildShowdownScript(inputs, topics, { seed });
  const timeline = buildBrawlTimeline(script, { seed });
  const world = new ShowdownWorld(staged, seed, timeline);
  const hits = timeline.events.filter(
    (e): e is Extract<(typeof timeline.events)[number], { type: 'hit' }> => e.type === 'hit',
  );
  let hitCursor = 0;
  let minStanding = Infinity;
  let worstPairGap = Infinity;
  let longViolationFrames = 0;
  let minRagdoll = Infinity;
  let hitsChecked = 0;
  let hitsInRange = 0;
  let minHitRatio = Infinity;
  let maxHitRatio = 0;
  let frames = 0;
  const violationRun = new Map<string, number>();
  const prevRagdoll = new Map<string, number | null>();
  let minTumbleObstacle = Infinity;
  let tumbleFrames = 0;
  let koCount = 0;
  let minKoStartGap = Infinity;
  let maxKoStep = 0;
  let maxKoRingRadius = 0;

  for (let i = 0; i < 60 * 200; i++) {
    world.advance(1 / 60);
    frames++;
    // K.O.-Starts und laufende Schleuder-/Rückstoßbahnen beobachten
    for (const rt of world.fighters.values()) {
      const prev = prevRagdoll.get(rt.data.partyId) ?? null;
      if (rt.ragdoll && rt.ragdoll.token !== prev) {
        koCount++;
        const cfg = rt.ragdoll;
        maxKoRingRadius = Math.max(maxKoRingRadius, Math.hypot(cfg.x, cfg.z));
        maxKoStep = Math.max(
          maxKoStep,
          Math.hypot(cfg.vx, cfg.vy, cfg.vz) / 60,
        );
        const ownR = fighterMetrics(rt.data.appearance).radius * 0.85;
        for (const other of world.fighters.values()) {
          if (other === rt) continue;
          if (other.ragdoll || other.ko || other.action.type === 'hidden' || other.action.type === 'down') {
            continue;
          }
          const gap =
            Math.hypot(other.pos.x - cfg.x, other.pos.z - cfg.z) -
            (ownR + fighterMetrics(other.data.appearance).radius);
          minKoStartGap = Math.min(minKoStartGap, gap);
        }
      }
      prevRagdoll.set(rt.data.partyId, rt.ragdoll ? rt.ragdoll.token : null);

      if (rt.action.type === 'hit' && (rt.tumble || Math.hypot(rt.velX, rt.velZ) > 0.2)) {
        if (rt.tumble) tumbleFrames++;
        const ownR = fighterMetrics(rt.data.appearance).radius * 0.85;
        for (const other of world.fighters.values()) {
          if (other === rt) continue;
          if (other.ragdoll) {
            const gap =
              Math.hypot(
                rt.pos.x - other.ragdollPelvis[0],
                rt.pos.z - other.ragdollPelvis[2],
              ) -
              (ownR + ragdollBodyRadius(other.data.appearance));
            minTumbleObstacle = Math.min(minTumbleObstacle, gap);
          } else if (
            !other.ko &&
            other.action.type !== 'hidden' &&
            other.action.type !== 'down'
          ) {
            const gap =
              Math.hypot(rt.pos.x - other.pos.x, rt.pos.z - other.pos.z) -
              (ownR + fighterMetrics(other.data.appearance).radius);
            minTumbleObstacle = Math.min(minTumbleObstacle, gap);
          }
        }
        for (const [px, pz] of [
          [-4.45, -4.45],
          [4.45, -4.45],
          [4.45, 4.45],
          [-4.45, 4.45],
        ] as const) {
          const gap = Math.hypot(rt.pos.x - px, rt.pos.z - pz) - (ownR + RING_POST_RADIUS);
          minTumbleObstacle = Math.min(minTumbleObstacle, gap);
        }
        const wallGap =
          RING_ROPE_HALF - RING_ROPE_RADIUS - (Math.abs(rt.pos.x) + ownR);
        minTumbleObstacle = Math.min(minTumbleObstacle, wallGap);
      }
    }
    if (world.ended && world.time > timeline.durationMs / 1000 + 6) break;

    const standing = Array.from(world.fighters.values()).filter(
      (rt) =>
        !rt.ragdoll &&
        !rt.ko &&
        rt.action.type !== 'hidden' &&
        rt.action.type !== 'down',
    );
    for (let a = 0; a < standing.length; a++) {
      for (let b = a + 1; b < standing.length; b++) {
        const A = standing[a]!;
        const B = standing[b]!;
        if (A.travel || B.travel) continue;
        const d = Math.hypot(A.pos.x - B.pos.x, A.pos.z - B.pos.z);
        const req = minFighterSeparation(
          fighterMetrics(A.data.appearance),
          fighterMetrics(B.data.appearance),
        );
        minStanding = Math.min(minStanding, d);
        worstPairGap = Math.min(worstPairGap, d - req);
        const key = `${A.data.partyId}:${B.data.partyId}`;
        if (d < req - 0.03) {
          const run = (violationRun.get(key) ?? 0) + 1;
          violationRun.set(key, run);
          if (run > 3) longViolationFrames++;
        } else {
          violationRun.set(key, 0);
        }
      }
    }
    // Stehende vs. liegende Ragdolls (vor der Siegerphase; im Test ruht das
    // Ragdoll-Becken, da die Rapier-Simulation nicht läuft – Worst Case).
    if (!world.victory) {
      for (const rg of world.fighters.values()) {
        if (!rg.ragdoll) continue;
        for (const A of standing) {
          if (A.travel) continue;
          const d = Math.hypot(
            A.pos.x - rg.ragdollPelvis[0],
            A.pos.z - rg.ragdollPelvis[2],
          );
          minRagdoll = Math.min(
            minRagdoll,
            d - (fighterMetrics(A.data.appearance).radius + ragdollClearance(rg.data.appearance)),
          );
        }
      }
    }
    while (hitCursor < hits.length && hits[hitCursor]!.time / 1000 <= world.time + 1e-6) {
      const ev = hits[hitCursor++]!;
      const atk = world.fighters.get(ev.attackerId);
      const def = world.fighters.get(ev.defenderId);
      if (!atk || !def || atk.ragdoll || def.ragdoll) continue;
      const dist = Math.hypot(atk.pos.x - def.pos.x, atk.pos.z - def.pos.z);
      const expected = strikeDistance(
        fighterMetrics(atk.data.appearance),
        fighterMetrics(def.data.appearance),
        ev.move,
      );
      if (expected > 0.2) {
        const ratio = dist / expected;
        if (ratio >= 0.72 && ratio <= 1.35) hitsInRange++;
        minHitRatio = Math.min(minHitRatio, ratio);
        maxHitRatio = Math.max(maxHitRatio, ratio);
        hitsChecked++;
      }
    }
  }
  return {
    minStanding,
    worstPairGap,
    longViolationFrames,
    minRagdoll,
    hitsChecked,
    hitsInRange,
    minHitRatio,
    maxHitRatio,
    frames,
    minTumbleObstacle,
    tumbleFrames,
    koCount,
    minKoStartGap,
    maxKoStep,
    maxKoRingRadius,
  };
}

describe('Körpermaße & Mindestabstand', () => {
  it('leitet den Mindestabstand aus Appearance/Rig ab', () => {
    const slim = fighterMetrics({ height: 0.98, build: 'slim' });
    const broadTall = fighterMetrics({ height: 1.12, build: 'broad' });
    expect(broadTall.radius).toBeGreaterThan(slim.radius);
    expect(broadTall.torsoDepth).toBeGreaterThan(slim.torsoDepth);
    // Mindestabstand zweier Figuren deckt mindestens beide Kopfradien + Luft ab.
    expect(minFighterSeparation(slim, slim)).toBeGreaterThan(slim.radius * 2);
    // Trefferdistanz ist größer als der reine Körperabstand (Armreichweite).
    expect(strikeDistance(slim, slim, 'jab')).toBeGreaterThan(minFighterSeparation(slim, slim) + 0.2);
  });
});

describe('Runde 7: neue Moves', () => {
  it('jeder Move hat eine Schlagdistanz klar über dem Mindestabstand', () => {
    const slim = fighterMetrics({ height: 0.98, build: 'slim' });
    const broad = fighterMetrics({ height: 1.12, build: 'broad' });
    for (const m of SHOWDOWN_MOVES) {
      expect(strikeDistance(slim, slim, m), `${m} slim`).toBeGreaterThan(
        minFighterSeparation(slim, slim),
      );
      expect(strikeDistance(broad, slim, m), `${m} broad`).toBeGreaterThan(
        minFighterSeparation(broad, slim),
      );
    }
    expect(SHOWDOWN_BIG_MOVES.length).toBeGreaterThanOrEqual(7);
  });

  it('alle großen Signature-Moves kommen in echten Timelines vor', () => {
    const { inputs } = makeFighters(5);
    const seen = new Set<ShowdownMove>();
    for (const seed of ['moves-1', 'moves-2', 'moves-3', 'moves-4']) {
      const script = buildShowdownScript(inputs, topics, { seed });
      const timeline = buildBrawlTimeline(script, { seed });
      for (const ev of timeline.events) {
        if (ev.type === 'hit' || ev.type === 'block' || ev.type === 'dodge') seen.add(ev.move);
        else if (ev.type === 'clash') {
          seen.add(ev.moveA);
          seen.add(ev.moveB);
        } else if (ev.type === 'ko' && ev.move) seen.add(ev.move);
      }
    }
    for (const m of SHOWDOWN_BIG_MOVES) {
      expect(seen.has(m), `${m} kommt vor`).toBe(true);
    }
    for (const m of SHOWDOWN_MOVES) {
      expect(seen.has(m), `${m} kommt vor`).toBe(true);
    }
  });
});

describe('ShowdownWorld: Figuren kleben nicht aneinander', () => {
  const cases: Array<[number, string]> = [
    [2, 'sep-2a'],
    [2, 'sep-2b'],
    [3, 'sep-3a'],
    [3, 'sep-3b'],
    [4, 'sep-4a'],
    [4, 'sep-4b'],
    [5, 'sep-5a'],
    [5, 'sep-5b'],
  ];

  it('hält den Körperabstand in kompletten Kämpfen (2–5 Figuren, mehrere Seeds)', () => {
    let globalMin = Infinity;
    let globalRagdoll = Infinity;
    let totalHits = 0;
    for (const [n, seed] of cases) {
      const r = simulate(n, seed);
      globalMin = Math.min(globalMin, r.minStanding);
      globalRagdoll = Math.min(globalRagdoll, r.minRagdoll);
      totalHits += r.hitsChecked;
      // Kein anhaltendes Ineinanderlaufen (Toleranz nur für die weiche,
      // iterative Korrektur; einzelne Frames ≤ 0,025 m unter dem Sollwert).
      expect(r.worstPairGap, `${seed}: worstPairGap`).toBeGreaterThan(-0.025);
      expect(r.longViolationFrames, `${seed}: anhaltende Verletzungen`).toBe(0);
      // Stehende Figuren stehen nicht in liegenden Ragdolls (vor Siegerehrung).
      expect(r.minRagdoll, `${seed}: stehend vs. Ragdoll`).toBeGreaterThan(-0.02);
      // Treffer landen auf Schlagdistanz (nicht in der Körpermitte).
      expect(r.hitsChecked, `${seed}: Treffer geprüft`).toBeGreaterThan(0);
      expect(r.minHitRatio, `${seed}: zu nah`).toBeGreaterThan(0.7);
      expect(r.maxHitRatio, `${seed}: zu weit`).toBeLessThan(2.0);
      // Tumble-/Schleuderbahnen bleiben frei von Figuren, Ragdolls und Pfosten.
      expect(r.tumbleFrames, `${seed}: Tumble-Frames`).toBeGreaterThan(0);
      expect(r.minTumbleObstacle, `${seed}: Tumble vs. Hindernis`).toBeGreaterThan(-0.03);
      // K.O.-Startwerte: im Ring, klar von Stehenden getrennt, kein Tunneling-Schritt.
      expect(r.koCount, `${seed}: K.O.s`).toBeGreaterThan(0);
      expect(r.minKoStartGap, `${seed}: K.O.-Startabstand`).toBeGreaterThan(-0.02);
      expect(r.maxKoRingRadius, `${seed}: K.O.-Startradius`).toBeLessThanOrEqual(
        RING_STAND_RADIUS + 0.01,
      );
      expect(r.maxKoStep, `${seed}: K.O.-Schrittweite`).toBeLessThan(
        RING_POST_RADIUS + RING_ROPE_RADIUS + 0.02,
      );
      // Mindestens 75 % aller Treffer landen auf Schlagdistanz (Rest: seltene
      // Kombo-Folgetreffer, deren Angreifer vorher noch in einer Reaktion hing).
      expect(r.hitsInRange / r.hitsChecked, `${seed}: Trefferquote auf Distanz`).toBeGreaterThan(0.75);
    }
    // Definitiver Mindestwert über alle Läufe: klar über den alten 0,78 m.
    expect(globalMin).toBeGreaterThan(1.0);
    expect(globalRagdoll).toBeGreaterThan(-0.02);
    expect(totalHits).toBeGreaterThan(100);
  }, 60_000);

  it('Gleichstand: auch mehrere Sieger stehen mit Körperabstand', () => {
    const r = simulate(5, 'sep-tie', true);
    expect(r.frames).toBeGreaterThan(600);
    expect(r.worstPairGap).toBeGreaterThan(-0.025);
    expect(r.longViolationFrames).toBe(0);
  }, 30_000);
});

/* ------------------------------------------------------------------ */
/* Runde 8: K.O.-/Knockdown-Flüge ohne Durchdringung                   */
/* ------------------------------------------------------------------ */

describe('Runde 8: Ring-Geometrie & Flugbahn-Helfer', () => {
  it('Kapsel-Collider einer stehenden Figur deckt die sichtbare Körperhöhe ab', () => {
    for (const app of APPEARANCES) {
      const dims = standingColliderDims(app);
      const bottom = dims.centerY - dims.halfHeight - dims.radius;
      expect(bottom).toBeGreaterThan(-0.05);
      expect(Math.abs(bottom)).toBeLessThan(0.06);
      expect(dims.topY).toBeGreaterThan(1.9);
      expect(dims.radius).toBeGreaterThanOrEqual(0.3);
      // Kapsel-Proportionen müssen zu einer Rapier-Kapsel passen
      expect(dims.halfHeight).toBeGreaterThan(0);
      expect(dims.height).toBeCloseTo(2 * (dims.halfHeight + dims.radius), 5);
    }
  });

  it('freie Wegstrecke erkennt Hindernisse und den Ringrand', () => {
    const obstacles = [{ x: 1, z: 0, r: 0.5 }];
    // Start (-2,0), Körperradius 0.5 → Kontakt bei x = 1 - 1.0 = 0 → 2 m
    expect(freePathDistance(-2, 0, 1, 0, 10, 0.5, obstacles)).toBeCloseTo(2, 4);
    // Startet im Hindernis → 0
    expect(freePathDistance(1, 0, 1, 0, 10, 0.5, obstacles)).toBe(0);
    // Strahl in Gegenrichtung trifft nicht
    expect(freePathDistance(-2, 0, -1, 0, 10, 0.5, obstacles)).toBe(10);
    expect(ringBoundaryDistance(0, 0, 1, 0, 10, RING_STAND_RADIUS)).toBeCloseTo(
      RING_STAND_RADIUS,
      5,
    );
    expect(ringBoundaryDistance(3, 0, 1, 0, 10, RING_STAND_RADIUS)).toBeCloseTo(
      RING_STAND_RADIUS - 3,
      5,
    );
    expect(ringPostObstacles()).toHaveLength(4);
    for (const o of ringPostObstacles()) expect(o.r).toBe(RING_POST_RADIUS);
  });

  it('liegende Ragdolls haben einen größeren Hindernisradius als der reine Freiraum', () => {
    for (const app of APPEARANCES) {
      expect(ragdollBodyRadius(app)).toBeGreaterThan(ragdollClearance(app));
      expect(RING_ROPE_HALF - RING_ROPE_RADIUS).toBeGreaterThan(4.3);
    }
  });
});

function customKnockTimeline(seed: string): BrawlTimeline {
  return {
    seed,
    introOrder: ['p1', 'p2', 'p3'],
    introMs: 1400,
    roundMs: 0,
    roundsEndMs: 0,
    finaleAt: 999_999,
    victoryAt: null,
    durationMs: 999_999,
    events: [
      { type: 'intro', time: 0, order: ['p1', 'p2', 'p3'], text: 'Test' },
      {
        type: 'hit',
        time: 4000,
        round: 1,
        topicId: 'klima',
        topicTitle: 'Klima',
        attackerId: 'p1',
        defenderId: 'p2',
        move: 'superman_punch',
        damage: 12,
        reaction: 'knockback',
        big: true,
        counter: false,
        comboId: 1,
        comboIndex: 0,
        comboLength: 1,
        hpAfter: { p1: 100, p2: 88, p3: 100 },
        text: 'Rückstoß',
      },
    ],
    hpTracks: {
      p1: [{ time: 0, hp: 100 }],
      p2: [{ time: 0, hp: 100 }],
      p3: [{ time: 0, hp: 100 }],
    },
  };
}

interface BlockerResult {
  tumbleFrames: number;
  minGap: number;
  minGapOwn: number;
  moved: number;
  endedInsideRing: boolean;
}

/**
 * Simuliert einen kräftigen Rückstoß (Tumble-Bogen) mit einer dritten Figur
 * im Weg – einmal stehend, einmal als liegendes Ragdoll. Ohne Rapier werden
 * nur die Programmlogik (Bahnplanung + Laufzeit-Korrektur) und die
 * geometrischen Abstände geprüft.
 */
function runBlockerHit(kind: 'standing' | 'lying'): BlockerResult {
  const { staged } = makeFighters(3);
  const world = new ShowdownWorld(staged, `blocker-${kind}`, customKnockTimeline(`blocker-${kind}`));
  while (world.time < 2.32) world.advance(1 / 60);
  const place = (id: string, x: number, z: number) => {
    const rt = world.fighters.get(id)!;
    rt.home = { x, z };
    rt.pos = { x, z };
    rt.homeYaw = cameraFacingYaw(x, z);
    rt.yaw = rt.homeYaw;
    rt.targetYaw = rt.homeYaw;
    rt.travel = null;
    rt.goal = null;
    rt.velX = 0;
    rt.velZ = 0;
    rt.ragdollPelvis = [x, 0.72 * rt.gait.scale, z];
  };
  place('p1', 0.4, -1.2);
  place('p2', 0.4, 0.3);
  place('p3', 1.7, 2.3);
  if (kind === 'lying') {
    const p3 = world.fighters.get('p3')!;
    p3.ko = true;
    p3.action = { type: 'down', start: 0 };
    p3.ragdoll = {
      token: 9001,
      x: 1.7,
      z: 2.3,
      yaw: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      style: 'ko_launch',
      getUpAt: null,
      seed: 77,
      scale: p3.data.appearance.height * 1.2,
      startedAt: 0,
    };
    p3.ragdollPelvis = [1.7, 0.32, 2.3];
  }
  const p2 = world.fighters.get('p2')!;
  const p3 = world.fighters.get('p3')!;
  const start = { x: p2.pos.x, z: p2.pos.z };
  let tumbleFrames = 0;
  let minGap = Infinity;
  let minGapOwn = Infinity;
  let moved = 0;
  for (let i = 0; i < 60 * 3; i++) {
    world.advance(1 / 60);
    if (p2.action.type === 'hit' && (p2.tumble || Math.hypot(p2.velX, p2.velZ) > 0.2)) {
      if (p2.tumble) tumbleFrames++;
      const ownR = fighterMetrics(p2.data.appearance).radius * 0.85;
      const gap = p3.ragdoll
        ? Math.hypot(p2.pos.x - p3.ragdollPelvis[0], p2.pos.z - p3.ragdollPelvis[2]) -
          (ownR + ragdollBodyRadius(p3.data.appearance))
        : Math.hypot(p2.pos.x - p3.pos.x, p2.pos.z - p3.pos.z) -
          (ownR + fighterMetrics(p3.data.appearance).radius);
      minGap = Math.min(minGap, gap);
      const p1 = world.fighters.get('p1')!;
      minGapOwn = Math.min(
        minGapOwn,
        Math.hypot(p2.pos.x - p1.pos.x, p2.pos.z - p1.pos.z) -
          (ownR + fighterMetrics(p1.data.appearance).radius),
      );
    }
    moved = Math.max(moved, Math.hypot(p2.pos.x - start.x, p2.pos.z - start.z));
  }
  return {
    tumbleFrames,
    minGap,
    minGapOwn,
    moved,
    endedInsideRing: Math.hypot(p2.pos.x, p2.pos.z) <= RING_STAND_RADIUS + 0.05,
  };
}

describe('Runde 8: Schleuder-/Rückstoßbahnen weichen Hindernissen aus', () => {
  it('Rückstoß in eine stehende dritte Figur wird umgelenkt/abgebremst', () => {
    const r = runBlockerHit('standing');
    expect(r.tumbleFrames).toBeGreaterThan(10);
    expect(r.moved).toBeGreaterThan(0.3);
    expect(r.minGap).toBeGreaterThan(-0.03);
    expect(r.minGapOwn).toBeGreaterThan(-0.05);
    expect(r.endedInsideRing).toBe(true);
  });

  it('Rückstoß in eine liegende Figur durchdringt sie nicht', () => {
    const r = runBlockerHit('lying');
    expect(r.tumbleFrames).toBeGreaterThan(10);
    expect(r.moved).toBeGreaterThan(0.3);
    expect(r.minGap).toBeGreaterThan(-0.03);
    expect(r.minGapOwn).toBeGreaterThan(-0.05);
    expect(r.endedInsideRing).toBe(true);
  });
});
