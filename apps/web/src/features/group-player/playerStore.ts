/**
 * Zustand der Teilnehmenden-Ansicht (Smartphone, mobile-first).
 * Wird auch von /join verwendet: nach erfolgreichem `player:join` wird der
 * Resume-Token in sessionStorage gemerkt und nach Reload/Reconnect automatisch
 * `player:resume` gesendet.
 *
 * Eigene Meinungsantworten bleiben lokal auf dem Gerät (sessionStorage) und werden
 * ausschließlich für die persönliche Auswertung am Ende genutzt – sie werden nie
 * zusammen mit dem Nickname angezeigt oder an andere Clients gesendet.
 */
import { create } from 'zustand';
import type { Answers, AnswerValue } from '@wk/content-schema';
import type { PlayerSelf, PublicSessionState } from '@wk/protocol';
import {
  connectSocket,
  emitAck,
  getSocket,
  loadStored,
  removeStored,
  saveStored,
  type AckResult,
} from '../../lib/socket';

const PLAYER_KEY = 'plenum-player';
const ANSWERS_KEY = 'plenum-player-answers';

interface StoredPlayerCreds {
  code: string;
  token: string;
}

export type PlayerStatus =
  | 'idle'
  | 'booted'
  | 'booting'
  | 'joining'
  | 'joined'
  | 'kicked'
  | 'ended'
  | 'error';

export type LocalAnswers = Record<string, AnswerValue | null>;

export function answerKey(thesisId: string, round: 1 | 2): string {
  return `${thesisId}:${round}`;
}

/** Baut aus den lokalen Antworten (je Runde) die Antworten für computeMatches. */
export function localAnswersForMatching(local: LocalAnswers): Answers {
  const out: Answers = {};
  for (const [key, value] of Object.entries(local)) {
    const idx = key.lastIndexOf(':');
    if (idx < 0) continue;
    const thesisId = key.slice(0, idx);
    const round = key.slice(idx + 1);
    if (round === '2') out[thesisId] = value;
    else if (round === '1' && !(thesisId in out)) out[thesisId] = value;
  }
  return out;
}

function validCreds(v: unknown): v is StoredPlayerCreds {
  return (
    !!v &&
    typeof v === 'object' &&
    typeof (v as StoredPlayerCreds).code === 'string' &&
    typeof (v as StoredPlayerCreds).token === 'string' &&
    (v as StoredPlayerCreds).token.length > 0
  );
}

function loadAnswers(code: string): LocalAnswers {
  const stored = loadStored<{ code?: string; answers?: LocalAnswers }>(ANSWERS_KEY);
  if (stored && stored.code === code && stored.answers && typeof stored.answers === 'object') {
    return stored.answers;
  }
  return {};
}

function persistAnswers(code: string | null, answers: LocalAnswers): void {
  if (!code) return;
  saveStored(ANSWERS_KEY, { code, answers });
}

export interface PlayerState {
  code: string | null;
  resumeToken: string | null;
  self: PlayerSelf | null;
  session: PublicSessionState | null;
  /** Lokale Antworten, Schlüssel `${thesisId}:${round}` */
  answers: LocalAnswers;
  status: PlayerStatus;
  endReason: 'host-ended' | 'expired' | null;
  error: string | null;
  /** Schlüssel der Antwort, die gerade gespeichert wird */
  savingKey: string | null;
  /** Schlüssel der zuletzt erfolgreich gespeicherten Antwort */
  savedKey: string | null;
  /** Lokal bestätigte Quiz-Antwort (für sofortiges Feedback/Lock) */
  submittedQuizId: string | null;
  initialized: boolean;

  init(resumeExisting?: boolean): void;
  join(code: string, nickname: string): Promise<AckResult>;
  answer(thesisId: string, round: 1 | 2, value: AnswerValue | null): Promise<void>;
  quizAnswer(
    quizId: string,
    payload: { choice?: number; estimate?: number },
  ): Promise<AckResult>;
  leave(): void;
}

let listenersAttached = false;
let joinedViaSocket = false;
let resuming = false;
let seqCounter = 0;
const latestByKey = new Map<string, number>();

async function resumePlayer(): Promise<void> {
  const { code, resumeToken } = usePlayerStore.getState();
  if (!code || !resumeToken || resuming) return;
  resuming = true;
  try {
    const res = await emitAck('player:resume', { code, resumeToken });
    if (res.ok) {
      joinedViaSocket = true;
      usePlayerStore.setState({ status: 'joined', error: null, endReason: null });
    } else {
      removeStored(PLAYER_KEY);
      usePlayerStore.setState({
        status: 'error',
        error: 'Die Session wurde nicht gefunden oder ist abgelaufen.',
        code: null,
        resumeToken: null,
        session: null,
        self: null,
      });
    }
  } finally {
    resuming = false;
  }
}

function attachListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;
  const s = getSocket();

  s.on('connect', () => {
    const st = usePlayerStore.getState();
    if (st.code && st.resumeToken && !joinedViaSocket) void resumePlayer();
  });

  s.on('disconnect', () => {
    // Raummitgliedschaft geht bei Trennung verloren → nach Reconnect neu resumeen
    if (usePlayerStore.getState().status === 'joined') joinedViaSocket = false;
  });

  s.on('session:state', (state) => {
    usePlayerStore.setState({ session: state });
  });

  s.on('player:self', (self) => {
    usePlayerStore.setState({ self });
  });

  s.on('player:kicked', () => {
    joinedViaSocket = false;
    removeStored(PLAYER_KEY);
    usePlayerStore.setState({
      status: 'kicked',
      resumeToken: null,
      error: null,
      savingKey: null,
    });
  });

  s.on('session:ended', (reason) => {
    joinedViaSocket = false;
    removeStored(PLAYER_KEY);
    usePlayerStore.setState({
      status: 'ended',
      endReason: reason,
      resumeToken: null,
      savingKey: null,
    });
  });
}

export const usePlayerStore = create<PlayerState>()((set, get) => ({
  code: null,
  resumeToken: null,
  self: null,
  session: null,
  answers: {},
  status: 'idle',
  endReason: null,
  error: null,
  savingKey: null,
  savedKey: null,
  submittedQuizId: null,
  initialized: false,

  init: (resumeExisting = true) => {
    attachListeners();
    const st = get();
    if (resumeExisting && !st.code && (st.status === 'idle' || st.status === 'booted')) {
      const stored = loadStored<StoredPlayerCreds>(PLAYER_KEY);
      if (validCreds(stored)) {
        set({
          code: stored.code,
          resumeToken: stored.token,
          answers: loadAnswers(stored.code),
          status: 'booting',
          error: null,
        });
      } else {
        set({ status: 'booted' });
      }
    } else if (!resumeExisting && !st.code && (st.status === 'idle' || st.status === 'booted')) {
      set({ status: 'booted' });
    }
    connectSocket();
    if (getSocket().connected && get().code && get().resumeToken && !joinedViaSocket) {
      void resumePlayer();
    }
    set({ initialized: true });
  },

  join: async (code, nickname) => {
    set({ status: 'joining', error: null, self: null, session: null, submittedQuizId: null });
    const res = await emitAck('player:join', { code, nickname });
    if (!res.ok) {
      set({ status: 'booted', error: res.error });
      return res;
    }
    joinedViaSocket = true;
    saveStored(PLAYER_KEY, { code, token: res.resumeToken });
    const answers: LocalAnswers = {};
    saveStored(ANSWERS_KEY, { code, answers });
    set({
      status: 'joined',
      code,
      resumeToken: res.resumeToken,
      answers,
      error: null,
      savingKey: null,
      savedKey: null,
      endReason: null,
    });
    return res;
  },

  answer: async (thesisId, round, value) => {
    const key = answerKey(thesisId, round);
    const seq = ++seqCounter;
    latestByKey.set(key, seq);
    const prev = get().answers;
    const next: LocalAnswers = { ...prev, [key]: value };
    set({ answers: next, savingKey: key, savedKey: null, error: null });
    persistAnswers(get().code, next);

    const res = await emitAck('player:answer', { thesisId, round, value });
    if (latestByKey.get(key) !== seq) return;
    if (res.ok) {
      set((s) => ({
        savingKey: s.savingKey === key ? null : s.savingKey,
        savedKey: key,
        error: null,
      }));
    } else {
      // Speichern abgelehnt (z. B. Phase gerade beendet) → letzten bestätigten Stand wiederherstellen
      const reverted: LocalAnswers = { ...get().answers };
      if (Object.prototype.hasOwnProperty.call(prev, key)) reverted[key] = prev[key] ?? null;
      else delete reverted[key];
      set((s) => ({
        answers: reverted,
        savingKey: s.savingKey === key ? null : s.savingKey,
        error: `Antwort konnte nicht gespeichert werden: ${res.error}`,
      }));
      persistAnswers(get().code, reverted);
    }
  },

  quizAnswer: async (quizId, payload) => {
    set({ error: null });
    const res = await emitAck('player:quizAnswer', { quizId, ...payload });
    if (res.ok) set({ submittedQuizId: quizId, error: null });
    else set({ error: res.error });
    return res;
  },

  leave: () => {
    try {
      getSocket().emit('player:leave');
    } catch {
      /* ignoriert */
    }
    joinedViaSocket = false;
    removeStored(PLAYER_KEY);
    removeStored(ANSWERS_KEY);
    set({
      code: null,
      resumeToken: null,
      self: null,
      session: null,
      answers: {},
      status: 'idle',
      endReason: null,
      error: null,
      savingKey: null,
      savedKey: null,
      submittedQuizId: null,
    });
  },
}));
