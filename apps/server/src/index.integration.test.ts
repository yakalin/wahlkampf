import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as ioClient, type Socket } from 'socket.io-client';
import { describe, expect, it } from 'vitest';
import type {
  ClientToServerEvents,
  HostAggregate,
  PlayerSelf,
  PublicSessionState,
  ServerToClientEvents,
} from '@wk/protocol';
import { createServer } from './index.ts';
import { createTempContent, TEST_PACK_ID } from './testing/fixture.ts';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type AckResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

function connect(url: string): Promise<ClientSocket> {
  const raw = ioClient(url, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      raw.close();
      reject(new Error('Verbindungs-Timeout'));
    }, 4000);
    raw.on('connect', () => {
      clearTimeout(timer);
      resolve(raw as unknown as ClientSocket);
    });
    raw.on('connect_error', (err) => {
      clearTimeout(timer);
      raw.close();
      reject(err);
    });
  });
}

async function waitUntil(predicate: () => boolean, label: string, timeoutMs = 4000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error(`Timeout: ${label}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe('Server-Integration (socket.io-client: Host + 5 Teilnehmende)', () => {
  it('spielt einen vollständigen Gruppenablauf inkl. Reconnect und k-Anonymität', async () => {
    const temp = createTempContent();
    const server = await createServer({
      contentDir: temp.dir,
      port: 0,
      webDistDir: null,
    });
    const sockets: ClientSocket[] = [];

    try {
      // Health-Endpunkt
      const health = await fetch(`${server.url}/api/health`);
      expect(health.status).toBe(200);
      expect(await health.json()).toEqual({ ok: true });

      /* -------------------------- Host erstellt Session ------------------------ */
      const host = await connect(server.url);
      sockets.push(host);
      const hostStates: PublicSessionState[] = [];
      const hostAggs: HostAggregate[] = [];
      host.on('session:state', (s) => hostStates.push(s));
      host.on('host:aggregate', (a) => hostAggs.push(a));

      const created = await new Promise<AckResult<{ code: string; hostToken: string }>>((resolve) =>
        host.emit(
          'host:create',
          {
            packId: TEST_PACK_ID,
            options: {
              minGroupSize: 3,
              revote: true,
              quiz: true,
              discussionSeconds: 0,
            },
          },
          resolve,
        ),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) throw new Error(created.error);
      const { code, hostToken } = created;
      expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
      await waitUntil(
        () =>
          hostStates.at(-1)?.phase.type === 'lobby' && hostStates.at(-1)?.hostConnected === true,
        'Lobby-State für Host',
      );

      /* --------------------------- 5 Spieler treten bei ------------------------ */
      const names = ['Anna', 'Bert', 'Cem', 'Dora', 'Emil'];
      const players: Array<{
        socket: ClientSocket;
        id: string;
        token: string;
        nickname: string;
        selfs: PlayerSelf[];
        states: PublicSessionState[];
        ended: string[];
      }> = [];

      for (const nickname of names) {
        const socket = await connect(server.url);
        sockets.push(socket);
        const selfs: PlayerSelf[] = [];
        const states: PublicSessionState[] = [];
        const ended: string[] = [];
        socket.on('player:self', (s) => selfs.push(s));
        socket.on('session:state', (s) => states.push(s));
        socket.on('session:ended', (r) => ended.push(r));
        const res = await new Promise<AckResult<{ participantId: string; resumeToken: string }>>(
          (resolve) => socket.emit('player:join', { code, nickname }, resolve),
        );
        expect(res.ok).toBe(true);
        if (!res.ok) throw new Error(res.error);
        players.push({
          socket,
          id: res.participantId,
          token: res.resumeToken,
          nickname,
          selfs,
          states,
          ended,
        });
      }
      expect(new Set(players.map((p) => p.id)).size).toBe(5);

      // Doppelter Nickname (case-insensitive) wird abgelehnt
      const dup = await connect(server.url);
      sockets.push(dup);
      const dupRes = await new Promise<AckResult>((resolve) =>
        dup.emit('player:join', { code, nickname: '  anna ' }, resolve),
      );
      expect(dupRes.ok).toBe(false);
      if (!dupRes.ok) expect(dupRes.error).toMatch(/Nickname/);
      dup.disconnect();

      await waitUntil(
        () => hostStates.at(-1)?.participants.length === 5,
        'Host-State mit 5 Teilnehmenden',
      );

      /* ------------------------------ Quizphase -------------------------------- */
      for (let i = 0; i < 2; i++) {
        const res = await new Promise<AckResult>((resolve) => host.emit('host:advance', resolve));
        expect(res.ok).toBe(true);
      }
      await waitUntil(() => hostStates.at(-1)?.phase.type === 'quiz', 'Quizphase');
      expect(hostStates.at(-1)?.phase).toMatchObject({
        type: 'quiz',
        quizId: 'quiz-choice',
      });

      const quizAnswer = (
        player: (typeof players)[number],
        body: { quizId: string; choice?: number; estimate?: number },
      ) =>
        new Promise<AckResult>((resolve) => player.socket.emit('player:quizAnswer', body, resolve));

      // k-Anonymität: 2 < 3 Antworten → suppressed
      expect((await quizAnswer(players[0]!, { quizId: 'quiz-choice', choice: 1 })).ok).toBe(true);
      expect((await quizAnswer(players[1]!, { quizId: 'quiz-choice', choice: 1 })).ok).toBe(true);
      await waitUntil(() => {
        const q = hostAggs.at(-1)?.quiz['quiz-choice'];
        return q?.suppressed === true && q.n === 2;
      }, 'Quiz-Verteilung suppressed bei n=2');

      // Ab 3 Antworten freigegeben
      const restChoices = [1, 2, 2];
      for (let i = 0; i < 3; i++) {
        const res = await quizAnswer(players[i + 2]!, {
          quizId: 'quiz-choice',
          choice: restChoices[i],
        });
        expect(res.ok).toBe(true);
      }
      await waitUntil(() => {
        const q = hostAggs.at(-1)?.quiz['quiz-choice'];
        return q?.suppressed === false && q.data.n === 5;
      }, 'Quiz-Verteilung freigegeben');
      const quizAgg = hostAggs.at(-1)!.quiz['quiz-choice'];
      if (!quizAgg || quizAgg.suppressed) throw new Error('Quiz nicht freigegeben');
      expect(quizAgg.data.optionCounts).toEqual([0, 3, 2]);
      expect(quizAgg.data.correctShare).toBeCloseTo(0.6, 4);
      expect(JSON.stringify(hostAggs.at(-1))).not.toContain('Anna');

      await waitUntil(() => {
        const board = hostStates.at(-1)?.leaderboard;
        return board?.length === 5 && board.every((e) => e.points > 0 || e.nickname != null);
      }, 'Leaderboard sichtbar');
      const board = hostStates.at(-1)!.leaderboard;
      expect(board.map((e) => e.nickname).sort()).toEqual([...names].sort());
      for (const entry of board) expect(Object.keys(entry).sort()).toEqual(['nickname', 'points']);

      await waitUntil(() => {
        const last = players[0]!.selfs.at(-1);
        return last?.lastQuiz?.quizId === 'quiz-choice';
      }, 'player:self nach Quizantwort');
      const selfAfterQuiz = players[0]!.selfs.at(-1)!;
      expect(selfAfterQuiz.lastQuiz).toMatchObject({ quizId: 'quiz-choice', correct: true });
      expect(selfAfterQuiz.quizPoints).toBeGreaterThan(500);

      /* ------------------------- Zur These these-a R1 -------------------------- */
      for (let i = 0; i < 4; i++) {
        // quiz-reveal → quiz-estimate → quiz-reveal → thesis these-a R1
        const res = await new Promise<AckResult>((resolve) => host.emit('host:advance', resolve));
        expect(res.ok).toBe(true);
      }
      await waitUntil(() => {
        const p = hostStates.at(-1)?.phase;
        return p?.type === 'thesis' && p.thesisId === 'these-a';
      }, 'These these-a Runde 1');

      // Optionen außerhalb der Lobby nur eingeschränkt änderbar
      const badOpt = await new Promise<AckResult>((resolve) =>
        host.emit('host:setOptions', { minGroupSize: 4 }, resolve),
      );
      expect(badOpt.ok).toBe(false);
      if (!badOpt.ok) expect(badOpt.error).toMatch(/Lobby/);
      const okOpt = await new Promise<AckResult>((resolve) =>
        host.emit('host:setOptions', { fighterMode: 'logo' }, resolve),
      );
      expect(okOpt.ok).toBe(true);

      const answer = (
        player: (typeof players)[number],
        value: 2 | 1 | 0 | -1 | -2 | null,
        round: 1 | 2,
      ) =>
        new Promise<AckResult>((resolve) =>
          player.socket.emit('player:answer', { thesisId: 'these-a', round, value }, resolve),
        );

      const round1Values: Array<2 | 1 | 0 | -1 | -2 | null> = [2, 2, 0, -1, null];
      for (let i = 0; i < 5; i++) {
        expect((await answer(players[i]!, round1Values[i]!, 1)).ok).toBe(true);
      }
      await waitUntil(() => hostStates.at(-1)?.answeredCount === 5, '5 Antworten Runde 1');
      await waitUntil(() => {
        const d = hostAggs.at(-1)?.distributions['these-a:1'];
        return d?.suppressed === false && d.data.total === 5;
      }, 'Verteilung these-a:1');
      const dist1 = hostAggs.at(-1)!.distributions['these-a:1'];
      if (!dist1 || dist1.suppressed) throw new Error('Verteilung nicht freigegeben');
      expect(dist1.data.counts).toEqual({ '2': 2, '1': 0, '0': 1, '-1': 1, '-2': 0 });
      expect(dist1.data.skipped).toBe(1);

      // Antwortänderung innerhalb der Phase
      expect((await answer(players[0]!, -2, 1)).ok).toBe(true);
      await waitUntil(() => {
        const d = hostAggs.at(-1)?.distributions['these-a:1'];
        return d?.suppressed === false && d.data.counts['2'] === 1 && d.data.counts['-2'] === 1;
      }, 'Geänderte Antwort in Verteilung');

      // reveal → discussion (ohne Timer)
      for (let i = 0; i < 2; i++) {
        const res = await new Promise<AckResult>((resolve) => host.emit('host:advance', resolve));
        expect(res.ok).toBe(true);
      }
      await waitUntil(() => {
        const p = hostStates.at(-1)?.phase;
        return p?.type === 'discussion' && p.endsAt === null;
      }, 'Diskussionsphase ohne Timer');

      // discussion → thesis these-a Runde 2
      const toRound2 = await new Promise<AckResult>((resolve) =>
        host.emit('host:advance', resolve),
      );
      expect(toRound2.ok).toBe(true);
      await waitUntil(() => {
        const p = hostStates.at(-1)?.phase;
        return p?.type === 'thesis' && p.round === 2;
      }, 'These these-a Runde 2');

      const round2Values: Array<2 | 1 | 0 | -1 | -2 | null> = [2, 2, 0, -1, null];
      for (let i = 0; i < 5; i++) {
        expect((await answer(players[i]!, round2Values[i]!, 2)).ok).toBe(true);
      }
      await waitUntil(() => {
        const shift = hostAggs.at(-1)?.shifts['these-a'];
        return shift?.suppressed === false && shift.data.changedShare === 0.25;
      }, 'Shift these-a');
      const shift = hostAggs.at(-1)!.shifts['these-a'];
      if (!shift || shift.suppressed) throw new Error('Shift nicht freigegeben');
      expect(shift.data).toEqual({
        thesisId: 'these-a',
        changedShare: 0.25,
        meanBefore: -0.25,
        meanAfter: 0.75,
      });

      /* ------------------------------- Reconnect ------------------------------- */
      players[2]!.socket.disconnect();
      await waitUntil(
        () =>
          hostStates.at(-1)?.participants.find((p) => p.id === players[2]!.id)?.connected === false,
        'Teilnehmer als getrennt markiert',
      );

      const reconnected = await connect(server.url);
      sockets.push(reconnected);
      const reStates: PublicSessionState[] = [];
      reconnected.on('session:state', (s) => reStates.push(s));
      const resumeRes = await new Promise<AckResult<{ participantId: string }>>((resolve) =>
        reconnected.emit('player:resume', { code, resumeToken: players[2]!.token }, resolve),
      );
      expect(resumeRes).toEqual({ ok: true, participantId: players[2]!.id });
      await waitUntil(() => reStates.length > 0, 'State nach player:resume');
      await waitUntil(
        () =>
          hostStates.at(-1)?.participants.find((p) => p.id === players[2]!.id)?.connected === true,
        'Teilnehmer wieder verbunden',
      );

      // Host trennt sich: Session bleibt bestehen, hostConnected=false
      host.disconnect();
      await waitUntil(
        () => players[0]!.states.at(-1)?.hostConnected === false,
        'Host getrennt sichtbar',
      );
      expect(server.manager.has(code)).toBe(true);

      // Falsches Host-Token wird abgelehnt
      const badHost = await connect(server.url);
      sockets.push(badHost);
      const badResume = await new Promise<AckResult>((resolve) =>
        badHost.emit('host:resume', { code, hostToken: 'falsches-token-123' }, resolve),
      );
      expect(badResume.ok).toBe(false);
      if (!badResume.ok) expect(badResume.error).toMatch(/Host-Token/);
      badHost.disconnect();

      const host2 = await connect(server.url);
      sockets.push(host2);
      const host2States: PublicSessionState[] = [];
      const host2Aggs: HostAggregate[] = [];
      host2.on('session:state', (s) => host2States.push(s));
      host2.on('host:aggregate', (a) => host2Aggs.push(a));
      const resumeHost = await new Promise<AckResult>((resolve) =>
        host2.emit('host:resume', { code, hostToken }, resolve),
      );
      expect(resumeHost).toEqual({ ok: true });
      await waitUntil(
        () => host2States.at(-1)?.hostConnected === true && host2Aggs.length > 0,
        'Host nach Resume mit State und Aggregat',
      );

      /* ---------------------------------- Kick --------------------------------- */
      let emilKicked = false;
      players[4]!.socket.on('player:kicked', () => {
        emilKicked = true;
      });
      const kickRes = await new Promise<AckResult>((resolve) =>
        host2.emit('host:kick', { participantId: players[4]!.id }, resolve),
      );
      expect(kickRes.ok).toBe(true);
      await waitUntil(() => emilKicked, 'player:kicked');
      await waitUntil(() => host2States.at(-1)?.participants.length === 4, 'State nach Kick');
      await waitUntil(() => {
        const d = host2Aggs.at(-1)?.distributions['these-a:1'];
        return d?.suppressed === false && d.data.total === 4;
      }, 'Aggregat nach Kick');

      /* ---------------------------------- Ende --------------------------------- */
      const endRes = await new Promise<AckResult>((resolve) => host2.emit('host:end', resolve));
      expect(endRes).toEqual({ ok: true });
      await waitUntil(() => players[0]!.ended.includes('host-ended'), 'session:ended broadcast');
      await waitUntil(() => host2States.at(-1)?.phase.type === 'ended', 'State ended');
      expect(server.manager.has(code)).toBe(true);

      // Nach Ende abgelehnt
      const lateAnswer = await new Promise<AckResult>((resolve) =>
        players[0]!.socket.emit(
          'player:answer',
          { thesisId: 'these-a', round: 2, value: 2 },
          resolve,
        ),
      );
      expect(lateAnswer.ok).toBe(false);

      // Validierungsfehler liefern deutsche Meldungen per ack
      const invalid = await new Promise<AckResult>((resolve) =>
        players[0]!.socket.emit('player:join', { code: 'xx', nickname: 'A' }, resolve),
      );
      expect(invalid.ok).toBe(false);
    } finally {
      for (const s of sockets) {
        try {
          s.disconnect();
        } catch {
          /* egal */
        }
      }
      await server.close();
      temp.cleanup();
    }
  });

  it('host:create ohne Optionen nutzt die Standardwerte und thesisSet core/all', async () => {
    const temp = createTempContent();
    const server = await createServer({ contentDir: temp.dir, port: 0, webDistDir: null });
    const sockets: ClientSocket[] = [];
    try {
      const host = await connect(server.url);
      sockets.push(host);
      const states: PublicSessionState[] = [];
      host.on('session:state', (s) => states.push(s));

      const created = await new Promise<AckResult<{ code: string; hostToken: string }>>((resolve) =>
        host.emit('host:create', { packId: TEST_PACK_ID }, resolve),
      );
      expect(created.ok).toBe(true);
      await waitUntil(() => states.at(-1)?.phase.type === 'lobby', 'Lobby-State Standard');
      const state = states.at(-1)!;
      expect(state.options).toMatchObject({
        minGroupSize: 5,
        revote: false,
        thesisSet: 'core',
        quiz: true,
        fighterMode: 'person',
        discussionSeconds: 60,
      });
      expect(state.options.topics).toBeUndefined();
      const coreSteps = state.totalSteps;

      // In der Lobby lässt sich thesisSet umstellen → mehr Phasen (alle Thesen)
      const opt = await new Promise<AckResult>((resolve) =>
        host.emit('host:setOptions', { thesisSet: 'all' }, resolve),
      );
      expect(opt).toEqual({ ok: true });
      await waitUntil(
        () => states.at(-1)?.options.thesisSet === 'all' && states.at(-1)!.totalSteps > coreSteps,
        'State mit allen Thesen',
      );
      const allSteps = states.at(-1)!.totalSteps;

      // Zweite Session explizit mit allen Thesen: gleiche Phasenzahl wie umgestellte Session
      const host2 = await connect(server.url);
      sockets.push(host2);
      const states2: PublicSessionState[] = [];
      host2.on('session:state', (s) => states2.push(s));
      const created2 = await new Promise<AckResult<{ code: string; hostToken: string }>>((resolve) =>
        host2.emit('host:create', { packId: TEST_PACK_ID, options: { thesisSet: 'all' } }, resolve),
      );
      expect(created2.ok).toBe(true);
      await waitUntil(() => states2.at(-1)?.phase.type === 'lobby', 'Lobby-State all');
      expect(states2.at(-1)!.options.thesisSet).toBe('all');
      expect(states2.at(-1)!.totalSteps).toBe(allSteps);

      // Nach Lobby-Ende ist thesisSet nicht mehr änderbar
      await new Promise<AckResult>((resolve) => host.emit('host:advance', resolve));
      await waitUntil(() => states.at(-1)?.phase.type === 'intro', 'Intro-Phase');
      const late = await new Promise<AckResult>((resolve) =>
        host.emit('host:setOptions', { thesisSet: 'core' }, resolve),
      );
      expect(late.ok).toBe(false);
    } finally {
      for (const s of sockets) {
        try {
          s.disconnect();
        } catch {
          /* egal */
        }
      }
      await server.close();
      temp.cleanup();
    }
  });

  it('liefert die SPA inkl. Fallback aus und keine SPA für API-Pfade', async () => {
    const temp = createTempContent();
    const dist = mkdtempSync(join(tmpdir(), 'wk-web-dist-'));
    writeFileSync(join(dist, 'index.html'), '<!doctype html><div id="root">SPA</div>');

    const server = await createServer({
      contentDir: temp.dir,
      port: 0,
      webDistDir: dist,
    });
    try {
      const root = await fetch(`${server.url}/`);
      expect(root.status).toBe(200);
      expect(await root.text()).toContain('SPA');

      const fallback = await fetch(`${server.url}/join/ABC234`);
      expect(fallback.status).toBe(200);
      expect(await fallback.text()).toContain('SPA');

      const api = await fetch(`${server.url}/api/health`);
      expect(api.status).toBe(200);
      expect(await api.json()).toEqual({ ok: true });

      const api404 = await fetch(`${server.url}/api/unbekannt`);
      expect(api404.status).toBe(404);
      expect(await api404.json()).toEqual({ error: 'Nicht gefunden.' });
    } finally {
      await server.close();
      temp.cleanup();
      rmSync(dist, { recursive: true, force: true });
    }
  });
});
