/**
 * Showdown-Choreografie (reine, deterministische Funktionen).
 *
 * Grundlage sind die (Gruppen- oder Solo-)Übereinstimmungen je Partei, gesamt und
 * je Thema. Das Skript ist eine Battle-Royale-Choreografie:
 *  - Die Intro-Reihenfolge wird per Seed gemischt (nicht nach Ergebnis sortiert).
 *  - Jede Runde ist einem Thema zugeordnet. Die Figur mit höherer Übereinstimmung
 *    in diesem Thema trifft; der Schaden wächst mit der Differenz (mind. kleiner
 *    Schaden, damit es spannend bleibt).
 *  - Im Finale wird die HP auf das Gesamtergebnis (percent) korrigiert und die
 *    Ausscheidungsreihenfolge exakt aus dem Ranking abgeleitet. Gleichstände
 *    teilen sich den Rang („KOALITIONSVERHANDLUNGEN!“).
 *  - Parteien ohne Wertung (percent === null) treten an, scheiden aber „ohne
 *    Wertung“ und ohne Rang aus.
 *
 * Die Funktionen kennen keine Parteifarben oder Namen – nur IDs und Werte.
 */
import type { GroupPartyMatch, PartyMatch } from '@wk/matching';

/* ------------------------------------------------------------------ */
/* Eingabe / Adapter                                                   */
/* ------------------------------------------------------------------ */

export interface ShowdownFighterInput {
  partyId: string;
  /** Gesamtübereinstimmung 0–100 oder null (keine Wertung) */
  percent: number | null;
  /** Übereinstimmung je Thema (0–100) oder null */
  byTopic: Record<string, number | null>;
}

export interface ShowdownTopicInput {
  id: string;
  title: string;
}

export interface ShowdownOptions {
  /** Seed für deterministische Reproduzierbarkeit (Zahl oder Text) */
  seed?: number | string;
}

/** Adapter: PartyMatch (Solo/Programm) → Showdown-Eingabe. */
export function fromPartyMatches(matches: PartyMatch[]): ShowdownFighterInput[] {
  return matches.map((m) => ({
    partyId: m.partyId,
    percent: m.percent,
    byTopic: Object.fromEntries(
      Object.entries(m.byTopic).map(([topicId, score]) => [topicId, score.percent]),
    ),
  }));
}

/** Adapter: GroupPartyMatch (Gruppenmodus) → Showdown-Eingabe (Kopie). */
export function fromGroupMatches(matches: GroupPartyMatch[]): ShowdownFighterInput[] {
  return matches.map((m) => ({
    partyId: m.partyId,
    percent: m.percent,
    byTopic: { ...m.byTopic },
  }));
}

/* ------------------------------------------------------------------ */
/* Ausgabe                                                             */
/* ------------------------------------------------------------------ */

export interface ShowdownPlacement {
  partyId: string;
  /** Gemeinsamer Rang bei Gleichstand; null bei „ohne Wertung“ */
  rank: number | null;
  percent: number | null;
  status: 'ranked' | 'unranked';
  /** true, wenn sich dieser Rang mit mindestens einer weiteren Partei geteilt wird */
  tie: boolean;
}

/** Verfügbare Schlag-/Trittarten im Arcade-Showdown. */
export const SHOWDOWN_MOVES = ['jab', 'hook', 'uppercut', 'kick', 'spin_kick', 'body_slam'] as const;
export type ShowdownMove = (typeof SHOWDOWN_MOVES)[number];

/** Reaktion des Getroffenen, abgestuft nach Schaden. */
export const SHOWDOWN_REACTIONS = ['stagger', 'knockback', 'knockdown'] as const;
export type ShowdownReaction = (typeof SHOWDOWN_REACTIONS)[number];

/** Ragdoll-Variante eines K.O.-Events. */
export const SHOWDOWN_KO_STYLES = ['ko_launch', 'ko_crumple'] as const;
export type ShowdownKoStyle = (typeof SHOWDOWN_KO_STYLES)[number];

/**
 * Reaktion deterministisch aus dem Schaden: leichter Treffer → Stagger,
 * mittlerer Treffer → Knockback, schwerer Treffer → Knockdown (Ragdoll).
 */
export function reactionForDamage(damage: number): ShowdownReaction {
  if (damage >= 14) return 'knockdown';
  if (damage >= 8) return 'knockback';
  return 'stagger';
}

export type ShowdownEvent =
  | { type: 'intro'; text: string; order: string[] }
  | {
      type: 'round';
      round: number;
      topicId: string;
      topicTitle: string;
      topicValues: Record<string, number | null>;
      overall: Record<string, number | null>;
      text: string;
    }
  | {
      type: 'attack';
      round: number;
      topicId: string;
      topicTitle: string;
      attackerId: string;
      defenderId: string;
      damage: number;
      /** Schlag-/Trittart (deterministisch, für alle Figuren gleich verteilt) */
      move: ShowdownMove;
      /** Treffer-Reaktion (abhängig vom Schaden) */
      reaction: ShowdownReaction;
      topicValues: Record<string, number | null>;
      overall: Record<string, number | null>;
      hpAfter: Record<string, number>;
      text: string;
    }
  | {
      type: 'tie';
      round?: number;
      topicId?: string;
      topicTitle?: string;
      fighterIds: string[];
      rank?: number;
      percent?: number | null;
      topicValues?: Record<string, number | null>;
      overall?: Record<string, number | null>;
      text: string;
    }
  | { type: 'finale'; hpAfter: Record<string, number>; text: string }
  | {
      type: 'ko';
      fighterId: string;
      rank: number | null;
      percent: number | null;
      /** Ragdoll-Stil: durch die Seile geschleudert oder in sich zusammengesackt */
      koStyle: ShowdownKoStyle;
      hpAfter: Record<string, number>;
      text: string;
    }
  | {
      type: 'victory';
      winnerIds: string[];
      rank: number;
      percent: number | null;
      text: string;
    }
  | { type: 'commentary'; text: string };

export interface ShowdownRound {
  /** 1-basierte Rundennummer */
  round: number;
  topicId: string;
  topicTitle: string;
  topicValues: Record<string, number | null>;
  overall: Record<string, number | null>;
  attackerId: string | null;
  defenderId: string | null;
  damage: number;
  hpAfter: Record<string, number>;
  events: ShowdownEvent[];
}

export interface ShowdownFinale {
  hp: Record<string, number>;
  events: ShowdownEvent[];
}

export interface ShowdownScript {
  seed: string;
  /** Zufällige Intro-Reihenfolge (Seed), unabhängig vom Ergebnis */
  introOrder: string[];
  topics: ShowdownTopicInput[];
  rounds: ShowdownRound[];
  finale: ShowdownFinale;
  /** Endplatzierung in Rangfolge (bei Gleichstand nach Intro-Reihenfolge) */
  placements: ShowdownPlacement[];
  /** Party-IDs in Platzierungsreihenfolge */
  ranking: string[];
  /** Gewinner (mehrere bei Gleichstand an der Spitze; leer, wenn alles ohne Wertung) */
  winnerIds: string[];
  /** Alle Events in Abspielreihenfolge */
  events: ShowdownEvent[];
  hasUnranked: boolean;
  isTie: boolean;
}

/* ------------------------------------------------------------------ */
/* Zufall (deterministisch)                                            */
/* ------------------------------------------------------------------ */

function hashSeed(seed: number | string): number {
  const s = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i] as T;
    const b = out[j] as T;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Texte                                                               */
/* ------------------------------------------------------------------ */

export const SHOWDOWN_TEXTS = {
  intro: 'Der parlamentarische Schlagabtausch beginnt!',
  hit: (topicTitle: string) => `Ein direkter Treffer beim Thema ${topicTitle}!`,
  tie: 'KOALITIONSVERHANDLUNGEN!',
  bell: 'Die Glocke des Präsidiums läutet!',
  unrankedKo: 'Ohne Wertung ausgeschieden.',
  victory: 'Die Stimme des Volkes hat gesprochen!',
  noResult: 'Ohne Wertung bleibt der Ausgang offen.',
  finished: 'Wahlkampf beendet!',
  ko: ['Ausgezählt!', 'Der Schlag sitzt!', 'Die Glocke des Präsidiums läutet!'] as const,
} as const;

const MIN_DAMAGE = 4;
/** Maximaler Gesamtschaden über alle Themenrunden – das Finale korrigiert danach. */
const BATTLE_DAMAGE_BUDGET = 70;

const round1 = (n: number) => Math.round(n * 10) / 10;
const clampHp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

function topicValue(fighter: ShowdownFighterInput, topicId: string): number | null {
  if (Object.prototype.hasOwnProperty.call(fighter.byTopic, topicId)) {
    return fighter.byTopic[topicId] ?? null;
  }
  // Synthetisches Gesamt-Thema (nur wenn gar keine Themen übergeben wurden)
  return topicId === 'gesamt' ? fighter.percent : null;
}

/* ------------------------------------------------------------------ */
/* Choreografie                                                        */
/* ------------------------------------------------------------------ */

export function buildShowdownScript(
  fighters: ShowdownFighterInput[],
  topics: ShowdownTopicInput[],
  options: ShowdownOptions = {},
): ShowdownScript {
  const seed = String(options.seed ?? 'plenum');
  const rng = mulberry32(hashSeed(seed));

  const usableTopics: ShowdownTopicInput[] =
    topics.length > 0 ? topics.map((t) => ({ ...t })) : [{ id: 'gesamt', title: 'Gesamtergebnis' }];
  const uniqueFighters = fighters.filter(
    (f, i, arr) => arr.findIndex((x) => x.partyId === f.partyId) === i,
  );

  const introOrder = shuffle(
    uniqueFighters.map((f) => f.partyId),
    rng,
  );
  const introIndex = new Map(introOrder.map((id, i) => [id, i]));
  const byId = new Map(uniqueFighters.map((f) => [f.partyId, f]));

  // Eigenständiger Zufallsstrom für Moves/KO-Stile, damit die bisherige
  // Intro-/KO-Text-Sequenz unverändert deterministisch bleibt.
  const styleRng = mulberry32(hashSeed(`${seed}:style`));
  // Jede Figur erhält ihr eigenes, gemischtes Deck aus allen sechs Moves und
  // spielt es reihum ab → über alle Figuren gleichmäßige Verteilung (Gleichbehandlung).
  const moveDecks = new Map<string, ShowdownMove[]>();
  const moveCounts = new Map<string, number>();
  for (const id of introOrder) moveDecks.set(id, shuffle(SHOWDOWN_MOVES, styleRng));
  const nextMove = (fighterId: string): ShowdownMove => {
    const deck = moveDecks.get(fighterId) ?? SHOWDOWN_MOVES;
    const used = moveCounts.get(fighterId) ?? 0;
    moveCounts.set(fighterId, used + 1);
    return deck[used % deck.length]!;
  };
  const nextKoStyle = (): ShowdownKoStyle =>
    styleRng() < 0.5 ? 'ko_launch' : 'ko_crumple';

  const overall: Record<string, number | null> = {};
  for (const f of uniqueFighters) overall[f.partyId] = f.percent;

  const events: ShowdownEvent[] = [];
  events.push({ type: 'intro', text: SHOWDOWN_TEXTS.intro, order: [...introOrder] });

  /* ---------------- Ranking & Platzierungen ---------------- */

  const ranked = uniqueFighters
    .filter((f): f is ShowdownFighterInput & { percent: number } => f.percent !== null)
    .sort((a, b) => {
      if (b.percent !== a.percent) return b.percent - a.percent;
      return (introIndex.get(a.partyId) ?? 0) - (introIndex.get(b.partyId) ?? 0);
    });

  const groupByPercent = new Map<number, string[]>();
  for (const f of ranked) {
    const g = groupByPercent.get(f.percent) ?? [];
    g.push(f.partyId);
    groupByPercent.set(f.percent, g);
  }
  const rankedGroupsAsc = [...groupByPercent.entries()].sort((a, b) => a[0] - b[0]);

  const placements: ShowdownPlacement[] = [];
  for (const f of ranked) {
    const same = groupByPercent.get(f.percent)?.length ?? 1;
    const rank = 1 + ranked.filter((x) => x.percent > f.percent).length;
    placements.push({
      partyId: f.partyId,
      rank,
      percent: f.percent,
      status: 'ranked',
      tie: same > 1,
    });
  }
  // „Ohne Wertung“ ans Ende, in Intro-Reihenfolge
  const unrankedIds = introOrder.filter((id) => (byId.get(id)?.percent ?? null) === null);
  for (const id of unrankedIds) {
    placements.push({
      partyId: id,
      rank: null,
      percent: null,
      status: 'unranked',
      tie: false,
    });
  }

  const winnerIds = ranked.length
    ? (groupByPercent.get(ranked[0]!.percent) ?? []).slice().sort(
        (a, b) => (introIndex.get(a) ?? 0) - (introIndex.get(b) ?? 0),
      )
    : [];
  const isTie = [...groupByPercent.values()].some((g) => g.length > 1);
  const hasUnranked = unrankedIds.length > 0;

  /* ---------------- Themenrunden ---------------- */

  interface RawRound {
    round: number;
    topic: ShowdownTopicInput;
    topicValues: Record<string, number | null>;
    a: string;
    b: string;
    outcome: 'attack' | 'tie' | 'none';
    attackerId: string | null;
    defenderId: string | null;
    rawDamage: number;
  }

  const n = introOrder.length;
  const rawRounds: RawRound[] = [];
  if (n >= 2) {
    const roundCount = Math.max(usableTopics.length, n);
    for (let i = 0; i < roundCount; i++) {
      const topic = usableTopics[i % usableTopics.length]!;
      const a = introOrder[i % n]!;
      const b = introOrder[(i + 1) % n]!;
      if (a === b) continue;
      const fa = byId.get(a)!;
      const fb = byId.get(b)!;
      const va = topicValue(fa, topic.id);
      const vb = topicValue(fb, topic.id);
      const topicValues: Record<string, number | null> = {};
      for (const id of introOrder) {
        const f = byId.get(id)!;
        topicValues[id] = topicValue(f, topic.id);
      }

      let outcome: RawRound['outcome'] = 'none';
      let attackerId: string | null = null;
      let defenderId: string | null = null;
      let rawDamage = 0;

      if (va !== null && vb !== null) {
        if (va > vb) {
          outcome = 'attack';
          attackerId = a;
          defenderId = b;
          rawDamage = MIN_DAMAGE + Math.round((va - vb) * 0.6);
        } else if (vb > va) {
          outcome = 'attack';
          attackerId = b;
          defenderId = a;
          rawDamage = MIN_DAMAGE + Math.round((vb - va) * 0.6);
        } else {
          outcome = 'tie';
        }
      } else if (va !== null) {
        outcome = 'attack';
        attackerId = a;
        defenderId = b;
        rawDamage = MIN_DAMAGE;
      } else if (vb !== null) {
        outcome = 'attack';
        attackerId = b;
        defenderId = a;
        rawDamage = MIN_DAMAGE;
      }

      rawRounds.push({
        round: rawRounds.length + 1,
        topic,
        topicValues,
        a,
        b,
        outcome,
        attackerId,
        defenderId,
        rawDamage,
      });
    }
  }

  const totalRaw = rawRounds.reduce((sum, r) => sum + r.rawDamage, 0);
  const factor = totalRaw > BATTLE_DAMAGE_BUDGET ? BATTLE_DAMAGE_BUDGET / totalRaw : 1;

  const liveHp: Record<string, number> = {};
  for (const id of introOrder) liveHp[id] = 100;

  const rounds: ShowdownRound[] = [];
  for (const r of rawRounds) {
    const roundEvents: ShowdownEvent[] = [];
    const roundEvent: Extract<ShowdownEvent, { type: 'round' }> = {
      type: 'round',
      round: r.round,
      topicId: r.topic.id,
      topicTitle: r.topic.title,
      topicValues: { ...r.topicValues },
      overall: { ...overall },
      text: `Runde ${r.round} – ${r.topic.title}`,
    };
    roundEvents.push(roundEvent);

    let damage = 0;
    if (r.outcome === 'attack' && r.attackerId && r.defenderId) {
      damage = Math.max(2, Math.round(r.rawDamage * factor));
      liveHp[r.defenderId] = Math.max(10, (liveHp[r.defenderId] ?? 100) - damage);
      roundEvents.push({
        type: 'attack',
        round: r.round,
        topicId: r.topic.id,
        topicTitle: r.topic.title,
        attackerId: r.attackerId,
        defenderId: r.defenderId,
        damage,
        move: nextMove(r.attackerId),
        reaction: reactionForDamage(damage),
        topicValues: { ...r.topicValues },
        overall: { ...overall },
        hpAfter: { ...liveHp },
        text: SHOWDOWN_TEXTS.hit(r.topic.title),
      });
    } else if (r.outcome === 'tie') {
      roundEvents.push({
        type: 'tie',
        round: r.round,
        topicId: r.topic.id,
        topicTitle: r.topic.title,
        fighterIds: [r.a, r.b],
        topicValues: { ...r.topicValues },
        overall: { ...overall },
        text: SHOWDOWN_TEXTS.tie,
      });
    } else {
      roundEvents.push({
        type: 'commentary',
        text: `Beim Thema ${r.topic.title} bleiben beide ohne Wertung.`,
      });
    }

    rounds.push({
      round: r.round,
      topicId: r.topic.id,
      topicTitle: r.topic.title,
      topicValues: { ...r.topicValues },
      overall: { ...overall },
      attackerId: r.attackerId && damage > 0 ? r.attackerId : null,
      defenderId: r.defenderId && damage > 0 ? r.defenderId : null,
      damage,
      hpAfter: { ...liveHp },
      events: roundEvents,
    });
    events.push(...roundEvents);
  }

  /* ---------------- Finale (Korrektur auf Gesamtergebnis) ---------------- */

  const finalHp: Record<string, number> = {};
  for (const id of introOrder) {
    const p = byId.get(id)?.percent ?? null;
    finalHp[id] = p === null ? 0 : clampHp(p);
  }
  const finaleHp = { ...finalHp };
  const finaleEvents: ShowdownEvent[] = [];
  finaleEvents.push({ type: 'finale', hpAfter: { ...finaleHp }, text: SHOWDOWN_TEXTS.bell });

  for (const id of unrankedIds) {
    finaleHp[id] = 0;
    finaleEvents.push({
      type: 'ko',
      fighterId: id,
      rank: null,
      percent: null,
      koStyle: nextKoStyle(),
      hpAfter: { ...finaleHp },
      text: SHOWDOWN_TEXTS.unrankedKo,
    });
  }

  let topPercent: number | null = null;
  for (const [percent, group] of rankedGroupsAsc) {
    const ids = group.slice().sort((a, b) => (introIndex.get(a) ?? 0) - (introIndex.get(b) ?? 0));
    const rank = 1 + ranked.filter((f) => f.percent > percent).length;
    const isTop = rank === 1;
    if (ids.length > 1) {
      finaleEvents.push({
        type: 'tie',
        fighterIds: ids,
        rank,
        percent,
        overall: { ...overall },
        text: SHOWDOWN_TEXTS.tie,
      });
    }
    if (isTop) {
      topPercent = percent;
      continue;
    }
    for (const id of ids) {
      finaleHp[id] = 0;
      const koText = SHOWDOWN_TEXTS.ko[Math.floor(rng() * SHOWDOWN_TEXTS.ko.length)] ?? 'Ausgezählt!';
      finaleEvents.push({
        type: 'ko',
        fighterId: id,
        rank,
        percent,
        koStyle: nextKoStyle(),
        hpAfter: { ...finaleHp },
        text: koText,
      });
    }
  }

  if (winnerIds.length > 0) {
    finaleEvents.push({
      type: 'victory',
      winnerIds: [...winnerIds],
      rank: 1,
      percent: topPercent,
      text: winnerIds.length > 1 ? SHOWDOWN_TEXTS.tie : SHOWDOWN_TEXTS.victory,
    });
  } else {
    finaleEvents.push({ type: 'commentary', text: SHOWDOWN_TEXTS.noResult });
  }
  finaleEvents.push({ type: 'commentary', text: SHOWDOWN_TEXTS.finished });

  events.push(...finaleEvents);

  return {
    seed,
    introOrder,
    topics: usableTopics,
    rounds,
    finale: { hp: finalHp, events: finaleEvents },
    placements,
    ranking: placements.map((p) => p.partyId),
    winnerIds,
    events,
    hasUnranked,
    isTie,
  };
}

/* ------------------------------------------------------------------ */
/* Hilfsfunktionen für die Anzeige                                     */
/* ------------------------------------------------------------------ */

/** Prozentwert als deutscher Text („62,5 %“) oder „ohne Wertung“. */
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return 'ohne Wertung';
  return `${round1(value).toLocaleString('de-DE')} %`;
}

/** Rang als Text („1.“, „2.“ (geteilt) oder „ohne Wertung“). */
export function formatRank(placement: Pick<ShowdownPlacement, 'rank' | 'tie'>): string {
  if (placement.rank === null) return 'ohne Wertung';
  return `${placement.rank}.${placement.tie ? ' (geteilt)' : ''}`;
}
