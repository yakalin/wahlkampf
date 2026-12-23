/**
 * Zustand des Einzelspielermodus. Wird ausschließlich lokal im Browser (localStorage)
 * gespeichert – politische Antworten verlassen im Solo-Modus nie das Gerät.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AnswerValue, Answers, TopicWeights } from '@wk/content-schema';

export interface SoloState {
  packId: string;
  answers: Answers;
  weights: TopicWeights;
  /** Abgeschlossene Themenräume (Reihenfolge des Abschlusses) */
  completedTopics: string[];
  /** Quizpunkte je Quizfrage */
  quizPoints: Record<string, number>;
  /** Vom Nutzer gewählte Tour-Reihenfolge (optional) */
  tourOrder: string[] | null;
  /** express = nur Kernthesen, full = alle Thesen */
  thesisSet: 'core' | 'all';
  /** Showdown im Plenarsaal bereits gesehen (danach direkt zur Auswertung) */
  showdownSeen: boolean;

  setAnswer(thesisId: string, value: AnswerValue | null): void;
  toggleWeight(topicId: string): void;
  completeTopic(topicId: string): void;
  setQuizPoints(quizId: string, points: number): void;
  setTourOrder(order: string[] | null): void;
  setThesisSet(set: 'core' | 'all'): void;
  setShowdownSeen(v: boolean): void;
  /** Löscht alle lokal gespeicherten Daten */
  reset(): void;
}

const initial = {
  packId: 'btw2025',
  answers: {},
  weights: {},
  completedTopics: [],
  quizPoints: {},
  tourOrder: null,
  thesisSet: 'all' as 'core' | 'all',
  showdownSeen: false,
};

export const useSolo = create<SoloState>()(
  persist(
    (set) => ({
      ...initial,
      setAnswer: (thesisId, value) => set((s) => ({ answers: { ...s.answers, [thesisId]: value } })),
      toggleWeight: (topicId) => set((s) => ({ weights: { ...s.weights, [topicId]: !s.weights[topicId] } })),
      completeTopic: (topicId) =>
        set((s) =>
          s.completedTopics.includes(topicId) ? s : { completedTopics: [...s.completedTopics, topicId] },
        ),
      setQuizPoints: (quizId, points) => set((s) => ({ quizPoints: { ...s.quizPoints, [quizId]: points } })),
      setTourOrder: (order) => set({ tourOrder: order }),
      setThesisSet: (thesisSet) => set({ thesisSet }),
      setShowdownSeen: (showdownSeen) => set({ showdownSeen }),
      reset: () => set({ ...initial }),
    }),
    { name: 'plenum-solo-v1', version: 2, migrate: (s) => ({ ...initial, ...(s as object) }) as unknown as SoloState },
  ),
);
