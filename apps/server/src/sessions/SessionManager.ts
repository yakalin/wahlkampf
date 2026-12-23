/**
 * Verwaltet alle aktiven Sessions: Code-Vergabe, Lebenszyklus und TTL.
 *
 * TTL:
 *  - 4 Stunden Inaktivität → Session wird vollständig gelöscht.
 *  - 30 Minuten nach `ended` → Session wird vollständig gelöscht.
 * Timer sind `unref()`t und halten den Prozess nicht am Leben.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { SESSION_CODE_ALPHABET, SESSION_CODE_LENGTH, type SessionOptions } from '@wk/protocol';
import type { ContentStore } from '../content.ts';
import { Session, type SessionHooks } from './Session.ts';

export const INACTIVITY_TTL_MS = 4 * 60 * 60 * 1000;
export const ENDED_TTL_MS = 30 * 60 * 1000;

export type ExpireReason = 'inactivity' | 'ended';

export interface SessionManagerInit {
  content: ContentStore;
  hooks?: SessionHooks;
  onExpire?: (session: Session, reason: ExpireReason) => void;
  now?: () => number;
}

function generateCode(): string {
  let code = '';
  for (let i = 0; i < SESSION_CODE_LENGTH; i++) {
    const idx = randomInt(SESSION_CODE_ALPHABET.length);
    code += SESSION_CODE_ALPHABET[idx] ?? 'A';
  }
  return code;
}

export class SessionManager {
  private readonly content: ContentStore;
  private readonly hooks: SessionHooks;
  private readonly onExpire?: (session: Session, reason: ExpireReason) => void;
  private readonly now: () => number;
  private readonly sessions = new Map<string, Session>();
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(init: SessionManagerInit) {
    this.content = init.content;
    this.hooks = init.hooks ?? {};
    this.onExpire = init.onExpire;
    this.now = init.now ?? Date.now;
  }

  create(packId: string, options: SessionOptions): Session {
    const bundle = this.content.get(packId);
    if (!bundle) throw new Error('Content-Pack nicht gefunden.');

    let code: string | null = null;
    for (let attempt = 0; attempt < 1000; attempt++) {
      const candidate = generateCode();
      if (!this.sessions.has(candidate)) {
        code = candidate;
        break;
      }
    }
    if (!code) throw new Error('Es konnte kein freier Session-Code erzeugt werden.');

    const hostToken = randomBytes(32).toString('hex');
    const hooks: SessionHooks = {
      ...this.hooks,
      onActivity: (session) => {
        this.hooks.onActivity?.(session);
        this.schedule(session);
      },
    };
    const session = new Session({
      code,
      bundle,
      options,
      hostToken,
      hooks,
      now: this.now,
    });
    this.sessions.set(code, session);
    this.schedule(session);
    return session;
  }

  get(code: string): Session | undefined {
    return this.sessions.get(code.trim().toUpperCase());
  }

  has(code: string): boolean {
    return this.sessions.has(code.trim().toUpperCase());
  }

  get size(): number {
    return this.sessions.size;
  }

  delete(code: string): boolean {
    const key = code.trim().toUpperCase();
    const timer = this.timers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(key);
    }
    return this.sessions.delete(key);
  }

  /** Beendet alle Sessions und räumt Timer auf (beim Herunterfahren). */
  dispose(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.sessions.clear();
  }

  private schedule(session: Session): void {
    const existing = this.timers.get(session.code);
    if (existing) clearTimeout(existing);
    if (!this.sessions.has(session.code)) return;

    const now = this.now();
    const deadline =
      session.endedAt !== null
        ? session.endedAt + ENDED_TTL_MS
        : session.lastActivity + INACTIVITY_TTL_MS;
    const delay = Math.max(0, deadline - now);
    const timer = setTimeout(() => this.onTimer(session.code), delay);
    timer.unref?.();
    this.timers.set(session.code, timer);
  }

  private onTimer(code: string): void {
    const session = this.sessions.get(code);
    if (!session) return;
    const now = this.now();
    if (session.endedAt !== null) {
      if (now >= session.endedAt + ENDED_TTL_MS) {
        this.delete(code);
        this.onExpire?.(session, 'ended');
      } else {
        this.schedule(session);
      }
    } else if (now >= session.lastActivity + INACTIVITY_TTL_MS) {
      this.delete(code);
      this.onExpire?.(session, 'inactivity');
    } else {
      this.schedule(session);
    }
  }
}
