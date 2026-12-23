import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface E2EQuiz {
  id: string;
  topic: string;
  type: 'choice' | 'estimate';
  question: string;
  options?: string[];
  correct?: number;
  unit?: string;
}

export interface E2EThesis {
  id: string;
  topic: string;
  statement: string;
  core: boolean;
}

export interface E2ETopic {
  id: string;
  title: string;
  subtitle: string;
  color: string;
  theses: string[];
  quiz: string[];
}

export interface E2EBundle {
  pack: { id: string; title: string };
  topics: E2ETopic[];
  theses: E2EThesis[];
  quiz: E2EQuiz[];
}

let cached: E2EBundle | null = null;

/** Liest das gebaute Content-Bundle (nach `pnpm content:build`). */
export function loadBundle(): E2EBundle {
  if (cached) return cached;
  const file = fileURLToPath(
    new URL('../apps/web/public/content/btw2025.json', import.meta.url),
  );
  cached = JSON.parse(readFileSync(file, 'utf8')) as E2EBundle;
  return cached;
}

/** Thesen, die der Server bei thesisSet "core" (wie in buildPlan/selectTheses) spielt. */
export function coreTheses(bundle: E2EBundle, topic: E2ETopic): string[] {
  const byId = new Map(bundle.theses.map((t) => [t.id, t]));
  const core = topic.theses.filter((id) => byId.get(id)?.core);
  return core.length > 0 ? core : topic.theses.slice(0, 1);
}

export const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
