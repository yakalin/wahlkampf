/**
 * Leichter Immersions-Zustand der Themenräume (Runde 6).
 *
 * Die Route `Room.tsx` meldet hier den aktuellen Ablauf (Phase, Intro-Szene, These,
 * beantwortete Thesen) und die Hotspot-Auswahl. Die 3D-Szene (`Room3D`/`props`) und
 * das Overlay (`RoomImmersion`) lesen daraus – so bleiben Kamera-/Welt-Code unberührt.
 * Keine Antwortwerte! Nur neutrale Zähler (beantwortet ja/nein), damit nichts wertet.
 */
import { create } from 'zustand';

export type RoomPhase = 'idle' | 'intro' | 'quiz' | 'theses' | 'weight' | 'done';

export interface ImmersionSnapshot {
  topicId: string;
  phase: RoomPhase;
  sceneIndex: number;
  quizIndex: number;
  thesisIndex: number;
  thesisTotal: number;
  answeredCount: number;
}

export interface ImmersionState extends ImmersionSnapshot {
  /** aktuell geöffnete Requisite (prop-Schlüssel des Hotspots) */
  activeHotspot: string | null;
  /** bereits entdeckte Requisiten (nur Anzeige/Zähler, kein Inhalt) */
  discovered: string[];
  sync(snapshot: ImmersionSnapshot): void;
  setSceneIndex(sceneIndex: number): void;
  setActiveHotspot(prop: string | null): void;
  toggleHotspot(prop: string): void;
  clear(topicId?: string): void;
}

const EMPTY: ImmersionSnapshot = {
  topicId: '',
  phase: 'idle',
  sceneIndex: 0,
  quizIndex: 0,
  thesisIndex: 0,
  thesisTotal: 5,
  answeredCount: 0,
};

export const useImmersion = create<ImmersionState>()((set) => ({
  ...EMPTY,
  activeHotspot: null,
  discovered: [],
  sync: (snapshot) =>
    set((s) => {
      const changed = s.topicId !== snapshot.topicId;
      return {
        ...snapshot,
        activeHotspot: changed ? null : s.activeHotspot,
        discovered: changed ? [] : s.discovered,
      };
    }),
  setSceneIndex: (sceneIndex) => set({ sceneIndex }),
  setActiveHotspot: (activeHotspot) => set({ activeHotspot }),
  toggleHotspot: (prop) =>
    set((s) => {
      const activeHotspot = s.activeHotspot === prop ? null : prop;
      const discovered =
        activeHotspot && !s.discovered.includes(activeHotspot)
          ? [...s.discovered, activeHotspot]
          : s.discovered;
      return { activeHotspot, discovered };
    }),
  clear: (topicId) =>
    set((s) => {
      if (topicId !== undefined && s.topicId !== topicId) return {};
      return { ...EMPTY, activeHotspot: null, discovered: [] };
    }),
}));
