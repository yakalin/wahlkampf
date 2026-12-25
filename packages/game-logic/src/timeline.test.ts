import { describe, expect, it } from 'vitest';
import {
  BRAWL_COMBO_GAP_MS,
  SHOWDOWN_BASE_MOVES,
  SHOWDOWN_BIG_MOVES,
  SHOWDOWN_MOVES,
  buildBrawlTimeline,
  buildShowdownScript,
  hpAt,
  type BrawlHitEvent,
  type BrawlStrikeEvent,
  type BrawlTimeline,
  type BrawlTimelineEvent,
  type ShowdownFighterInput,
  type ShowdownMove,
  type ShowdownTopicInput,
} from './index';

const topics: ShowdownTopicInput[] = [
  { id: 'klima', title: 'Klima & Energie' },
  { id: 'wirtschaft', title: 'Wirtschaft' },
  { id: 'soziales', title: 'Soziales' },
  { id: 'bildung', title: 'Bildung' },
  { id: 'digital', title: 'Digitales' },
  { id: 'migration', title: 'Migration' },
];

const five: ShowdownFighterInput[] = [
  {
    partyId: 'p1',
    percent: 78.5,
    byTopic: { klima: 90, wirtschaft: 70, soziales: 60, bildung: 80, digital: 85, migration: 55 },
  },
  {
    partyId: 'p2',
    percent: 66,
    byTopic: { klima: 55, wirtschaft: 80, soziales: 70, bildung: 65, digital: 60, migration: 75 },
  },
  {
    partyId: 'p3',
    percent: 52.5,
    byTopic: { klima: 45, wirtschaft: 50, soziales: 80, bildung: 40, digital: 55, migration: 45 },
  },
  {
    partyId: 'p4',
    percent: 41,
    byTopic: { klima: 30, wirtschaft: 35, soziales: 25, bildung: 70, digital: 45, migration: 35 },
  },
  {
    partyId: 'p5',
    percent: 29,
    byTopic: { klima: 20, wirtschaft: 25, soziales: 15, bildung: 10, digital: 50, migration: 20 },
  },
];

const two: ShowdownFighterInput[] = [
  {
    partyId: 'a',
    percent: 62.5,
    byTopic: { klima: 80, wirtschaft: 40, soziales: 70, bildung: 55, digital: 90, migration: 65 },
  },
  {
    partyId: 'b',
    percent: 48,
    byTopic: { klima: 50, wirtschaft: 65, soziales: 30, bildung: 50, digital: 20, migration: 35 },
  },
];

function scriptFor(fighters: ShowdownFighterInput[], seed: string | number = 'demo-42', t = topics) {
  return buildShowdownScript(fighters, t, { seed });
}

function timelineFor(fighters: ShowdownFighterInput[], seed: string | number = 'demo-42', t = topics) {
  const script = scriptFor(fighters, seed, t);
  return { script, timeline: buildBrawlTimeline(script, { seed }) };
}

const hitsOf = (tl: BrawlTimeline): BrawlHitEvent[] =>
  tl.events.filter((e): e is BrawlHitEvent => e.type === 'hit');
const strikesOf = (tl: BrawlTimeline): Array<BrawlHitEvent | BrawlStrikeEvent> =>
  tl.events.filter(
    (e): e is BrawlHitEvent | BrawlStrikeEvent =>
      e.type === 'hit' || e.type === 'block' || e.type === 'dodge',
  );

function hpAtEndOfRound(tl: BrawlTimeline, round: number): number {
  return tl.introMs + round * tl.roundMs;
}

describe('buildBrawlTimeline', () => {
  it('ist mit demselben Seed deterministisch und variiert mit dem Seed', () => {
    const script = scriptFor(five, 'seed-a');
    const a = buildBrawlTimeline(script, { seed: 'seed-a' });
    const b = buildBrawlTimeline(script, { seed: 'seed-a' });
    const c = buildBrawlTimeline(script, { seed: 'seed-a' });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    const other = buildBrawlTimeline(script, { seed: 'seed-b' });
    expect(other.events.length).toBeGreaterThan(0);
    expect(other.events).not.toEqual(a.events);
  });

  it('hat eine angemessene Gesamtdauer (~60–90 s bei Tempo ×1)', () => {
    const { timeline } = timelineFor(five);
    expect(timeline.durationMs).toBeGreaterThanOrEqual(60_000);
    expect(timeline.durationMs).toBeLessThanOrEqual(90_000);
    const t2 = timelineFor(two).timeline;
    expect(t2.durationMs).toBeGreaterThanOrEqual(60_000);
    expect(t2.durationMs).toBeLessThanOrEqual(90_000);
    // roundMs-Option wird respektiert
    const script = scriptFor(five);
    const short = buildBrawlTimeline(script, { seed: 's', roundMs: 4000 });
    expect(short.roundsEndMs).toBe(short.introMs + script.rounds.length * 4000);
    expect(short.durationMs).toBeLessThan(timeline.durationMs);
  });

  it('Events sind chronologisch sortiert und haben gültige Typen/IDs', () => {
    const { script, timeline } = timelineFor(five);
    for (let i = 1; i < timeline.events.length; i++) {
      expect(timeline.events[i]!.time).toBeGreaterThanOrEqual(timeline.events[i - 1]!.time);
    }
    const ids = new Set(script.introOrder);
    for (const ev of timeline.events) {
      if (ev.type === 'hit' || ev.type === 'block' || ev.type === 'dodge') {
        expect(ids.has(ev.attackerId)).toBe(true);
        expect(ids.has(ev.defenderId)).toBe(true);
        expect(ev.attackerId).not.toBe(ev.defenderId);
        expect(SHOWDOWN_MOVES).toContain(ev.move);
      }
      if (ev.type === 'ko') {
        expect(ids.has(ev.fighterId)).toBe(true);
        if (ev.attackerId) {
          expect(ids.has(ev.attackerId)).toBe(true);
          expect(ev.attackerId).not.toBe(ev.fighterId);
        }
      }
    }
  });

  it('verteilt den Schaden je Figur und Runde exakt wie das Skript', () => {
    for (const seed of ['demo-42', 0, 7, 'x']) {
      const { script, timeline } = timelineFor(five, seed);
      let prevHp: Record<string, number> = Object.fromEntries(script.introOrder.map((id) => [id, 100]));
      for (const round of script.rounds) {
        const hits = hitsOf(timeline).filter((h) => h.round === round.round);
        for (const id of script.introOrder) {
          const received = hits.filter((h) => h.defenderId === id).reduce((s, h) => s + h.damage, 0);
          const expected = Math.max(0, (prevHp[id] ?? 0) - (round.hpAfter[id] ?? 0));
          expect(received).toBe(expected);
          const scripted = round.hits
            .filter((h) => h.defenderId === id)
            .reduce((s, h) => s + h.damage, 0);
          expect(received).toBe(scripted);
        }
        const boundary = hpAtEndOfRound(timeline, round.round);
        for (const id of script.introOrder) {
          expect(hpAt(timeline, id, boundary)).toBe(round.hpAfter[id]);
        }
        prevHp = { ...round.hpAfter };
      }
    }
  });

  it('hält HP nie unter 0 und nie über 100; hpAt passt zu allen Treffern', () => {
    const { script, timeline } = timelineFor(five);
    for (const id of script.introOrder) {
      for (const p of timeline.hpTracks[id] ?? []) {
        expect(p.hp).toBeGreaterThanOrEqual(0);
        expect(p.hp).toBeLessThanOrEqual(100);
      }
    }
    for (const t of [0, timeline.introMs, timeline.finaleAt, timeline.durationMs]) {
      for (const id of script.introOrder) {
        const v = hpAt(timeline, id, t);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
    // Während der Runden entspricht hpAt exakt 100 minus kumulierte Treffer
    const hits = hitsOf(timeline);
    let cumulative: Record<string, number> = Object.fromEntries(script.introOrder.map((id) => [id, 0]));
    for (const hit of hits) {
      cumulative = { ...cumulative, [hit.defenderId]: (cumulative[hit.defenderId] ?? 0) + hit.damage };
      for (const id of script.introOrder) {
        expect(hpAt(timeline, id, hit.time)).toBe(100 - (cumulative[id] ?? 0));
      }
    }
  });

  it('Lebensbalken stehen nach den Runden auf der Gesamtübereinstimmung (kein Sprung im Finale)', () => {
    const { script, timeline } = timelineFor(five);
    for (const id of script.introOrder) {
      const lastRound = script.rounds[script.rounds.length - 1]!;
      expect(hpAt(timeline, id, timeline.roundsEndMs)).toBe(lastRound.hpAfter[id]);
      expect(hpAt(timeline, id, timeline.finaleAt)).toBe(script.finale.hp[id]);
      expect(lastRound.hpAfter[id]).toBe(script.finale.hp[id]);
      const f = five.find((x) => x.partyId === id)!;
      expect(hpAt(timeline, id, timeline.roundsEndMs)).toBe(Math.round(f.percent!));
      // zwischen Rundenende und Finale ändert sich nichts
      for (let t = timeline.roundsEndMs; t <= timeline.finaleAt; t += 200) {
        expect(hpAt(timeline, id, t)).toBe(script.finale.hp[id]);
      }
    }
    const finaleEvent = timeline.events.find((e) => e.type === 'finale');
    expect(finaleEvent?.type).toBe('finale');
    if (finaleEvent?.type === 'finale') {
      expect(finaleEvent.hpAfter).toEqual(script.finale.hp);
    }
  });

  it('K.O.s folgen exakt Reihenfolge, Stil und Zeitpunkt des Skripts', () => {
    const { script, timeline } = timelineFor(five);
    const scriptKos = script.finale.events.filter((e) => e.type === 'ko');
    const kos = timeline.events.filter((e) => e.type === 'ko');
    expect(kos.length).toBe(scriptKos.length);
    kos.forEach((ko, i) => {
      const expected = scriptKos[i]!;
      if (ko.type !== 'ko' || expected.type !== 'ko') throw new Error('Typfehler');
      expect(ko.fighterId).toBe(expected.fighterId);
      expect(ko.rank).toBe(expected.rank);
      expect(ko.percent).toBe(expected.percent);
      expect(ko.koStyle).toBe(expected.koStyle);
      expect(ko.hpAfter).toEqual(expected.hpAfter);
      expect(ko.time).toBeGreaterThan(timeline.finaleAt);
      expect(hpAt(timeline, ko.fighterId, ko.time)).toBe(0);
      expect(hpAt(timeline, ko.fighterId, ko.time + 5000)).toBe(0);
      // K.O.-Zeitpunkte strikt aufsteigend
      if (i > 0) expect(ko.time).toBeGreaterThan(kos[i - 1]!.time);
    });
    // Vor dem Finale gibt es keine K.O.s
    for (const ev of timeline.events) {
      if (ev.type === 'ko') expect(ev.time).toBeGreaterThan(timeline.finaleAt);
    }
  });

  it('nach dem K.O. gibt es keine Treffer/Aktionen mehr von oder auf die Figur', () => {
    for (const seed of [0, 1, 2, 3, 4]) {
      const { timeline } = timelineFor(five, seed);
      const koTime = new Map<string, number>();
      for (const ev of timeline.events) {
        if (ev.type === 'ko') koTime.set(ev.fighterId, ev.time);
      }
      for (const ev of timeline.events) {
        if (ev.type === 'hit' || ev.type === 'block' || ev.type === 'dodge') {
          for (const id of [ev.attackerId, ev.defenderId]) {
            const kt = koTime.get(id);
            if (kt !== undefined) expect(ev.time).toBeLessThan(kt);
          }
        }
        if (ev.type === 'ko' && ev.attackerId) {
          const attackerKo = koTime.get(ev.attackerId);
          if (attackerKo !== undefined) expect(ev.time).toBeLessThan(attackerKo);
        }
      }
    }
  });

  it('Kombos bestehen aus 2–4 Schlägen; Großtreffer haben knockback/knockdown', () => {
    const { timeline } = timelineFor(five);
    const hits = hitsOf(timeline);
    const combos = new Map<number, BrawlHitEvent[]>();
    for (const h of hits) {
      expect(h.comboLength).toBeGreaterThanOrEqual(2);
      expect(h.comboLength).toBeLessThanOrEqual(4);
      expect(h.comboIndex).toBeGreaterThanOrEqual(0);
      expect(h.comboIndex).toBeLessThan(h.comboLength);
      expect(h.damage).toBeGreaterThanOrEqual(1);
      const group = combos.get(h.comboId) ?? [];
      group.push(h);
      combos.set(h.comboId, group);
    }
    for (const group of combos.values()) {
      const sorted = group.slice().sort((a, b) => a.time - b.time);
      expect(sorted.length).toBe(sorted[0]!.comboLength);
      expect(sorted.every((h) => h.attackerId === sorted[0]!.attackerId)).toBe(true);
      expect(sorted.every((h) => h.defenderId === sorted[0]!.defenderId)).toBe(true);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i]!.time - sorted[i - 1]!.time).toBe(BRAWL_COMBO_GAP_MS);
      }
      sorted.forEach((h, i) => expect(h.comboIndex).toBe(i));
    }
    const bigHits = hits.filter((h) => h.big);
    expect(bigHits.length).toBeGreaterThanOrEqual(4);
    for (const big of bigHits) {
      expect(['knockback', 'knockdown']).toContain(big.reaction);
    }
    const reactions = new Set(bigHits.map((h) => h.reaction));
    expect(reactions.has('knockback')).toBe(true);
    expect(reactions.has('knockdown')).toBe(true);
    expect(hits.some((h) => !h.big && h.reaction === 'stagger')).toBe(true);
    expect(hits.some((h) => h.counter)).toBe(true);
    expect(timeline.events.some((e) => e.type === 'block')).toBe(true);
    expect(timeline.events.some((e) => e.type === 'dodge')).toBe(true);
  });

  it('mehrere Paarungen sind gleichzeitig aktiv und alle Figuren beteiligt', () => {
    const { script, timeline } = timelineFor(five);
    const strikes = strikesOf(timeline);
    const pairOf = (e: BrawlHitEvent | BrawlStrikeEvent) =>
      [e.attackerId, e.defenderId].sort().join('-');
    const involved = new Set<string>();
    for (const s of strikes) {
      involved.add(s.attackerId);
      involved.add(s.defenderId);
    }
    expect([...involved].sort()).toEqual([...script.introOrder].sort());

    // Mindestens ein 1,5-s-Fenster mit Treffern/Aktionen aus ≥2 verschiedenen Paarungen
    let overlappingWindows = 0;
    for (let t = 0; t < timeline.roundsEndMs; t += 500) {
      const inWindow = strikes.filter((s) => s.time >= t && s.time <= t + 1500);
      const pairs = new Set(inWindow.map(pairOf));
      if (pairs.size >= 2) overlappingWindows++;
    }
    expect(overlappingWindows).toBeGreaterThanOrEqual(4);

    // In jedem Angriffs-Rundenthema gibt es mehrere Schläge statt eines einzelnen Events
    for (const round of script.rounds) {
      const roundStrikes = strikes.filter((s) => s.round === round.round);
      expect(roundStrikes.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('Moves sind fair verteilt: Basis-Moves reihum, große Signature-Moves gleich oft je Figur', () => {
    const bigSet = new Set<string>(SHOWDOWN_BIG_MOVES);
    const globalMoves = new Set<string>();
    for (const seed of ['demo-42', 0, 7, 11]) {
      const { script, timeline } = timelineFor(five, seed);
      const baseCounts = new Map<string, Map<string, number>>();
      const bigCounts = new Map<string, number>();
      const addMove = (id: string, move: ShowdownMove) => {
        globalMoves.add(move);
        if (bigSet.has(move)) bigCounts.set(id, (bigCounts.get(id) ?? 0) + 1);
        else {
          const c = baseCounts.get(id) ?? new Map<string, number>();
          c.set(move, (c.get(move) ?? 0) + 1);
          baseCounts.set(id, c);
        }
      };
      for (const ev of timeline.events) {
        if (ev.type === 'hit' || ev.type === 'block' || ev.type === 'dodge') {
          addMove(ev.attackerId, ev.move);
        } else if (ev.type === 'clash') {
          addMove(ev.fighterAId, ev.moveA);
          addMove(ev.fighterBId, ev.moveB);
        } else if (ev.type === 'ko' && ev.attackerId && ev.move) {
          addMove(ev.attackerId, ev.move);
        }
      }
      for (const id of script.introOrder) {
        const c = baseCounts.get(id);
        expect(c).toBeDefined();
        const baseValues = SHOWDOWN_BASE_MOVES.map((m) => c?.get(m) ?? 0);
        expect(Math.max(...baseValues) - Math.min(...baseValues), `${seed}:${id} Basis`).toBeLessThanOrEqual(1);
        expect(bigCounts.get(id) ?? 0, `${seed}:${id} große Moves`).toBeGreaterThan(0);
      }
      // Jede Figur bekommt über die Show gleich viele große Signature-Moves.
      const bigValues = script.introOrder.map((id) => bigCounts.get(id) ?? 0);
      expect(Math.max(...bigValues) - Math.min(...bigValues), `${seed}: große Moves`).toBe(0);
    }
    expect(globalMoves.size).toBe(SHOWDOWN_MOVES.length);
  });

  it('Provokationen (Taunt) sind deterministisch, schadenfrei und fair rotiert', () => {
    const { script, timeline } = timelineFor(five);
    const taunts = timeline.events.filter((e) => e.type === 'taunt');
    expect(taunts.length).toBeGreaterThan(0);
    const ids = new Set(script.introOrder);
    for (const t of taunts) {
      if (t.type !== 'taunt') continue;
      expect(ids.has(t.fighterId)).toBe(true);
      expect(t.time).toBeGreaterThanOrEqual(timeline.introMs);
      expect(t.time).toBeLessThan(timeline.roundsEndMs);
    }
    // HP-Kurve bleibt von Taunts unberührt.
    const first = taunts[0]!;
    expect(hpAt(timeline, 'p1', first.time - 1)).toBe(hpAt(timeline, 'p1', first.time + 1));
    expect(buildBrawlTimeline(script, { seed: 'demo-42' }).events).toEqual(timeline.events);
  });

  it('Treffer kommen exakt von den Skript-Paaren; Schlaganteile sind proportional', () => {
    for (const seed of ['demo-42', 0, 5, 11]) {
      const { script, timeline } = timelineFor(five, seed);
      const hits = hitsOf(timeline);
      const strikes = strikesOf(timeline);
      let roundHp: Record<string, number> = Object.fromEntries(script.introOrder.map((id) => [id, 100]));
      for (const round of script.rounds) {
        const roundHits = hits.filter((h) => h.round === round.round);
        // Wirksame Treffer gehören exakt zu den Skript-Paaren der Runde
        const pairKey = (a: string, d: string) => `${a}>${d}`;
        const scripted = new Map(round.hits.map((h) => [pairKey(h.attackerId, h.defenderId), h.damage]));
        expect(roundHits.length > 0).toBe(round.hits.length > 0);
        for (const h of roundHits) expect(scripted.has(pairKey(h.attackerId, h.defenderId))).toBe(true);
        for (const [key, damage] of scripted) {
          const pairHits = roundHits
            .filter((h) => pairKey(h.attackerId, h.defenderId) === key)
            .sort((a, b) => a.time - b.time);
          expect(pairHits.length).toBeGreaterThan(0);
          expect(pairHits.reduce((s, h) => s + h.damage, 0)).toBe(damage);
          expect(pairHits.at(-1)!.big).toBe(true);
          expect(pairHits.filter((h) => h.big).length).toBe(1);
          if (pairHits.length > 1) {
            expect(Math.max(...pairHits.map((h) => h.damage))).toBeLessThan(damage);
          }
        }
        for (const id of script.introOrder) {
          const lost = roundHits.filter((h) => h.defenderId === id).reduce((s, h) => s + h.damage, 0);
          expect(lost).toBe(Math.max(0, (roundHp[id] ?? 0) - (round.hpAfter[id] ?? 0)));
        }
        roundHp = { ...round.hpAfter };

        // Initiierte Schläge je Paar verhalten sich proportional zu den Themenwerten
        const roundStrikes = strikes.filter((s) => s.round === round.round);
        const byPair = new Map<string, { ids: [string, string]; init: Record<string, number> }>();
        for (const s of roundStrikes) {
          const key = [s.attackerId, s.defenderId].sort().join('|');
          const entry = byPair.get(key) ?? {
            ids: [s.attackerId, s.defenderId].sort() as [string, string],
            init: {},
          };
          entry.init[s.attackerId] = (entry.init[s.attackerId] ?? 0) + 1;
          byPair.set(key, entry);
        }
        for (const { ids, init } of byPair.values()) {
          const [x, y] = ids;
          const vx = round.topicValues[x];
          const vy = round.topicValues[y];
          if (typeof vx !== 'number' || typeof vy !== 'number' || vx <= 0 || vy <= 0) continue;
          const ix = init[x] ?? 0;
          const iy = init[y] ?? 0;
          const total = ix + iy;
          expect(total).toBeGreaterThan(0);
          const expected = (total * vx) / (vx + vy);
          // Mehrere Paare je Runde + zusammengelegte Kombos → etwas Toleranz
          expect(Math.abs(ix - expected)).toBeLessThanOrEqual(Math.max(2, total * 0.25));
        }
      }
    }
  });

  it('Gleichzeitige Schlagabtausche (Clash) sind schadenfrei, fair verteilt und nur unter Lebenden', () => {
    for (const seed of ['demo-42', 0, 7]) {
      const { script, timeline } = timelineFor(five, seed);
      const clashes = timeline.events.filter((e) => e.type === 'clash');
      expect(clashes.length).toBeGreaterThan(0);
      const koTime = new Map<string, number>();
      for (const ev of timeline.events) {
        if (ev.type === 'ko') koTime.set(ev.fighterId, ev.time);
      }
      const moveCounts = new Map<string, Map<string, number>>();
      for (const c of clashes) {
        if (c.type !== 'clash') continue;
        expect(c.fighterAId).not.toBe(c.fighterBId);
        expect(script.introOrder).toContain(c.fighterAId);
        expect(script.introOrder).toContain(c.fighterBId);
        expect(SHOWDOWN_MOVES).toContain(c.moveA);
        expect(SHOWDOWN_MOVES).toContain(c.moveB);
        for (const id of [c.fighterAId, c.fighterBId]) {
          const kt = koTime.get(id);
          if (kt !== undefined) expect(c.time).toBeLessThan(kt);
          const mc = moveCounts.get(id) ?? new Map<string, number>();
          mc.set(id === c.fighterAId ? c.moveA : c.moveB, (mc.get(id === c.fighterAId ? c.moveA : c.moveB) ?? 0) + 1);
          moveCounts.set(id, mc);
        }
      }
      // Clash-Moves kommen aus demselben fairen Deck (Basis + Signature) und
      // wechseln deterministisch ab, statt einen Move zu wiederholen.
      for (const [id, counts] of moveCounts) {
        const total = [...counts.values()].reduce((s, n) => s + n, 0);
        expect(counts.size, `${id}: verschiedene Clash-Moves`).toBeGreaterThanOrEqual(
          Math.min(2, total),
        );
        for (const m of counts.keys()) expect(SHOWDOWN_MOVES).toContain(m);
      }
      // HP-Kurve bleibt von Clashs unberührt (nur Hit-Events ändern HP)
      const firstClash = clashes[0]!;
      if (firstClash.type === 'clash') {
        for (const id of script.introOrder) {
          expect(hpAt(timeline, id, firstClash.time - 1)).toBe(hpAt(timeline, id, firstClash.time + 1));
        }
      }
    }
  });

  it('Kombos bestehen aus 2–3 Schlägen in Folge', () => {
    const { timeline } = timelineFor(five);
    const hits = hitsOf(timeline);
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) {
      expect(h.comboLength).toBeGreaterThanOrEqual(2);
      expect(h.comboLength).toBeLessThanOrEqual(3);
    }
    const sizes = new Set(hits.map((h) => h.comboLength));
    expect([...sizes].sort()).toEqual([2, 3]);
  });

  it('Runden ohne Verlust (alle beim Thema 100 %) haben keine Treffer, aber Aktionen', () => {
    const inputs: ShowdownFighterInput[] = [
      { partyId: 'a', percent: 70, byTopic: { klima: 100, wirtschaft: 90, soziales: 50, bildung: 50, digital: 50, migration: 50 } },
      { partyId: 'b', percent: 55, byTopic: { klima: 100, wirtschaft: 40, soziales: 70, bildung: 80, digital: 30, migration: 60 } },
      { partyId: 'c', percent: 40, byTopic: { klima: 100, wirtschaft: 20, soziales: 40, bildung: 40, digital: 20, migration: 30 } },
    ];
    const script = scriptFor(inputs, 'calm-seed');
    const calm = script.rounds.filter((r) => r.topicId === 'klima');
    expect(calm.length).toBeGreaterThan(0);
    const timeline = buildBrawlTimeline(script, { seed: 'calm-seed' });
    for (const round of calm) {
      expect(round.hits.length).toBe(0);
      expect(hitsOf(timeline).filter((h) => h.round === round.round).length).toBe(0);
      expect(strikesOf(timeline).filter((s) => s.round === round.round).length).toBeGreaterThan(0);
    }
  });

  it('Stresstest: Zufallsdaten – Endstand = Prozente, Treffer in der Runde, keine Überlappung', () => {
    let r = 12345;
    const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
    const overlaps: string[] = [];
    for (let k = 0; k < 40; k++) {
      const n = 2 + Math.floor(rnd() * 4);
      const fighters: ShowdownFighterInput[] = Array.from({ length: n }, (_, i) => {
        const byTopic: Record<string, number | null> = {};
        for (const t of topics) byTopic[t.id] = rnd() < 0.05 ? null : Math.round(rnd() * 1000) / 10;
        const vals = Object.values(byTopic).filter((v): v is number => v !== null);
        const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
        const percent = rnd() < 0.03 ? null : Math.round((mean + (rnd() - 0.5) * 6) * 10) / 10;
        return { partyId: `f${i}`, percent, byTopic };
      });
      const { script, timeline } = timelineFor(fighters, k);
      for (const f of fighters) {
        if (f.percent === null) continue;
        const want = Math.max(0, Math.min(100, Math.round(f.percent)));
        expect(hpAt(timeline, f.partyId, timeline.roundsEndMs), `#${k}`).toBe(want);
        expect(script.finale.hp[f.partyId]).toBe(want);
      }
      const hits = hitsOf(timeline);
      for (const h of hits) {
        expect(h.time, `#${k} Treffer nach Rundenende`).toBeLessThan(timeline.introMs + (h.round ?? 0) * timeline.roundMs);
        expect(h.comboLength).toBeGreaterThanOrEqual(2);
      }
      for (const a of hits) {
        for (const b of hits) {
          if (a === b || a.comboId === b.comboId) continue;
          const shared = [a.attackerId, a.defenderId].some((id) => id === b.attackerId || id === b.defenderId);
          if (shared && Math.abs(a.time - b.time) < 250) overlaps.push(`#${k} ${a.time}/${b.time}`);
        }
      }
      expect(timeline.durationMs).toBeLessThanOrEqual(90_000);
    }
    expect(overlaps).toEqual([]);
  });

  it('Runde 12: 7–9 Themen – dynamische Rundenlänge, ≤ 90 s, Endstand = Prozente, keine Überlappung', () => {
    const extra: ShowdownTopicInput[] = [
      { id: 'wohnen', title: 'Wohnen & Mieten' },
      { id: 'gesundheit', title: 'Gesundheit & Pflege' },
      { id: 'europa', title: 'Europa & Außenpolitik' },
    ];
    let r = 777;
    const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
    const overlaps: string[] = [];
    for (const count of [7, 8, 9]) {
      const t = [...topics, ...extra].slice(0, count);
      for (let k = 0; k < 15; k++) {
        const n = 2 + Math.floor(rnd() * 4);
        const fighters: ShowdownFighterInput[] = Array.from({ length: n }, (_, i) => {
          const byTopic: Record<string, number | null> = {};
          for (const topic of t) byTopic[topic.id] = Math.round(rnd() * 1000) / 10;
          const vals = Object.values(byTopic) as number[];
          const percent = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
          return { partyId: `f${i}`, percent, byTopic };
        });
        const { script, timeline } = timelineFor(fighters, `${count}-${k}`, t);
        expect(script.rounds.length).toBeGreaterThanOrEqual(count);
        expect(timeline.roundMs).toBeLessThan(8400);
        expect(timeline.roundMs).toBeGreaterThanOrEqual(6000);
        expect(timeline.durationMs, `${count} Themen #${k}`).toBeLessThanOrEqual(90_000);
        for (const f of fighters) {
          expect(hpAt(timeline, f.partyId, timeline.roundsEndMs)).toBe(Math.round(f.percent!));
        }
        const hits = hitsOf(timeline);
        for (const h of hits) {
          expect(h.time).toBeLessThan(timeline.introMs + (h.round ?? 0) * timeline.roundMs);
        }
        for (const a of hits) {
          for (const b of hits) {
            if (a === b || a.comboId === b.comboId) continue;
            const shared = [a.attackerId, a.defenderId].some((id) => id === b.attackerId || id === b.defenderId);
            if (shared && Math.abs(a.time - b.time) < 250) overlaps.push(`${count}/#${k} ${a.time}/${b.time}`);
          }
        }
      }
    }
    expect(overlaps).toEqual([]);
    // Bis 6 Themen bleibt alles wie bisher
    expect(timelineFor(five).timeline.roundMs).toBe(8400);
  });

  it('alle Parteien ohne Wertung → Timeline ohne Sieger, alle werden K.O. gespielt', () => {
    const unranked: ShowdownFighterInput[] = [
      { partyId: 'a', percent: null, byTopic: { klima: null } },
      { partyId: 'b', percent: null, byTopic: { klima: null } },
    ];
    const script = buildShowdownScript(unranked, [{ id: 'klima', title: 'Klima' }], { seed: 3 });
    const timeline = buildBrawlTimeline(script, { seed: 3 });
    expect(timeline.victoryAt).toBeNull();
    expect(timeline.events.some((e) => e.type === 'victory')).toBe(false);
    expect(timeline.events.some((e) => e.type === 'end')).toBe(true);
    const kos = timeline.events.filter((e) => e.type === 'ko');
    expect(kos.length).toBe(2);
    for (const id of ['a', 'b']) {
      expect(hpAt(timeline, id, timeline.durationMs)).toBe(0);
    }
  });

  it('Gleichstand an der Spitze → gemeinsames Victory mit Koalitions-Tie', () => {
    const inputs: ShowdownFighterInput[] = [
      { partyId: 'a', percent: 61.5, byTopic: { klima: 70, wirtschaft: 40, soziales: 50, bildung: 50, digital: 50, migration: 50 } },
      { partyId: 'b', percent: 61.5, byTopic: { klima: 50, wirtschaft: 80, soziales: 60, bildung: 60, digital: 60, migration: 50 } },
      { partyId: 'c', percent: 30, byTopic: { klima: 30, wirtschaft: 30, soziales: 30, bildung: 30, digital: 30, migration: 30 } },
    ];
    const script = buildShowdownScript(inputs, topics, { seed: 'tie-top' });
    const timeline = buildBrawlTimeline(script, { seed: 'tie-top' });
    const victory = timeline.events.find((e) => e.type === 'victory');
    expect(victory?.type).toBe('victory');
    if (victory?.type === 'victory') {
      expect(victory.winnerIds.slice().sort()).toEqual(['a', 'b']);
      expect(victory.text).toBe('KOALITIONSVERHANDLUNGEN!');
      expect(victory.time).toBe(timeline.victoryAt);
    }
    const topTie = timeline.events.find(
      (e): e is Extract<BrawlTimelineEvent, { type: 'tie' }> =>
        e.type === 'tie' && e.rank === 1,
    );
    expect(topTie).toBeDefined();
    expect(topTie?.fighterIds.slice().sort()).toEqual(['a', 'b']);
  });

  it('hpAt ist defensiv für unbekannte Figuren und Zeitpunkte vor 0', () => {
    const { timeline } = timelineFor(five);
    expect(hpAt(timeline, 'unbekannt', 1000)).toBe(100);
    expect(hpAt(timeline, 'p1', -500)).toBe(100);
    expect(hpAt(timeline, 'p1', timeline.durationMs + 10_000)).toBeGreaterThanOrEqual(0);
    expect(hpAt(timeline, 'p1', timeline.durationMs + 10_000)).toBeLessThanOrEqual(100);
  });

  it('Gewinner allein: zum Siegerzeitpunkt sind alle Nicht-Sieger K.O. und der Gewinner steht', () => {
    const cases: Array<{ name: string; inputs: ShowdownFighterInput[]; seed: string }> = [
      { name: 'fünf', inputs: five, seed: 'demo-42' },
      { name: 'zwei', inputs: two, seed: 'demo-42' },
    ];
    for (const { name, inputs, seed } of cases) {
      const { script, timeline } = timelineFor(inputs, seed);
      expect(timeline.victoryAt).not.toBeNull();
      const victory = timeline.events.find((e) => e.type === 'victory');
      expect(victory?.type).toBe('victory');
      if (victory?.type !== 'victory' || timeline.victoryAt === null) continue;
      const winners = new Set(victory.winnerIds);
      expect(winners.size).toBeGreaterThan(0);
      for (const id of script.introOrder) {
        if (winners.has(id)) {
          // Gewinner steht: kein K.O., HP > 0, wird nie K.O. geschlagen
          expect(timeline.events.some((e) => e.type === 'ko' && e.fighterId === id)).toBe(false);
          expect(hpAt(timeline, id, timeline.victoryAt)).toBeGreaterThan(0);
        } else {
          // Verlierer: K.O.-Event vor dem Siegerzeitpunkt und HP 0
          const ko = timeline.events.find((e) => e.type === 'ko' && e.fighterId === id);
          expect(ko?.type).toBe('ko');
          if (ko?.type === 'ko') {
            expect(ko.time).toBeLessThan(timeline.victoryAt);
            if (ko.attackerId) expect(winners.has(ko.attackerId)).toBe(true);
          }
          expect(hpAt(timeline, id, timeline.victoryAt)).toBe(0);
          expect(hpAt(timeline, id, timeline.durationMs)).toBe(0);
        }
      }
      // Nach dem Sieg gibt es keine Schläge/Aktionen mehr (kein Jubeln/Weiterkämpfen)
      for (const ev of timeline.events) {
        if (ev.type === 'hit' || ev.type === 'block' || ev.type === 'dodge' || ev.type === 'clash') {
          expect(ev.time).toBeLessThan(timeline.victoryAt);
        }
      }
      void name;
    }
  });

  it('Gleichstand an der Spitze: nur die punktgleichen Sieger stehen, alle anderen sind K.O.', () => {
    const inputs: ShowdownFighterInput[] = [
      { partyId: 'a', percent: 61.5, byTopic: { klima: 70, wirtschaft: 40, soziales: 50, bildung: 50, digital: 50, migration: 50 } },
      { partyId: 'b', percent: 61.5, byTopic: { klima: 50, wirtschaft: 80, soziales: 60, bildung: 60, digital: 60, migration: 50 } },
      { partyId: 'c', percent: 30, byTopic: { klima: 30, wirtschaft: 30, soziales: 30, bildung: 30, digital: 30, migration: 30 } },
      { partyId: 'd', percent: 30, byTopic: { klima: 30, wirtschaft: 30, soziales: 30, bildung: 30, digital: 30, migration: 30 } },
    ];
    const script = scriptFor(inputs, 'tie-top');
    const timeline = buildBrawlTimeline(script, { seed: 'tie-top' });
    const victory = timeline.events.find((e) => e.type === 'victory');
    expect(victory?.type).toBe('victory');
    if (victory?.type !== 'victory') return;
    expect(victory.winnerIds.slice().sort()).toEqual(['a', 'b']);
    const winners = new Set(victory.winnerIds);
    for (const id of script.introOrder) {
      if (winners.has(id)) {
        expect(hpAt(timeline, id, timeline.victoryAt ?? timeline.durationMs)).toBeGreaterThan(0);
      } else {
        expect(hpAt(timeline, id, timeline.victoryAt ?? timeline.durationMs)).toBe(0);
        expect(timeline.events.some((e) => e.type === 'ko' && e.fighterId === id)).toBe(true);
      }
    }
  });
});
