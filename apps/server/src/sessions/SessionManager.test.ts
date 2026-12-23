import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_CODE_ALPHABET, SESSION_CODE_LENGTH, SessionOptionsSchema } from '@wk/protocol';
import { ContentStore } from '../content.ts';
import { createTempContent, TEST_PACK_ID, type TempContent } from '../testing/fixture.ts';
import { Session } from './Session.ts';
import {
  ENDED_TTL_MS,
  INACTIVITY_TTL_MS,
  SessionManager,
  type ExpireReason,
} from './SessionManager.ts';

describe('SessionManager – Codes und TTL', () => {
  let temp: TempContent;
  let manager: SessionManager | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    temp = createTempContent();
  });

  afterEach(() => {
    manager?.dispose();
    manager = null;
    vi.useRealTimers();
    temp.cleanup();
  });

  function makeManager(onExpire?: (session: Session, reason: ExpireReason) => void) {
    manager = new SessionManager({
      content: new ContentStore(temp.dir),
      onExpire,
    });
    return manager;
  }

  it('erzeugt kollisionsfreie Codes aus dem Protokoll-Alphabet und resumierbare Tokens', () => {
    const m = makeManager();
    const codes = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const session = m.create(TEST_PACK_ID, SessionOptionsSchema.parse({}));
      expect(session.code).toHaveLength(SESSION_CODE_LENGTH);
      for (const ch of session.code) expect(SESSION_CODE_ALPHABET).toContain(ch);
      expect(codes.has(session.code)).toBe(false);
      codes.add(session.code);
      expect(session.hostToken.length).toBeGreaterThanOrEqual(32);
      expect(m.get(session.code.toLowerCase())).toBe(session);
    }
    expect(m.size).toBe(20);
  });

  it('wirft bei unbekanntem Content-Pack', () => {
    const m = makeManager();
    expect(() => m.create('gibts-nicht', SessionOptionsSchema.parse({}))).toThrow(/Content-Pack/);
  });

  it('löscht nach 4 h Inaktivität und meldet dies', () => {
    const expired: Array<{ code: string; reason: ExpireReason }> = [];
    const m = makeManager((s, reason) => expired.push({ code: s.code, reason }));
    const session = m.create(TEST_PACK_ID, SessionOptionsSchema.parse({}));

    vi.advanceTimersByTime(INACTIVITY_TTL_MS - 1);
    expect(m.has(session.code)).toBe(true);
    expect(expired).toHaveLength(0);

    vi.advanceTimersByTime(1);
    expect(m.has(session.code)).toBe(false);
    expect(expired).toEqual([{ code: session.code, reason: 'inactivity' }]);
  });

  it('setzt den Inaktivitäts-Timer durch Aktivität zurück', () => {
    const m = makeManager();
    const session = m.create(TEST_PACK_ID, SessionOptionsSchema.parse({}));

    vi.advanceTimersByTime(3 * 60 * 60 * 1000);
    expect(session.joinPlayer('Anna', 'sock-1')).toMatchObject({ ok: true });
    vi.advanceTimersByTime(2 * 60 * 60 * 1000); // 5 h seit Erstellung, 2 h seit Aktivität
    expect(m.has(session.code)).toBe(true);
    vi.advanceTimersByTime(2 * 60 * 60 * 1000);
    expect(m.has(session.code)).toBe(false);
  });

  it('löscht 30 min nach ended', () => {
    const expired: Array<{ code: string; reason: ExpireReason }> = [];
    const m = makeManager((s, reason) => expired.push({ code: s.code, reason }));
    const session = m.create(TEST_PACK_ID, SessionOptionsSchema.parse({}));
    expect(session.end()).toEqual({ ok: true });

    vi.advanceTimersByTime(ENDED_TTL_MS - 1);
    expect(m.has(session.code)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(m.has(session.code)).toBe(false);
    expect(expired).toEqual([{ code: session.code, reason: 'ended' }]);
  });

  it('Session.end() beendet nicht die anderen Sessions', () => {
    const m = makeManager();
    const a = m.create(TEST_PACK_ID, SessionOptionsSchema.parse({}));
    const b = m.create(TEST_PACK_ID, SessionOptionsSchema.parse({}));
    a.end();
    vi.advanceTimersByTime(ENDED_TTL_MS + 1);
    expect(m.has(a.code)).toBe(false);
    expect(m.has(b.code)).toBe(true);
  });
});
