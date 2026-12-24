/**
 * Lesezugriff der 3D-Räume auf den Immersions-Zustand.
 * Alle Werte sind neutral: Phase, Szenenindex, Anzahl beantworteter Thesen.
 */
import { useImmersion, type RoomPhase } from './store';

export interface RoomRuntime {
  phase: RoomPhase;
  sceneIndex: number;
  answeredCount: number;
  thesisTotal: number;
  activeHotspot: string | null;
  discovered: string[];
}

export function useRoomRuntime(): RoomRuntime {
  const phase = useImmersion((s) => s.phase);
  const sceneIndex = useImmersion((s) => s.sceneIndex);
  const answeredCount = useImmersion((s) => s.answeredCount);
  const thesisTotal = useImmersion((s) => s.thesisTotal);
  const activeHotspot = useImmersion((s) => s.activeHotspot);
  const discovered = useImmersion((s) => s.discovered);
  return { phase, sceneIndex, answeredCount, thesisTotal, activeHotspot, discovered };
}

/** Läuft gerade eine bestimmte Intro-Szene? (0-basierter Index) */
export function inIntroScene(rt: RoomRuntime, scene: number): boolean {
  return rt.phase === 'intro' && rt.sceneIndex === scene;
}

export function isQuizPhase(rt: RoomRuntime): boolean {
  return rt.phase === 'quiz';
}

export function isThesisPhase(rt: RoomRuntime): boolean {
  return rt.phase === 'theses' || rt.phase === 'weight';
}
