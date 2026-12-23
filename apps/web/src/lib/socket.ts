/**
 * Typisierter Socket.IO-Client für den Gruppenmodus (Host + Teilnehmende).
 *
 * Es gibt pro Browser-Tab genau eine Socket-Verbindung. Verbindungsaufbau erfolgt
 * explizit (`connectSocket()` bzw. automatisch in `emitAck`), Reconnect übernimmt
 * socket.io-client. Die Feature-Stores setzen nach jedem (Re-)Connect das Resume-Token
 * ein, damit die Session nach Reload oder Verbindungsabbruch weiterläuft.
 */
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@wk/protocol';
import { create } from 'zustand';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Antwort auf ein Event mit Acknowledgement */
export type AckResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

/* ------------------------------------------------------------------ */
/* Verbindungsstatus                                                   */
/* ------------------------------------------------------------------ */

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

interface ConnectionState {
  status: ConnectionStatus;
  setStatus: (status: ConnectionStatus) => void;
}

export const useConnection = create<ConnectionState>()((set) => ({
  status: 'disconnected',
  setStatus: (status) => set({ status }),
}));

/* ------------------------------------------------------------------ */
/* Socket-Singleton                                                    */
/* ------------------------------------------------------------------ */

let socket: AppSocket | null = null;

export function getSocket(): AppSocket {
  if (socket) return socket;
  const s: AppSocket = io(window.location.origin, {
    autoConnect: false,
    path: '/socket.io',
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
    timeout: 10_000,
  });
  const setStatus = useConnection.getState().setStatus;
  s.on('connect', () => setStatus('connected'));
  s.on('disconnect', (reason) => {
    setStatus(reason === 'io client disconnect' ? 'disconnected' : 'reconnecting');
  });
  s.on('connect_error', () => {
    // socket.active = true bedeutet, der Manager versucht weiter zu verbinden.
    setStatus(s.active ? 'reconnecting' : 'disconnected');
  });
  s.io.on('reconnect_attempt', () => setStatus('reconnecting'));
  s.io.on('reconnect_error', () => setStatus('reconnecting'));
  socket = s;
  return s;
}

/** Verbindung herstellen (idempotent). */
export function connectSocket(): AppSocket {
  const s = getSocket();
  if (!s.connected && !s.active) {
    useConnection.getState().setStatus('connecting');
    s.connect();
  }
  return s;
}

/** Wartet, bis die Socket-Verbindung steht (oder wirft nach Timeout). */
export function ensureConnected(timeoutMs = 10_000): Promise<AppSocket> {
  const s = getSocket();
  if (s.connected) return Promise.resolve(s);
  return new Promise<AppSocket>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      s.off('connect', onConnect);
    };
    const onConnect = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(s);
    };
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung.'));
    }, timeoutMs);
    s.once('connect', onConnect);
    connectSocket();
  });
}

/* ------------------------------------------------------------------ */
/* emitAck: Event senden und Antwort als Promise erhalten              */
/* ------------------------------------------------------------------ */

type HostCreateInput = Parameters<ClientToServerEvents['host:create']>[0];
type HostResumeInput = Parameters<ClientToServerEvents['host:resume']>[0];
type HostKickInput = Parameters<ClientToServerEvents['host:kick']>[0];
type HostOptionsInput = Parameters<ClientToServerEvents['host:setOptions']>[0];
type PlayerJoinInput = Parameters<ClientToServerEvents['player:join']>[0];
type PlayerResumeInput = Parameters<ClientToServerEvents['player:resume']>[0];
type PlayerAnswerInput = Parameters<ClientToServerEvents['player:answer']>[0];
type PlayerQuizInput = Parameters<ClientToServerEvents['player:quizAnswer']>[0];

export function emitAck(
  event: 'host:create',
  payload: HostCreateInput,
): Promise<AckResult<{ code: string; hostToken: string }>>;
export function emitAck(event: 'host:resume', payload: HostResumeInput): Promise<AckResult>;
export function emitAck(event: 'host:advance'): Promise<AckResult>;
export function emitAck(event: 'host:kick', payload: HostKickInput): Promise<AckResult>;
export function emitAck(event: 'host:setOptions', payload: HostOptionsInput): Promise<AckResult>;
export function emitAck(event: 'host:end'): Promise<AckResult>;
export function emitAck(
  event: 'player:join',
  payload: PlayerJoinInput,
): Promise<AckResult<{ participantId: string; resumeToken: string }>>;
export function emitAck(
  event: 'player:resume',
  payload: PlayerResumeInput,
): Promise<AckResult<{ participantId: string }>>;
export function emitAck(event: 'player:answer', payload: PlayerAnswerInput): Promise<AckResult>;
export function emitAck(event: 'player:quizAnswer', payload: PlayerQuizInput): Promise<AckResult>;
export function emitAck(
  event: keyof ClientToServerEvents,
  payload?: unknown,
): Promise<AckResult<object>> {
  return new Promise<AckResult<object>>((resolve) => {
    let settled = false;
    const finish = (res: AckResult<object>) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(res);
    };
    const timer = window.setTimeout(() => {
      finish({ ok: false, error: 'Der Server antwortet nicht. Bitte versuche es erneut.' });
    }, 15_000);

    ensureConnected()
      .then((s) => {
        const ack = (res: unknown) => {
          if (res && typeof res === 'object' && 'ok' in res) {
            finish(res as AckResult<object>);
          } else {
            finish({ ok: false, error: 'Ungültige Antwort vom Server.' });
          }
        };
        const emit = s.emit.bind(s) as (ev: string, ...args: unknown[]) => void;
        if (payload === undefined) emit(event, ack);
        else emit(event, payload, ack);
      })
      .catch((e: unknown) => {
        finish({ ok: false, error: e instanceof Error ? e.message : 'Verbindung fehlgeschlagen.' });
      });
  });
}

/* ------------------------------------------------------------------ */
/* sessionStorage-Helfer                                               */
/* ------------------------------------------------------------------ */

export function loadStored<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveStored(key: string, value: unknown): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Speicher nicht verfügbar (z. B. privater Modus) – Session läuft dann ohne Reload-Schutz */
  }
}

export function removeStored(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    /* ignorieren */
  }
}
