import { describe, expect, it } from 'vitest';
import {
  SHOWDOWN_BIG_MOVES,
  SHOWDOWN_MOVES,
  buildBrawlTimeline,
  buildShowdownScript,
  type ShowdownFighterInput,
  type ShowdownMove,
  type ShowdownTopicInput,
} from '@wk/game-logic';
import { ShowdownWorld } from './stage';
import { FALLBACK_APPEARANCE, type StagedFighter } from './resolve';
import {
  fighterMetrics,
  minFighterSeparation,
  ragdollClearance,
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

  for (let i = 0; i < 60 * 200; i++) {
    world.advance(1 / 60);
    frames++;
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
