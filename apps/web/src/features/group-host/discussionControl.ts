/**
 * Runde 12: Gestufte Diskussion im Gruppenmodus (reine Host-Anzeige, kein Server-Zustand).
 *
 * Die Diskussionsphase wird in Unterschritte zerlegt, die der Host mit derselben Taste
 * durchblättert wie das Intro (`routes/Host.tsx`):
 *  - offen: Leitfrage → Argumentpaare (je Taste ein Pro/Contra-Paar) → ggf. Rollenkarten
 *  - Positionslinie: Linie im Raum → Argumentpaare → ggf. Rollenkarten
 *  - Perspektivwechsel: Rollenkarten → Leitfrage → Argumentpaare
 *
 * Überwältigungsverbot: Argumente erscheinen nie erst eine ganze Seite. Welche Seite im Paar
 * zuerst/links steht, hängt deterministisch von Session-Code + These ab (gleicher Seed →
 * gleiche Reihenfolge, über Thesen wechselnd). Bei ungleich vielen Argumenten folgen die
 * übrigen der längeren Seite am Ende in einem eigenen Schritt.
 */
import type { Distribution } from '@wk/matching';
import { distKey, type HostAggregate, type SessionOptions } from '@wk/protocol';

export type DiscussionMethod = SessionOptions['discussionMethod'];

export interface DiscussionMethodOption {
  value: DiscussionMethod;
  /** Ausgeschriebener Name (Setup, Erklärungen) */
  label: string;
  /** Kurzer Name für Umschalter und Lobbyzeile */
  short: string;
  hint: string;
  /** Zusatzhinweis, z. B. Platzbedarf im Raum */
  roomHint?: string;
}

export const DISCUSSION_METHODS: readonly DiscussionMethodOption[] = [
  {
    value: 'open',
    label: 'Offene Diskussion',
    short: 'Offen',
    hint: 'Leitfrage, dann Pro und Contra paarweise im Wechsel – zum Schluss ggf. Rollenkarten.',
  },
  {
    value: 'line',
    label: 'Positionslinie',
    short: 'Positionslinie',
    hint: 'Im Raum zwischen „Stimme voll zu“ und „Stimme gar nicht zu“ aufstellen, danach die Argumente.',
    roomHint: 'Braucht Platz im Raum – für Online-Seminare ungeeignet.',
  },
  {
    value: 'perspectives',
    label: 'Perspektivwechsel',
    short: 'Rollen',
    hint: 'Beginnt mit Rollenkarten (auch auf den Handys), dann Leitfrage und Argumente.',
  },
];

export function discussionMethodLabel(method: DiscussionMethod | undefined): string {
  return DISCUSSION_METHODS.find((m) => m.value === method)?.short ?? 'Offen';
}

/* ------------------------------------------------------------------ */
/* Seed / Reihenfolge                                                   */
/* ------------------------------------------------------------------ */

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Welche Seite steht im Paar zuerst/links? Stabil aus Session-Code + These abgeleitet,
 * damit dieselbe These im selben Durchlauf gleich bleibt und verschiedene Thesen wechseln.
 */
export function discussionFirstSide(sessionCode: string, thesisId: string): 'pro' | 'contra' {
  return fnv1a(`${sessionCode.toUpperCase()}:${thesisId}`) % 2 === 0 ? 'pro' : 'contra';
}

/* ------------------------------------------------------------------ */
/* Plan (Unterschritte)                                                 */
/* ------------------------------------------------------------------ */

export interface RevealedArgument {
  side: 'pro' | 'contra';
  index: number;
}

export type DiscussionStep =
  | { kind: 'question' }
  | { kind: 'line' }
  | { kind: 'perspectives' }
  | { kind: 'arguments'; reveal: RevealedArgument[] };

export interface DiscussionPlan {
  method: DiscussionMethod;
  /** Seite, die pro Paar zuerst/links steht (per Seed gewechselt) */
  firstSide: 'pro' | 'contra';
  steps: DiscussionStep[];
  argumentStepCount: number;
  proCount: number;
  contraCount: number;
}

export interface DiscussionPlanInput {
  method: DiscussionMethod;
  sessionCode: string;
  thesisId: string;
  hasPerspectives: boolean;
  proCount: number;
  contraCount: number;
}

function buildArgumentSteps(
  proCount: number,
  contraCount: number,
  firstSide: 'pro' | 'contra',
): Array<Extract<DiscussionStep, { kind: 'arguments' }>> {
  const steps: Array<Extract<DiscussionStep, { kind: 'arguments' }>> = [];
  const pairs = Math.min(proCount, contraCount);
  for (let i = 0; i < pairs; i++) {
    const pro: RevealedArgument = { side: 'pro', index: i };
    const contra: RevealedArgument = { side: 'contra', index: i };
    steps.push({
      kind: 'arguments',
      // Reihenfolge im Schritt = Lese-/Einblendreihenfolge: zuerst die Seed-Seite
      reveal: firstSide === 'pro' ? [pro, contra] : [contra, pro],
    });
  }
  const rest: RevealedArgument[] = [];
  for (let i = pairs; i < proCount; i++) rest.push({ side: 'pro', index: i });
  for (let i = pairs; i < contraCount; i++) rest.push({ side: 'contra', index: i });
  if (rest.length > 0) {
    // Bei ungleicher Anzahl stehen die übrigen Argumente der längeren Seite am Ende.
    steps.push({ kind: 'arguments', reveal: rest });
  }
  return steps;
}

export function buildDiscussionPlan(input: DiscussionPlanInput): DiscussionPlan {
  const firstSide = discussionFirstSide(input.sessionCode, input.thesisId);
  const argumentSteps = buildArgumentSteps(input.proCount, input.contraCount, firstSide);
  const steps: DiscussionStep[] = [];
  const questionStep: DiscussionStep = { kind: 'question' };
  const lineStep: DiscussionStep = { kind: 'line' };
  const perspectivesStep: DiscussionStep = { kind: 'perspectives' };

  if (input.method === 'line') {
    steps.push(lineStep, ...argumentSteps);
    if (input.hasPerspectives) steps.push(perspectivesStep);
  } else if (input.method === 'perspectives' && input.hasPerspectives) {
    steps.push(perspectivesStep, questionStep, ...argumentSteps);
  } else {
    // Offen – und Perspektivwechsel ohne Rollenkarten fällt auf die offene Reihenfolge zurück.
    steps.push(questionStep, ...argumentSteps);
    if (input.hasPerspectives) steps.push(perspectivesStep);
  }

  return {
    method: input.method,
    firstSide,
    steps,
    argumentStepCount: argumentSteps.length,
    proCount: input.proCount,
    contraCount: input.contraCount,
  };
}

export interface RevealedArguments {
  pro: number[];
  contra: number[];
}

/** Welche Pro-/Contra-Argumente sind bis zum angegebenen Unterschritt sichtbar? */
export function revealedArguments(
  plan: DiscussionPlan,
  stepIndex: number,
  allShown = false,
): RevealedArguments {
  if (allShown) {
    return {
      pro: Array.from({ length: plan.proCount }, (_, i) => i),
      contra: Array.from({ length: plan.contraCount }, (_, i) => i),
    };
  }
  const pro: number[] = [];
  const contra: number[] = [];
  const last = Math.min(plan.steps.length - 1, Math.max(0, stepIndex));
  for (let i = 0; i <= last; i++) {
    const step = plan.steps[i];
    if (!step || step.kind !== 'arguments') continue;
    for (const item of step.reveal) {
      if (item.side === 'pro') pro.push(item.index);
      else contra.push(item.index);
    }
  }
  pro.sort((a, b) => a - b);
  contra.sort((a, b) => a - b);
  return { pro, contra };
}

/* ------------------------------------------------------------------ */
/* Verteilungs-Erinnerung (k-Anonymität)                                */
/* ------------------------------------------------------------------ */

/**
 * Mini-Erinnerung an die Verteilung aus der Reveal-Phase. Nach einer zweiten Runde
 * (Revote) gilt die neue Verteilung; unterdrückte Einträge (`suppressed`) liefern `null`,
 * damit kein Balken erscheint, der Rückschlüsse erlauben könnte.
 */
export function discussionDistribution(
  aggregate: HostAggregate | null | undefined,
  thesisId: string,
): Distribution | null {
  if (!aggregate) return null;
  const entry =
    aggregate.distributions[distKey(thesisId, 2)] ??
    aggregate.distributions[distKey(thesisId, 1)];
  if (!entry || entry.suppressed) return null;
  return entry.data;
}

/* ------------------------------------------------------------------ */
/* Controller (wie hostIntroController)                                 */
/* ------------------------------------------------------------------ */

export interface DiscussionController {
  /** Nächster Unterschritt; `false` = letzter erreicht oder „Alles zeigen“ aktiv → Session weiter */
  next(): boolean;
  /** Einen Unterschritt zurück; `false` = schon am Anfang (und Übersicht nicht aktiv) */
  prev(): boolean;
  /** Alles auf einmal zeigen – der nächste Tastendruck schaltet die Session weiter */
  showAll(): void;
}

export const hostDiscussionController: { current: DiscussionController | null } = {
  current: null,
};
