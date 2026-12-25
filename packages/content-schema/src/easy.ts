/**
 * Einfache Sprache: wendet die optionalen Textfassungen (`bundle.easy`) auf ein Bundle an.
 * Reine Funktion – liefert ein neues Bundle, in dem Texte von Themen, Intro-Szenen, Thesen und
 * Wissensfragen ersetzt sind, sofern eine vereinfachte Fassung vorliegt. IDs, Zahlen, Quellen,
 * Diagrammdaten, Parteipositionen und richtige Antworten bleiben unverändert.
 */
import type { ContentBundle, EasyScene, Quiz, Scene, Thesis, Topic } from './index.ts';

function applyScene(scene: Scene, easy: EasyScene | undefined): Scene {
  if (!easy) return scene;
  const narration = easy.narration ?? scene.narration;
  switch (scene.type) {
    case 'title':
      return { ...scene, title: easy.title ?? scene.title, subtitle: easy.subtitle ?? scene.subtitle, narration };
    case 'text':
      return { ...scene, heading: easy.heading ?? scene.heading, text: easy.text ?? scene.text, narration };
    case 'stat':
      return { ...scene, label: easy.label ?? scene.label, narration };
    case 'chart':
      return { ...scene, title: easy.title ?? scene.title, narration };
    case 'positions':
      return {
        ...scene,
        heading: easy.heading ?? scene.heading,
        items: easy.items && easy.items.length === scene.items.length ? easy.items : scene.items,
        narration,
      };
  }
}

/** Gibt es für dieses Bundle überhaupt Texte in Einfacher Sprache? */
export function hasEasyLanguage(bundle: ContentBundle): boolean {
  return (bundle.easy ?? []).some((e) => e.theses.length > 0 || e.scenes.length > 0 || e.quiz.length > 0);
}

export function applyEasyLanguage(bundle: ContentBundle): ContentBundle {
  const easyTopics = bundle.easy ?? [];
  if (easyTopics.length === 0) return bundle;
  const byTopic = new Map(easyTopics.map((e) => [e.topic, e]));
  const easyTheses = new Map(easyTopics.flatMap((e) => e.theses.map((t) => [t.id, t] as const)));
  const easyQuiz = new Map(easyTopics.flatMap((e) => e.quiz.map((q) => [q.id, q] as const)));

  const topics: Topic[] = bundle.topics.map((topic) => {
    const e = byTopic.get(topic.id);
    if (!e) return topic;
    const sceneMap = new Map(e.scenes.map((s) => [s.scene, s]));
    return {
      ...topic,
      title: e.title ?? topic.title,
      subtitle: e.subtitle ?? topic.subtitle,
      intro: { scenes: topic.intro.scenes.map((s, i) => applyScene(s, sceneMap.get(i))) },
    };
  });

  const theses: Thesis[] = bundle.theses.map((t) => {
    const e = easyTheses.get(t.id);
    if (!e) return t;
    return {
      ...t,
      statement: e.statement,
      explainer: e.explainer ?? t.explainer,
      pro: e.pro ?? t.pro,
      contra: e.contra ?? t.contra,
    };
  });

  const quiz: Quiz[] = bundle.quiz.map((q) => {
    const e = easyQuiz.get(q.id);
    if (!e) return q;
    const base = { ...q, question: e.question, explanation: e.explanation ?? q.explanation };
    if (q.type === 'choice') {
      return { ...base, type: 'choice', options: e.options && e.options.length === q.options.length ? e.options : q.options } as Quiz;
    }
    return { ...base, type: 'estimate', unit: e.unit ?? q.unit } as Quiz;
  });

  return { ...bundle, topics, theses, quiz };
}
