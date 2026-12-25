import { describe, expect, it } from 'vitest';
import { SessionOptionsSchema, type SessionOptions } from '@wk/protocol';
import { buildTestBundle } from '../testing/fixture.ts';
import { Session, type SessionHooks } from './Session.ts';

function makeSession(
  overrides: {
    options?: Partial<SessionOptions>;
    now?: () => number;
    hooks?: SessionHooks;
  } = {},
) {
  const now = overrides.now ?? (() => 1_000_000);
  const options = SessionOptionsSchema.parse(overrides.options ?? {});
  return new Session({
    code: 'ABC234',
    bundle: buildTestBundle(),
    options,
    hostToken: 'host-token-1234567890',
    hooks: overrides.hooks,
    now,
  });
}

function advanceUntil(
  session: Session,
  predicate: (phase: ReturnType<Session['getPublicState']>['phase']) => boolean,
) {
  for (let i = 0; i < 100; i++) {
    if (predicate(session.phase)) return;
    const res = session.advance();
    expect(res).toEqual({ ok: true });
  }
  throw new Error('Phase nicht erreicht');
}

describe('Session – Ablauf und Timer', () => {
  it('durchläuft den Plan und setzt endsAt für quiz und discussion', () => {
    let now = 1_000_000;
    const ended: string[] = [];
    const session = makeSession({
      now: () => now,
      options: { quiz: true, revote: false, discussionSeconds: 60 },
      hooks: { onEnded: (_s, reason) => ended.push(reason) },
    });

    expect(session.phase).toEqual({ type: 'lobby' });
    expect(session.advance()).toEqual({ ok: true });
    expect(session.phase).toEqual({ type: 'intro', topicId: 'thema' });

    now += 500;
    expect(session.advance()).toEqual({ ok: true });
    expect(session.phase).toMatchObject({
      type: 'quiz',
      quizId: 'quiz-choice',
      endsAt: now + 20_000,
    });

    advanceUntil(session, (p) => p.type === 'discussion');
    expect(session.phase).toMatchObject({
      type: 'discussion',
      thesisId: 'these-a',
      endsAt: now + 60_000,
    });

    // Alles bis showdown → summary → ended durchlaufen (Grand Reveal vor der Auswertung)
    advanceUntil(session, (p) => p.type === 'showdown');
    expect(session.phase).toEqual({ type: 'showdown' });
    expect(ended).toEqual([]);

    session.advance();
    expect(session.phase).toEqual({ type: 'summary' });
    session.advance();
    expect(session.phase).toEqual({ type: 'ended' });
    expect(session.endedAt).toBe(now);
    expect(ended).toEqual(['host-ended']);
    expect(session.advance()).toMatchObject({ ok: false });
  });

  it('setzt bei discussionSeconds=0 endsAt auf null', () => {
    const session = makeSession({ options: { discussionSeconds: 0, revote: false } });
    advanceUntil(session, (p) => p.type === 'discussion');
    expect(session.phase).toMatchObject({ type: 'discussion', endsAt: null });
  });

  it('host:end beendet die Session und setzt Phase ended', () => {
    const ended: string[] = [];
    const session = makeSession({ hooks: { onEnded: (_s, r) => ended.push(r) } });
    const res = session.end();
    expect(res).toEqual({ ok: true });
    expect(session.phase).toEqual({ type: 'ended' });
    expect(session.endedAt).not.toBeNull();
    expect(ended).toEqual(['host-ended']);
    expect(session.end()).toMatchObject({ ok: false });
    expect(session.getPublicState().phase).toEqual({ type: 'ended' });
  });

  it('erlaubt setOptions in der Lobby, außerhalb nur fighterMode/discussionSeconds', () => {
    const session = makeSession({ options: { revote: true, quiz: true } });
    const beforeSteps = session.getPublicState().totalSteps;
    expect(session.setOptions({ revote: false })).toEqual({ ok: true });
    expect(session.getPublicState().totalSteps).toBeLessThan(beforeSteps);

    session.advance(); // intro
    expect(session.setOptions({ minGroupSize: 4 })).toMatchObject({ ok: false });
    expect(session.setOptions({ fighterMode: 'logo', discussionSeconds: 15 })).toEqual({
      ok: true,
    });
    expect(session.options.fighterMode).toBe('logo');
    expect(session.options.discussionSeconds).toBe(15);
    // Einfache Sprache ist reine Anzeige und jederzeit umschaltbar
    expect(session.setOptions({ plainLanguage: true })).toEqual({ ok: true });
    expect(session.getPublicState().options.plainLanguage).toBe(true);
    // Diskussionsmethode ebenso (Runde 12)
    expect(session.options.discussionMethod).toBe('open');
    expect(session.setOptions({ discussionMethod: 'line' })).toEqual({ ok: true });
    expect(session.getPublicState().options.discussionMethod).toBe('line');
    expect(session.setOptions({ discussionMethod: 'gibt-es-nicht' as never })).toMatchObject({ ok: false });
  });

  it('baut den Ablauf in der Lobby neu, wenn Diskussionsrunden abgeschaltet werden', () => {
    const session = makeSession({ options: { revote: false, quiz: false } });
    const before = session.getPublicState().totalSteps;
    expect(session.setOptions({ discussion: false })).toEqual({ ok: true });
    expect(session.getPublicState().totalSteps).toBeLessThan(before);
  });

  it('aktualisiert bei Diskussions-Option die laufende Diskussionsphase', () => {
    let now = 500_000;
    const session = makeSession({
      now: () => now,
      options: { discussionSeconds: 30, revote: false },
    });
    advanceUntil(session, (p) => p.type === 'discussion');
    expect(session.phase.type).toBe('discussion');
    if (session.phase.type !== 'discussion') throw new Error('falsche Phase');
    const oldEnd = session.phase.endsAt;
    now += 5_000;
    expect(session.setOptions({ discussionSeconds: 10 })).toEqual({ ok: true });
    expect(session.phase.type).toBe('discussion');
    if (session.phase.type !== 'discussion') throw new Error('falsche Phase');
    expect(session.phase.endsAt).toBe(now + 10_000);
    expect(session.phase.endsAt).not.toBe(oldEnd);
  });
});

describe('Session – Antwort-Validierung', () => {
  it('prüft These, Runde und Phase und erlaubt Änderungen', () => {
    const session = makeSession({ options: { quiz: false, revote: false } });
    const joined = session.joinPlayer('  Anna  ', 'sock-1');
    expect(joined.ok).toBe(true);
    if (!joined.ok) throw new Error('join fehlgeschlagen');
    const pid = joined.participantId;

    expect(session.submitAnswer(pid, { thesisId: 'these-a', round: 1, value: 2 })).toMatchObject({
      ok: false,
    });

    advanceUntil(session, (p) => p.type === 'thesis' && p.thesisId === 'these-a');
    expect(session.submitAnswer(pid, { thesisId: 'these-b', round: 1, value: 2 })).toMatchObject({
      ok: false,
    });
    expect(session.submitAnswer(pid, { thesisId: 'these-a', round: 2, value: 2 })).toMatchObject({
      ok: false,
    });
    expect(session.submitAnswer(pid, { thesisId: 'these-a', round: 1, value: 2 })).toEqual({
      ok: true,
    });
    expect(session.answeredCount()).toBe(1);

    // Änderung innerhalb der Phase ist erlaubt
    expect(session.submitAnswer(pid, { thesisId: 'these-a', round: 1, value: -1 })).toEqual({
      ok: true,
    });
    expect(session.getPlayerSelf(pid)?.answeredCurrent).toBe(true);
    expect(session.getHostAggregate().distributions['these-a:1']).toMatchObject({
      suppressed: true,
      n: 1,
    });

    // Überspringen (null) zählt ebenfalls als Antwort
    expect(session.submitAnswer(pid, { thesisId: 'these-a', round: 1, value: null })).toEqual({
      ok: true,
    });
    expect(session.answeredCount()).toBe(1);
  });

  it('prüft Quizphase, Optionen, Schätzung und Kulanzzeit', () => {
    let now = 100_000;
    const session = makeSession({
      now: () => now,
      options: { quiz: true, revote: false, minGroupSize: 3 },
    });
    const joined = session.joinPlayer('Bert', 'sock-1');
    if (!joined.ok) throw new Error('join fehlgeschlagen');
    const pid = joined.participantId;

    advanceUntil(session, (p) => p.type === 'quiz' && p.quizId === 'quiz-choice');
    expect(session.phase.type).toBe('quiz');
    if (session.phase.type !== 'quiz') throw new Error('falsche Phase');
    const endsAt = session.phase.endsAt;

    // falsche Phase / unbekannte Quizfrage / fehlende oder ungültige Option
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-estimate', estimate: 100 })).toMatchObject(
      { ok: false },
    );
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-choice' })).toMatchObject({
      ok: false,
    });
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-choice', choice: 9 })).toMatchObject({
      ok: false,
    });

    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-choice', choice: 1 })).toEqual({
      ok: true,
    });
    let self = session.getPlayerSelf(pid);
    expect(self?.quizPoints).toBeGreaterThan(500);
    expect(self?.lastQuiz).toMatchObject({ quizId: 'quiz-choice', correct: true });
    const firstPoints = self?.quizPoints ?? 0;

    // Antwort ändern → falsche Antwort, Punkte werden neu berechnet
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-choice', choice: 0 })).toEqual({
      ok: true,
    });
    self = session.getPlayerSelf(pid);
    expect(self?.quizPoints).toBe(0);
    expect(self?.lastQuiz).toEqual({ quizId: 'quiz-choice', correct: false, points: 0 });

    // Kulanz: bis endsAt + 2s akzeptiert, danach abgelehnt
    now = endsAt + 2_000;
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-choice', choice: 1 })).toEqual({
      ok: true,
    });
    now = endsAt + 2_001;
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-choice', choice: 1 })).toMatchObject({
      ok: false,
    });
    expect(firstPoints).toBeGreaterThan(0);

    // Schätzfrage
    advanceUntil(session, (p) => p.type === 'quiz' && p.quizId === 'quiz-estimate');
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-estimate' })).toMatchObject({ ok: false });
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-estimate', estimate: 250 })).toMatchObject(
      { ok: false },
    );
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-estimate', estimate: 105 })).toEqual({
      ok: true,
    });
    self = session.getPlayerSelf(pid);
    expect(self?.lastQuiz).toMatchObject({ quizId: 'quiz-estimate', correct: true });
    const fullPoints = self?.lastQuiz?.points ?? 0;
    expect(fullPoints).toBeGreaterThan(500);

    // Teilweise korrekt: 125 liegt 25 daneben, Toleranz 10 → correctness 0.25
    expect(session.submitQuizAnswer(pid, { quizId: 'quiz-estimate', estimate: 125 })).toEqual({
      ok: true,
    });
    self = session.getPlayerSelf(pid);
    expect(self?.lastQuiz?.correct).toBe(false);
    const partial = self?.lastQuiz?.points ?? 0;
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(fullPoints);
  });

  it('vergibt für schnellere richtige Antworten mehr Punkte', () => {
    let now = 1_000;
    const session = makeSession({ now: () => now, options: { quiz: true, revote: false } });
    const a = session.joinPlayer('Schnell', 's1');
    const b = session.joinPlayer('Langsam', 's2');
    if (!a.ok || !b.ok) throw new Error('join fehlgeschlagen');
    advanceUntil(session, (p) => p.type === 'quiz' && p.quizId === 'quiz-choice');

    now += 1_000;
    expect(session.submitQuizAnswer(a.participantId, { quizId: 'quiz-choice', choice: 1 })).toEqual(
      {
        ok: true,
      },
    );
    now += 15_000;
    expect(session.submitQuizAnswer(b.participantId, { quizId: 'quiz-choice', choice: 1 })).toEqual(
      {
        ok: true,
      },
    );
    const fast = session.getPlayerSelf(a.participantId)?.quizPoints ?? 0;
    const slow = session.getPlayerSelf(b.participantId)?.quizPoints ?? 0;
    expect(fast).toBeGreaterThan(slow);
    expect(fast).toBeLessThanOrEqual(1000);
  });

  it('wendet Nickname-Regeln an (case-insensitive, Länge) und begrenzt auf 200', () => {
    const session = makeSession();
    expect(session.joinPlayer('a', 's0')).toMatchObject({ ok: false });
    expect(session.joinPlayer('Anna', 's1')).toMatchObject({ ok: true });
    expect(session.joinPlayer('  anna ', 's2')).toMatchObject({ ok: false });
    expect(session.joinPlayer('Bert', 's3')).toMatchObject({ ok: true });
  });
});

describe('Session – k-Anonymität, Shifts und Gruppen-Matching', () => {
  function joinN(session: Session, n: number) {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const res = session.joinPlayer(`Person${i + 1}`, `sock-${i}`);
      if (!res.ok) throw new Error(res.error);
      ids.push(res.participantId);
    }
    return ids;
  }

  it('unterdrückt Verteilungen unter k und gibt sie ab k frei', () => {
    const session = makeSession({
      options: { minGroupSize: 3, quiz: false, revote: false },
    });
    const ids = joinN(session, 3);
    advanceUntil(session, (p) => p.type === 'thesis' && p.thesisId === 'these-a');

    session.submitAnswer(ids[0]!, { thesisId: 'these-a', round: 1, value: 2 });
    session.submitAnswer(ids[1]!, { thesisId: 'these-a', round: 1, value: -2 });
    let agg = session.getHostAggregate();
    expect(agg.distributions['these-a:1']).toEqual({ suppressed: true, n: 2 });

    session.submitAnswer(ids[2]!, { thesisId: 'these-a', round: 1, value: 0 });
    agg = session.getHostAggregate();
    const dist = agg.distributions['these-a:1'];
    expect(dist?.suppressed).toBe(false);
    if (!dist || dist.suppressed) throw new Error('nicht freigegeben');
    expect(dist.data.counts).toEqual({ '2': 1, '1': 0, '0': 1, '-1': 0, '-2': 1 });
    expect(dist.data.total).toBe(3);
    expect(dist.data.mean).toBe(0);
    expect(dist.data.skipped).toBe(0);

    // Nicknames tauchen niemals in Aggregaten auf
    const json = JSON.stringify(agg);
    expect(json).not.toContain('Person1');
    expect(json).not.toContain('Person2');
  });

  it('berechnet Shifts nur über Teilnehmende mit Antwort in beiden Runden', () => {
    const session = makeSession({
      options: { minGroupSize: 3, quiz: false, revote: true },
    });
    const ids = joinN(session, 5);

    advanceUntil(session, (p) => p.type === 'thesis' && p.thesisId === 'these-a' && p.round === 1);
    session.submitAnswer(ids[0]!, { thesisId: 'these-a', round: 1, value: 2 });
    session.submitAnswer(ids[1]!, { thesisId: 'these-a', round: 1, value: 2 });
    session.submitAnswer(ids[2]!, { thesisId: 'these-a', round: 1, value: 0 });
    session.submitAnswer(ids[3]!, { thesisId: 'these-a', round: 1, value: -1 });
    session.submitAnswer(ids[4]!, { thesisId: 'these-a', round: 1, value: null });

    advanceUntil(session, (p) => p.type === 'thesis' && p.thesisId === 'these-a' && p.round === 2);
    session.submitAnswer(ids[0]!, { thesisId: 'these-a', round: 2, value: -2 });
    session.submitAnswer(ids[1]!, { thesisId: 'these-a', round: 2, value: 2 });
    session.submitAnswer(ids[2]!, { thesisId: 'these-a', round: 2, value: 0 });
    session.submitAnswer(ids[3]!, { thesisId: 'these-a', round: 2, value: -1 });
    session.submitAnswer(ids[4]!, { thesisId: 'these-a', round: 2, value: 1 });

    const shift = session.getHostAggregate().shifts['these-a'];
    expect(shift?.suppressed).toBe(false);
    if (!shift || shift.suppressed) throw new Error('Shift nicht freigegeben');
    expect(shift.data).toEqual({
      thesisId: 'these-a',
      changedShare: 0.25,
      meanBefore: Math.round(((2 + 2 + 0 - 1) / 4) * 100) / 100,
      meanAfter: Math.round(((-2 + 2 + 0 - 1) / 4) * 100) / 100,
    });

    // Unter k unterdrückt
    const small = makeSession({ options: { minGroupSize: 3, quiz: false, revote: true } });
    const two = joinN(small, 2);
    advanceUntil(small, (p) => p.type === 'thesis' && p.round === 1);
    small.submitAnswer(two[0]!, { thesisId: 'these-a', round: 1, value: 2 });
    small.submitAnswer(two[1]!, { thesisId: 'these-a', round: 1, value: 2 });
    advanceUntil(small, (p) => p.type === 'thesis' && p.round === 2);
    small.submitAnswer(two[0]!, { thesisId: 'these-a', round: 2, value: -2 });
    small.submitAnswer(two[1]!, { thesisId: 'these-a', round: 2, value: 2 });
    expect(small.getHostAggregate().shifts['these-a']).toEqual({ suppressed: true, n: 2 });
  });

  it('berechnet Quiz-Aggregate mit k-Schutz', () => {
    let now = 10_000;
    const session = makeSession({
      now: () => now,
      options: { minGroupSize: 3, quiz: true, revote: false },
    });
    const ids = joinN(session, 3);
    advanceUntil(session, (p) => p.type === 'quiz' && p.quizId === 'quiz-choice');
    session.submitQuizAnswer(ids[0]!, { quizId: 'quiz-choice', choice: 1 });
    session.submitQuizAnswer(ids[1]!, { quizId: 'quiz-choice', choice: 0 });
    expect(session.getHostAggregate().quiz['quiz-choice']).toEqual({
      suppressed: true,
      n: 2,
    });
    session.submitQuizAnswer(ids[2]!, { quizId: 'quiz-choice', choice: 1 });
    const agg = session.getHostAggregate().quiz['quiz-choice'];
    expect(agg?.suppressed).toBe(false);
    if (!agg || agg.suppressed) throw new Error('Quiz nicht freigegeben');
    expect(agg.data).toMatchObject({
      quizId: 'quiz-choice',
      n: 3,
      optionCounts: [1, 2, 0],
    });
    expect(agg.data.correctShare).toBeCloseTo(2 / 3, 3);
  });

  it('liefert groupMatches erst ab summary und bevorzugt Runde-2-Antworten', () => {
    const session = makeSession({
      options: { minGroupSize: 3, quiz: false, revote: true },
    });
    const ids = joinN(session, 3);

    advanceUntil(session, (p) => p.type === 'thesis' && p.thesisId === 'these-a' && p.round === 1);
    for (const id of ids) {
      session.submitAnswer(id, { thesisId: 'these-a', round: 1, value: 2 });
    }
    expect(session.getHostAggregate().groupMatches).toBeNull();

    advanceUntil(session, (p) => p.type === 'thesis' && p.thesisId === 'these-a' && p.round === 2);
    // Nur Person 1 ändert in Runde 2 ihre Meinung
    session.submitAnswer(ids[0]!, { thesisId: 'these-a', round: 2, value: -2 });

    advanceUntil(session, (p) => p.type === 'showdown');
    const gmAtShowdown = session.getHostAggregate().groupMatches;
    expect(gmAtShowdown?.suppressed).toBe(false);
    if (!gmAtShowdown || gmAtShowdown.suppressed) throw new Error('groupMatches nicht freigegeben');
    expect(gmAtShowdown.data.program.find((p) => p.partyId === 'alpha')?.percent).toBe(66.7);

    advanceUntil(session, (p) => p.type === 'summary');
    const gm = session.getHostAggregate().groupMatches;
    expect(gm?.suppressed).toBe(false);
    if (!gm || gm.suppressed) throw new Error('groupMatches nicht freigegeben');
    const alpha = gm.data.program.find((p) => p.partyId === 'alpha');
    const beta = gm.data.program.find((p) => p.partyId === 'beta');
    // Alpha: agree; Person1 (-2) → 0%, Person2/3 (2) → 100% ⇒ 66.7%
    expect(alpha?.percent).toBe(66.7);
    expect(beta?.percent).toBe(33.3);
    expect(alpha?.n).toBe(3);
    expect(gm.data.votes.length).toBeGreaterThan(0);
  });

  it('unterdrückt groupMatches unter k', () => {
    const session = makeSession({
      options: { minGroupSize: 3, quiz: false, revote: false },
    });
    const ids = joinN(session, 2);
    advanceUntil(session, (p) => p.type === 'thesis');
    session.submitAnswer(ids[0]!, { thesisId: 'these-a', round: 1, value: 1 });
    session.submitAnswer(ids[1]!, { thesisId: 'these-a', round: 1, value: 1 });
    advanceUntil(session, (p) => p.type === 'summary');
    expect(session.getHostAggregate().groupMatches).toEqual({ suppressed: true, n: 2 });
  });

  it('erstellt eine Top-10-Rangliste ohne Antwortdaten', () => {
    let now = 50_000;
    const session = makeSession({
      now: () => now,
      options: { minGroupSize: 3, quiz: true, revote: false },
    });
    const ids = joinN(session, 12);
    advanceUntil(session, (p) => p.type === 'quiz' && p.quizId === 'quiz-choice');
    for (let i = 0; i < ids.length; i++) {
      now += 500;
      const choice = i % 3 === 0 ? 0 : 1; // jede dritte Antwort falsch
      session.submitQuizAnswer(ids[i]!, { quizId: 'quiz-choice', choice });
    }
    const board = session.getLeaderboard();
    expect(board.length).toBe(10);
    expect(Object.keys(board[0]!)).toEqual(['nickname', 'points']);
    for (let i = 1; i < board.length; i++) {
      expect(board[i - 1]!.points).toBeGreaterThanOrEqual(board[i]!.points);
    }
    expect(board[0]!.points).toBeGreaterThan(500);
    const publicState = session.getPublicState();
    expect(publicState.leaderboard).toEqual(board);
    expect(publicState.answeredCount).toBe(12);
  });
});

describe('Session – thesisSet und Reihenfolge', () => {
  it('nutzt Standardoptionen: Kernthesen, kein Revote, 60 s Diskussion', () => {
    const session = makeSession();
    expect(session.options).toMatchObject({
      thesisSet: 'core',
      revote: false,
      quiz: true,
      discussionSeconds: 60,
      minGroupSize: 5,
    });
    const thesisPhases = session.phases.filter((p) => p.type === 'thesis');
    expect(thesisPhases.map((p) => (p.type === 'thesis' ? p.thesisId : ''))).toEqual(['these-a']);
    expect(session.phases.slice(-3).map((p) => p.type)).toEqual(['showdown', 'summary', 'ended']);
  });

  it('wechselt thesisSet in der Lobby zwischen Kernthesen und allen Thesen', () => {
    const session = makeSession({ options: { quiz: false, revote: false } });
    const stepsCore = session.getPublicState().totalSteps;
    const coreIds = session.phases
      .filter((p) => p.type === 'thesis')
      .map((p) => (p.type === 'thesis' ? p.thesisId : ''));
    expect(coreIds).toEqual(['these-a']);

    expect(session.setOptions({ thesisSet: 'all' })).toEqual({ ok: true });
    expect(session.getPublicState().totalSteps).toBeGreaterThan(stepsCore);
    const allIds = session.phases
      .filter((p) => p.type === 'thesis')
      .map((p) => (p.type === 'thesis' ? p.thesisId : ''));
    expect(allIds).toEqual(['these-a', 'these-b']);

    session.advance(); // intro
    expect(session.setOptions({ thesisSet: 'core' })).toMatchObject({ ok: false });
  });

  it('stellt groupMatches bereits in der Showdown-Phase bereit', () => {
    const session = makeSession({
      options: { minGroupSize: 3, quiz: false, revote: false },
    });
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const res = session.joinPlayer(`Person${i + 1}`, `sock-${i}`);
      if (!res.ok) throw new Error(res.error);
      ids.push(res.participantId);
    }
    advanceUntil(session, (p) => p.type === 'thesis');
    for (const id of ids) {
      expect(session.submitAnswer(id, { thesisId: 'these-a', round: 1, value: 2 })).toEqual({ ok: true });
    }
    advanceUntil(session, (p) => p.type === 'showdown');
    const gm = session.getHostAggregate().groupMatches;
    expect(gm?.suppressed).toBe(false);
    if (!gm || gm.suppressed) throw new Error('groupMatches nicht freigegeben');
    expect(gm.data.program.find((m) => m.partyId === 'alpha')?.percent).toBe(100);
    session.advance();
    expect(session.phase).toEqual({ type: 'summary' });
  });
});
