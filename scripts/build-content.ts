/**
 * Liest alle Content-Packs unter content/packs/<pack>/, validiert sie und schreibt
 * je Pack ein JSON-Bundle nach apps/web/public/content/<pack>.json sowie eine index.json.
 *
 *   pnpm content:build            # bauen
 *   pnpm content:validate         # nur prüfen (CI)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  CommentarySchema,
  ContentBundleSchema,
  EasyTopicSchema,
  FighterSchema,
  PackSchema,
  PartySchema,
  PositionsSchema,
  QuizSchema,
  SourceSchema,
  ThesisSchema,
  TopicSchema,
  contentLint,
  VoteSchema,
  discriminationReport,
  formatDiscriminationReport,
  validateBundle,
  type ContentBundle,
} from '@wk/content-schema';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PACKS_DIR = join(ROOT, 'content', 'packs');
const OUT_DIR = join(ROOT, 'apps', 'web', 'public', 'content');
const checkOnly = process.argv.includes('--check') || process.argv.includes('--report');
const fullReport = process.argv.includes('--report');

class ContentError extends Error {}

function readYaml(file: string): unknown {
  try {
    return parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new ContentError(`${relative(ROOT, file)}: YAML-Fehler: ${(e as Error).message}`);
  }
}

function parseWith<T extends z.ZodType>(schema: T, data: unknown, file: string): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const msgs = r.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new ContentError(`${relative(ROOT, file)}:\n${msgs.join('\n')}`);
  }
  return r.data;
}

/** Lädt alle *.yaml eines Unterordners. Eine Datei darf ein Objekt oder eine Liste enthalten. */
function loadDir<T extends z.ZodType>(packDir: string, sub: string, schema: T): z.infer<T>[] {
  const dir = join(packDir, sub);
  if (!existsSync(dir)) return [];
  const out: z.infer<T>[] = [];
  for (const f of readdirSync(dir).sort()) {
    if (!/\.ya?ml$/.test(f)) continue;
    const file = join(dir, f);
    const data = readYaml(file);
    const items = Array.isArray(data) ? data : [data];
    for (const item of items) out.push(parseWith(schema, item, file));
  }
  return out;
}

function buildPack(packDir: string): ContentBundle {
  const pack = parseWith(PackSchema, readYaml(join(packDir, 'pack.yaml')), join(packDir, 'pack.yaml'));
  const bundle: ContentBundle = {
    pack,
    parties: loadDir(packDir, 'parties', PartySchema),
    fighters: loadDir(packDir, 'fighters', FighterSchema),
    topics: loadDir(packDir, 'topics', TopicSchema),
    theses: loadDir(packDir, 'theses', ThesisSchema),
    quiz: loadDir(packDir, 'quiz', QuizSchema),
    positions: loadDir(packDir, 'positions', PositionsSchema),
    votes: loadDir(packDir, 'votes', VoteSchema),
    sources: loadDir(packDir, 'sources', SourceSchema),
    commentary: existsSync(join(packDir, 'showdown', 'commentary.yaml'))
      ? parseWith(CommentarySchema, readYaml(join(packDir, 'showdown', 'commentary.yaml')), join(packDir, 'showdown', 'commentary.yaml'))
      : undefined,
    easy: loadDir(packDir, 'easy', EasyTopicSchema),
    built_at: new Date().toISOString(),
  };
  // Themen in Pack-Reihenfolge sortieren
  bundle.topics.sort((a, b) => pack.topics.indexOf(a.id) - pack.topics.indexOf(b.id));
  ContentBundleSchema.parse(bundle);
  const errors = validateBundle(bundle);
  if (errors.length) throw new ContentError(`Pack "${pack.id}":\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  return bundle;
}

function main() {
  if (!existsSync(PACKS_DIR)) throw new ContentError(`Ordner fehlt: ${PACKS_DIR}`);
  const packs = readdirSync(PACKS_DIR).filter((d) => statSync(join(PACKS_DIR, d)).isDirectory());
  const index: Array<{ id: string; title: string; election: string; updated: string; review_status: string }> = [];
  let failed = false;
  for (const p of packs) {
    try {
      const bundle = buildPack(join(PACKS_DIR, p));
      index.push({
        id: bundle.pack.id,
        title: bundle.pack.title,
        election: bundle.pack.election,
        updated: bundle.pack.updated,
        review_status: bundle.pack.review_status,
      });
      if (!checkOnly) {
        mkdirSync(OUT_DIR, { recursive: true });
        writeFileSync(join(OUT_DIR, `${bundle.pack.id}.json`), JSON.stringify(bundle));
      }
      const core = bundle.theses.filter((t) => t.core).length;
      console.log(
        `✔ ${bundle.pack.id}: ${bundle.topics.length} Themen, ${bundle.theses.length} Thesen (${core} Kern), ` +
          `${bundle.quiz.length} Quizfragen, ${bundle.parties.length} Parteien`,
      );
      // Trennschärfe: Warnungen (nicht blockierend), vollständiger Bericht mit --report
      const all = discriminationReport(bundle);
      const coreOnly = discriminationReport(bundle, { coreOnly: true });
      const lint = contentLint(bundle);
      if (fullReport) {
        if (lint.length) {
          console.log(`\nRedaktionelle Hinweise (${bundle.pack.id}):`);
          for (const l of lint) console.log(`  ⚠ ${l}`);
        }
        console.log(formatDiscriminationReport(all, `${bundle.pack.id} – alle Thesen`));
        console.log(formatDiscriminationReport(coreOnly, `${bundle.pack.id} – Kernthesen (Express/Gruppe)`));
      } else {
        const n = all.warnings.length + coreOnly.warnings.length;
        if (n) console.warn(`  ⚠ ${n} Trennschärfe-Warnungen – Details: pnpm content:report`);
        if (lint.length) console.warn(`  ⚠ ${lint.length} redaktionelle Hinweise – Details: pnpm content:report`);
      }
    } catch (e) {
      failed = true;
      console.error(`✘ ${e instanceof ContentError ? e.message : (e as Error).stack}`);
    }
  }
  if (!checkOnly && index.length) writeFileSync(join(OUT_DIR, 'index.json'), JSON.stringify(index, null, 2));
  if (failed) process.exit(1);
}

main();
