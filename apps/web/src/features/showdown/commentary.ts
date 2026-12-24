/**
 * Kommentator-Texte für den Showdown.
 *
 * Die redaktionellen Sprüche kommen aus `bundle.commentary` (content/packs/<pack>/showdown/
 * commentary.yaml). Der Picker wählt deterministisch per Seed, ohne Wiederholung innerhalb
 * einer Show und höchstens alle `minIntervalMs` (Standard 2500 ms). Fehlt der Content,
 * greifen die Code-Fallback-Texte.
 */
import {
  COMMENTARY_CATEGORIES,
  type Commentary,
  type CommentaryCategory,
} from '@wk/content-schema';
import type { ShowdownScript } from '@wk/game-logic';

export interface CommentaryContext {
  topic?: string | null;
  attacker?: string | null;
  defender?: string | null;
  winner?: string | null;
  percent?: string | null;
}

export type CommentaryLines = Partial<Record<CommentaryCategory, string[]>>;

/** Fallback-Texte, wenn das Content-Bundle keine Kommentarzeilen enthält. */
export const FALLBACK_COMMENTARY: Record<CommentaryCategory, string[]> = {
  intro: [
    'Der parlamentarische Schlagabtausch beginnt!',
    'Die Geschäftsordnung tritt zurück, der Ring übernimmt!',
    'Alle Fraktionen betreten den Plenarsaal – es wird rauflustig!',
  ],
  round_start: [
    'Neues Thema: {topic}! Die nächste Runde beginnt!',
    'Jetzt zählt {topic} – auf in den Ring!',
    'Tagesordnungspunkt {topic}: Die Fäuste sind warm!',
  ],
  hit: [
    '{attacker} trifft {defender} mitten in der Debatte!',
    'Ein satter Treffer von {attacker} gegen {defender}!',
    'Das saß! {attacker} setzt sich gegen {defender} durch!',
  ],
  combo: [
    'Kombination! {attacker} setzt {defender} ordentlich zu!',
    'Schlag auf Schlag von {attacker} gegen {defender}!',
  ],
  big_hit: [
    'Das war ein Großtreffer von {attacker} gegen {defender}!',
    'Volltreffer! {defender} fliegt durch den Plenarsaal!',
  ],
  dodge: [
    '{defender} weicht geschickt aus!',
    '{attacker} schlägt daneben – {defender} ist schon weg!',
  ],
  knockdown: [
    'Treffer! Es geht kurz zu Boden!',
    'Der Boden des Plenarsaals ist hart – schnell wieder hoch!',
  ],
  comeback: [
    'Was für ein Comeback! Jetzt dreht sich die Debatte!',
    'Aufgestanden und zurückgeschlagen – stark!',
  ],
  close_race: [
    'Nur {percent} Differenz – ein echtes Kopf-an-Kopf-Rennen!',
    'Es bleibt eng: {percent} trennen die Spitzen!',
  ],
  ko: [
    'Ausgezählt! {attacker} schickt {defender} auf die Bank!',
    'K.O.! {defender} scheidet aus, {attacker} bleibt!',
  ],
  tie: [
    'Gleichstand! Koalitionsverhandlungen!',
    'Patt im Plenarsaal – jetzt wird verhandelt!',
  ],
  finale: [
    'Das Finale! Die Auszählung beginnt!',
    'Die Glocke des Präsidiums läutet zum Finale!',
  ],
  victory: [
    'Sieger! {winner} holt sich {percent}!',
    'Applaus für {winner} – der Plenarsaal feiert!',
  ],
  no_result: [
    'Ohne Wertung bleibt der Ausgang offen.',
    'Heute kein Sieger im Plenarsaal!',
  ],
};

function hashSeed(seed: string | number): number {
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

const PLACEHOLDER_FALLBACK: Record<string, string> = {
  topic: 'dieses Thema',
  attacker: 'die Fraktion',
  defender: 'die Gegenfraktion',
  winner: 'der Sieger',
  percent: 'wenige Punkte',
};

export function formatCommentaryLine(template: string, ctx: CommentaryContext = {}): string {
  return template.replace(/\{(topic|attacker|defender|winner|percent)\}/g, (_m, key: string) => {
    const value = ctx[key as keyof CommentaryContext];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
    return PLACEHOLDER_FALLBACK[key] ?? '';
  });
}

export interface CommentaryPickerOptions {
  seed: string | number;
  /** Konfigurierte Zeilen (bundle.commentary?.lines) oder null/undefined → Code-Fallback */
  commentary?: Pick<Commentary, 'lines'> | null;
  /** Mindestabstand zwischen zwei Kommentaren in ms (Standard 2500) */
  minIntervalMs?: number;
}

export class CommentaryPicker {
  readonly minIntervalMs: number;
  readonly usedCategories: CommentaryCategory[] = [];
  private readonly decks = new Map<CommentaryCategory, string[]>();
  private readonly rng: () => number;
  private readonly used = new Set<string>();
  private lastShownAt = Number.NEGATIVE_INFINITY;
  private count = 0;

  constructor(options: CommentaryPickerOptions) {
    this.minIntervalMs = options.minIntervalMs ?? 2500;
    this.rng = mulberry32(hashSeed(`${String(options.seed)}:commentary`));
    const configured = options.commentary?.lines as CommentaryLines | undefined;
    for (const category of COMMENTARY_CATEGORIES) {
      const raw = configured?.[category];
      const source =
        Array.isArray(raw) && raw.length > 0
          ? raw.filter((l) => typeof l === 'string' && l.trim().length > 0)
          : [];
      const fallback = FALLBACK_COMMENTARY[category];
      const pool = source.length > 0 ? source : fallback;
      this.decks.set(category, shuffle(pool, this.rng));
    }
  }

  /** true, wenn seit dem letzten Kommentar genug Zeit vergangen ist. */
  canSpeakAt(tMs: number): boolean {
    return tMs - this.lastShownAt >= this.minIntervalMs;
  }

  get spokenCount(): number {
    return this.count;
  }

  /**
   * Wählt deterministisch die nächste unbenutzte Zeile der Kategorie und setzt
   * Platzhalter ein. Gibt null zurück, wenn das Zeitintervall noch nicht erreicht ist
   * oder alle Zeilen der Kategorie verbraucht sind.
   */
  pick(category: CommentaryCategory, tMs: number, ctx: CommentaryContext = {}): string | null {
    if (!this.canSpeakAt(tMs)) return null;
    const line = this.draw(category);
    if (!line) return null;
    this.lastShownAt = tMs;
    this.count++;
    this.usedCategories.push(category);
    return formatCommentaryLine(line, ctx);
  }

  private draw(category: CommentaryCategory): string | null {
    let deck = this.decks.get(category) ?? [];
    while (deck.length > 0) {
      const line = deck.shift()!;
      if (!this.used.has(line)) {
        this.used.add(line);
        return line;
      }
    }
    // Konfigurierte Zeilen aufgebraucht → unbenutzte Code-Fallbackzeilen nachlegen
    const fallback = shuffle(FALLBACK_COMMENTARY[category], this.rng).filter(
      (l) => !this.used.has(l),
    );
    if (fallback.length > 0) {
      const first = fallback.shift()!;
      this.used.add(first);
      this.decks.set(category, fallback);
      return first;
    }
    return null;
  }
}

/** Abstand (Prozentpunkte) zwischen den beiden besten unterschiedlichen Gesamtwerten. */
export function topGapPercent(script: ShowdownScript): number | null {
  const values = script.placements
    .filter((p) => p.status === 'ranked' && typeof p.percent === 'number')
    .map((p) => p.percent as number)
    .sort((a, b) => b - a);
  if (values.length < 2) return null;
  const top = values[0]!;
  const next = values.find((v) => v < top);
  if (next === undefined) return null;
  return Math.max(0, top - next);
}

/** Knappes Rennen: Differenz der Spitzenwerte < 5 Prozentpunkte (Gleichstand zählt mit). */
export function isCloseRace(script: ShowdownScript, threshold = 5): boolean {
  if (script.isTie) return true;
  const gap = topGapPercent(script);
  return gap !== null && gap < threshold;
}
