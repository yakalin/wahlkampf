/**
 * Synchronisiert den Raum-Ablauf (Phase, Szene, Thesen, Zähler) in den Immersions-Store.
 * Wird von `routes/Room.tsx` unabhängig vom 3D/2D-Modus aufgerufen: Die 3D-Szene
 * (`Room3D`, Requisiten, Kamera) und die optionale Sprechblase lesen daraus.
 */
import { useEffect, useMemo } from 'react';
import type { Topic } from '@wk/content-schema';
import { selectTheses } from '@wk/protocol';
import { useContent } from '../../../lib/content';
import { useSolo } from '../../../lib/soloStore';
import { useImmersion, type RoomPhase } from './store';
import { useIntroSceneIndex } from './useIntroScene';

export function useRoomImmersionSync({
  topic,
  phase,
  quizIndex,
  thesisIndex,
}: {
  topic: Topic;
  phase: RoomPhase;
  quizIndex: number;
  thesisIndex: number;
}) {
  const { bundle } = useContent();
  const thesisSet = useSolo((s) => s.thesisSet);
  const answers = useSolo((s) => s.answers);

  const thesisIds = useMemo(
    () => selectTheses(bundle, topic, thesisSet),
    [bundle, topic, thesisSet],
  );
  const answeredCount = useMemo(
    () => thesisIds.filter((id) => answers[id] !== undefined).length,
    [thesisIds, answers],
  );
  const sceneIndex = useIntroSceneIndex(phase === 'intro', topic.intro.scenes);

  const sync = useImmersion((s) => s.sync);
  useEffect(() => {
    sync({
      topicId: topic.id,
      phase,
      sceneIndex,
      quizIndex,
      thesisIndex,
      thesisTotal: thesisIds.length,
      answeredCount,
    });
  }, [sync, topic.id, phase, sceneIndex, quizIndex, thesisIndex, thesisIds.length, answeredCount]);

  useEffect(
    () => () => {
      useImmersion.getState().clear(topic.id);
    },
    [topic.id],
  );

  return { sceneIndex, thesisIds, answeredCount };
}
