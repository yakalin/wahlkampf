/**
 * Echtzeit-Protokoll zwischen Host, Teilnehmenden und Server (Socket.IO).
 *
 * Datenschutz-Grundsätze, die das Protokoll erzwingt:
 *  - Nicknames werden NIE zusammen mit Meinungsantworten an irgendeinen Client gesendet.
 *  - Verteilungen werden nur ab `minGroupSize` Antworten übertragen, sonst `suppressed`.
 *  - Ranglisten gibt es ausschließlich für Fakten-/Schätzfragen.
 */
import { z } from 'zod';
import { AnswerValue } from '@wk/content-schema';
import type { Distribution, GroupPartyMatch } from '@wk/matching';

export const SESSION_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SESSION_CODE_LENGTH = 6;
export const SessionCode = z
  .string()
  .transform((s) => s.trim().toUpperCase())
  .pipe(z.string().regex(new RegExp(`^[${SESSION_CODE_ALPHABET}]{${SESSION_CODE_LENGTH}}$`)));

export const Nickname = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(2, 'Mindestens 2 Zeichen').max(20, 'Maximal 20 Zeichen'));

/* ------------------------------------------------------------------ */
/* Optionen & Phasen                                                   */
/* ------------------------------------------------------------------ */

export const SessionOptionsSchema = z.object({
  /** Mindestanzahl Antworten, ab der Verteilungen angezeigt werden (k-Anonymität) */
  minGroupSize: z.number().int().min(3).max(50).default(5),
  /** Nach der Diskussion erneut abstimmen lassen (verlängert die Session deutlich) */
  revote: z.boolean().default(false),
  /** Nur Kernthesen (Standard, ~20–25 min) oder alle Thesen */
  thesisSet: z.enum(['core', 'all']).default('core'),
  /** Fakten-/Schätzfragen einbinden */
  quiz: z.boolean().default(true),
  /** Showdown-Figuren als Personen oder nur Parteilogos */
  fighterMode: z.enum(['person', 'logo']).default('person'),
  /** Diskussionsrunden nach der Verteilung (aus = direkt zur nächsten These, ohne Revote) */
  discussion: z.boolean().default(true),
  /** Dauer der Diskussionsphase in Sekunden (0 = ohne Timer) */
  discussionSeconds: z.number().int().min(0).max(1800).default(60),
  /**
   * Methode der Diskussionsphase (reine Host-/Handy-Anzeige, jederzeit änderbar):
   * open = Leitfrage → Argumentpaare → Rollen; line = Positionslinie im Raum, danach Argumente;
   * perspectives = startet mit Rollenkarten, Handys zeigen je eine zufällige Rolle.
   */
  discussionMethod: z.enum(['open', 'line', 'perspectives']).default('open'),
  /** Texte in Einfacher Sprache (Beamer und alle Handys; jederzeit umschaltbar) */
  plainLanguage: z.boolean().default(false),
  /** Optional nur eine Auswahl an Themen (Default: alle in Pack-Reihenfolge) */
  topics: z.array(z.string()).optional(),
});
export type SessionOptions = z.infer<typeof SessionOptionsSchema>;

export type Phase =
  | { type: 'lobby' }
  | { type: 'intro'; topicId: string }
  | { type: 'quiz'; topicId: string; quizId: string; endsAt: number }
  | { type: 'quiz-reveal'; topicId: string; quizId: string }
  | { type: 'thesis'; topicId: string; thesisId: string; round: 1 | 2 }
  | { type: 'reveal'; topicId: string; thesisId: string; round: 1 | 2 }
  | { type: 'discussion'; topicId: string; thesisId: string; endsAt: number | null }
  | { type: 'summary' }
  | { type: 'showdown' }
  | { type: 'ended' };

export type PhaseType = Phase['type'];

/** Phasen, in denen Teilnehmende etwas beantworten */
export const ANSWER_PHASES: ReadonlyArray<PhaseType> = ['quiz', 'thesis'];

/* ------------------------------------------------------------------ */
/* Öffentlicher Zustand (an alle)                                      */
/* ------------------------------------------------------------------ */

export interface PublicSessionState {
  code: string;
  packId: string;
  options: SessionOptions;
  phase: Phase;
  stepIndex: number;
  totalSteps: number;
  /** Nur Nicknames (für Lobby) – niemals mit Antworten verknüpft */
  participants: Array<{ id: string; nickname: string; connected: boolean }>;
  /** Wie viele haben in der aktuellen Antwortphase schon geantwortet */
  answeredCount: number;
  /** Ob der Host gerade verbunden ist */
  hostConnected: boolean;
  /** Quiz-Rangliste (nur Faktenfragen), Top 10 */
  leaderboard: Array<{ nickname: string; points: number }>;
}

/* ------------------------------------------------------------------ */
/* Aggregate (nur an Host / Präsentationsbildschirm)                   */
/* ------------------------------------------------------------------ */

export type MaybeSuppressed<T> = { suppressed: false; data: T } | { suppressed: true; n: number };

export interface QuizAggregate {
  quizId: string;
  n: number;
  /** choice: Anzahl je Option */
  optionCounts?: number[];
  /** estimate: Statistik der Schätzungen */
  estimate?: { mean: number; median: number; min: number; max: number };
  correctShare: number;
}

export interface ShiftAggregate {
  thesisId: string;
  /** Anteil der Teilnehmenden, die in Runde 2 anders geantwortet haben (0–1) */
  changedShare: number;
  /** Mittelwert Runde 1 → Runde 2 */
  meanBefore: number | null;
  meanAfter: number | null;
}

export interface HostAggregate {
  /** Schlüssel: `${thesisId}:${round}` */
  distributions: Record<string, MaybeSuppressed<Distribution>>;
  shifts: Record<string, MaybeSuppressed<ShiftAggregate>>;
  quiz: Record<string, MaybeSuppressed<QuizAggregate>>;
  /** Erst ab Phase summary verfügbar */
  groupMatches: MaybeSuppressed<{ program: GroupPartyMatch[]; votes: GroupPartyMatch[] }> | null;
}

export const distKey = (thesisId: string, round: 1 | 2) => `${thesisId}:${round}`;

/* ------------------------------------------------------------------ */
/* Persönlicher Zustand (nur an den jeweiligen Teilnehmenden)          */
/* ------------------------------------------------------------------ */

export interface PlayerSelf {
  participantId: string;
  nickname: string;
  /** Ob in der aktuellen Antwortphase bereits geantwortet wurde */
  answeredCurrent: boolean;
  quizPoints: number;
  /** Ergebnis der letzten Quizfrage für Feedback */
  lastQuiz?: { quizId: string; correct: boolean; points: number };
}

/* ------------------------------------------------------------------ */
/* Payloads (Client → Server), Zod-validiert                           */
/* ------------------------------------------------------------------ */

export const HostCreatePayload = z.object({
  packId: z.string().min(1),
  options: SessionOptionsSchema.partial().default({}),
});
export const HostResumePayload = z.object({ code: SessionCode, hostToken: z.string().min(10) });
export const HostKickPayload = z.object({ participantId: z.string() });
export const HostOptionsPayload = SessionOptionsSchema.partial();

export const PlayerJoinPayload = z.object({ code: SessionCode, nickname: Nickname });
export const PlayerResumePayload = z.object({ code: SessionCode, resumeToken: z.string().min(10) });
export const PlayerAnswerPayload = z.object({
  thesisId: z.string(),
  round: z.union([z.literal(1), z.literal(2)]),
  value: AnswerValue.nullable(),
});
export const PlayerQuizPayload = z.object({
  quizId: z.string(),
  choice: z.number().int().min(0).optional(),
  estimate: z.number().optional(),
});

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  'host:create': (p: z.input<typeof HostCreatePayload>, ack: Ack<{ code: string; hostToken: string }>) => void;
  'host:resume': (p: z.input<typeof HostResumePayload>, ack: Ack) => void;
  'host:advance': (ack?: Ack) => void;
  'host:kick': (p: z.input<typeof HostKickPayload>, ack?: Ack) => void;
  'host:setOptions': (p: z.input<typeof HostOptionsPayload>, ack?: Ack) => void;
  'host:end': (ack?: Ack) => void;

  'player:join': (
    p: z.input<typeof PlayerJoinPayload>,
    ack: Ack<{ participantId: string; resumeToken: string }>,
  ) => void;
  'player:resume': (p: z.input<typeof PlayerResumePayload>, ack: Ack<{ participantId: string }>) => void;
  'player:answer': (p: z.input<typeof PlayerAnswerPayload>, ack?: Ack) => void;
  'player:quizAnswer': (p: z.input<typeof PlayerQuizPayload>, ack?: Ack) => void;
  'player:leave': () => void;
}

export interface ServerToClientEvents {
  'session:state': (s: PublicSessionState) => void;
  'host:aggregate': (a: HostAggregate) => void;
  'player:self': (s: PlayerSelf) => void;
  'player:kicked': () => void;
  'session:ended': (reason: 'host-ended' | 'expired') => void;
}

/* ------------------------------------------------------------------ */
/* Ablaufplan (deterministisch aus Bundle + Optionen)                  */
/* ------------------------------------------------------------------ */

export interface PlanInput {
  topics: Array<{ id: string; theses: string[]; quiz: string[] }>;
  /** Für thesisSet "core": Kennzeichnung der Kernthesen. Fehlt sie, gelten alle als Kern. */
  theses?: Array<{ id: string; core: boolean }>;
}

/** Thesen eines Themas gemäß Auswahl; pro Thema immer mindestens eine. */
export function selectTheses(bundle: PlanInput, topic: PlanInput['topics'][number], set: 'core' | 'all'): string[] {
  if (set === 'all' || !bundle.theses) return topic.theses;
  const core = topic.theses.filter((id) => bundle.theses!.find((t) => t.id === id)?.core);
  return core.length ? core : topic.theses.slice(0, 1);
}

/**
 * Erzeugt die Abfolge aller Phasen einer Session (ohne Zeitstempel).
 * `endsAt` wird erst beim Betreten der Phase vom Server gesetzt.
 */
export function buildPlan(bundle: PlanInput, options: SessionOptions): Phase[] {
  const steps: Phase[] = [{ type: 'lobby' }];
  const topics = options.topics?.length
    ? options.topics
        .map((id) => bundle.topics.find((t) => t.id === id))
        .filter((t): t is PlanInput['topics'][number] => !!t)
    : bundle.topics;
  for (const t of topics) {
    steps.push({ type: 'intro', topicId: t.id });
    if (options.quiz) {
      for (const q of t.quiz) {
        steps.push({ type: 'quiz', topicId: t.id, quizId: q, endsAt: 0 });
        steps.push({ type: 'quiz-reveal', topicId: t.id, quizId: q });
      }
    }
    for (const th of selectTheses(bundle, t, options.thesisSet)) {
      steps.push({ type: 'thesis', topicId: t.id, thesisId: th, round: 1 });
      steps.push({ type: 'reveal', topicId: t.id, thesisId: th, round: 1 });
      // Ohne Diskussion entfällt auch die Zweitabstimmung (sie misst Meinungsänderungen durch Diskussion)
      if (options.discussion === false) continue;
      steps.push({ type: 'discussion', topicId: t.id, thesisId: th, endsAt: null });
      if (options.revote) {
        steps.push({ type: 'thesis', topicId: t.id, thesisId: th, round: 2 });
        steps.push({ type: 'reveal', topicId: t.id, thesisId: th, round: 2 });
      }
    }
  }
  // Grand Reveal: erst der Showdown im Plenarsaal, danach die transparente Auswertung
  steps.push({ type: 'showdown' }, { type: 'summary' }, { type: 'ended' });
  return steps;
}

/* ------------------------------------------------------------------ */
/* Zeitschätzung (für Host-Setup und Solo "Express/Komplett")          */
/* ------------------------------------------------------------------ */

export interface DurationInput extends PlanInput {
  topics: Array<PlanInput['topics'][number] & { intro?: { scenes: Array<{ duration: number }> } }>;
  quiz?: Array<{ id: string; time_limit: number }>;
}

/** Richtwerte in Sekunden je Phase (Gruppenmodus, inkl. Moderationspuffer) */
export const PHASE_SECONDS = {
  lobby: 90,
  quizReveal: 25,
  thesis: 35,
  reveal: 25,
  discussionNoTimer: 45,
  showdown: 120,
  summary: 120,
} as const;

/** Geschätzte Dauer einer Session in Sekunden. */
export function estimateDurationSeconds(bundle: DurationInput, options: SessionOptions): number {
  let total = 0;
  for (const step of buildPlan(bundle, options)) {
    switch (step.type) {
      case 'lobby':
        total += PHASE_SECONDS.lobby;
        break;
      case 'intro': {
        const t = bundle.topics.find((x) => x.id === step.topicId);
        total += t?.intro?.scenes.reduce((a, s) => a + s.duration, 0) ?? 60;
        break;
      }
      case 'quiz':
        total += bundle.quiz?.find((q) => q.id === step.quizId)?.time_limit ?? 20;
        break;
      case 'quiz-reveal':
        total += PHASE_SECONDS.quizReveal;
        break;
      case 'thesis':
        total += PHASE_SECONDS.thesis;
        break;
      case 'reveal':
        total += PHASE_SECONDS.reveal;
        break;
      case 'discussion':
        total += options.discussionSeconds || PHASE_SECONDS.discussionNoTimer;
        break;
      case 'showdown':
        total += PHASE_SECONDS.showdown;
        break;
      case 'summary':
        total += PHASE_SECONDS.summary;
        break;
      case 'ended':
        break;
    }
  }
  return total;
}

/* ------------------------------------------------------------------ */
/* Quiz-Punkte (geteilt, damit Client Feedback anzeigen kann)          */
/* ------------------------------------------------------------------ */

export const QUIZ_MAX_POINTS = 1000;

/**
 * Punkte für eine Quizantwort. Richtige Antworten: 500 Basis + bis zu 500 Zeitbonus.
 * Schätzfragen: volle Punkte innerhalb der Toleranz, linear abfallend bis 3× Toleranz.
 */
export function quizPoints(args: {
  correctness: number; // 0..1
  elapsedMs: number;
  timeLimitMs: number;
}): number {
  if (args.correctness <= 0) return 0;
  const speed = Math.max(0, 1 - args.elapsedMs / args.timeLimitMs);
  return Math.round(args.correctness * (500 + 500 * speed));
}

export function estimateCorrectness(guess: number, answer: number, tolerance: number): number {
  const d = Math.abs(guess - answer);
  if (d <= tolerance) return 1;
  const fall = Math.max(tolerance * 2, Math.abs(answer) * 0.1, 1e-9);
  return Math.max(0, 1 - (d - tolerance) / fall);
}
