/**
 * Themenliste und Fortschritt für die 3D-Welt: Solo-Tour (soloStore) oder – im
 * Gruppen-Host – die Themen der Session (`useWorld().tourOverride`).
 */
import { useMemo } from 'react';
import type { ContentBundle, Topic } from '@wk/content-schema';
import { useSolo } from '../../lib/soloStore';
import { getNextSuggestion, getTourTopics } from '../hall/tour';
import { useWorld } from './store';

export interface WorldTour {
  orderedTopics: Topic[];
  completed: Set<string>;
  suggested: Topic | undefined;
}

export function useWorldTour(bundle: ContentBundle): WorldTour {
  const override = useWorld((s) => s.tourOverride);
  const soloCompleted = useSolo((s) => s.completedTopics);
  const tourOrder = useSolo((s) => s.tourOrder);

  return useMemo(() => {
    if (override) {
      const byId = new Map(bundle.topics.map((t) => [t.id, t]));
      const orderedTopics = override.topicIds
        .map((id) => byId.get(id))
        .filter((t): t is Topic => !!t);
      const completed = new Set(override.completed);
      return {
        orderedTopics,
        completed,
        suggested: orderedTopics.find((t) => !completed.has(t.id)),
      };
    }
    const orderedTopics = getTourTopics(bundle, tourOrder);
    return {
      orderedTopics,
      completed: new Set(soloCompleted),
      suggested: getNextSuggestion(bundle, orderedTopics, soloCompleted) ?? undefined,
    };
  }, [override, bundle, tourOrder, soloCompleted]);
}
