import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  applyEasyLanguage,
  hasEasyLanguage,
  type ContentBundle,
  type Party,
  type Quiz,
  type Source,
  type Thesis,
  type Topic,
} from '@wk/content-schema';
import { usePlainLanguage } from './plainLanguage';

export const DEFAULT_PACK = 'btw2025';

export interface ContentApi {
  bundle: ContentBundle;
  topic(id: string): Topic | undefined;
  thesis(id: string): Thesis | undefined;
  quiz(id: string): Quiz | undefined;
  party(id: string): Party | undefined;
  source(id: string): Source | undefined;
  /** Parteien in Pack-Reihenfolge */
  parties: Party[];
  /** Werden gerade Texte in Einfacher Sprache angezeigt? */
  plainLanguage: boolean;
  /** Enthält das Content-Pack überhaupt Texte in Einfacher Sprache? */
  plainLanguageAvailable: boolean;
}

const Ctx = createContext<ContentApi | null>(null);

export function makeContentApi(bundle: ContentBundle, plainLanguage = false): ContentApi {
  const plainLanguageAvailable = hasEasyLanguage(bundle);
  const active = plainLanguage && plainLanguageAvailable;
  if (active) bundle = applyEasyLanguage(bundle);
  const by = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
  const topics = by(bundle.topics);
  const theses = by(bundle.theses);
  const quiz = by(bundle.quiz);
  const parties = by(bundle.parties);
  const sources = by(bundle.sources);
  return {
    bundle,
    topic: (id) => topics.get(id),
    thesis: (id) => theses.get(id),
    quiz: (id) => quiz.get(id),
    party: (id) => parties.get(id),
    source: (id) => sources.get(id),
    parties: bundle.pack.parties.map((id) => parties.get(id)).filter((p): p is Party => !!p),
    plainLanguage: active,
    plainLanguageAvailable,
  };
}

export async function fetchBundle(packId: string): Promise<ContentBundle> {
  const res = await fetch(`/content/${packId}.json`);
  if (!res.ok) throw new Error(`Inhalte "${packId}" konnten nicht geladen werden (${res.status})`);
  return (await res.json()) as ContentBundle;
}

export function ContentProvider({ packId = DEFAULT_PACK, children }: { packId?: string; children: ReactNode }) {
  const [bundle, setBundle] = useState<ContentBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setBundle(null);
    fetchBundle(packId)
      .then((b) => alive && setBundle(b))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [packId]);
  const plain = usePlainLanguage();
  const api = useMemo(() => (bundle ? makeContentApi(bundle, plain) : null), [bundle, plain]);

  if (error)
    return (
      <div role="alert" className="grid min-h-dvh place-items-center p-8 text-center">
        <p>{error}</p>
      </div>
    );
  if (!api)
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true">
        <p className="text-muted animate-pulse">Der Bundestag öffnet seine Türen …</p>
      </div>
    );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useContent(): ContentApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useContent außerhalb von <ContentProvider>');
  return c;
}
