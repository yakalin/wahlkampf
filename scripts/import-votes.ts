/**
 * Importiert namentliche Abstimmungen aus der öffentlichen API von abgeordnetenwatch.de.
 *
 *   pnpm tsx scripts/import-votes.ts --list [--search <text>]
 *   pnpm tsx scripts/import-votes.ts --poll <id> [--poll <id> ...] --pack btw2025
 *
 * Die Dateien landen bewusst als Entwurf unter content/imports/<pack>/votes/ bzw. sources/
 * und werden nicht direkt in ein Content-Pack geschrieben. Die Redaktion prüft sie und
 * verschiebt sie manuell nach content/packs/<pack>/ (siehe docs/IMPORT-ABSTIMMUNGEN.md).
 *
 * API-Dokumentation: https://www.abgeordnetenwatch.de/api
 * Die Daten stehen unter CC0 1.0 zur Verfügung.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stringify } from 'yaml';
import {
  SourceSchema,
  VoteSchema,
  type Source,
  type Vote,
  type VoteResult,
} from '@wk/content-schema';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API_BASE = 'https://api.abgeordnetenwatch.de/api/v2';
const USER_AGENT = 'plenum-content-import';
/** Fair-Use: höchstens ein Request pro Sekunde; wir bleiben mit 300 ms Abstand deutlich darunter. */
const REQUEST_DELAY_MS = 300;
const PAGE_SIZE = 500;

/* ------------------------------------------------------------------ */
/* API-Typen & HTTP-Zugriff                                            */
/* ------------------------------------------------------------------ */

interface ApiResultMeta {
  count?: number | null;
  total?: number | null;
  range_start?: number;
  range_end?: number;
  entity_id?: string;
  entity_type?: string;
}

interface ApiListResponse<T> {
  status?: string;
  status_message?: string;
  meta?: { result?: ApiResultMeta };
  data: T[];
}

interface ApiItemResponse<T> {
  status?: string;
  status_message?: string;
  meta?: { result?: ApiResultMeta };
  data: T | T[] | null;
}

export interface ParliamentPeriod {
  id: number;
  label?: string;
  type?: string;
  start_date_period?: string | null;
  end_date_period?: string | null;
}

export interface Poll {
  id: number;
  label: string;
  field_poll_date: string;
  abgeordnetenwatch_url?: string;
  field_legislature?: { id: number; label?: string } | null;
}

export interface ApiVote {
  vote: string;
  fraction?: { id?: number; label?: string | null } | null;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

let lastRequestAt = 0;

async function throttle(): Promise<void> {
  const wait = lastRequestAt + REQUEST_DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
}

function buildUrl(
  path: string,
  params: Record<string, string>,
  range?: { start: number; end: number },
): URL {
  const url = new URL(`${API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  if (range) {
    url.searchParams.set('range_start', String(range.start));
    url.searchParams.set('range_end', String(range.end));
  }
  return url;
}

async function getJson<T>(url: URL): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    await throttle();
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      });
    } catch (e) {
      throw new Error(`Netzwerkfehler bei ${url.href}: ${(e as Error).message}`);
    }
    if (res.status === 429 && attempt < 2) {
      console.warn('Rate-Limit erreicht (HTTP 429) – warte 60 Sekunden …');
      await sleep(60_000);
      continue;
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(
        `API-Anfrage fehlgeschlagen (HTTP ${res.status}) für ${url.href}` +
          (text ? `: ${text.slice(0, 300)}` : ''),
      );
    }
    return (await res.json()) as T;
  }
}

/** Holt eine Liste vollständig unter Beachtung von range_start/range_end und total. */
async function fetchAll<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
  const items: T[] = [];
  let start = 0;
  for (;;) {
    const url = buildUrl(path, params, { start, end: start + PAGE_SIZE });
    const json = await getJson<ApiListResponse<T>>(url);
    if (json.status && json.status !== 'ok') {
      throw new Error(`API-Fehler bei ${path}: ${json.status_message ?? json.status}`);
    }
    const page = Array.isArray(json.data) ? json.data : [];
    items.push(...page);
    const total = json.meta?.result?.total ?? Number.POSITIVE_INFINITY;
    const rangeEnd = json.meta?.result?.range_end;
    if (page.length === 0 || items.length >= total) break;
    const nextStart = Math.max(rangeEnd ?? start + page.length, start + page.length);
    if (nextStart <= start) break;
    start = nextStart;
  }
  return items;
}

async function fetchPoll(id: string): Promise<Poll> {
  const url = buildUrl(`/polls/${encodeURIComponent(id)}`, {});
  const json = await getJson<ApiItemResponse<Poll>>(url);
  if (json.status && json.status !== 'ok') {
    throw new Error(`API-Fehler bei Abstimmung ${id}: ${json.status_message ?? json.status}`);
  }
  const raw = json.data;
  const poll = Array.isArray(raw) ? raw[0] : raw;
  if (!poll) throw new Error(`Abstimmung ${id} wurde nicht gefunden.`);
  return poll;
}

async function findBundestagPeriod2025(): Promise<ParliamentPeriod> {
  const periods = await fetchAll<ParliamentPeriod>('/parliament-periods', {
    parliament: '5',
    type: 'legislature',
  });
  const period =
    periods.find(
      (p) => p.type === 'legislature' && /2025\s*[-–]\s*2029/.test(p.label ?? ''),
    ) ??
    periods.find(
      (p) =>
        p.type === 'legislature' &&
        (p.start_date_period ?? '').startsWith('2025') &&
        (p.end_date_period ?? '').startsWith('2029'),
    );
  if (!period) {
    throw new Error('Parlamentsperiode „Bundestag 2025–2029“ konnte nicht ermittelt werden.');
  }
  return period;
}

/* ------------------------------------------------------------------ */
/* Fraktions-Mapping & Aggregation (rein, testbar)                     */
/* ------------------------------------------------------------------ */

/** Mapping Fraktionsname (abgeordnetenwatch.de) → Party-ID im Content-Pack. */
export const FRACTION_TO_PARTY: Readonly<Record<string, string>> = {
  'CDU/CSU': 'cdu-csu',
  AfD: 'afd',
  SPD: 'spd',
  'BÜNDNIS 90/DIE GRÜNEN': 'gruene',
  'Die Linke': 'linke',
};

/** Reihenfolge der Parteien in der YAML-Datei. */
export const PARTY_ORDER = ['cdu-csu', 'afd', 'spd', 'gruene', 'linke'] as const;

function normalizeFractionName(label: string): string {
  return label
    // Weiche Trennzeichen/Zero-Width-Zeichen (die API liefert z. B. "90/\u00ADDIE")
    .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, '')
    // Klammerzusatz wie "(Bundestag 2025 - 2029)" entfernen
    .replace(/\s*\([^)]*\)\s*$/, '')
    // Optionales führendes "Fraktion"
    .replace(/^\s*Fraktion\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const NORMALIZED_FRACTION_LOOKUP: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(FRACTION_TO_PARTY).map(([name, party]) => [normalizeFractionName(name), party]),
);

export function partyIdForFraction(label: string | null | undefined): string | null {
  if (!label) return null;
  const normalized = normalizeFractionName(label);
  return NORMALIZED_FRACTION_LOOKUP[normalized] ?? null;
}

export interface AggregatedVotes {
  /** Ergebnis je Party-ID im Format von VoteResultSchema */
  results: Record<string, VoteResult>;
  /** Fraktionsnamen, die nicht gemappt werden konnten (übersprungen) */
  unknownFractions: string[];
}

/**
 * Aggregiert einzelne Stimmen (API-Votes) je Fraktion zu yes/no/abstain/absent.
 * Unbekannte Fraktionen werden übersprungen und in `unknownFractions` gemeldet.
 */
export function aggregateVotesByFraction(votes: readonly ApiVote[]): AggregatedVotes {
  const byParty: Record<string, VoteResult> = {};
  const unknown = new Set<string>();

  for (const raw of votes) {
    const label = raw.fraction?.label ?? '(ohne Fraktion)';
    const partyId = partyIdForFraction(raw.fraction?.label);
    if (!partyId) {
      unknown.add(label);
      continue;
    }
    const entry = (byParty[partyId] ??= { yes: 0, no: 0, abstain: 0, absent: 0 });
    switch (raw.vote) {
      case 'yes':
        entry.yes++;
        break;
      case 'no':
        entry.no++;
        break;
      case 'abstain':
        entry.abstain++;
        break;
      case 'no_show':
        entry.absent++;
        break;
      default:
        // Unerwartete Werte nicht als Stimme zählen
        break;
    }
  }

  // Deterministische Reihenfolge: bekannte Parteien zuerst, dann ggf. weitere.
  const results: Record<string, VoteResult> = {};
  for (const party of PARTY_ORDER) {
    const entry = byParty[party];
    if (entry) results[party] = entry;
  }
  for (const [party, entry] of Object.entries(byParty)) {
    if (!(party in results)) results[party] = entry;
  }

  return { results, unknownFractions: [...unknown].sort() };
}

/* ------------------------------------------------------------------ */
/* CLI                                                                 */
/* ------------------------------------------------------------------ */

const PACK_ID_REGEX = /^[a-z0-9][a-z0-9-]*$/;
const USAGE = `Verwendung:
  pnpm tsx scripts/import-votes.ts --list [--search <text>]
  pnpm tsx scripts/import-votes.ts --poll <id> [--poll <id> ...] --pack <pack>

Beispiele:
  pnpm tsx scripts/import-votes.ts --list --search Klima
  pnpm tsx scripts/import-votes.ts --poll 6844 --poll 6846 --pack btw2025

Importierte Dateien landen unter content/imports/<pack>/votes/ und .../sources/.
Sie sind Entwürfe und müssen redaktionell geprüft und manuell ins Pack verschoben werden.`;

interface CliArgs {
  list: boolean;
  search?: string;
  pollIds: string[];
  pack?: string;
}

function valueForOption(arg: string, name: string, argv: string[], index: number): {
  value: string;
  nextIndex: number;
} {
  const eq = arg.indexOf('=');
  if (eq !== -1) {
    const value = arg.slice(eq + 1);
    if (!value) throw new Error(`${name} erwartet einen Wert.`);
    return { value, nextIndex: index };
  }
  const value = argv[index + 1];
  if (value === undefined || value.startsWith('--')) {
    throw new Error(`${name} erwartet einen Wert.`);
  }
  return { value, nextIndex: index + 1 };
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { list: false, pollIds: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg === '--list') {
      args.list = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === '--search' || arg.startsWith('--search=')) {
      const { value, nextIndex } = valueForOption(arg, '--search', argv, i);
      args.search = value;
      i = nextIndex;
    } else if (arg === '--poll' || arg.startsWith('--poll=')) {
      const { value, nextIndex } = valueForOption(arg, '--poll', argv, i);
      if (!/^\d+$/.test(value)) throw new Error(`--poll erwartet eine numerische ID, erhalten: "${value}"`);
      args.pollIds.push(value);
      i = nextIndex;
    } else if (arg === '--pack' || arg.startsWith('--pack=')) {
      const { value, nextIndex } = valueForOption(arg, '--pack', argv, i);
      args.pack = value;
      i = nextIndex;
    } else {
      throw new Error(`Unbekanntes Argument: ${arg}\n\n${USAGE}`);
    }
  }
  return args;
}

function publicPollUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  return url.replace(
    /^https?:\/\/api\.abgeordnetenwatch\.de\//,
    'https://www.abgeordnetenwatch.de/',
  );
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

async function listPolls(search?: string): Promise<void> {
  const period = await findBundestagPeriod2025();
  const polls = await fetchAll<Poll>('/polls', {
    field_legislature: String(period.id),
    sort_by: 'field_poll_date',
    sort_direction: 'desc',
  });
  const needle = search?.trim().toLowerCase();
  const filtered = needle
    ? polls.filter((p) => p.label.toLowerCase().includes(needle))
    : polls;
  for (const poll of filtered) {
    console.log(`${poll.id}\t${poll.field_poll_date}\t${poll.label.trim()}`);
  }
  console.error(
    `${filtered.length} Abstimmung(en) in Periode ${period.id}` +
      ` (${period.label ?? 'unbekannt'})` +
      (needle ? ` mit Suchbegriff "${search}"` : '') +
      '.',
  );
}

function toYaml(doc: unknown): string {
  return stringify(doc, { lineWidth: 0 });
}

async function importPolls(pack: string, pollIds: string[]): Promise<void> {
  if (!PACK_ID_REGEX.test(pack)) {
    throw new Error(`Ungültige Pack-ID "${pack}" (erlaubt: Kleinbuchstaben, Ziffern, Bindestriche).`);
  }
  const period = await findBundestagPeriod2025();
  const votesDir = join(ROOT, 'content', 'imports', pack, 'votes');
  const sourcesDir = join(ROOT, 'content', 'imports', pack, 'sources');
  mkdirSync(votesDir, { recursive: true });
  mkdirSync(sourcesDir, { recursive: true });

  let imported = 0;
  for (const pollId of pollIds) {
    const poll = await fetchPoll(pollId);
    const pollPeriodId = poll.field_legislature?.id;
    if (pollPeriodId !== undefined && pollPeriodId !== period.id) {
      console.warn(
        `⚠ Abstimmung ${poll.id} gehört zu Parlamentsperiode ${pollPeriodId},` +
          ` nicht zu ${period.id} (${period.label ?? 'Bundestag 2025–2029'}). Import erfolgt trotzdem.`,
      );
    }

    const rawVotes = await fetchAll<ApiVote>('/votes', { poll: String(poll.id) });
    const { results, unknownFractions } = aggregateVotesByFraction(rawVotes);
    for (const fraction of unknownFractions) {
      console.warn(
        `⚠ Unbekannte Fraktion "${fraction}" bei Abstimmung ${poll.id} – Stimmen übersprungen.`,
      );
    }

    const title = poll.label.trim();
    const url = publicPollUrl(poll.abgeordnetenwatch_url);
    const voteId = `bt-${poll.id}`;
    const sourceId = `aw-poll-${poll.id}`;

    const vote: Vote = VoteSchema.parse({
      id: voteId,
      title,
      date: poll.field_poll_date,
      ...(url ? { url } : {}),
      source: sourceId,
      results,
    });
    const source: Source = SourceSchema.parse({
      id: sourceId,
      title: `abgeordnetenwatch.de: ${title}`,
      publisher: 'abgeordnetenwatch.de',
      ...(url ? { url } : {}),
      published: poll.field_poll_date,
      accessed: todayIsoDate(),
    });

    writeFileSync(join(votesDir, `${voteId}.yaml`), toYaml(vote), 'utf8');
    writeFileSync(join(sourcesDir, `${sourceId}.yaml`), toYaml(source), 'utf8');

    const summary = Object.entries(vote.results)
      .map(([party, r]) => `${party} ${r.yes}/${r.no}/${r.abstain}/${r.absent}`)
      .join(', ');
    console.log(
      `✔ ${voteId}: ${title} (${poll.field_poll_date}, ${rawVotes.length} Einzelstimmen)` +
        ` → content/imports/${pack}/votes/${voteId}.yaml` +
        (summary ? `\n   ${summary} (ja/nein/enthaltung/abwesend)` : ''),
    );
    imported++;
  }

  console.error(
    `\n${imported} Abstimmung(en) als Entwurf importiert. Bitte redaktionell prüfen` +
      ` und manuell nach content/packs/${pack}/ verschieben – siehe docs/IMPORT-ABSTIMMUNGEN.md.`,
  );
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<void> {
  const args = parseArgs(argv);
  if (args.list) {
    await listPolls(args.search);
    return;
  }
  if (args.pollIds.length === 0) {
    throw new Error(
      'Bitte --list [--search <text>] oder --poll <id> [--poll <id> …] --pack <pack> angeben.\n\n' +
        USAGE,
    );
  }
  if (!args.pack) {
    throw new Error(
      'Für den Import ist --pack <pack> erforderlich (z. B. --pack btw2025).\n\n' + USAGE,
    );
  }
  await importPolls(args.pack, args.pollIds);
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  main().catch((err: unknown) => {
    console.error(`Fehler: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
