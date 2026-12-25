/**
 * Eine Gruppen-Session mit State-Machine, Teilnehmenden, Antworten und Aggregaten.
 *
 * Der gesamte Zustand liegt ausschließlich im RAM. Antworten werden nur unter einer
 * zufälligen Participant-ID gehalten; Aggregate enthalten niemals Nicknames.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { AnswerValue, ContentBundle } from '@wk/content-schema';
import {
  SessionOptionsSchema,
  buildPlan,
  estimateCorrectness,
  quizPoints,
  type HostAggregate,
  type Phase,
  type PlayerSelf,
  type PublicSessionState,
  type SessionOptions,
} from '@wk/protocol';
import { aggregateHost } from '../aggregation/aggregate.ts';

export const MAX_PARTICIPANTS = 200;
/** Kulanz nach Ablauf des Quiz-Zeitlimits, in Millisekunden. */
export const QUIZ_GRACE_MS = 2000;

export interface QuizAnswerRecord {
  choice?: number;
  estimate?: number;
  points: number;
  correct: boolean;
  elapsedMs: number;
}

export interface Participant {
  id: string;
  nickname: string;
  resumeToken: string;
  connected: boolean;
  socketId: string | null;
  answers: {
    1: Map<string, AnswerValue | null>;
    2: Map<string, AnswerValue | null>;
  };
  quiz: Map<string, QuizAnswerRecord>;
  lastQuiz?: { quizId: string; correct: boolean; points: number };
}

export interface SessionHooks {
  onState?: (session: Session) => void;
  onAggregate?: (session: Session) => void;
  onSelf?: (session: Session, participantId: string) => void;
  onKicked?: (session: Session, participantId: string, socketId: string | null) => void;
  onEnded?: (session: Session, reason: 'host-ended' | 'expired') => void;
  /** Wird bei jeder Aktivität aufgerufen (für TTL-Timer). */
  onActivity?: (session: Session) => void;
}

export type SessionResult<T extends object = Record<never, never>> =
  ({ ok: true } & T) | { ok: false; error: string };

export interface SessionInit {
  code: string;
  bundle: ContentBundle;
  options: SessionOptions;
  hostToken: string;
  hooks?: SessionHooks;
  now?: () => number;
}

export interface PlayerAnswerInput {
  thesisId: string;
  round: 1 | 2;
  value: AnswerValue | null;
}

export interface PlayerQuizInput {
  quizId: string;
  choice?: number;
  estimate?: number;
}

const err = (error: string): { ok: false; error: string } => ({ ok: false, error });

function normalizeNickname(nickname: string): string {
  return nickname.trim().replace(/\s+/g, ' ');
}

export class Session {
  readonly code: string;
  readonly bundle: ContentBundle;
  readonly hostToken: string;
  readonly createdAt: number;
  readonly participants = new Map<string, Participant>();

  options: SessionOptions;
  phases: Phase[];
  stepIndex = 0;
  hostSocketId: string | null = null;
  lastActivity: number;
  endedAt: number | null = null;

  private readonly hooks: SessionHooks;
  private readonly now: () => number;
  private quizStartedAt: number | null = null;

  constructor(init: SessionInit) {
    this.code = init.code;
    this.bundle = init.bundle;
    this.options = SessionOptionsSchema.parse(init.options);
    this.hostToken = init.hostToken;
    this.hooks = init.hooks ?? {};
    this.now = init.now ?? Date.now;
    this.phases = buildPlan(this.bundle, this.options);
    this.stepIndex = 0;
    const now = this.now();
    this.createdAt = now;
    this.lastActivity = now;
  }

  get packId(): string {
    return this.bundle.pack.id;
  }

  get phase(): Phase {
    return this.phases[this.stepIndex] ?? { type: 'ended' };
  }

  /* ------------------------------------------------------------------ */
  /* Phasensteuerung                                                     */
  /* ------------------------------------------------------------------ */

  private enterStep(index: number): void {
    this.stepIndex = index;
    const current = this.phases[index];
    if (!current) return;
    const now = this.now();
    if (current.type === 'quiz') {
      const quiz = this.bundle.quiz.find((q) => q.id === current.quizId);
      const limitMs = (quiz?.time_limit ?? 20) * 1000;
      this.quizStartedAt = now;
      this.phases[index] = { ...current, endsAt: now + limitMs };
      return;
    }
    this.quizStartedAt = null;
    if (current.type === 'discussion') {
      const sec = this.options.discussionSeconds;
      this.phases[index] = { ...current, endsAt: sec > 0 ? now + sec * 1000 : null };
    } else if (current.type === 'ended') {
      this.endedAt = now;
    }
  }

  advance(): SessionResult {
    if (this.phase.type === 'ended' || this.endedAt !== null) {
      return err('Die Session ist bereits beendet.');
    }
    const next = this.stepIndex + 1;
    if (next >= this.phases.length) return this.end();

    this.enterStep(next);
    this.touch();
    this.notifyState();
    this.notifyAggregate();
    if (this.endedAt !== null) {
      this.hooks.onEnded?.(this, 'host-ended');
    } else {
      this.notifySelfAll();
    }
    return { ok: true };
  }

  end(): SessionResult {
    if (this.phase.type === 'ended' || this.endedAt !== null) {
      return err('Die Session ist bereits beendet.');
    }
    const last = this.phases.length - 1;
    this.stepIndex = last;
    this.phases[last] = { type: 'ended' };
    this.endedAt = this.now();
    this.touch();
    this.notifyState();
    this.notifyAggregate();
    this.hooks.onEnded?.(this, 'host-ended');
    return { ok: true };
  }

  setOptions(patch: Partial<SessionOptions>): SessionResult {
    const entries = (Object.keys(patch) as Array<keyof SessionOptions>)
      .filter((key) => patch[key] !== undefined)
      .map((key) => [key, patch[key]] as const);

    if (this.phase.type !== 'lobby') {
      const restricted = entries.filter(
        // reine Anzeige-/Timer-Optionen dürfen jederzeit geändert werden
        ([key]) =>
          key !== 'fighterMode' && key !== 'discussionSeconds' && key !== 'discussionMethod' && key !== 'plainLanguage',
      );
      if (restricted.length > 0) {
        return err('Diese Einstellung kann nur in der Lobby geändert werden.');
      }
    }

    const raw: Record<string, unknown> = { ...this.options };
    for (const [key, value] of entries) raw[key] = value;
    const parsed = SessionOptionsSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.join('.') || 'Optionen';
      return err(`Ungültige Option (${where}).`);
    }

    const prev = this.options;
    this.options = parsed.data;

    const planAffectingChanged =
      prev.revote !== this.options.revote ||
      prev.thesisSet !== this.options.thesisSet ||
      prev.quiz !== this.options.quiz ||
      prev.discussion !== this.options.discussion ||
      JSON.stringify(prev.topics ?? null) !== JSON.stringify(this.options.topics ?? null);

    if (this.phase.type === 'lobby' && planAffectingChanged) {
      this.phases = buildPlan(this.bundle, this.options);
      this.stepIndex = 0;
      this.quizStartedAt = null;
    }

    if (this.phase.type === 'discussion' && entries.some(([key]) => key === 'discussionSeconds')) {
      const current = this.phase;
      const sec = this.options.discussionSeconds;
      this.phases[this.stepIndex] = {
        ...current,
        endsAt: sec > 0 ? this.now() + sec * 1000 : null,
      };
    }

    this.touch();
    this.notifyState();
    this.notifyAggregate();
    this.notifySelfAll();
    return { ok: true };
  }

  /* ------------------------------------------------------------------ */
  /* Host-Verbindung                                                     */
  /* ------------------------------------------------------------------ */

  verifyHostToken(token: string): boolean {
    const a = Buffer.from(token);
    const b = Buffer.from(this.hostToken);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  attachHost(socketId: string): void {
    this.hostSocketId = socketId;
    this.touch();
    this.notifyState();
    this.notifyAggregate();
  }

  detachHost(socketId: string): void {
    if (this.hostSocketId !== socketId) return;
    this.hostSocketId = null;
    this.notifyState();
  }

  /* ------------------------------------------------------------------ */
  /* Teilnehmende                                                        */
  /* ------------------------------------------------------------------ */

  joinPlayer(
    nickname: string,
    socketId: string,
  ): SessionResult<{ participantId: string; resumeToken: string }> {
    if (this.phase.type === 'ended' || this.endedAt !== null) {
      return err('Die Session ist bereits beendet.');
    }
    if (this.participants.size >= MAX_PARTICIPANTS) {
      return err('Die Session ist voll (maximal 200 Teilnehmende).');
    }
    const nick = normalizeNickname(nickname);
    if (nick.length < 2) return err('Der Nickname muss mindestens 2 Zeichen lang sein.');
    if (nick.length > 20) return err('Der Nickname darf höchstens 20 Zeichen lang sein.');

    const lower = nick.toLocaleLowerCase('de-DE');
    for (const p of this.participants.values()) {
      if (p.nickname.toLocaleLowerCase('de-DE') === lower) {
        return err('Dieser Nickname ist bereits vergeben.');
      }
    }

    let id: string;
    do {
      id = randomBytes(8).toString('hex');
    } while (this.participants.has(id));

    const resumeToken = randomBytes(24).toString('hex');
    const participant: Participant = {
      id,
      nickname: nick,
      resumeToken,
      connected: true,
      socketId,
      answers: { 1: new Map(), 2: new Map() },
      quiz: new Map(),
    };
    this.participants.set(id, participant);
    this.touch();
    this.notifyState();
    this.notifyAggregate();
    this.notifySelfAll();
    return { ok: true, participantId: id, resumeToken };
  }

  resumePlayer(resumeToken: string, socketId: string): SessionResult<{ participantId: string }> {
    for (const p of this.participants.values()) {
      if (p.resumeToken === resumeToken) {
        p.connected = true;
        p.socketId = socketId;
        this.touch();
        this.notifyState();
        this.notifySelf(p.id);
        return { ok: true, participantId: p.id };
      }
    }
    return err('Ungültiger Wiederherstellungscode.');
  }

  disconnectParticipant(participantId: string, socketId: string): void {
    const p = this.participants.get(participantId);
    if (!p || p.socketId !== socketId) return;
    p.connected = false;
    p.socketId = null;
    this.notifyState();
  }

  kick(participantId: string): SessionResult {
    const p = this.participants.get(participantId);
    if (!p) return err('Teilnehmende Person wurde nicht gefunden.');
    const socketId = p.socketId;
    this.participants.delete(participantId);
    this.hooks.onKicked?.(this, participantId, socketId);
    this.touch();
    this.notifyState();
    this.notifyAggregate();
    return { ok: true };
  }

  leavePlayer(participantId: string): SessionResult {
    const p = this.participants.get(participantId);
    if (!p) return err('Teilnehmende Person wurde nicht gefunden.');
    this.participants.delete(participantId);
    this.touch();
    this.notifyState();
    this.notifyAggregate();
    return { ok: true };
  }

  /* ------------------------------------------------------------------ */
  /* Antworten                                                           */
  /* ------------------------------------------------------------------ */

  submitAnswer(participantId: string, answer: PlayerAnswerInput): SessionResult {
    const p = this.participants.get(participantId);
    if (!p) return err('Teilnehmende Person wurde nicht gefunden.');
    const phase = this.phase;
    if (
      phase.type !== 'thesis' ||
      phase.thesisId !== answer.thesisId ||
      phase.round !== answer.round
    ) {
      return err('Antworten sind in dieser Phase nicht möglich.');
    }
    if (!this.bundle.theses.some((t) => t.id === answer.thesisId)) {
      return err('Unbekannte These.');
    }
    p.answers[phase.round].set(answer.thesisId, answer.value);
    this.touch();
    this.notifyState();
    this.notifyAggregate();
    this.notifySelf(participantId);
    return { ok: true };
  }

  submitQuizAnswer(participantId: string, answer: PlayerQuizInput): SessionResult {
    const p = this.participants.get(participantId);
    if (!p) return err('Teilnehmende Person wurde nicht gefunden.');
    const phase = this.phase;
    if (phase.type !== 'quiz' || phase.quizId !== answer.quizId) {
      return err('Quizantworten sind in dieser Phase nicht möglich.');
    }
    const quiz = this.bundle.quiz.find((q) => q.id === answer.quizId);
    if (!quiz) return err('Unbekannte Quizfrage.');
    const now = this.now();
    if (now > phase.endsAt + QUIZ_GRACE_MS) {
      return err('Die Zeit für diese Frage ist abgelaufen.');
    }

    const timeLimitMs = quiz.time_limit * 1000;
    let correctness = 0;
    let choice: number | undefined;
    let estimate: number | undefined;

    if (quiz.type === 'choice') {
      if (answer.choice === undefined) return err('Bitte eine Antwortoption wählen.');
      if (
        !Number.isInteger(answer.choice) ||
        answer.choice < 0 ||
        answer.choice >= quiz.options.length
      ) {
        return err('Ungültige Antwortoption.');
      }
      choice = answer.choice;
      correctness = choice === quiz.correct ? 1 : 0;
    } else {
      if (typeof answer.estimate !== 'number' || !Number.isFinite(answer.estimate)) {
        return err('Bitte eine gültige Schätzung abgeben.');
      }
      if (answer.estimate < quiz.min || answer.estimate > quiz.max) {
        return err('Die Schätzung liegt außerhalb des gültigen Bereichs.');
      }
      estimate = answer.estimate;
      correctness = estimateCorrectness(estimate, quiz.answer, quiz.tolerance);
    }

    const startedAt = this.quizStartedAt ?? phase.endsAt - timeLimitMs;
    const elapsedMs = Math.max(0, Math.min(now - startedAt, timeLimitMs));
    const points = quizPoints({ correctness, elapsedMs, timeLimitMs });
    const correct = correctness >= 1 - 1e-9;

    const record: QuizAnswerRecord = { points, correct, elapsedMs };
    if (choice !== undefined) record.choice = choice;
    if (estimate !== undefined) record.estimate = estimate;
    p.quiz.set(quiz.id, record);
    p.lastQuiz = { quizId: quiz.id, correct, points };

    this.touch();
    this.notifyState();
    this.notifyAggregate();
    this.notifySelf(participantId);
    return { ok: true };
  }

  /* ------------------------------------------------------------------ */
  /* Lesezugriffe                                                        */
  /* ------------------------------------------------------------------ */

  private hasAnsweredCurrent(p: Participant): boolean {
    const phase = this.phase;
    if (phase.type === 'thesis') return p.answers[phase.round].has(phase.thesisId);
    if (phase.type === 'quiz') return p.quiz.has(phase.quizId);
    return false;
  }

  answeredCount(): number {
    let count = 0;
    for (const p of this.participants.values()) {
      if (this.hasAnsweredCurrent(p)) count++;
    }
    return count;
  }

  participantQuizPoints(p: Participant): number {
    let total = 0;
    for (const a of p.quiz.values()) total += a.points;
    return total;
  }

  getLeaderboard(): Array<{ nickname: string; points: number }> {
    return [...this.participants.values()]
      .filter((p) => p.quiz.size > 0)
      .map((p) => ({ nickname: p.nickname, points: this.participantQuizPoints(p) }))
      .sort((a, b) => b.points - a.points || a.nickname.localeCompare(b.nickname, 'de'))
      .slice(0, 10);
  }

  getPublicState(): PublicSessionState {
    const options: SessionOptions = { ...this.options };
    if (this.options.topics) options.topics = [...this.options.topics];
    const phase = { ...this.phase } as Phase;
    return {
      code: this.code,
      packId: this.packId,
      options,
      phase,
      stepIndex: this.stepIndex,
      totalSteps: this.phases.length,
      participants: [...this.participants.values()].map((p) => ({
        id: p.id,
        nickname: p.nickname,
        connected: p.connected,
      })),
      answeredCount: this.answeredCount(),
      hostConnected: this.hostSocketId !== null,
      leaderboard: this.getLeaderboard(),
    };
  }

  getPlayerSelf(participantId: string): PlayerSelf | null {
    const p = this.participants.get(participantId);
    if (!p) return null;
    const self: PlayerSelf = {
      participantId: p.id,
      nickname: p.nickname,
      answeredCurrent: this.hasAnsweredCurrent(p),
      quizPoints: this.participantQuizPoints(p),
    };
    if (p.lastQuiz) self.lastQuiz = { ...p.lastQuiz };
    return self;
  }

  getHostAggregate(): HostAggregate {
    return aggregateHost(this);
  }

  /* ------------------------------------------------------------------ */
  /* Hooks / Timer                                                       */
  /* ------------------------------------------------------------------ */

  private touch(): void {
    this.lastActivity = this.now();
    this.hooks.onActivity?.(this);
  }

  private notifyState(): void {
    this.hooks.onState?.(this);
  }

  private notifyAggregate(): void {
    this.hooks.onAggregate?.(this);
  }

  private notifySelf(participantId: string): void {
    this.hooks.onSelf?.(this, participantId);
  }

  private notifySelfAll(): void {
    for (const id of this.participants.keys()) this.notifySelf(id);
  }
}
