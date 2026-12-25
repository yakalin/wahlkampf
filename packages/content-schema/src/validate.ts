import type { ContentBundle, Thesis } from './index.ts';
import { toArgument } from './index.ts';

/**
 * Prüft Querverweise und redaktionelle Regeln eines Bundles.
 * Gibt eine Liste menschenlesbarer Fehlermeldungen zurück (leer = gültig).
 */
export function validateBundle(b: ContentBundle): string[] {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);

  const dupes = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const i of ids) {
      if (seen.has(i)) err(`${kind}: doppelte ID "${i}"`);
      seen.add(i);
    }
    return seen;
  };

  const partyIds = dupes('Partei', b.parties.map((p) => p.id));
  const topicIds = dupes('Thema', b.topics.map((t) => t.id));
  const thesisIds = dupes('These', b.theses.map((t) => t.id));
  const quizIds = dupes('Quiz', b.quiz.map((q) => q.id));
  const sourceIds = dupes('Quelle', b.sources.map((s) => s.id));
  const voteIds = dupes('Abstimmung', b.votes.map((v) => v.id));
  dupes('Kämpfer', b.fighters.map((f) => f.id));

  const src = (where: string, s: string | undefined) => {
    if (s !== undefined && !sourceIds.has(s)) err(`${where}: unbekannte Quelle "${s}"`);
  };

  // Pack
  for (const p of b.pack.parties) if (!partyIds.has(p)) err(`pack.parties: unbekannte Partei "${p}"`);
  for (const t of b.pack.topics) if (!topicIds.has(t)) err(`pack.topics: unbekanntes Thema "${t}"`);
  for (const t of b.pack.default_topics ?? [])
    if (!b.pack.topics.includes(t)) err(`pack.default_topics: Thema "${t}" steht nicht in pack.topics`);

  // Themen
  for (const t of b.topics) {
    for (const th of t.theses) {
      if (!thesisIds.has(th)) err(`Thema ${t.id}: unbekannte These "${th}"`);
      const thesis = b.theses.find((x) => x.id === th);
      if (thesis && thesis.topic !== t.id) err(`These ${th} gehört zu "${thesis.topic}", ist aber in Thema ${t.id} gelistet`);
    }
    const coreCount = t.theses.filter((th) => b.theses.find((x) => x.id === th)?.core).length;
    if (coreCount === 0) err(`Thema ${t.id}: mindestens eine Kernthese (core: true) nötig`);
    for (const q of t.quiz) if (!quizIds.has(q)) err(`Thema ${t.id}: unbekannte Quizfrage "${q}"`);
    for (const n of t.next_topics) if (!topicIds.has(n)) err(`Thema ${t.id}: unbekanntes Folgethema "${n}"`);
    const hotspotProps = new Set<string>();
    t.hotspots.forEach((h, i) => {
      if (hotspotProps.has(h.prop)) err(`Thema ${t.id}: doppelter Hotspot "${h.prop}"`);
      hotspotProps.add(h.prop);
      if (h.scene >= t.intro.scenes.length)
        err(
          `Thema ${t.id}: Hotspot "${h.prop}" verweist auf Szene ${i + 1} außerhalb der ${t.intro.scenes.length} Intro-Szenen`,
        );
    });
    t.intro.scenes.forEach((s, i) => {
      if ('source' in s) src(`Thema ${t.id} Szene ${i + 1}`, s.source);
      if (s.type === 'text' && s.kind === 'fact' && !s.source)
        err(`Thema ${t.id} Szene ${i + 1}: Fakten brauchen eine Quelle`);
    });
  }

  // Thesen
  for (const th of b.theses) {
    if (!topicIds.has(th.topic)) err(`These ${th.id}: unbekanntes Thema "${th.topic}"`);
    th.sources.forEach((s) => src(`These ${th.id}`, s));
    if (!b.topics.some((t) => t.theses.includes(th.id))) err(`These ${th.id} ist keinem Thema zugeordnet`);
    for (const [side, list] of [['pro', th.pro], ['contra', th.contra]] as const) {
      list.forEach((a, i) => {
        const arg = toArgument(a);
        src(`These ${th.id} ${side}[${i}]`, arg.source);
        if (arg.kind === 'fact' && !arg.source) err(`These ${th.id} ${side}[${i}]: Fakten brauchen eine Quelle`);
      });
    }
  }

  // Quiz
  for (const q of b.quiz) {
    if (!topicIds.has(q.topic)) err(`Quiz ${q.id}: unbekanntes Thema "${q.topic}"`);
    src(`Quiz ${q.id}`, q.source);
    if (q.type === 'choice' && q.correct >= q.options.length)
      err(`Quiz ${q.id}: "correct" zeigt auf nicht existierende Option`);
    if (q.type === 'estimate' && (q.answer < q.min || q.answer > q.max))
      err(`Quiz ${q.id}: Antwort liegt außerhalb von min/max`);
  }

  // Positionen: jede These braucht für jede Pack-Partei eine Programmposition
  for (const th of b.theses) {
    const pos = b.positions.find((p) => p.thesis === th.id);
    if (!pos) {
      err(`These ${th.id}: keine Positionen hinterlegt`);
      continue;
    }
    for (const party of b.pack.parties) {
      const n = pos.program.filter((p) => p.party === party).length;
      if (n === 0) err(`These ${th.id}: Programmposition für "${party}" fehlt (ggf. "no_statement")`);
      if (n > 1) err(`These ${th.id}: mehrere Programmpositionen für "${party}"`);
    }
  }
  for (const pos of b.positions) {
    if (!thesisIds.has(pos.thesis)) err(`Positionen: unbekannte These "${pos.thesis}"`);
    for (const p of pos.program) {
      if (!partyIds.has(p.party)) err(`Positionen ${pos.thesis}: unbekannte Partei "${p.party}"`);
      src(`Positionen ${pos.thesis}/${p.party}`, p.source);
    }
    for (const v of pos.votes) if (!voteIds.has(v.vote)) err(`Positionen ${pos.thesis}: unbekannte Abstimmung "${v.vote}"`);
  }

  // Abstimmungen
  for (const v of b.votes) {
    src(`Abstimmung ${v.id}`, v.source);
    for (const p of Object.keys(v.results)) if (!partyIds.has(p)) err(`Abstimmung ${v.id}: unbekannte Partei "${p}"`);
  }

  // Kämpfer: Gleichbehandlung
  for (const party of b.pack.parties) {
    if (!b.fighters.some((f) => f.party === party)) err(`Kämpfer: keine Figur für Partei "${party}"`);
  }
  for (const f of b.fighters) {
    if (!partyIds.has(f.party)) err(`Kämpfer ${f.id}: unbekannte Partei "${f.party}"`);
    f.catchphrases.forEach((c) => src(`Kämpfer ${f.id}`, c.source));
  }
  const phraseCounts = new Set(b.fighters.map((f) => f.catchphrases.length));
  if (phraseCounts.size > 1)
    err(`Gleichbehandlung: Kämpfer haben unterschiedlich viele Sprüche (${[...phraseCounts].join(', ')})`);

  // Showdown-Kommentar: nur bekannte Platzhalter, genug Abwechslung
  if (b.commentary) {
    for (const [cat, lines] of Object.entries(b.commentary.lines)) {
      for (const l of lines) {
        for (const m of l.matchAll(/\{(\w+)\}/g))
          if (!['topic', 'attacker', 'defender', 'winner', 'percent'].includes(m[1]!))
            err(`Kommentar ${cat}: unbekannter Platzhalter {${m[1]}} in "${l}"`);
      }
    }
  }

  // Einfache Sprache: nur vorhandene Themen/Szenen/Thesen/Fragen, passende Felder je Szenentyp
  const ALLOWED_SCENE_FIELDS: Record<string, string[]> = {
    title: ['title', 'subtitle'],
    text: ['heading', 'text'],
    stat: ['label'],
    chart: ['title'],
    positions: ['heading', 'items'],
  };
  const easyTopicSeen = new Set<string>();
  for (const e of b.easy ?? []) {
    const where = `Einfache Sprache ${e.topic}`;
    if (easyTopicSeen.has(e.topic)) err(`${where}: Thema mehrfach vorhanden`);
    easyTopicSeen.add(e.topic);
    const topic = b.topics.find((t) => t.id === e.topic);
    if (!topic) {
      err(`${where}: unbekanntes Thema`);
      continue;
    }
    const sceneSeen = new Set<number>();
    for (const es of e.scenes) {
      if (sceneSeen.has(es.scene)) err(`${where}: Szene ${es.scene} mehrfach vorhanden`);
      sceneSeen.add(es.scene);
      const scene = topic.intro.scenes[es.scene];
      if (!scene) {
        err(`${where}: Szene ${es.scene} existiert nicht (${topic.intro.scenes.length} Szenen)`);
        continue;
      }
      const allowed = ALLOWED_SCENE_FIELDS[scene.type] ?? [];
      for (const key of ['title', 'subtitle', 'heading', 'text', 'label', 'items'] as const) {
        if (es[key] !== undefined && !allowed.includes(key))
          err(`${where}: Szene ${es.scene} (${scene.type}) erlaubt kein Feld "${key}"`);
      }
      if (scene.type === 'positions' && es.items && es.items.length !== scene.items.length)
        err(`${where}: Szene ${es.scene} braucht ${scene.items.length} Einträge in "items"`);
    }
    for (const et of e.theses) {
      const thesis = b.theses.find((t) => t.id === et.id);
      if (!thesis) {
        err(`${where}: unbekannte These "${et.id}"`);
        continue;
      }
      if (thesis.topic !== e.topic) err(`${where}: These "${et.id}" gehört zu Thema "${thesis.topic}"`);
      if (et.pro && et.pro.length !== thesis.pro.length)
        err(`${where}: These "${et.id}" braucht ${thesis.pro.length} Pro-Argumente`);
      if (et.contra && et.contra.length !== thesis.contra.length)
        err(`${where}: These "${et.id}" braucht ${thesis.contra.length} Contra-Argumente`);
      if (et.discussion) {
        if (!thesis.discussion) err(`${where}: These "${et.id}" hat im Original keine Diskussionsimpulse`);
        else {
          const q = et.discussion.questions;
          if (q && q.length !== thesis.discussion.questions.length)
            err(`${where}: These "${et.id}" braucht ${thesis.discussion.questions.length} Leitfragen`);
          const p = et.discussion.perspectives;
          if (p && p.length !== (thesis.discussion.perspectives?.length ?? 0))
            err(`${where}: These "${et.id}" braucht ${thesis.discussion.perspectives?.length ?? 0} Rollenkarten`);
        }
      }
    }
    for (const eq of e.quiz) {
      const quiz = b.quiz.find((q) => q.id === eq.id);
      if (!quiz) {
        err(`${where}: unbekannte Wissensfrage "${eq.id}"`);
        continue;
      }
      if (quiz.topic !== e.topic) err(`${where}: Wissensfrage "${eq.id}" gehört zu Thema "${quiz.topic}"`);
      if (eq.options) {
        if (quiz.type !== 'choice') err(`${where}: Wissensfrage "${eq.id}" ist eine Schätzfrage (keine Optionen)`);
        else if (eq.options.length !== quiz.options.length)
          err(`${where}: Wissensfrage "${eq.id}" braucht ${quiz.options.length} Antwortoptionen`);
      }
      if (eq.unit !== undefined && quiz.type !== 'estimate')
        err(`${where}: Wissensfrage "${eq.id}": "unit" nur bei Schätzfragen`);
    }
  }

  return errors;
}

/**
 * Redaktionelle Hinweise (nicht blockierend): Balance der Argumente, mögliche Suggestivfragen,
 * Thesen ohne Diskussionsimpulse. Ausgabe in `pnpm content:build` (Anzahl) und `content:report`.
 */
export function contentLint(b: ContentBundle): string[] {
  const warnings: string[] = [];
  const SUGGESTIVE = [
    /^(sollte|müsste|darf|kann) (man|der staat|deutschland|die politik) (nicht|etwa)\b/i,
    /^(ist|wäre) es nicht\b/i,
    /\b(nicht auch|doch auch|etwa nicht)\b/i,
    /^warum (sollte|darf|kann)\b.*\bnicht\b/i,
  ];
  const check = (th: Thesis) => {
    if (th.pro.length !== th.contra.length)
      warnings.push(`These ${th.id}: ${th.pro.length} Pro- vs. ${th.contra.length} Contra-Argumente (Balance)`);
    for (const q of th.discussion?.questions ?? []) {
      if (SUGGESTIVE.some((re) => re.test(q.trim()))) warnings.push(`These ${th.id}: mögliche Suggestivfrage „${q}“`);
    }
    if (!th.discussion) warnings.push(`These ${th.id}: keine Diskussionsimpulse (discussion.questions)`);
  };
  b.theses.forEach(check);
  return warnings;
}
