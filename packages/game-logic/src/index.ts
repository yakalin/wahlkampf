/**
 * Showdown-Choreografie (reine, deterministische Funktionen).
 *
 * Grundlage sind die (Gruppen- oder Solo-)Übereinstimmungen je Partei, gesamt und
 * je Thema. Das Skript ist eine Battle-Royale-Choreografie:
 *  - Die Intro-Reihenfolge wird per Seed gemischt (nicht nach Ergebnis sortiert).
 *  - Lebensbalken = Übereinstimmung: Jede Runde ist einem Thema zugeordnet, die
 *    Figuren treten in wechselnden Paaren an. Getroffen wird man vom Gegenüber,
 *    wenn es beim Thema besser abschneidet; der Verlust verteilt sich gewichtet
 *    mit der fehlenden Themenübereinstimmung auf diese Runden. Nach der letzten
 *    Runde steht jeder Balken exakt auf der (gerundeten) Gesamtübereinstimmung.
 *  - Im Finale wird die Ausscheidungsreihenfolge exakt aus dem Ranking
 *    abgeleitet. Gleichstände teilen sich den Rang („KOALITIONSVERHANDLUNGEN!“).
 *  - Parteien ohne Wertung (percent === null) treten an, scheiden aber „ohne
 *    Wertung“ und ohne Rang aus.
 *
 * Die Funktionen kennen keine Parteifarben oder Namen – nur IDs und Werte.
 */
import type { GroupPartyMatch, PartyMatch } from '@wk/matching';

export * from './gait';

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

/**
 * Grundlegende Schlag-/Trittarten (bisheriges Repertoire, Rotation über alle
 * Figuren). Werden zusätzlich zu den großen Signature-Moves verteilt.
 */
export const SHOWDOWN_BASE_MOVES = [
  'jab',
  'hook',
  'uppercut',
  'kick',
  'spin_kick',
  'body_slam',
] as const;

/**
 * Große Signature-Moves (Runde 7): spektakuläre Keyframe-Aktionen mit eigener
 * Physik-/Ragdoll-Inszenierung. Jede Figur erhält über die Show gleich viele
 * davon (siehe `buildBrawlTimeline`).
 */
export const SHOWDOWN_BIG_MOVES = [
  'roundhouse',
  'backflip_kick',
  'flying_knee',
  'spinning_backfist',
  'dropkick',
  'superman_punch',
  'suplex',
] as const;

/** Verfügbare Schlag-/Trittarten im Arcade-Showdown (Basis + Signature). */
export const SHOWDOWN_MOVES = [...SHOWDOWN_BASE_MOVES, ...SHOWDOWN_BIG_MOVES] as const;
export type ShowdownMove = (typeof SHOWDOWN_MOVES)[number];
export type ShowdownBaseMove = (typeof SHOWDOWN_BASE_MOVES)[number];
export type ShowdownBigMove = (typeof SHOWDOWN_BIG_MOVES)[number];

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

/** Ein wirksamer Treffer einer Themenrunde (Schaden = Anteil fehlender Übereinstimmung). */
export interface ShowdownHit {
  attackerId: string;
  defenderId: string;
  damage: number;
}

export interface ShowdownRound {
  /** 1-basierte Rundennummer */
  round: number;
  topicId: string;
  topicTitle: string;
  topicValues: Record<string, number | null>;
  overall: Record<string, number | null>;
  /** Größter Treffer der Runde (Kurzfassung für einfache Anzeigen) */
  attackerId: string | null;
  defenderId: string | null;
  damage: number;
  /**
   * Alle wirksamen Treffer der Runde. Jede Figur verliert genau den Anteil ihrer
   * fehlenden Gesamtübereinstimmung, der auf dieses Thema entfällt.
   */
  hits: ShowdownHit[];
  /** HP nach allen Treffern der Runde (nach der letzten Runde = Gesamtübereinstimmung) */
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
  //
  // Lebensbalken = Übereinstimmung: Jede Figur startet mit 100 HP und verliert
  // über alle Runden genau 100 − Gesamtübereinstimmung (gerundet). Nach der
  // letzten Runde steht der Balken damit exakt auf dem Ergebnis der Auswertung.
  //
  // Jede Runde gehört zu einem Thema; die Figuren treten in festen Paaren an
  // (Rundenturnier, wechselnde Gegenüber). Getroffen wird man vom Gegenüber, wenn
  // es beim Thema besser abschneidet. Der Verlust einer Figur wird auf genau diese
  // Runden verteilt – gewichtet mit der fehlenden Themenübereinstimmung
  // (100 − Themenwert). Ist eine Figur nie die Schwächere ihres Paares, verteilt
  // sich ihr Verlust auf alle Runden mit Gegenüber.

  const n = introOrder.length;
  const roundTopics: ShowdownTopicInput[] = [];
  if (n >= 2) {
    const roundCount = Math.max(usableTopics.length, n);
    for (let i = 0; i < roundCount; i++) roundTopics.push(usableTopics[i % usableTopics.length]!);
  }

  // Paarungen je Runde (Kreismethode; bei ungerader Zahl hat reihum eine Figur Pause)
  const slots: Array<string | null> = [...introOrder];
  if (slots.length % 2 === 1) slots.push(null);
  const m = slots.length;
  const partnerByRound: Array<Map<string, string>> = roundTopics.map((_, ri) => {
    const k = m > 1 ? ri % (m - 1) : 0;
    const rest = slots.slice(1);
    const rot = [slots[0] ?? null, ...rest.slice(k), ...rest.slice(0, k)];
    const map = new Map<string, string>();
    for (let i = 0; i < m / 2; i++) {
      const x = rot[i];
      const y = rot[m - 1 - i];
      if (x && y) {
        map.set(x, y);
        map.set(y, x);
      }
    }
    return map;
  });

  // Ganzzahliger Verlust je Figur und Runde (Largest-Remainder → Summe exakt)
  const lossByRound: Array<Record<string, number>> = roundTopics.map(() => ({}));
  for (const id of introOrder) {
    const f = byId.get(id)!;
    if (f.percent === null || roundTopics.length === 0) continue;
    const total = 100 - clampHp(f.percent);
    if (total <= 0) continue;
    const info = roundTopics.map((t, i) => {
      const partner = partnerByRound[i]?.get(id) ?? null;
      const v = topicValue(f, t.id);
      const pv = partner ? topicValue(byId.get(partner)!, t.id) : null;
      return { partner, v, weaker: partner !== null && v !== null && pv !== null && pv > v };
    });
    // 1) Runden, in denen das Gegenüber beim Thema besser ist
    let weights: Array<number | null> = info.map((x) =>
      x.weaker && x.v !== null ? Math.max(0, 100 - x.v) : null,
    );
    // 2) sonst alle Runden mit Gegenüber und Themenwert
    if (weights.every((w) => w === null || w === 0)) {
      weights = info.map((x) => (x.partner && x.v !== null ? Math.max(0, 100 - x.v) : null));
    }
    // 3) sonst alle Runden mit Gegenüber
    if (weights.every((w) => w === null)) weights = info.map((x) => (x.partner ? 1 : null));
    if (weights.every((w) => w === null)) continue;
    const valid = weights.map((w) => w !== null);
    let sum = weights.reduce<number>((s, w) => s + (w ?? 0), 0);
    if (sum <= 0) {
      weights = weights.map((_, i) => (valid[i] ? 1 : null));
      sum = valid.filter(Boolean).length;
    }
    const quotas = weights.map((w) => ((w ?? 0) * total) / sum);
    const parts = quotas.map((q) => Math.floor(q));
    let rest = total - parts.reduce((s, p) => s + p, 0);
    const order = quotas
      .map((q, i) => ({ i, frac: q - Math.floor(q) }))
      .filter(({ i }) => valid[i])
      .sort((a, b) => b.frac - a.frac || a.i - b.i);
    for (let k = 0; rest > 0 && order.length > 0; k++, rest--) {
      const idx = order[k % order.length]!.i;
      parts[idx] = (parts[idx] ?? 0) + 1;
    }
    // Einzelpunkte zur größten Runde schieben (Kombos brauchen ≥ 2 Schläge)
    if (total >= 2) {
      for (let i = 0; i < parts.length; i++) {
        if (parts[i] !== 1) continue;
        let best = -1;
        for (let j = 0; j < parts.length; j++) {
          if (j !== i && (parts[j] ?? 0) >= 1 && (best < 0 || (parts[j] ?? 0) > (parts[best] ?? 0))) best = j;
        }
        if (best >= 0) {
          parts[best] = (parts[best] ?? 0) + 1;
          parts[i] = 0;
        }
      }
    }
    parts.forEach((p, i) => {
      if (p > 0) lossByRound[i]![id] = p;
    });
  }

  const liveHp: Record<string, number> = {};
  for (const id of introOrder) liveHp[id] = 100;

  const rounds: ShowdownRound[] = [];
  roundTopics.forEach((topic, ri) => {
    const roundNo = ri + 1;
    const topicValues: Record<string, number | null> = {};
    for (const id of introOrder) topicValues[id] = topicValue(byId.get(id)!, topic.id);

    const roundEvents: ShowdownEvent[] = [];
    roundEvents.push({
      type: 'round',
      round: roundNo,
      topicId: topic.id,
      topicTitle: topic.title,
      topicValues: { ...topicValues },
      overall: { ...overall },
      text: `Runde ${roundNo} – ${topic.title}`,
    });

    // Getroffen wird man vom Gegenüber der Runde
    const hits: ShowdownHit[] = [];
    for (const defenderId of introOrder) {
      const damage = lossByRound[ri]?.[defenderId] ?? 0;
      if (damage <= 0) continue;
      const attackerId = partnerByRound[ri]?.get(defenderId);
      if (!attackerId || attackerId === defenderId) continue;
      hits.push({ attackerId, defenderId, damage });
      liveHp[defenderId] = Math.max(0, (liveHp[defenderId] ?? 100) - damage);
    }

    const main = hits
      .slice()
      .sort(
        (a, b) =>
          b.damage - a.damage ||
          (introIndex.get(a.defenderId) ?? 0) - (introIndex.get(b.defenderId) ?? 0),
      )[0];
    if (main) {
      // Ein Angriffs-Event je Runde (größter Treffer); hpAfter enthält alle Treffer.
      roundEvents.push({
        type: 'attack',
        round: roundNo,
        topicId: topic.id,
        topicTitle: topic.title,
        attackerId: main.attackerId,
        defenderId: main.defenderId,
        damage: main.damage,
        move: nextMove(main.attackerId),
        reaction: reactionForDamage(main.damage),
        topicValues: { ...topicValues },
        overall: { ...overall },
        hpAfter: { ...liveHp },
        text: SHOWDOWN_TEXTS.hit(topic.title),
      });
    } else {
      roundEvents.push({
        type: 'commentary',
        text: `Beim Thema ${topic.title} verliert niemand Punkte.`,
      });
    }

    rounds.push({
      round: roundNo,
      topicId: topic.id,
      topicTitle: topic.title,
      topicValues: { ...topicValues },
      overall: { ...overall },
      attackerId: main?.attackerId ?? null,
      defenderId: main?.defenderId ?? null,
      damage: main?.damage ?? 0,
      hits,
      hpAfter: { ...liveHp },
      events: roundEvents,
    });
    events.push(...roundEvents);
  });

  /* ---------------- Finale (Auszählung; HP stehen bereits auf dem Gesamtergebnis) ---------------- */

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

/* ------------------------------------------------------------------ */
/* Echtzeit-Rauferei-Timeline                                          */
/* ------------------------------------------------------------------ */

export interface BrawlTimelineOptions {
  seed?: number | string;
  /** Einzug (ms), Standard 5200 */
  introMs?: number;
  /**
   * Dauer eines Themen-Abschnitts (ms). Standard: aus der Rundenzahl abgeleitet
   * (`defaultRoundMs`) – 8400 bei ≤ 6 Runden, darüber kürzer (mind. 6000), damit der
   * Wahlkampf auch mit 7–9 Themen ≤ 90 s bleibt.
   */
  roundMs?: number;
  /** Auszählungs-/Finale-Übergang (ms), Standard 2400 */
  finaleLeadMs?: number;
  /** Vorlauf bis zum ersten K.O. im Finale (ms), Standard 1600 */
  koLeadMs?: number;
  /** Abstand zwischen den K.O.s (ms), Standard 2500 */
  koGapMs?: number;
  /** Dauer der Sieger-Animation (ms), Standard 6400 */
  victoryMs?: number;
  /** Dauer des triumphierenden Schlussbilds (ms), Standard 4600 */
  outroMs?: number;
}

export interface BrawlHpPoint {
  time: number;
  hp: number;
}

export interface BrawlintroEvent {
  type: 'intro';
  time: number;
  order: string[];
  text: string;
}

export interface BrawlRoundStartEvent {
  type: 'round_start';
  time: number;
  round: number;
  topicId: string;
  topicTitle: string;
  topicValues: Record<string, number | null>;
  overall: Record<string, number | null>;
  text: string;
}

export interface BrawlHitEvent {
  type: 'hit';
  time: number;
  /** 1-basierte Runde oder null im Finale/Show-Ende */
  round: number | null;
  topicId: string | null;
  topicTitle: string | null;
  attackerId: string;
  defenderId: string;
  move: ShowdownMove;
  damage: number;
  reaction: ShowdownReaction;
  /** Schwerer Treffer (knockback/knockdown) */
  big: boolean;
  /** Konter nach Ausweichen/Blocken */
  counter: boolean;
  comboId: number;
  comboIndex: number;
  comboLength: number;
  hpAfter: Record<string, number>;
  text: string;
}

export interface BrawlStrikeEvent {
  type: 'block' | 'dodge';
  time: number;
  round: number | null;
  topicId: string | null;
  topicTitle: string | null;
  /** Wer den Schlag versucht */
  attackerId: string;
  /** Wer blockt bzw. ausweicht */
  defenderId: string;
  move: ShowdownMove;
}

/**
 * Provokation (Taunt) einer Figur: rein visuelle Geste ohne Schaden/HP-Effekt,
 * in einem freien Zeitfenster zwischen ihren Aktionen.
 */
export interface BrawlTauntEvent {
  type: 'taunt';
  time: number;
  round: number | null;
  topicId: string | null;
  topicTitle: string | null;
  fighterId: string;
}

/**
 * Gleichzeitiger Schlagabtausch zweier Figuren: beide schlagen zu, die Schläge
 * kreuzen/blocken sich mit einem Funken-Effekt – ohne HP-Änderung (reine Optik;
 * Schaden kommt weiterhin ausschließlich aus dem `ShowdownScript`).
 */
export interface BrawlClashEvent {
  type: 'clash';
  time: number;
  round: number | null;
  topicId: string | null;
  topicTitle: string | null;
  fighterAId: string;
  fighterBId: string;
  moveA: ShowdownMove;
  moveB: ShowdownMove;
}

export interface BrawlTieEvent {
  type: 'tie';
  time: number;
  round?: number;
  fighterIds: string[];
  rank?: number;
  percent?: number | null;
  text: string;
}

export interface BrawlFinaleEvent {
  type: 'finale';
  time: number;
  hpAfter: Record<string, number>;
  text: string;
}

export interface BrawlKoEvent {
  type: 'ko';
  time: number;
  fighterId: string;
  /** Wer den finalen Treffer setzt (null, wenn niemand mehr da ist) */
  attackerId: string | null;
  rank: number | null;
  percent: number | null;
  koStyle: ShowdownKoStyle;
  move: ShowdownMove | null;
  hpAfter: Record<string, number>;
  text: string;
}

export interface BrawlVictoryEvent {
  type: 'victory';
  time: number;
  winnerIds: string[];
  rank: number;
  percent: number | null;
  text: string;
}

export interface BrawlEndEvent {
  type: 'end';
  time: number;
  durationMs: number;
  text: string;
}

export type BrawlTimelineEvent =
  | BrawlintroEvent
  | BrawlRoundStartEvent
  | BrawlHitEvent
  | BrawlStrikeEvent
  | BrawlTauntEvent
  | BrawlClashEvent
  | BrawlTieEvent
  | BrawlFinaleEvent
  | BrawlKoEvent
  | BrawlVictoryEvent
  | BrawlEndEvent;

export interface BrawlTimeline {
  seed: string;
  introOrder: string[];
  introMs: number;
  roundMs: number;
  roundsEndMs: number;
  /** Beginn des Finale-Events (HP-Korrektur abgeschlossen) */
  finaleAt: number;
  /** Beginn der Sieger-Animation (null, wenn es keinen Sieger gibt) */
  victoryAt: number | null;
  /** Gesamtdauer (ms) bei Tempo ×1 */
  durationMs: number;
  events: BrawlTimelineEvent[];
  /** HP-Verlauf je Figur (aufsteigend nach Zeit) für `hpAt` */
  hpTracks: Record<string, BrawlHpPoint[]>;
}

const BRAWL_DEFAULTS = {
  introMs: 5200,
  roundMs: 8400,
  finaleLeadMs: 2400,
  koLeadMs: 1600,
  koGapMs: 2500,
  victoryMs: 6400,
  outroMs: 4600,
} as const;

/** Gesamtbudget der Themenrunden (ms) – entspricht 6 Runden à 8400 ms. */
export const BRAWL_ROUNDS_BUDGET_MS = 6 * BRAWL_DEFAULTS.roundMs;
/** Untergrenze einer Themenrunde (ms) – darunter werden Laufwege/Knockdowns zu eng. */
export const BRAWL_MIN_ROUND_MS = 6000;

/** Standard-Rundenlänge für `rounds` Themenrunden (Runde 12: dynamisch statt fest). */
export function defaultRoundMs(rounds: number): number {
  if (rounds <= 0) return BRAWL_DEFAULTS.roundMs;
  return Math.max(BRAWL_MIN_ROUND_MS, Math.min(BRAWL_DEFAULTS.roundMs, Math.round(BRAWL_ROUNDS_BUDGET_MS / rounds)));
}

/** Abstand der Schläge innerhalb einer Kombo (ms) – Runde 7: schneller. */
export const BRAWL_COMBO_GAP_MS = 300;

/** HP einer Figur zum Zeitpunkt `tMs` laut Timeline (0–100). */
export function hpAt(timeline: BrawlTimeline, partyId: string, tMs: number): number {
  const track = timeline.hpTracks[partyId];
  if (!track || track.length === 0) return 100;
  if (tMs <= (track[0]?.time ?? 0)) return Math.max(0, Math.min(100, track[0]?.hp ?? 100));
  let lo = 0;
  let hi = track.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const point = track[mid]!;
    if (point.time <= tMs) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, Math.min(100, track[lo]?.hp ?? 100));
}

interface BusyWindow {
  from: number;
  to: number;
}

class Occupancy {
  private readonly map = new Map<string, BusyWindow[]>();

  constructor(ids: readonly string[]) {
    for (const id of ids) this.map.set(id, []);
  }

  isFree(id: string, from: number, to: number): boolean {
    const arr = this.map.get(id);
    if (!arr) return true;
    for (const w of arr) {
      if (from < w.to && to > w.from) return false;
    }
    return true;
  }

  nextFree(id: string, from: number): number {
    const arr = this.map.get(id);
    if (!arr) return from;
    let t = from;
    let moved = true;
    while (moved) {
      moved = false;
      for (const w of arr) {
        if (t >= w.from && t < w.to) {
          t = w.to;
          moved = true;
        }
      }
    }
    return t;
  }

  occupy(id: string, from: number, to: number): void {
    const arr = this.map.get(id);
    if (!arr) return;
    arr.push({ from, to });
  }
}

interface PlannedHit {
  time: number;
  damage: number;
  move: ShowdownMove;
  big: boolean;
  reaction: ShowdownReaction;
  counter: boolean;
  comboId: number;
  comboIndex: number;
  comboLength: number;
}

function splitDamageParts(total: number, count: number, rng: () => number): number[] {
  const parts = new Array<number>(count).fill(1);
  const remaining = total - count;
  if (remaining <= 0 || count === 0) return parts;
  const weights = Array.from({ length: count }, (_, i) => (i === count - 1 ? 1.9 : 0.7) + rng() * 0.6);
  const sum = weights.reduce((a, b) => a + b, 0);
  let left = remaining;
  for (let i = 0; i < count - 1; i++) {
    const add = Math.floor((remaining * (weights[i] ?? 1)) / sum);
    parts[i] = (parts[i] ?? 1) + add;
    left -= add;
  }
  parts[count - 1] = (parts[count - 1] ?? 1) + left;
  return parts;
}

function partitionCombos(hitCount: number, rng: () => number): number[] {
  if (hitCount <= 0) return [];
  if (hitCount <= 3) return [hitCount];
  const out: number[] = [];
  let rem = hitCount;
  while (rem > 0) {
    if (rem <= 3) {
      out.push(rem);
      rem = 0;
    } else if (rem === 4) {
      out.push(2, 2);
      rem = 0;
    } else if (rem === 5) {
      out.push(3, 2);
      rem = 0;
    } else if (rem === 6) {
      out.push(3, 3);
      rem = 0;
    } else {
      const size = rng() < 0.72 ? 3 : 2;
      out.push(size);
      rem -= size;
    }
  }
  return out;
}

function topicScore(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

/**
 * Baut aus dem deterministischen `ShowdownScript` eine echte Echtzeit-Timeline
 * für eine ~60–90 s lange Rauferei (Tempo ×1).
 *
 * Das Skript bleibt die einzige Wahrheit:
 *  - Der Schaden je Figur und Runde entspricht exakt der HP-Differenz des Skripts
 *    (inkl. der 10-Punkte-Untergrenze des Skripts).
 *  - Nur der im Skript bestimmte Angreifer (höhere Themenübereinstimmung) landet
 *    wirksame Treffer; die Trefferzahl verhält sich zu den geblockten/ausgewichenen
 *    Versuchen des Verteidigers proportional zu den Themenwerten.
 *  - Zusätzliche Paarungen liefern Block-/Ausweich-Austausche ohne Schaden, damit
 *    alle Figuren gleichzeitig aktiv sind und niemand zu Unrecht HP verliert.
 *  - K.O.s folgen exakt Reihenfolge und Stil aus `script.finale.events`; nach dem
 *    K.O. taucht die Figur in keiner Aktion mehr auf.
 *  - Die HP-Korrektur auf die Gesamtprozente passiert im Finale-Übergang; die
 *    HP-Kurve (`hpTracks`) ist die einzige Quelle für `hpAt`.
 */
export function buildBrawlTimeline(
  script: ShowdownScript,
  options: BrawlTimelineOptions = {},
): BrawlTimeline {
  const seed = String(options.seed ?? script.seed);
  const rng = mulberry32(hashSeed(`${seed}:brawl-timeline`));
  const introMs = options.introMs ?? BRAWL_DEFAULTS.introMs;
  const roundMs = options.roundMs ?? defaultRoundMs(script.rounds.length);
  const finaleLeadMs = options.finaleLeadMs ?? BRAWL_DEFAULTS.finaleLeadMs;
  const koLeadMs = options.koLeadMs ?? BRAWL_DEFAULTS.koLeadMs;
  const koGapMs = options.koGapMs ?? BRAWL_DEFAULTS.koGapMs;
  const victoryMs = options.victoryMs ?? BRAWL_DEFAULTS.victoryMs;
  const outroMs = options.outroMs ?? BRAWL_DEFAULTS.outroMs;

  const ids = [...script.introOrder];
  const introIndex = new Map(ids.map((id, i) => [id, i]));
  const n = ids.length;
  // '__lane': weiche Spur, damit Kombos verschiedener Paare leicht versetzt laufen
  const HIT_LANE = '__lane';
  const busy = new Occupancy([...ids, HIT_LANE]);
  const events: BrawlTimelineEvent[] = [];

  // Eigener Zufallsstrom für gleichzeitige Schlagabtausche (Clashs).
  // Die konkreten Moves werden am Ende fair über alle Figuren verteilt
  // (siehe „Faire Move-Zuordnung“) – hier stehen zunächst Platzhalter.
  const clashRng = mulberry32(hashSeed(`${seed}:clash`));

  const initialHp: Record<string, number> = {};
  for (const id of ids) initialHp[id] = 100;
  const liveHp: Record<string, number> = { ...initialHp };
  let comboSeq = 0;

  events.push({
    type: 'intro',
    time: 0,
    order: [...ids],
    text: SHOWDOWN_TEXTS.intro,
  });

  /* ---------------- Themen-Runden: viele kleine Austausche ---------------- */

  const roundsEndMs = introMs + script.rounds.length * roundMs;

  for (const round of script.rounds) {
    const roundStart = introMs + (round.round - 1) * roundMs;
    const roundEnd = roundStart + roundMs;
    events.push({
      type: 'round_start',
      time: roundStart,
      round: round.round,
      topicId: round.topicId,
      topicTitle: round.topicTitle,
      topicValues: { ...round.topicValues },
      overall: { ...round.overall },
      text: `Runde ${round.round} – ${round.topicTitle}`,
    });

    const winStart = roundStart + Math.round(roundMs * 0.07);
    const winEnd = roundEnd - Math.round(roundMs * 0.08);

    const { round: roundNo } = round;
    // Wirksame Treffer der Runde laut Skript (mehrere Paare gleichzeitig)
    // Kleine Treffer zuerst einplanen (brauchen nur eine Kombo); große Treffer können
    // überzählige Kombos notfalls in ihren eigenen letzten Schlag zusammenlegen.
    // Reihenfolge: Wer in dieser Runde selbst noch getroffen wird, teilt vorher aus
    // (Knockdowns blockieren sonst den eigenen Angriff); danach kleine vor großen.
    const roundHits = (round.hits ?? []).filter((h) => h.damage > 0 && h.attackerId !== h.defenderId);
    const defenders = new Set(roundHits.map((h) => h.defenderId));
    const scriptHits: ShowdownHit[] = roundHits
      .slice()
      .sort(
        (x, y) =>
          Number(!defenders.has(x.attackerId)) - Number(!defenders.has(y.attackerId)) ||
          x.damage - y.damage,
      );
    const isAttack = scriptHits.length > 0;

    /* --- 1) Wirksame Treffer der Skript-Angreifer --- */

    type PlannedPairHit = PlannedHit & {
      attackerId: string;
      defenderId: string;
      round: number;
      /** Reservierte Erholung des Getroffenen nach diesem Schlag (ms) */
      reserved: number;
    };
    const plannedHits: PlannedPairHit[] = [];
    const defenderAttempts: Array<{ attackerId: string; defenderId: string; remaining: number }> = [];
    // Bei vielen gleichzeitigen Paaren weniger Einzelschläge je Paar (Zeitfenster)
    const involvement = (id: string): number =>
      scriptHits.filter((h) => h.attackerId === id || h.defenderId === id).length;

    scriptHits.forEach((scriptHit, hitNo) => {
      const attackerId = scriptHit.attackerId;
      const defenderId = scriptHit.defenderId;
      const va = topicScore(round.topicValues[attackerId]);
      const vb = topicScore(round.topicValues[defenderId]);
      const effectiveDamage = Math.max(0, Math.round(scriptHit.damage));
      let defenderAttemptsScheduled = 0;
      const load = Math.max(involvement(attackerId), involvement(defenderId));
      // Mehrfach beschäftigte Figuren: eine Kombo je Paar (weniger Zielwechsel)
      const maxHitsPerPair = load >= 2 || scriptHits.length >= 3 ? 3 : 9;
      const hitCount = Math.max(
        1,
        Math.min(
          effectiveDamage,
          Math.max(2, Math.min(maxHitsPerPair, Math.round(1.5 + effectiveDamage / 2.4))),
        ),
      );
      const plannedAttempts =
        vb > 0 && effectiveDamage > 0 ? Math.max(1, Math.round((hitCount * vb) / Math.max(1, va))) : 0;
      if (effectiveDamage <= 0) return;
      const parts = splitDamageParts(effectiveDamage, hitCount, rng);
      const comboPlan = partitionCombos(hitCount, rng);
      // Großtreffer-Reaktion wechselt je Runde zwischen knockdown und knockback
      const bigReaction: ShowdownReaction = (roundNo + hitNo) % 2 === 0 ? 'knockback' : 'knockdown';
      const comboCount = comboPlan.length;
      const slotLen = Math.max(900, (winEnd - winStart) / Math.max(1, comboCount));
      // Freiraum am Ende jedes Slots für Block-/Ausweich-Austausche der Paare
      const reserveMs = Math.min(1250, Math.max(520, slotLen - 1080));
      let hitIdx = 0;

      for (let ci = 0; ci < comboCount; ci++) {
        const size = comboPlan[ci] ?? 2;
        const dur = (size - 1) * BRAWL_COMBO_GAP_MS;
        const slotStart = winStart + ci * slotLen;
        const maxOffset = Math.max(0, slotLen - dur - reserveMs);
        // Einzelkombo: früh im Fenster beginnen und nach hinten schieben (dichte Packung)
        let startT =
          comboCount === 1
            ? Math.round(winStart + 1300 + rng() * 400)
            : Math.round(slotStart + rng() * maxOffset);
        const isLastCombo = ci === comboCount - 1;
        const recoverAtk = 220;
        // Vor dem ersten Kombo eines Paares Laufweg einplanen (Zielwechsel)
        const approach = ci === 0 ? 1300 : 260;
        // …und das Ziel muss vorher frei sein, damit der Angreifer es erreicht
        const defLead = ci === 0 ? 700 : 80;
        // Abschluss-Kombo: Rückweg nach Knockback; Knockdowns (Ragdoll + Aufstehen
        // ≈ 2,6 s) werden erst nach der Planung vergeben, wenn danach Platz ist.
        const recoverDef = isLastCombo ? 1500 : 180;
        const wantPreludeRoll = ci === 0 ? rng() : 1;
        const wantPreludeKind = rng();
        const maxStart = Math.max(winEnd - dur, roundEnd - 200 - dur);
        const minStart = winStart + 120;

        let placed = false;
        let usePrelude = false;
        let startFinal = startT;
        for (let tries = 0; tries < 24; tries++) {
          if (startFinal > maxStart) startFinal = maxStart;
          const preT = startFinal - 540;
          usePrelude =
            wantPreludeRoll < 0.55 &&
            preT - 100 >= roundStart + 160 &&
            busy.isFree(attackerId, preT - 40, preT + 220) &&
            busy.isFree(defenderId, preT - 100, preT + 220);
          const atkFrom = usePrelude ? preT - 40 : startFinal - approach;
          const atkTo = startFinal + dur + recoverAtk;
          const defFrom = usePrelude ? preT - 100 : startFinal - defLead;
          const defTo = startFinal + dur + recoverDef;
          if (
            busy.isFree(attackerId, atkFrom, atkTo) &&
            busy.isFree(defenderId, defFrom, defTo) &&
            busy.isFree(HIT_LANE, startFinal - 150, startFinal + dur + 150)
          ) {
            busy.occupy(attackerId, atkFrom, atkTo);
            busy.occupy(defenderId, defFrom, defTo);
            busy.occupy(HIT_LANE, startFinal - 150, startFinal + dur + 150);
            placed = true;
            break;
          }
          const shiftA = Math.max(0, busy.nextFree(attackerId, atkFrom) - atkFrom);
          const shiftD = Math.max(0, busy.nextFree(defenderId, defFrom) - defFrom);
          const step = Math.max(shiftA, shiftD, 160);
          startFinal = Math.max(minStart + Math.round(rng() * 120), startFinal + step);
        }
        let reserved = recoverDef;
        if (!placed) {
          // Ganzes Rundenfenster nach einer freien Lücke absuchen (ohne Vorspiel);
          // im zweiten Durchgang mit kurzer Erholung (Knockback statt Knockdown).
          for (const rec of isLastCombo ? [recoverDef, 900] : [recoverDef]) {
            for (let t = minStart; t <= maxStart && !placed; t += 40) {
              if (
                busy.isFree(attackerId, t - approach, t + dur + recoverAtk) &&
                busy.isFree(defenderId, t - defLead, t + dur + rec)
              ) {
                busy.occupy(attackerId, t - approach, t + dur + recoverAtk);
                busy.occupy(defenderId, t - defLead, t + dur + rec);
                startFinal = t;
                usePrelude = false;
                placed = true;
                reserved = rec;
              }
            }
            if (placed) break;
          }
        }
        if (!placed) {
          // Kein Platz mehr in der Runde: Restschaden in den letzten Treffer dieses
          // Paares legen (HP-Stand am Rundenende bleibt exakt wie im Skript).
          const samePair = plannedHits.filter(
            (h) => h.attackerId === attackerId && h.defenderId === defenderId,
          );
          // Notfalls einen Treffer eines anderen Angreifers auf dieselbe Figur verstärken
          const sameDefender = plannedHits
            .filter((h) => h.defenderId === defenderId && h.round === roundNo)
            .sort((x, y) => x.time - y.time);
          const last = samePair[samePair.length - 1] ?? sameDefender[sameDefender.length - 1];
          if (last) {
            let rest = 0;
            for (let k = hitIdx; k < hitCount; k++) rest += parts[k] ?? 0;
            last.damage += rest;
            last.big = true;
            last.reaction = bigReaction;
            busy.occupy(defenderId, last.time, last.time + 900);
            last.reserved = Math.max(last.reserved, 900);
            hitIdx = hitCount;
            break;
          }
          // Notfall: hinter die laufende Belegung schieben, aber nie über das
          // Rundenende hinaus (der HP-Stand am Rundenende muss exakt stimmen).
          startFinal = Math.min(
            maxStart,
            Math.max(
              busy.nextFree(attackerId, startFinal - approach) + approach,
              busy.nextFree(defenderId, startFinal - defLead) + defLead,
            ),
          );
          usePrelude = false;
          busy.occupy(attackerId, startFinal - approach, startFinal + dur + recoverAtk);
          busy.occupy(defenderId, startFinal - defLead, startFinal + dur + recoverDef);
        }
        startT = startFinal;

        const comboId = comboSeq++;
        let prelude: BrawlStrikeEvent | null = null;
        if (usePrelude) {
          prelude = {
            type: wantPreludeKind < 0.5 ? 'dodge' : 'block',
            time: startT - 540,
            round: roundNo,
            topicId: round.topicId,
            topicTitle: round.topicTitle,
            attackerId: defenderId,
            defenderId: attackerId,
            move: 'jab',
          };
          events.push(prelude);
          defenderAttemptsScheduled++;
        }
        for (let k = 0; k < size; k++) {
          const idx = hitIdx++;
          const isBig = idx === hitCount - 1;
          plannedHits.push({
            attackerId,
            defenderId,
            round: roundNo,
            reserved: k === size - 1 ? reserved : 0,
            time: startT + k * BRAWL_COMBO_GAP_MS,
            damage: parts[idx] ?? 1,
            move: 'jab',
            big: isBig,
            reaction: isBig ? bigReaction : 'stagger',
            counter: Boolean(prelude) && k === 0,
            comboId,
            comboIndex: k,
            comboLength: size,
          });
        }
      }
      defenderAttempts.push({
        attackerId,
        defenderId,
        remaining: Math.max(0, plannedAttempts - defenderAttemptsScheduled),
      });
    });
    plannedHits.sort((x, y) => x.time - y.time);
    // Pro Paar ist genau der zeitlich letzte Treffer der Großtreffer (die
    // Fenstersuche kann Kombos vorziehen).
    {
      const byPair = new Map<string, PlannedPairHit[]>();
      for (const h of plannedHits) {
        const key = `${h.attackerId}>${h.defenderId}`;
        const list = byPair.get(key) ?? [];
        list.push(h);
        byPair.set(key, list);
      }
      for (const list of byPair.values()) {
        const bigOne = list.find((h) => h.big);
        const wanted: ShowdownReaction =
          bigOne && bigOne.reaction !== 'stagger' ? bigOne.reaction : 'knockback';
        const lastHit = list[list.length - 1]!;
        // Knockdown nur, wenn der Getroffene danach lange genug frei ist
        let reaction: ShowdownReaction = 'knockback';
        if (
          wanted === 'knockdown' &&
          lastHit.reserved >= 1500 &&
          busy.isFree(lastHit.defenderId, lastHit.time + lastHit.reserved, lastHit.time + 2700)
        ) {
          busy.occupy(lastHit.defenderId, lastHit.time + lastHit.reserved, lastHit.time + 2700);
          reaction = 'knockdown';
        }
        list.forEach((h, i) => {
          const isLast = i === list.length - 1;
          h.big = isLast;
          h.reaction = isLast ? reaction : 'stagger';
        });
      }
    }

    // Wirksame Treffer in die Timeline schreiben (HP exakt nach Skript)
    for (const hit of plannedHits) {
      const def = hit.defenderId;
      const atk = hit.attackerId;
      const before = liveHp[def] ?? 0;
      const after = Math.max(0, before - hit.damage);
      liveHp[def] = after;
      events.push({
        type: 'hit',
        time: hit.time,
        round: roundNo,
        topicId: round.topicId,
        topicTitle: round.topicTitle,
        attackerId: atk,
        defenderId: def,
        move: hit.move,
        damage: hit.damage,
        reaction: hit.reaction,
        big: hit.big,
        counter: hit.counter,
        comboId: hit.comboId,
        comboIndex: hit.comboIndex,
        comboLength: hit.comboLength,
        hpAfter: { ...liveHp },
        text: SHOWDOWN_TEXTS.hit(round.topicTitle),
      });
    }

    // Deterministischer, kollisionsfreier Slot-Sucher (Paar) für schadenfreie Aktionen
    const scheduleFreeStrike = (
      attacker: string,
      defender: string,
      kind: 'block' | 'dodge' | 'random',
      nearTimes: number[] = [],
    ): boolean => {
      const tryTime = (rawT: number): boolean => {
        const t = Math.round(rawT);
        if (t < winStart || t > winEnd) return false;
        if (!busy.isFree(attacker, t - 100, t + 220)) return false;
        if (!busy.isFree(defender, t - 40, t + 220)) return false;
        busy.occupy(attacker, t - 100, t + 220);
        busy.occupy(defender, t - 40, t + 220);
        events.push({
          type: kind === 'random' ? (rng() < 0.5 ? 'block' : 'dodge') : kind,
          time: t,
          round: roundNo,
          topicId: round.topicId,
          topicTitle: round.topicTitle,
          attackerId: attacker,
          defenderId: defender,
          move: 'jab',
        });
        return true;
      };
      const candidates: number[] = [];
      for (const near of nearTimes) {
        candidates.push(near + 90 + rng() * 480, near - 480 - rng() * 260);
      }
      const span = Math.max(1, winEnd - winStart);
      const step = 40;
      const offset = Math.floor(rng() * step);
      for (let x = offset; x < span; x += step) candidates.push(winStart + x);
      for (const c of candidates) {
        if (tryTime(c)) return true;
      }
      return false;
    };

    /* --- 2) Geblockte/ausgewichene Versuche der Getroffenen --- */

    for (const att of defenderAttempts) {
      for (let k = 0; k < att.remaining; k++) {
        scheduleFreeStrike(att.defenderId, att.attackerId, 'random');
      }
    }

    /* --- 3) Weitere Paarungen gleichzeitig (schadenfrei) --- */

    const mainPair = new Set<string>();
    if (isAttack) {
      for (const h of scriptHits) {
        mainPair.add(h.attackerId);
        mainPair.add(h.defenderId);
      }
    } else if (n >= 2) {
      // Runde ohne Treffer: rotierendes Paar tauscht schadenfrei aus
      const a = ids[(round.round - 1) % n];
      const b = ids[round.round % n];
      if (a && b && a !== b) {
        mainPair.add(a);
        mainPair.add(b);
      }
    }
    const others = ids.filter((id) => !mainPair.has(id));

    const scheduleSecondaryPair = (
      first: string,
      second: string,
      totalEvents: number,
      nearTimes: number[],
    ): void => {
      const v1 = topicScore(round.topicValues[first]);
      const v2 = topicScore(round.topicValues[second]);
      const sum = v1 + v2;
      let firstCount: number;
      if (sum > 0) firstCount = Math.max(0, Math.min(totalEvents, Math.round((totalEvents * v1) / sum)));
      else firstCount = Math.floor(totalEvents / 2) + (rng() < 0.5 ? 1 : 0);
      const plan: string[] = [];
      for (let i = 0; i < totalEvents; i++) plan.push(i < firstCount ? first : second);
      // Reihenfolge mischen (deterministisch), damit die Initiatoren abwechseln
      for (let i = plan.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = plan[i]!;
        plan[i] = plan[j]!;
        plan[j] = tmp;
      }
      for (const initiator of plan) {
        const target = initiator === first ? second : first;
        scheduleFreeStrike(initiator, target, 'random', nearTimes);
      }
    };

    const nearTimes = plannedHits.filter((h) => h.big || h.comboIndex === 0).map((h) => h.time);

    // Hauptpaar bei Gleichstand/ohne Wertung (schadenfreie Austausche)
    if (mainPair.size === 2) {
      const [a, b] = [...mainPair] as [string, string];
      if (!isAttack) {
        const total = 3;
        const v1 = topicScore(round.topicValues[a]);
        const v2 = topicScore(round.topicValues[b]);
        const sum = v1 + v2;
        let aCount = sum > 0 ? Math.round((total * v1) / sum) : Math.round(total / 2);
        aCount = Math.max(0, Math.min(total, aCount));
        for (let i = 0; i < total; i++) {
          const initiator = i < aCount ? a : b;
          const target = initiator === a ? b : a;
          scheduleFreeStrike(initiator, target, 'random', nearTimes);
        }
      }
    }

    // Weitere Figuren paarweise rotieren lassen
    if (others.length >= 2) {
      const rot = (round.round - 1) % others.length;
      const pairCount = Math.min(others.length, 3);
      for (let p = 0; p < pairCount; p++) {
        const a = others[(rot + p) % others.length]!;
        const b = others[(rot + p + 1) % others.length]!;
        if (a === b) continue;
        scheduleSecondaryPair(a, b, 2, nearTimes);
      }
    }

    // Gleichzeitiger Schlagabtausch (Clash, schadenfrei, beide schlagen zu)
    const scheduleClash = (first: string, second: string): void => {
      if (first === second) return;
      const from = winStart + 180;
      const to = winEnd - 420;
      if (to <= from) return;
      const span = to - from;
      const step = 55;
      const offset = Math.floor(clashRng() * step);
      for (let x = offset; x <= span; x += step) {
        const t = Math.round(from + x);
        if (
          busy.isFree(first, t - 190, t + 430) &&
          busy.isFree(second, t - 190, t + 430)
        ) {
          busy.occupy(first, t - 190, t + 430);
          busy.occupy(second, t - 190, t + 430);
          events.push({
            type: 'clash',
            time: t,
            round: roundNo,
            topicId: round.topicId,
            topicTitle: round.topicTitle,
            fighterAId: first,
            fighterBId: second,
            moveA: 'jab',
            moveB: 'jab',
          });
          return;
        }
      }
    };
    if (n >= 2) {
      const rot = (round.round - 1) % n;
      let a = ids[rot]!;
      let b = ids[(rot + 1) % n]!;
      if (others.length >= 2) {
        const orot = (round.round - 1) % others.length;
        a = others[orot]!;
        b = others[(orot + 1) % others.length]!;
      }
      scheduleClash(a, b);
      if (n >= 4 && clashRng() < 0.45) {
        const a2 = ids[(rot + 2) % n]!;
        const b2 = ids[(rot + 3) % n]!;
        if (a2 !== b2) scheduleClash(a2, b2);
      }
    }

    // Provokation (Taunt): pro Runde eine rotierende Figur in einem freien
    // Zeitfenster – rein visuelle Geste, unterbricht keine geplanten Schläge.
    if (n >= 2) {
      const taunter = ids[(round.round - 1) % n]!;
      const from = winStart + 160;
      const to = winEnd - 900;
      if (to > from) {
        const step = 100;
        const offset = Math.floor(rng() * step);
        for (let x = offset; x <= to - from; x += step) {
          const t = Math.round(from + x);
          if (busy.isFree(taunter, t - 120, t + 920)) {
            busy.occupy(taunter, t - 120, t + 920);
            events.push({
              type: 'taunt',
              time: t,
              round: roundNo,
              topicId: round.topicId,
              topicTitle: round.topicTitle,
              fighterId: taunter,
            });
            break;
          }
        }
      }
    }

    // Gleichstands-Event der Runde (falls im Skript vorhanden)
    const scriptTie = round.events.find((e) => e.type === 'tie');
    if (scriptTie && scriptTie.type === 'tie') {
      events.push({
        type: 'tie',
        time: roundStart + Math.round(roundMs * 0.5),
        round: roundNo,
        fighterIds: [...scriptTie.fighterIds],
        text: scriptTie.text,
      });
    }
  }

  // Nach den Runden muss der HP-Stand exakt dem Skript entsprechen
  if (script.rounds.length > 0) {
    const lastRound = script.rounds[script.rounds.length - 1]!;
    for (const id of ids) {
      const scriptHp = lastRound.hpAfter[id] ?? liveHp[id] ?? 0;
      liveHp[id] = scriptHp;
    }
  }

  /* ---------------- Finale: HP-Korrektur, K.O.s, Sieger ---------------- */

  const finaleAt = roundsEndMs + finaleLeadMs;
  const finaleHp: Record<string, number> = { ...initialHp };
  for (const id of ids) {
    const v = script.finale.hp[id];
    finaleHp[id] = typeof v === 'number' ? Math.max(0, Math.min(100, Math.round(v))) : 0;
  }

  events.push({
    type: 'finale',
    time: finaleAt,
    hpAfter: { ...finaleHp },
    text: SHOWDOWN_TEXTS.bell,
  });

  const scriptKos = script.finale.events.filter(
    (e): e is Extract<ShowdownEvent, { type: 'ko' }> => e.type === 'ko',
  );
  const koInfo = scriptKos.map((ko, i) => ({
    ...ko,
    time: finaleAt + koLeadMs + i * koGapMs,
  }));

  const placementRank = new Map<string, number | null>();
  for (const p of script.placements) placementRank.set(p.partyId, p.rank);
  const alive = new Set(ids);
  const koTimeById = new Map<string, number>();
  const koLiveHp: Record<string, number> = { ...finaleHp };

  const sortedAliveByRank = (excludeId: string): string | null => {
    const candidates = [...alive].filter((id) => id !== excludeId);
    candidates.sort((a, b) => {
      const ra = placementRank.get(a);
      const rb = placementRank.get(b);
      const va = ra === null || ra === undefined ? Number.POSITIVE_INFINITY : ra;
      const vb = rb === null || rb === undefined ? Number.POSITIVE_INFINITY : rb;
      if (va !== vb) return va - vb;
      return (introIndex.get(a) ?? 0) - (introIndex.get(b) ?? 0);
    });
    return candidates[0] ?? null;
  };

  for (const ko of koInfo) {
    const attacker = sortedAliveByRank(ko.fighterId);
    const move: ShowdownMove | null = attacker ? 'suplex' : null;
    koTimeById.set(ko.fighterId, ko.time);
    if (attacker) {
      busy.occupy(attacker, ko.time - 520, ko.time + 620);
    }
    busy.occupy(ko.fighterId, ko.time - 680, ko.time + 900);
    koLiveHp[ko.fighterId] = 0;
    events.push({
      type: 'ko',
      time: ko.time,
      fighterId: ko.fighterId,
      attackerId: attacker,
      rank: ko.rank,
      percent: ko.percent,
      koStyle: ko.koStyle,
      move,
      hpAfter: { ...koLiveHp },
      text: ko.text,
    });
    alive.delete(ko.fighterId);
  }

  const lastKoAt = koInfo.length > 0 ? koInfo[koInfo.length - 1]!.time : null;
  const scriptVictory = script.events.find(
    (e): e is Extract<ShowdownEvent, { type: 'victory' }> => e.type === 'victory',
  );
  const victoryAt = scriptVictory
    ? lastKoAt !== null
      ? lastKoAt + 1800
      : finaleAt + 2200
    : null;

  // Schadenfreie Finale-Austausche zwischen den noch lebenden Figuren
  const finaleRanges: Array<[number, number]> = [];
  let cursorT = finaleAt + 180;
  for (const ko of koInfo) {
    const end = ko.time - 760;
    if (end > cursorT + 250) finaleRanges.push([cursorT, end]);
    cursorT = ko.time + 720;
  }
  const finaleEnd = victoryAt !== null ? victoryAt - 500 : lastKoAt !== null ? lastKoAt + 1200 : finaleAt + 2400;
  if (finaleEnd > cursorT + 200) finaleRanges.push([cursorT, finaleEnd]);

  const aliveAt = (id: string, t: number): boolean => {
    const kt = koTimeById.get(id);
    return kt === undefined || t < kt - 120;
  };

  for (const [from, to] of finaleRanges) {
    const count = Math.max(1, Math.min(4, Math.round((to - from) / 1100)));
    for (let e = 0; e < count; e++) {
      let scheduled = false;
      for (let attempt = 0; attempt < 40 && !scheduled; attempt++) {
        const t = Math.round(from + rng() * Math.max(1, to - from));
        const aliveIds = ids.filter((id) => aliveAt(id, t));
        if (aliveIds.length < 2) break;
        const i = Math.floor(rng() * aliveIds.length);
        let j = Math.floor(rng() * (aliveIds.length - 1));
        if (j >= i) j++;
        const a = aliveIds[i]!;
        const b = aliveIds[j]!;
        if (a === b) continue;
        if (
          busy.isFree(a, t - 320, t + 430) &&
          busy.isFree(b, t - 120, t + 470)
        ) {
          busy.occupy(a, t - 320, t + 430);
          busy.occupy(b, t - 120, t + 470);
          events.push({
            type: rng() < 0.5 ? 'block' : 'dodge',
            time: t,
            round: null,
            topicId: null,
            topicTitle: null,
            attackerId: a,
            defenderId: b,
            move: 'jab',
          });
          scheduled = true;
        }
      }
    }
  }

  // Gleichstands-Events aus dem Finale (inkl. Koalitions-Gleichstand an der Spitze)
  const scriptFinaleTies = script.finale.events.filter(
    (e): e is Extract<ShowdownEvent, { type: 'tie' }> => e.type === 'tie',
  );
  for (const tie of scriptFinaleTies) {
    let time: number;
    if (tie.rank === 1) {
      time = victoryAt ?? finaleAt + 1200;
    } else {
      const times = tie.fighterIds
        .map((id) => koTimeById.get(id))
        .filter((x): x is number => typeof x === 'number');
      time = times.length > 0 ? Math.min(...times) - 420 : finaleAt + 600;
      time = Math.max(finaleAt + 100, time);
    }
    events.push({
      type: 'tie',
      time,
      fighterIds: [...tie.fighterIds],
      rank: tie.rank,
      percent: tie.percent,
      text: tie.text,
    });
  }

  if (scriptVictory && victoryAt !== null) {
    events.push({
      type: 'victory',
      time: victoryAt,
      winnerIds: [...scriptVictory.winnerIds],
      rank: scriptVictory.rank,
      percent: scriptVictory.percent,
      text: scriptVictory.text,
    });
  }

  const durationMs =
    victoryAt !== null
      ? victoryAt + victoryMs + outroMs
      : lastKoAt !== null
        ? lastKoAt + 5200
        : finaleAt + 4200;
  events.push({
    type: 'end',
    time: durationMs,
    durationMs,
    text: SHOWDOWN_TEXTS.finished,
  });

  events.sort((a, b) => a.time - b.time);

  /* ---------------- Faire Move-Zuordnung ---------------- */

  type MoveSlot = {
    fighterId: string;
    time: number;
    kind: 'hit_big' | 'hit' | 'block' | 'dodge' | 'clash' | 'ko';
    set: (move: ShowdownMove) => void;
  };
  const slotsByFighter = new Map<string, MoveSlot[]>();
  for (const id of ids) slotsByFighter.set(id, []);
  const addSlot = (slot: MoveSlot): void => {
    slotsByFighter.get(slot.fighterId)?.push(slot);
  };
  for (const ev of events) {
    if (ev.type === 'hit') {
      addSlot({
        fighterId: ev.attackerId,
        time: ev.time,
        kind: ev.big ? 'hit_big' : 'hit',
        set: (m) => {
          ev.move = m;
        },
      });
    } else if (ev.type === 'block' || ev.type === 'dodge') {
      addSlot({
        fighterId: ev.attackerId,
        time: ev.time,
        kind: ev.type,
        set: (m) => {
          ev.move = m;
        },
      });
    } else if (ev.type === 'clash') {
      addSlot({
        fighterId: ev.fighterAId,
        time: ev.time,
        kind: 'clash',
        set: (m) => {
          ev.moveA = m;
        },
      });
      addSlot({
        fighterId: ev.fighterBId,
        time: ev.time,
        kind: 'clash',
        set: (m) => {
          ev.moveB = m;
        },
      });
    } else if (ev.type === 'ko' && ev.attackerId) {
      addSlot({
        fighterId: ev.attackerId,
        time: ev.time,
        kind: 'ko',
        set: (m) => {
          ev.move = m;
        },
      });
    }
  }

  const pickEvenly = <T,>(list: T[], count: number): T[] => {
    if (count <= 0 || list.length === 0) return [];
    if (count >= list.length) return [...list];
    const out: T[] = [];
    for (let k = 0; k < count; k++) {
      const idx = Math.min(list.length - 1, Math.floor(((k + 0.5) * list.length) / count));
      out.push(list[idx]!);
    }
    return out;
  };

  // Jede Figur erhält dieselbe Anzahl großer Signature-Moves (K.O.-Finisher
  // zählen mit). Basis-Moves werden unter den übrigen eigenen Aktionen reihum
  // aus einem gemischten Deck verteilt → pro Figur gleichmäßig (Differenz ≤ 1).
  const slotCounts = ids.map((id) => slotsByFighter.get(id)?.length ?? 0);
  const minSlots = slotCounts.length ? Math.min(...slotCounts) : 0;
  const maxKo = ids.reduce(
    (max, id) =>
      Math.max(max, (slotsByFighter.get(id) ?? []).filter((s) => s.kind === 'ko').length),
    0,
  );
  let bigQuota = Math.min(minSlots, Math.min(5, Math.floor(minSlots * 0.5)));
  bigQuota = Math.max(bigQuota, Math.min(minSlots, maxKo));
  for (const id of ids) {
    const slots = slotsByFighter.get(id) ?? [];
    const koSlots = slots.filter((s) => s.kind === 'ko');
    const nonKo = slots.filter((s) => s.kind !== 'ko');
    const wantBig = Math.min(slots.length, Math.max(bigQuota, koSlots.length));
    const need = Math.max(0, wantBig - koSlots.length);
    const chosen = new Set<MoveSlot>();
    const tiers: MoveSlot[][] = [
      nonKo.filter((s) => s.kind === 'hit_big'),
      nonKo.filter((s) => s.kind === 'hit'),
      nonKo.filter((s) => s.kind === 'clash'),
      nonKo.filter((s) => s.kind === 'block' || s.kind === 'dodge'),
    ];
    let remaining = need;
    for (const tier of tiers) {
      if (remaining <= 0) break;
      const avail = tier.filter((s) => !chosen.has(s));
      const take = Math.min(remaining, avail.length);
      for (const slot of pickEvenly(avail, take)) {
        chosen.add(slot);
        remaining--;
      }
    }
    if (remaining > 0) {
      for (const slot of pickEvenly(
        nonKo.filter((s) => !chosen.has(s)),
        remaining,
      )) {
        chosen.add(slot);
        remaining--;
      }
    }
    const bigDeck = shuffle(SHOWDOWN_BIG_MOVES, mulberry32(hashSeed(`${seed}:big:${id}`)));
    const bigSlots = [...koSlots, ...nonKo.filter((s) => chosen.has(s))].sort(
      (a, b) => a.time - b.time,
    );
    bigSlots.forEach((slot, i) => slot.set(bigDeck[i % bigDeck.length]!));
    const baseDeck = shuffle(SHOWDOWN_BASE_MOVES, mulberry32(hashSeed(`${seed}:base:${id}`)));
    const baseSlots = nonKo.filter((s) => !chosen.has(s)).sort((a, b) => a.time - b.time);
    const baseMoves = baseSlots.map((_, i) => baseDeck[i % baseDeck.length]!);
    // Clashs einer Figur sollen nicht alle denselben Move zeigen: notfalls mit einem
    // anderen Basis-Slot derselben Figur tauschen (Häufigkeiten bleiben gleich).
    const clashIdx = baseSlots.map((sl, i) => (sl.kind === 'clash' ? i : -1)).filter((i) => i >= 0);
    if (clashIdx.length >= 2 && clashIdx.every((i) => baseMoves[i] === baseMoves[clashIdx[0]!])) {
      const target = clashIdx[clashIdx.length - 1]!;
      const swapWith = baseSlots.findIndex(
        (sl, i) => sl.kind !== 'clash' && baseMoves[i] !== baseMoves[target],
      );
      if (swapWith >= 0) {
        const tmp = baseMoves[target]!;
        baseMoves[target] = baseMoves[swapWith]!;
        baseMoves[swapWith] = tmp;
      }
    }
    baseSlots.forEach((slot, i) => slot.set(baseMoves[i]!));
  }

  /* ---------------- HP-Kurven (einzige Quelle für HUD) ---------------- */

  const tracks = new Map<string, BrawlHpPoint[]>();
  const pushPoint = (id: string, time: number, hp: number): void => {
    let track = tracks.get(id);
    if (!track) {
      track = [{ time: 0, hp: 100 }];
      tracks.set(id, track);
    }
    const clamped = Math.max(0, Math.min(100, Math.round(hp)));
    const last = track[track.length - 1];
    if (last && last.time === time) last.hp = clamped;
    else if (!last || last.hp !== clamped) track.push({ time, hp: clamped });
  };

  for (const id of ids) tracks.set(id, [{ time: 0, hp: 100 }]);

  // Treffer-Schritte aus den Timeline-Events
  for (const ev of events) {
    if (ev.type === 'hit') {
      for (const id of ids) {
        const hp = ev.hpAfter[id];
        if (typeof hp === 'number') pushPoint(id, ev.time, hp);
      }
    }
  }

  // Finale-Korrektur (weicher Übergang von letzter Runde auf Gesamtprozente)
  const STEPS = 20;
  for (const id of ids) {
    const startHp = liveHp[id] ?? 100;
    const endHp = finaleHp[id] ?? 0;
    if (startHp === endHp) continue;
    for (let k = 1; k <= STEPS; k++) {
      const t = roundsEndMs + Math.round((finaleLeadMs * k) / STEPS);
      const hp = parseFloat((startHp + ((endHp - startHp) * k) / STEPS).toFixed(2));
      let track = tracks.get(id);
      if (!track) {
        track = [{ time: 0, hp: 100 }];
        tracks.set(id, track);
      }
      const last = track[track.length - 1];
      if (last && last.time === t) last.hp = hp;
      else if (!last || last.hp !== hp) track.push({ time: t, hp });
    }
  }

  // K.O.-Schritte
  for (const ko of koInfo) {
    pushPoint(ko.fighterId, ko.time, 0);
  }

  const hpTracks: Record<string, BrawlHpPoint[]> = {};
  for (const id of ids) {
    const track = tracks.get(id) ?? [{ time: 0, hp: 100 }];
    track.sort((a, b) => a.time - b.time);
    hpTracks[id] = track;
  }

  return {
    seed,
    introOrder: ids,
    introMs,
    roundMs,
    roundsEndMs,
    finaleAt,
    victoryAt,
    durationMs,
    events,
    hpTracks,
  };
}

