/**
 * Zustand des Host-Bildschirms (Präsentationsansicht).
 * Verbindet sich mit Socket.IO, merkt sich Session-Code + Host-Token in sessionStorage
 * und setzt nach jedem (Re-)Connect automatisch `host:resume` ab.
 */
import { create } from 'zustand';
import type {
  HostAggregate,
  PublicSessionState,
  SessionOptions,
} from '@wk/protocol';
import {
  connectSocket,
  emitAck,
  getSocket,
  loadStored,
  removeStored,
  saveStored,
  type AckResult,
} from '../../lib/socket';

const STORAGE_KEY = 'plenum-host';

interface StoredHostCreds {
  code: string;
  token: string;
}

export interface HostState {
  code: string | null;
  hostToken: string | null;
  session: PublicSessionState | null;
  aggregate: HostAggregate | null;
  /** true, solange beim Start eine gespeicherte Session wiederhergestellt wird */
  booting: boolean;
  initialized: boolean;
  creating: boolean;
  acting: boolean;
  error: string | null;
  ended: 'host-ended' | 'expired' | null;

  init(): void;
  create(packId: string, options: SessionOptions): Promise<AckResult>;
  advance(): Promise<void>;
  kick(participantId: string): Promise<void>;
  setOptions(patch: Partial<SessionOptions>): Promise<void>;
  end(): Promise<void>;
}

let listenersAttached = false;
let resuming = false;

function validCreds(v: unknown): v is StoredHostCreds {
  return (
    !!v &&
    typeof v === 'object' &&
    typeof (v as StoredHostCreds).code === 'string' &&
    typeof (v as StoredHostCreds).token === 'string' &&
    (v as StoredHostCreds).token.length > 0
  );
}

async function resumeHost(): Promise<void> {
  const { code, hostToken } = useHostStore.getState();
  if (!code || !hostToken || resuming) return;
  resuming = true;
  try {
    const res = await emitAck('host:resume', { code, hostToken });
    if (res.ok) {
      useHostStore.setState({ booting: false, error: null });
    } else {
      removeStored(STORAGE_KEY);
      useHostStore.setState({
        code: null,
        hostToken: null,
        session: null,
        aggregate: null,
        booting: false,
        error: 'Die vorherige Session ist nicht mehr verfügbar. Du kannst eine neue starten.',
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
    void resumeHost();
  });

  s.on('session:state', (state) => {
    if (state.phase.type === 'ended') {
      removeStored(STORAGE_KEY);
      useHostStore.setState((prev) => ({
        session: state,
        booting: false,
        hostToken: null,
        ended: prev.ended ?? 'host-ended',
      }));
      return;
    }
    useHostStore.setState({ session: state, booting: false });
  });

  s.on('host:aggregate', (agg) => {
    useHostStore.setState({ aggregate: agg });
  });

  s.on('session:ended', (reason) => {
    removeStored(STORAGE_KEY);
    useHostStore.setState({ ended: reason, hostToken: null, acting: false });
  });
}

export const useHostStore = create<HostState>()((set, get) => ({
  code: null,
  hostToken: null,
  session: null,
  aggregate: null,
  booting: false,
  initialized: false,
  creating: false,
  acting: false,
  error: null,
  ended: null,

  init: () => {
    attachListeners();
    if (!get().code) {
      const stored = loadStored<StoredHostCreds>(STORAGE_KEY);
      if (validCreds(stored)) {
        set({ code: stored.code, hostToken: stored.token, booting: true });
      }
    }
    connectSocket();
    if (getSocket().connected) void resumeHost();
    set({ initialized: true });
  },

  create: async (packId, options) => {
    set({ creating: true, error: null, session: null, aggregate: null, ended: null });
    const res = await emitAck('host:create', { packId, options });
    if (res.ok) {
      saveStored(STORAGE_KEY, { code: res.code, token: res.hostToken });
      set({
        creating: false,
        code: res.code,
        hostToken: res.hostToken,
        booting: false,
        error: null,
      });
    } else {
      set({ creating: false, error: res.error });
    }
    return res;
  },

  advance: async () => {
    if (get().acting) return;
    set({ acting: true });
    const res = await emitAck('host:advance');
    set({ acting: false, error: res.ok ? null : res.error });
  },

  kick: async (participantId) => {
    const res = await emitAck('host:kick', { participantId });
    set({ error: res.ok ? null : res.error });
  },

  setOptions: async (patch) => {
    const res = await emitAck('host:setOptions', patch);
    set({ error: res.ok ? null : res.error });
  },

  end: async () => {
    set({ acting: true });
    const res = await emitAck('host:end');
    if (res.ok) {
      removeStored(STORAGE_KEY);
      set({ acting: false, ended: 'host-ended', hostToken: null });
    } else {
      set({ acting: false, error: res.error });
    }
  },
}));
