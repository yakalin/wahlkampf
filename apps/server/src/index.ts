/**
 * Fastify-HTTP-Server + Socket.IO für den Gruppenmodus.
 *
 * Liefert im Produktionsmodus die gebaute SPA (inkl. SPA-Fallback) und Content-Bundles
 * statisch aus; alle Echtzeit-Kommunikation ist über @wk/protocol typisiert und
 * Zod-validiert.
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { Server as SocketServer, type Socket } from 'socket.io';
import { z } from 'zod';
import {
  HostCreatePayload,
  HostKickPayload,
  HostOptionsPayload,
  HostResumePayload,
  PlayerAnswerPayload,
  PlayerJoinPayload,
  PlayerQuizPayload,
  PlayerResumePayload,
  SessionOptionsSchema,
  type Ack,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SessionOptions,
} from '@wk/protocol';
import { ContentStore } from './content.ts';
import { Session, type SessionHooks } from './sessions/Session.ts';
import { SessionManager } from './sessions/SessionManager.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../../..');
const DEFAULT_WEB_DIST = resolve(REPO_ROOT, 'apps/web/dist');
const DEV_CONTENT_DIR = resolve(REPO_ROOT, 'apps/web/public/content');

export interface SocketData {
  role?: 'host' | 'player';
  code?: string;
  participantId?: string;
}

type InterServerEvents = Record<string, never>;
type WkServer = SocketServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;
type WkSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

export interface CreateServerOptions {
  contentDir?: string;
  port?: number;
  host?: string;
  /** Überschreibt den Pfad zu `apps/web/dist`; `null` deaktiviert statische Auslieferung. */
  webDistDir?: string | null;
  now?: () => number;
}

export interface ServerHandle {
  app: FastifyInstance;
  io: WkServer;
  manager: SessionManager;
  port: number;
  url: string;
  close: () => Promise<void>;
}

const sessionRoom = (code: string) => `session:${code}`;
const playerRoom = (code: string, participantId: string) =>
  `session:${code}:player:${participantId}`;

function resolveContentDir(explicit?: string): string {
  if (explicit) return resolve(explicit);
  if (process.env.CONTENT_DIR) return resolve(process.env.CONTENT_DIR);
  const distContent = resolve(DEFAULT_WEB_DIST, 'content');
  if (existsSync(distContent)) return distContent;
  return DEV_CONTENT_DIR;
}

function zodMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'Ungültige Eingabe.';
  const path = issue.path.join('.');
  if (path === 'code') return 'Ungültiger Session-Code.';
  const label = path ? `Feld "${path}"` : 'Eingabe';
  if (issue.message && /[äöüÄÖÜß]/.test(issue.message)) {
    return `${label}: ${issue.message}`;
  }
  switch (issue.code) {
    case 'invalid_type':
      return `${label}: Wert fehlt oder hat einen ungültigen Typ.`;
    case 'too_small':
      return `${label}: Wert ist zu klein.`;
    case 'too_big':
      return `${label}: Wert ist zu groß.`;
    case 'invalid_format':
      return `${label}: ungültiges Format.`;
    case 'invalid_value':
      return `${label}: ungültiger Wert.`;
    default:
      return `${label}: ungültige Eingabe.`;
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export async function createServer(options: CreateServerOptions = {}): Promise<ServerHandle> {
  const contentDir = resolveContentDir(options.contentDir);
  const port = options.port ?? (Number.parseInt(process.env.PORT ?? '3001', 10) || 3001);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const webDistDir = options.webDistDir === undefined ? DEFAULT_WEB_DIST : options.webDistDir;

  const app = Fastify({ logger: false });
  app.get('/api/health', async () => ({ ok: true }));

  const webDistExists = webDistDir !== null && existsSync(webDistDir);
  if (webDistExists && webDistDir) {
    await app.register(fastifyStatic, { root: webDistDir, prefix: '/' });
  }
  app.setNotFoundHandler((req, reply) => {
    const isSpaPath =
      req.method === 'GET' &&
      !req.url.startsWith('/api') &&
      !req.url.startsWith('/socket.io') &&
      !req.url.startsWith('/content/');
    if (webDistExists && webDistDir && isSpaPath) {
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({ error: 'Nicht gefunden.' });
  });

  const content = new ContentStore(contentDir);
  let io!: WkServer;
  let manager!: SessionManager;

  const hooks: SessionHooks = {
    onState: (session) => {
      io.to(sessionRoom(session.code)).emit('session:state', session.getPublicState());
    },
    onAggregate: (session) => {
      if (!session.hostSocketId) return;
      io.to(session.hostSocketId).emit('host:aggregate', session.getHostAggregate());
    },
    onSelf: (session, participantId) => {
      const self = session.getPlayerSelf(participantId);
      if (!self) return;
      io.to(playerRoom(session.code, participantId)).emit('player:self', self);
    },
    onKicked: (session, participantId, socketId) => {
      if (!socketId) return;
      io.to(playerRoom(session.code, participantId)).emit('player:kicked');
      const sock = io.sockets.sockets.get(socketId);
      if (sock) {
        sock.leave(sessionRoom(session.code));
        sock.leave(playerRoom(session.code, participantId));
        sock.data = {};
      }
    },
    onEnded: (session, reason) => {
      io.to(sessionRoom(session.code)).emit('session:ended', reason);
    },
  };

  manager = new SessionManager({
    content,
    hooks,
    now: options.now,
    onExpire: (session, reason) => {
      if (reason === 'inactivity') {
        io.to(sessionRoom(session.code)).emit('session:ended', 'expired');
      }
      io.in(sessionRoom(session.code)).socketsLeave(sessionRoom(session.code));
    },
  });

  io = new SocketServer<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    app.server,
  );

  /* ------------------------------------------------------------------ */
  /* Rate-Limit: max. 20 Events pro Socket und Sekunde                   */
  /* ------------------------------------------------------------------ */
  io.use((socket, next) => {
    const stamps: number[] = [];
    socket.use((packet, nextMw) => {
      const now = Date.now();
      while (stamps.length > 0 && now - (stamps[0] ?? 0) >= 1000) stamps.shift();
      if (stamps.length >= 20) {
        const maybeAck = packet[packet.length - 1];
        if (typeof maybeAck === 'function') {
          (maybeAck as (res: unknown) => void)({
            ok: false,
            error: 'Zu viele Anfragen. Bitte kurz warten.',
          });
        }
        return;
      }
      stamps.push(now);
      nextMw();
    });
    next();
  });

  const hostSession = (socket: WkSocket): Session | null => {
    const { role, code } = socket.data;
    if (role !== 'host' || !code) return null;
    const session = manager.get(code);
    if (!session || session.hostSocketId !== socket.id) return null;
    return session;
  };

  const playerContext = (socket: WkSocket): { session: Session; participantId: string } | null => {
    const { role, code, participantId } = socket.data;
    if (role !== 'player' || !code || !participantId) return null;
    const session = manager.get(code);
    if (!session || !session.participants.has(participantId)) return null;
    return { session, participantId };
  };

  const replyAck = (ack: unknown, res: unknown) => {
    if (typeof ack === 'function') (ack as (r: unknown) => void)(res);
  };

  io.on('connection', (socket) => {
    /* ----------------------------- Host ----------------------------- */
    socket.on('host:create', (raw, ack) => {
      const parsed = HostCreatePayload.safeParse(raw);
      if (!parsed.success) {
        return replyAck(ack, { ok: false, error: zodMessage(parsed.error) });
      }
      const rawOptions =
        isRecord(raw) && Object.prototype.hasOwnProperty.call(raw, 'options')
          ? (raw as { options?: unknown }).options
          : undefined;
      const optionsRes = SessionOptionsSchema.safeParse(rawOptions === undefined ? {} : rawOptions);
      if (!optionsRes.success) {
        return replyAck(ack, { ok: false, error: zodMessage(optionsRes.error) });
      }
      let session: Session;
      try {
        session = manager.create(parsed.data.packId, optionsRes.data);
      } catch (e) {
        return replyAck(ack, { ok: false, error: (e as Error).message });
      }
      replyAck(ack, { ok: true, code: session.code, hostToken: session.hostToken });
      void socket.join(sessionRoom(session.code));
      socket.data = { role: 'host', code: session.code };
      session.attachHost(socket.id);
    });

    socket.on('host:resume', (raw, ack) => {
      const parsed = HostResumePayload.safeParse(raw);
      if (!parsed.success) {
        return replyAck(ack, { ok: false, error: zodMessage(parsed.error) });
      }
      const session = manager.get(parsed.data.code);
      if (!session) {
        return replyAck(ack, { ok: false, error: 'Session nicht gefunden.' });
      }
      if (!session.verifyHostToken(parsed.data.hostToken)) {
        return replyAck(ack, { ok: false, error: 'Ungültiges Host-Token.' });
      }
      replyAck(ack, { ok: true });
      void socket.join(sessionRoom(session.code));
      socket.data = { role: 'host', code: session.code };
      session.attachHost(socket.id);
    });

    socket.on('host:advance', (ack?: Ack) => {
      const session = hostSession(socket);
      if (!session) {
        return replyAck(ack, { ok: false, error: 'Nicht als Host angemeldet.' });
      }
      replyAck(ack, session.advance());
    });

    socket.on('host:end', (ack?: Ack) => {
      const session = hostSession(socket);
      if (!session) {
        return replyAck(ack, { ok: false, error: 'Nicht als Host angemeldet.' });
      }
      replyAck(ack, session.end());
    });

    socket.on('host:kick', (raw, ack?: Ack) => {
      const session = hostSession(socket);
      if (!session) {
        return replyAck(ack, { ok: false, error: 'Nicht als Host angemeldet.' });
      }
      const parsed = HostKickPayload.safeParse(raw);
      if (!parsed.success) {
        return replyAck(ack, { ok: false, error: zodMessage(parsed.error) });
      }
      replyAck(ack, session.kick(parsed.data.participantId));
    });

    socket.on('host:setOptions', (raw, ack?: Ack) => {
      const session = hostSession(socket);
      if (!session) {
        return replyAck(ack, { ok: false, error: 'Nicht als Host angemeldet.' });
      }
      const parsed = HostOptionsPayload.safeParse(raw);
      if (!parsed.success) {
        return replyAck(ack, { ok: false, error: zodMessage(parsed.error) });
      }
      const patch: Partial<SessionOptions> = {};
      if (isRecord(raw)) {
        const keys = [
          'minGroupSize',
          'revote',
          'thesisSet',
          'quiz',
          'fighterMode',
          'discussion',
          'discussionSeconds',
          'discussionMethod',
          'plainLanguage',
          'topics',
        ] as const;
        for (const key of keys) {
          if (Object.prototype.hasOwnProperty.call(raw, key) && raw[key] !== undefined) {
            (patch as Record<string, unknown>)[key] = (parsed.data as Record<string, unknown>)[key];
          }
        }
      }
      replyAck(ack, session.setOptions(patch));
    });

    /* ------------------------- Teilnehmende ------------------------- */
    socket.on('player:join', (raw, ack) => {
      const parsed = PlayerJoinPayload.safeParse(raw);
      if (!parsed.success) {
        return replyAck(ack, { ok: false, error: zodMessage(parsed.error) });
      }
      const session = manager.get(parsed.data.code);
      if (!session) {
        return replyAck(ack, {
          ok: false,
          error: 'Session nicht gefunden. Bitte den Code prüfen.',
        });
      }
      const res = session.joinPlayer(parsed.data.nickname, socket.id);
      if (!res.ok) return replyAck(ack, res);
      replyAck(ack, {
        ok: true,
        participantId: res.participantId,
        resumeToken: res.resumeToken,
      });
      void socket.join(sessionRoom(session.code));
      void socket.join(playerRoom(session.code, res.participantId));
      socket.data = {
        role: 'player',
        code: session.code,
        participantId: res.participantId,
      };
      socket.emit('session:state', session.getPublicState());
      const self = session.getPlayerSelf(res.participantId);
      if (self) socket.emit('player:self', self);
    });

    socket.on('player:resume', (raw, ack) => {
      const parsed = PlayerResumePayload.safeParse(raw);
      if (!parsed.success) {
        return replyAck(ack, { ok: false, error: zodMessage(parsed.error) });
      }
      const session = manager.get(parsed.data.code);
      if (!session) {
        return replyAck(ack, { ok: false, error: 'Session nicht gefunden.' });
      }
      const res = session.resumePlayer(parsed.data.resumeToken, socket.id);
      if (!res.ok) return replyAck(ack, res);
      replyAck(ack, { ok: true, participantId: res.participantId });
      void socket.join(sessionRoom(session.code));
      void socket.join(playerRoom(session.code, res.participantId));
      socket.data = {
        role: 'player',
        code: session.code,
        participantId: res.participantId,
      };
      socket.emit('session:state', session.getPublicState());
      const self = session.getPlayerSelf(res.participantId);
      if (self) socket.emit('player:self', self);
    });

    socket.on('player:answer', (raw, ack?: Ack) => {
      const parsed = PlayerAnswerPayload.safeParse(raw);
      if (!parsed.success) {
        return replyAck(ack, { ok: false, error: zodMessage(parsed.error) });
      }
      const ctx = playerContext(socket);
      if (!ctx) {
        return replyAck(ack, {
          ok: false,
          error: 'Nicht als Teilnehmende Person angemeldet.',
        });
      }
      replyAck(ack, ctx.session.submitAnswer(ctx.participantId, parsed.data));
    });

    socket.on('player:quizAnswer', (raw, ack?: Ack) => {
      const parsed = PlayerQuizPayload.safeParse(raw);
      if (!parsed.success) {
        return replyAck(ack, { ok: false, error: zodMessage(parsed.error) });
      }
      const ctx = playerContext(socket);
      if (!ctx) {
        return replyAck(ack, {
          ok: false,
          error: 'Nicht als Teilnehmende Person angemeldet.',
        });
      }
      replyAck(ack, ctx.session.submitQuizAnswer(ctx.participantId, parsed.data));
    });

    socket.on('player:leave', () => {
      const ctx = playerContext(socket);
      if (!ctx) return;
      void socket.leave(sessionRoom(ctx.session.code));
      void socket.leave(playerRoom(ctx.session.code, ctx.participantId));
      socket.data = {};
      ctx.session.leavePlayer(ctx.participantId);
    });

    socket.on('disconnect', () => {
      const { role, code, participantId } = socket.data;
      if (!code) return;
      const session = manager.get(code);
      if (!session) return;
      if (role === 'host') session.detachHost(socket.id);
      else if (role === 'player' && participantId) {
        session.disconnectParticipant(participantId, socket.id);
      }
    });
  });

  await app.listen({ port, host });
  const address = app.server.address();
  const actualPort = typeof address === 'object' && address !== null ? address.port : port;
  const url = `http://127.0.0.1:${actualPort}`;

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    manager.dispose();
    await new Promise<void>((resolveClose) => {
      io.close(() => resolveClose());
    });
    try {
      await app.close();
    } catch {
      /* HTTP-Server wurde ggf. bereits von Socket.IO geschlossen. */
    }
  };

  return { app, io, manager, port: actualPort, url, close };
}

/* Direktstart (`node dist/index.js` oder `tsx src/index.ts`) */
const isMain = (() => {
  try {
    const argv1 = process.argv[1];
    return !!argv1 && resolve(argv1) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isMain) {
  createServer()
    .then((server) => {
      console.log(`Wahlkampf-Server läuft auf ${server.url}`);
    })
    .catch((e) => {
      console.error('Server konnte nicht gestartet werden:', e);
      process.exit(1);
    });
}
