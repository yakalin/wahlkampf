import { describe, expect, it } from 'vitest';
import type { PartyMatch } from '@wk/matching';
import {
  buildShowdownScript,
  formatPercent,
  formatRank,
  fromGroupMatches,
  fromPartyMatches,
  reactionForDamage,
  SHOWDOWN_KO_STYLES,
  SHOWDOWN_MOVES,
  SHOWDOWN_REACTIONS,
  SHOWDOWN_TEXTS,
  type ShowdownFighterInput,
  type ShowdownTopicInput,
} from './index';

const topics: ShowdownTopicInput[] = [
  { id: 'klima', title: 'Klima & Energie' },
  { id: 'wirtschaft', title: 'Wirtschaft' },
  { id: 'soziales', title: 'Soziales' },
  { id: 'bildung', title: 'Bildung' },
  { id: 'digital', title: 'Digitales' },
];

const five: ShowdownFighterInput[] = [
  {
    partyId: 'p1',
    percent: 78.5,
    byTopic: { klima: 90, wirtschaft: 70, soziales: 60, bildung: 80, digital: 85 },
  },
  {
    partyId: 'p2',
    percent: 66,
    byTopic: { klima: 55, wirtschaft: 80, soziales: 70, bildung: 65, digital: 60 },
  },
  {
    partyId: 'p3',
    percent: 52.5,
    byTopic: { klima: 45, wirtschaft: 50, soziales: 80, bildung: 40, digital: 55 },
  },
  {
    partyId: 'p4',
    percent: 41,
    byTopic: { klima: 30, wirtschaft: 35, soziales: 25, bildung: 70, digital: 45 },
  },
  {
    partyId: 'p5',
    percent: 29,
    byTopic: { klima: 20, wirtschaft: 25, soziales: 15, bildung: 10, digital: 50 },
  },
];

const two: ShowdownFighterInput[] = [
  {
    partyId: 'a',
    percent: 62.5,
    byTopic: { klima: 80, wirtschaft: 40, soziales: 70, bildung: 55, digital: 90 },
  },
  {
    partyId: 'b',
    percent: 48,
    byTopic: { klima: 50, wirtschaft: 65, soziales: 30, bildung: 50, digital: 20 },
  },
];

describe('buildShowdownScript', () => {
  it('ist mit demselben Seed deterministisch', () => {
    const a = buildShowdownScript(five, topics, { seed: 'demo-42' });
    const b = buildShowdownScript(five, topics, { seed: 'demo-42' });
    expect(b).toEqual(a);
  });

  it('mischt die Intro-Reihenfolge unabhängig vom Ergebnis', () => {
    const ranking = five.map((f) => f.partyId);
    let differsFromRanking = false;
    let seedVariation = false;
    const first = buildShowdownScript(five, topics, { seed: 1 }).introOrder;
    for (let seed = 1; seed <= 20; seed++) {
      const { introOrder } = buildShowdownScript(five, topics, { seed });
      expect([...introOrder].sort()).toEqual([...ranking].sort());
      if (introOrder.join() !== ranking.join()) differsFromRanking = true;
      if (introOrder.join() !== first.join()) seedVariation = true;
    }
    expect(differsFromRanking).toBe(true);
    expect(seedVariation).toBe(true);
  });

  it('Endplatzierung entspricht exakt dem Gesamtranking (5 Parteien)', () => {
    for (let seed = 0; seed < 15; seed++) {
      const script = buildShowdownScript(five, topics, { seed });
      expect(script.ranking).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
      expect(script.placements.map((p) => p.rank)).toEqual([1, 2, 3, 4, 5]);
      expect(script.placements.map((p) => p.status)).toEqual([
        'ranked',
        'ranked',
        'ranked',
        'ranked',
        'ranked',
      ]);
      expect(script.winnerIds).toEqual(['p1']);
      expect(script.isTie).toBe(false);
      expect(script.hasUnranked).toBe(false);

      // Jede Runde ist einem Thema zugeordnet und zeigt die echten Werte
      expect(script.rounds.length).toBeGreaterThanOrEqual(topics.length);
      for (const round of script.rounds) {
        expect(topics.map((t) => t.id)).toContain(round.topicId);
        expect(round.topicTitle.length).toBeGreaterThan(0);
        for (const f of five) {
          expect(round.topicValues[f.partyId]).toBe(f.byTopic[round.topicId] ?? null);
          expect(round.overall[f.partyId]).toBe(f.percent);
        }
        expect(round.events[0]?.type).toBe('round');
        for (const ev of round.events) expect(ev.text.length).toBeGreaterThan(0);
      }
    }
  });

  it('funktioniert mit 2 Parteien; Treffer setzt, wer beim Thema besser übereinstimmt', () => {
    for (let seed = 0; seed < 10; seed++) {
      const script = buildShowdownScript(two, topics, { seed });
      expect(script.ranking).toEqual(['a', 'b']);
      expect(script.winnerIds).toEqual(['a']);
      for (const round of script.rounds) {
        for (const hit of round.hits) {
          expect(hit.attackerId).not.toBe(hit.defenderId);
          expect(hit.damage).toBeGreaterThan(0);
          const va = round.topicValues[hit.attackerId] ?? null;
          const vd = round.topicValues[hit.defenderId] ?? null;
          // Der Getroffene hat beim Thema nicht mehr Übereinstimmung – außer er
          // liegt vorn und kann nur von der nächstbesten Figur getroffen werden.
          if (va !== null && vd !== null && va !== vd && vd > va) {
            const others = Object.entries(round.topicValues).filter(([id]) => id !== hit.defenderId);
            expect(others.every(([, v]) => v === null || v <= vd)).toBe(true);
          }
        }
        if (round.hits.length > 0) {
          const attack = round.events.find((e) => e.type === 'attack');
          expect(attack).toBeDefined();
          if (attack?.type === 'attack') {
            expect(attack.attackerId).toBe(round.attackerId);
            expect(attack.defenderId).toBe(round.defenderId);
            expect(attack.damage).toBe(round.damage);
            expect(attack.damage).toBe(Math.max(...round.hits.map((h) => h.damage)));
            expect(attack.text).toBe(SHOWDOWN_TEXTS.hit(round.topicTitle));
            expect(attack.hpAfter).toEqual(round.hpAfter);
          }
        }
      }
      expect(script.finale.hp['a']).toBe(63); // 62.5 gerundet
      expect(script.finale.hp['b']).toBe(48);
    }
  });

  it('Lebensbalken = Übereinstimmung: nach der letzten Runde stehen alle auf ihrem Gesamtergebnis', () => {
    for (let seed = 0; seed < 15; seed++) {
      for (const inputs of [five, two]) {
        const script = buildShowdownScript(inputs, topics, { seed });
        const last = script.rounds.at(-1)!;
        expect(last.hpAfter).toEqual(script.finale.hp);
        for (const f of inputs) expect(last.hpAfter[f.partyId]).toBe(Math.round(f.percent!));
        // HP sinken monoton und Treffer summieren sich exakt
        let prev: Record<string, number> = Object.fromEntries(inputs.map((f) => [f.partyId, 100]));
        for (const round of script.rounds) {
          for (const f of inputs) {
            const lost = round.hits
              .filter((h) => h.defenderId === f.partyId)
              .reduce((sum, h) => sum + h.damage, 0);
            expect(round.hpAfter[f.partyId]).toBe((prev[f.partyId] ?? 0) - lost);
          }
          prev = { ...round.hpAfter };
        }
      }
    }
  });

  it('Verlust landet in Runden, in denen das Gegenüber besser ist – gewichtet nach fehlender Übereinstimmung', () => {
    const fighters: ShowdownFighterInput[] = [
      { partyId: 'x', percent: 80, byTopic: { t1: 95, t2: 55, t3: 60, t4: 50 } },
      { partyId: 'y', percent: 20, byTopic: { t1: 20, t2: 50, t3: 100, t4: null } },
    ];
    const topicsT: ShowdownTopicInput[] = [
      { id: 't1', title: 'T1' },
      { id: 't2', title: 'T2' },
      { id: 't3', title: 'T3' },
      { id: 't4', title: 'T4' },
    ];
    const script = buildShowdownScript(fighters, topicsT, { seed: 'dmg' });
    const loss = (topicId: string, id: string) =>
      script.rounds
        .filter((r) => r.topicId === topicId)
        .flatMap((r) => r.hits)
        .filter((h) => h.defenderId === id)
        .reduce((s, h) => s + h.damage, 0);
    // x ist nur bei t3 schwächer als y → der ganze Verlust (20) dort
    expect(loss('t3', 'x')).toBe(20);
    expect(loss('t1', 'x') + loss('t2', 'x') + loss('t4', 'x')).toBe(0);
    // y ist bei t1 und t2 schwächer; t1 (20 %) kostet mehr als t2 (50 %)
    expect(loss('t1', 'y')).toBeGreaterThan(loss('t2', 'y'));
    expect(loss('t2', 'y')).toBeGreaterThan(0);
    expect(loss('t3', 'y')).toBe(0);
    expect(loss('t4', 'y')).toBe(0);
    expect(loss('t1', 'y') + loss('t2', 'y')).toBe(80);
    // Getroffen wird immer vom Gegenüber, das beim Thema besser ist
    for (const r of script.rounds) {
      for (const h of r.hits) {
        expect(r.topicValues[h.attackerId]!).toBeGreaterThan(r.topicValues[h.defenderId]!);
      }
    }
  });

  it('Gleichstand ergibt gemeinsamen Rang und „KOALITIONSVERHANDLUNGEN!“', () => {
    const inputs: ShowdownFighterInput[] = [
      { partyId: 'a', percent: 70, byTopic: { klima: 70 } },
      { partyId: 'b', percent: 55, byTopic: { klima: 55 } },
      { partyId: 'c', percent: 55, byTopic: { klima: 55 } },
      { partyId: 'd', percent: 40, byTopic: { klima: 40 } },
      { partyId: 'e', percent: null, byTopic: { klima: null } },
    ];
    const script = buildShowdownScript(inputs, [{ id: 'klima', title: 'Klima' }], { seed: 7 });
    const byId = new Map(script.placements.map((p) => [p.partyId, p]));
    expect(byId.get('a')).toMatchObject({ rank: 1, percent: 70, status: 'ranked', tie: false });
    expect(byId.get('b')).toMatchObject({ rank: 2, percent: 55, status: 'ranked', tie: true });
    expect(byId.get('c')).toMatchObject({ rank: 2, percent: 55, status: 'ranked', tie: true });
    expect(byId.get('d')).toMatchObject({ rank: 4, percent: 40, status: 'ranked', tie: false });
    expect(byId.get('e')).toMatchObject({ rank: null, percent: null, status: 'unranked', tie: false });
    expect(script.isTie).toBe(true);
    expect(script.hasUnranked).toBe(true);
    expect(script.winnerIds).toEqual(['a']);
    expect(script.finale.events.some((e) => e.type === 'tie' && e.text === 'KOALITIONSVERHANDLUNGEN!')).toBe(
      true,
    );
    expect(formatRank(byId.get('b')!)).toBe('2. (geteilt)');
    expect(formatRank(byId.get('e')!)).toBe('ohne Wertung');
  });

  it('Gleichstand an der Spitze teilt Sieg und Rang 1', () => {
    const inputs: ShowdownFighterInput[] = [
      { partyId: 'a', percent: 61.5, byTopic: { klima: 70, wirtschaft: 40 } },
      { partyId: 'b', percent: 61.5, byTopic: { klima: 50, wirtschaft: 80 } },
      { partyId: 'c', percent: 30, byTopic: { klima: 30, wirtschaft: 30 } },
    ];
    const script = buildShowdownScript(
      inputs,
      [
        { id: 'klima', title: 'Klima' },
        { id: 'wirtschaft', title: 'Wirtschaft' },
      ],
      { seed: 'tie-top' },
    );
    expect(script.winnerIds.slice().sort()).toEqual(['a', 'b']);
    expect(script.placements.slice(0, 2).every((p) => p.rank === 1 && p.tie)).toBe(true);
    expect(script.placements[2]).toMatchObject({ partyId: 'c', rank: 3, tie: false });
    const victory = script.events.find((e) => e.type === 'victory');
    expect(victory?.type).toBe('victory');
    if (victory?.type === 'victory') {
      expect(victory.winnerIds.slice().sort()).toEqual(['a', 'b']);
      expect(victory.text).toBe('KOALITIONSVERHANDLUNGEN!');
    }
    const topTie = script.finale.events.find((e) => e.type === 'tie');
    expect(topTie).toMatchObject({ type: 'tie', text: 'KOALITIONSVERHANDLUNGEN!', rank: 1, percent: 61.5 });
  });

  it('Parteien ohne Wertung treten an, scheiden aber ohne Rang aus', () => {
    const inputs: ShowdownFighterInput[] = [
      { partyId: 'a', percent: 55, byTopic: { klima: 60 } },
      { partyId: 'b', percent: null, byTopic: { klima: null } },
      { partyId: 'c', percent: 40, byTopic: { klima: 30 } },
    ];
    const script = buildShowdownScript(inputs, [{ id: 'klima', title: 'Klima' }], { seed: 'null' });
    expect(script.hasUnranked).toBe(true);
    expect(script.ranking).toEqual(['a', 'c', 'b']);
    expect(script.placements.find((p) => p.partyId === 'b')).toMatchObject({
      rank: null,
      percent: null,
      status: 'unranked',
    });
    expect(script.finale.hp['b']).toBe(0);
    const koB = script.events.find((e) => e.type === 'ko' && e.fighterId === 'b');
    expect(koB).toMatchObject({ type: 'ko', fighterId: 'b', rank: null, percent: null });
    if (koB?.type === 'ko') expect(koB.text).toBe('Ohne Wertung ausgeschieden.');
    expect(script.events.some((e) => e.type === 'intro')).toBe(true);
    expect(script.events.some((e) => e.type === 'finale')).toBe(true);
    expect(script.events.at(-1)).toMatchObject({ type: 'commentary', text: 'Wahlkampf beendet!' });
  });

  it('alle Parteien ohne Wertung → kein Sieger, neutrale Kommentare', () => {
    const inputs: ShowdownFighterInput[] = [
      { partyId: 'a', percent: null, byTopic: { klima: null } },
      { partyId: 'b', percent: null, byTopic: { klima: null } },
    ];
    const script = buildShowdownScript(inputs, [{ id: 'klima', title: 'Klima' }], { seed: 3 });
    expect(script.winnerIds).toEqual([]);
    expect(script.placements.every((p) => p.status === 'unranked' && p.rank === null)).toBe(true);
    expect(script.events.some((e) => e.type === 'victory')).toBe(false);
    expect(script.events.some((e) => e.type === 'commentary' && e.text === SHOWDOWN_TEXTS.noResult)).toBe(true);
    expect(script.events.at(-1)).toMatchObject({ type: 'commentary', text: 'Wahlkampf beendet!' });
  });

  it('K.O.-Reihenfolge im Finale entspricht aufsteigendem Ranking', () => {
    const script = buildShowdownScript(five, topics, { seed: 11 });
    const kos = script.finale.events.filter((e) => e.type === 'ko');
    expect(kos.map((e) => (e.type === 'ko' ? e.fighterId : ''))).toEqual(['p5', 'p4', 'p3', 'p2']);
    expect(kos.map((e) => (e.type === 'ko' ? e.rank : null))).toEqual([5, 4, 3, 2]);
    expect(script.events.some((e) => e.type === 'finale' && e.text === 'Die Glocke des Präsidiums läutet!')).toBe(
      true,
    );
    expect(
      script.events.some((e) => e.type === 'victory' && e.text === 'Die Stimme des Volkes hat gesprochen!'),
    ).toBe(true);
  });

  it('kommt mit fehlenden Themen zurecht (Fallback Gesamtwertung)', () => {
    const script = buildShowdownScript(two, [], { seed: 'empty' });
    expect(script.topics).toEqual([{ id: 'gesamt', title: 'Gesamtergebnis' }]);
    expect(script.rounds.length).toBeGreaterThan(0);
    for (const r of script.rounds) expect(r.topicId).toBe('gesamt');
    expect(script.ranking).toEqual(['a', 'b']);
  });

  it('jedes Angriffs-Event hat deterministisch einen gültigen Move und eine schadensabhängige Reaktion', () => {
    for (let seed = 0; seed < 8; seed++) {
      const script = buildShowdownScript(five, topics, { seed });
      const attacks = script.events.filter((e) => e.type === 'attack');
      expect(attacks.length).toBeGreaterThan(0);
      for (const attack of attacks) {
        if (attack.type !== 'attack') continue;
        expect(SHOWDOWN_MOVES).toContain(attack.move);
        expect(SHOWDOWN_REACTIONS).toContain(attack.reaction);
        expect(attack.reaction).toBe(reactionForDamage(attack.damage));
      }
      // gleicher Seed → identische Moves/Reaktionen (script-Vergleich deckt das ab)
      expect(buildShowdownScript(five, topics, { seed })).toEqual(script);
    }
    expect(reactionForDamage(2)).toBe('stagger');
    expect(reactionForDamage(7)).toBe('stagger');
    expect(reactionForDamage(8)).toBe('knockback');
    expect(reactionForDamage(13)).toBe('knockback');
    expect(reactionForDamage(14)).toBe('knockdown');
    expect(reactionForDamage(30)).toBe('knockdown');
  });

  it('verteilt Moves gleichmäßig pro Figur (Gleichbehandlung)', () => {
    // Eine Figur trifft in allen Runden → viele Angriffe, Deck wird reihum abgespielt.
    const topicsLong: ShowdownTopicInput[] = Array.from({ length: 12 }, (_, i) => ({
      id: `t${i}`,
      title: `Thema ${i}`,
    }));
    const dominant: ShowdownFighterInput[] = [
      {
        partyId: 'champ',
        percent: 100,
        byTopic: Object.fromEntries(topicsLong.map((t) => [t.id, 100])),
      },
      {
        partyId: 'challenger',
        percent: 40,
        byTopic: Object.fromEntries(topicsLong.map((t) => [t.id, 30])),
      },
    ];
    const script = buildShowdownScript(dominant, topicsLong, { seed: 'fair-1' });
    const moves = script.events
      .filter((e) => e.type === 'attack' && e.attackerId === 'champ')
      .map((e) => (e.type === 'attack' ? e.move : ''));
    expect(moves.length).toBe(12);
    const counts = new Map<string, number>();
    for (const m of moves) counts.set(m, (counts.get(m) ?? 0) + 1);
    // Gemischtes Deck aus allen Moves: bei 12 Angriffen erscheint jeder Move
    // höchstens einmal (13 Moves insgesamt, einer fehlt je Seed).
    for (const m of SHOWDOWN_MOVES) {
      expect(counts.get(m) ?? 0).toBeLessThanOrEqual(1);
    }
    const used = SHOWDOWN_MOVES.filter((m) => (counts.get(m) ?? 0) > 0);
    expect(used.length).toBe(12);
    // Jede Figur spielt über mehrere Seeds hinweg alle Moves.
    const seen = new Map<string, Set<string>>();
    for (let seed = 0; seed < 80; seed++) {
      const s = buildShowdownScript(five, topics, { seed });
      for (const ev of s.events) {
        if (ev.type !== 'attack') continue;
        const set = seen.get(ev.attackerId) ?? new Set<string>();
        set.add(ev.move);
        seen.set(ev.attackerId, set);
      }
    }
    // Über mehrere Seeds hinweg kommen alle Moves vor; jede Figur sieht eine breite Auswahl.
    const union = new Set<string>();
    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) {
      expect(seen.get(id)?.size ?? 0).toBeGreaterThan(1);
      for (const m of seen.get(id) ?? []) union.add(m);
    }
    expect(union.size).toBe(SHOWDOWN_MOVES.length);
    // Pro Figur unterscheiden sich die Häufigkeiten der Moves um höchstens 1.
    for (let seed = 0; seed < 10; seed++) {
      const s = buildShowdownScript(five, topics, { seed });
      const perFighter = new Map<string, Map<string, number>>();
      for (const ev of s.events) {
        if (ev.type !== 'attack') continue;
        const counts = perFighter.get(ev.attackerId) ?? new Map<string, number>();
        counts.set(ev.move, (counts.get(ev.move) ?? 0) + 1);
        perFighter.set(ev.attackerId, counts);
      }
      for (const counts of perFighter.values()) {
        const values = SHOWDOWN_MOVES.map((m) => counts.get(m) ?? 0);
        expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('K.O.-Events haben deterministische Ragdoll-Stile (launch/crumple)', () => {
    const styles = new Set<string>();
    for (let seed = 0; seed < 12; seed++) {
      const script = buildShowdownScript(five, topics, { seed });
      const kos = script.events.filter((e) => e.type === 'ko');
      expect(kos.length).toBe(4);
      for (const ko of kos) {
        if (ko.type !== 'ko') continue;
        expect(SHOWDOWN_KO_STYLES).toContain(ko.koStyle);
        styles.add(ko.koStyle);
      }
      expect(buildShowdownScript(five, topics, { seed }).events).toEqual(script.events);
    }
    expect(styles.has('ko_launch')).toBe(true);
    expect(styles.has('ko_crumple')).toBe(true);
  });
});

describe('Adapter', () => {
  it('fromPartyMatches übernimmt Prozentwerte gesamt und je Thema', () => {
    const match = (partyId: string, percent: number | null): PartyMatch => ({
      partyId,
      source: 'program',
      points: 10,
      max: 20,
      percent,
      counted: 5,
      byTopic: {
        klima: { points: 3, max: 4, percent: 75 },
        wirtschaft: { points: 0, max: 0, percent: null },
      },
      contributions: [],
    });
    const inputs = fromPartyMatches([match('a', 63.5), match('b', null)]);
    expect(inputs).toEqual([
      { partyId: 'a', percent: 63.5, byTopic: { klima: 75, wirtschaft: null } },
      { partyId: 'b', percent: null, byTopic: { klima: 75, wirtschaft: null } },
    ]);
    expect(formatPercent(63.5)).toBe('63,5 %');
    expect(formatPercent(null)).toBe('ohne Wertung');
  });

  it('fromGroupMatches erstellt eine unabhängige Kopie', () => {
    const byTopic = { klima: 50 };
    const inputs = fromGroupMatches([{ partyId: 'a', percent: 50, byTopic, n: 12 }]);
    expect(inputs).toEqual([{ partyId: 'a', percent: 50, byTopic: { klima: 50 } }]);
    inputs[0]!.byTopic['klima'] = 99;
    expect(byTopic.klima).toBe(50);
  });
});
