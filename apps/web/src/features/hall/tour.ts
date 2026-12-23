import type { ContentBundle, Topic } from '@wk/content-schema';
import type { Answers } from '@wk/content-schema';

/** Reihenfolge der Themenräume: gespeicherte Tour-Reihenfolge (falls gültig), sonst Pack-Reihenfolge. */
export function getTourTopics(bundle: ContentBundle, tourOrder: string[] | null): Topic[] {
  const byId = new Map(bundle.topics.map((t) => [t.id, t]));
  const packed = bundle.pack.topics.map((id) => byId.get(id)).filter((t): t is Topic => !!t);
  // Falls das Pack Themen enthält, die nicht in pack.topics gelistet sind, hängen wir sie an.
  const rest = bundle.topics.filter((t) => !bundle.pack.topics.includes(t.id));

  let ordered: Topic[] = [...packed, ...rest];
  if (tourOrder && tourOrder.length > 0) {
    const seen = new Set<string>();
    const custom: Topic[] = [];
    for (const id of tourOrder) {
      const t = byId.get(id);
      if (t && !seen.has(id)) {
        seen.add(id);
        custom.push(t);
      }
    }
    // Fehlende Themen aus dem Pack ergänzen, damit keine Tür verschwindet.
    for (const t of ordered) {
      if (!seen.has(t.id)) custom.push(t);
    }
    ordered = custom;
  }
  return ordered;
}

export function completedCount(bundle: ContentBundle, completedTopics: string[]): number {
  const ids = new Set(bundle.topics.map((t) => t.id));
  return new Set(completedTopics.filter((id) => ids.has(id))).size;
}

/**
 * Nächster vorgeschlagener Raum: zuerst offene `next_topics` des zuletzt
 * abgeschlossenen Themas, sonst der nächste offene Raum in Tour-Reihenfolge.
 */
export function getNextSuggestion(
  bundle: ContentBundle,
  orderedTopics: Topic[],
  completedTopics: string[],
): Topic | undefined {
  const byId = new Map(bundle.topics.map((t) => [t.id, t]));
  const done = new Set(completedTopics);

  // Letztes tatsächlich existierendes abgeschlossenes Thema (Abschlussreihenfolge).
  let lastCompleted: Topic | undefined;
  for (let i = completedTopics.length - 1; i >= 0; i--) {
    const id = completedTopics[i];
    const t = id ? byId.get(id) : undefined;
    if (t) {
      lastCompleted = t;
      break;
    }
  }

  if (lastCompleted) {
    for (const id of lastCompleted.next_topics) {
      const t = byId.get(id);
      if (t && !done.has(t.id)) return t;
    }
  }
  return orderedTopics.find((t) => !done.has(t.id));
}

/** Gibt es bereits lokal gespeicherten Fortschritt? */
export function hasSoloProgress(answers: Answers, completedTopics: string[], quizPoints: Record<string, number>): boolean {
  return (
    completedTopics.length > 0 ||
    Object.keys(answers).length > 0 ||
    Object.keys(quizPoints).length > 0
  );
}

/** Ziel für „Weitermachen“: laufender Raum, nächster Vorschlag, Eingangshalle oder Auswertung. */
export function getResumePath(
  bundle: ContentBundle,
  orderedTopics: Topic[],
  completedTopics: string[],
  answers: Answers,
  quizPoints: Record<string, number>,
): string {
  const total = bundle.topics.length;
  const done = completedCount(bundle, completedTopics);
  if (total > 0 && done >= total) return '/ergebnis';

  const suggestion = getNextSuggestion(bundle, orderedTopics, completedTopics);
  if (suggestion) return `/raum/${suggestion.id}`;

  // Raum, in dem zuletzt geantwortet wurde (falls abgebrochen).
  const answerIds = Object.keys(answers);
  const lastAnswerId = answerIds[answerIds.length - 1];
  if (lastAnswerId) {
    const thesis = bundle.theses.find((t) => t.id === lastAnswerId);
    if (thesis) return `/raum/${thesis.topic}`;
  }
  const quizIds = Object.keys(quizPoints);
  const lastQuizId = quizIds[quizIds.length - 1];
  if (lastQuizId) {
    const q = bundle.quiz.find((x) => x.id === lastQuizId);
    if (q) return `/raum/${q.topic}`;
  }
  return '/tour';
}

/** Nächster offener Raum nach einem bestimmten Raum (für die Abschlussansicht). */
export function getNextOpenFrom(
  topic: Topic,
  bundle: ContentBundle,
  orderedTopics: Topic[],
  completedTopics: string[],
): Topic | undefined {
  const byId = new Map(bundle.topics.map((t) => [t.id, t]));
  const done = new Set(completedTopics);
  for (const id of topic.next_topics) {
    const t = byId.get(id);
    if (t && !done.has(t.id)) return t;
  }
  return orderedTopics.find((t) => !done.has(t.id));
}

export function formatDate(iso: string): string {
  // ISO-Datum JJJJ-MM-TT ohne Zeitzonen-Überraschungen parsen.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m;
  const date = new Date(Number(y), Number(mo) - 1, Number(d));
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' });
}
