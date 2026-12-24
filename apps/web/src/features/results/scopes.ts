/**
 * Hilfsfunktionen für die Raum-/Gesamt-Umschaltung der Auswertung (Reveal im Plenarsaal).
 * Die eigentliche Matching-Formel bleibt unverändert in @wk/matching – hier werden nur
 * die bereits berechneten PartyMatch-Werte je Raum aufbereitet (`byTopic`) bzw. in eine
 * SeatColoring-Struktur für den Plenarsaal übersetzt.
 */
import type { Answers, ContentBundle } from '@wk/content-schema';
import type { PartyMatch } from '@wk/matching';
import type { SeatColoring } from '../plenary3d/seating';

export const TOTAL_SCOPE = 'total';

export interface ScopeOption {
  id: string;
  label: string;
  /** Anzahl beantworteter Thesen dieses Raums (bei 'total': insgesamt) */
  answered: number;
  /** mind. eine Partei hat für diesen Raum einen vergleichbaren Wert */
  comparable: boolean;
  disabled: boolean;
  disabledReason?: string;
}

export interface ScopedMatch {
  partyId: string;
  /** 0–100 oder null (keine vergleichbaren Thesen/Positionen) */
  percent: number | null;
  match: PartyMatch;
}

/** 0–100 für Gesamt oder ein Thema (aus dem bereits berechneten Match). */
export function scopePercent(match: PartyMatch, topicId: string | null): number | null {
  if (topicId === null) return match.percent;
  return match.byTopic[topicId]?.percent ?? null;
}

/** Anzahl beantworteter Thesen je Raum (über die Thesen-Zuordnung des Content-Bundles). */
export function answeredByTopic(
  bundle: Pick<ContentBundle, 'topics' | 'theses'>,
  answers: Answers,
): Record<string, number> {
  const topicOfThesis = new Map(bundle.theses.map((t) => [t.id, t.topic]));
  const out: Record<string, number> = {};
  for (const topic of bundle.topics) out[topic.id] = 0;
  for (const [thesisId, value] of Object.entries(answers)) {
    if (value === null || value === undefined) continue;
    const topicId = topicOfThesis.get(thesisId);
    if (topicId && topicId in out) out[topicId] = (out[topicId] ?? 0) + 1;
  }
  return out;
}

/**
 * Optionen für die Umschaltleiste „Gesamt | Raum …“. Räume ohne beantwortete Thesen
 * (oder ohne vergleichbare Parteipositionen) werden deaktiviert.
 */
export function buildScopeOptions(
  bundle: Pick<ContentBundle, 'topics' | 'theses'>,
  answers: Answers,
  matches: ReadonlyArray<PartyMatch>,
): ScopeOption[] {
  const counts = answeredByTopic(bundle, answers);
  const totalAnswered = Object.values(answers).filter((v) => v !== null && v !== undefined).length;
  const options: ScopeOption[] = [
    {
      id: TOTAL_SCOPE,
      label: 'Gesamt',
      answered: totalAnswered,
      comparable: matches.some((m) => m.percent !== null),
      disabled: false,
    },
  ];
  for (const topic of bundle.topics) {
    const answered = counts[topic.id] ?? 0;
    const comparable = matches.some((m) => scopePercent(m, topic.id) !== null);
    const disabled = answered === 0 || !comparable;
    const disabledReason =
      answered === 0
        ? 'Noch keine Thesen in diesem Raum beantwortet'
        : !comparable
          ? 'Keine vergleichbaren Parteipositionen in diesem Raum'
          : undefined;
    options.push({
      id: topic.id,
      label: topic.title,
      answered,
      comparable,
      disabled,
      ...(disabledReason ? { disabledReason } : {}),
    });
  }
  return options;
}

/**
 * Sortiert Parteien nach Übereinstimmung im gewählten Bereich absteigend
 * (null zuletzt, Gleichstand alphabetisch nach Name). Reihenfolge = Blockreihenfolge links→rechts.
 */
export function rankMatchesByScope(
  matches: ReadonlyArray<PartyMatch>,
  topicId: string | null,
  nameOf: (partyId: string) => string,
): ScopedMatch[] {
  return matches
    .map((match) => ({
      partyId: match.partyId,
      percent: scopePercent(match, topicId),
      match,
    }))
    .sort((a, b) => {
      const pa = a.percent;
      const pb = b.percent;
      if (pa === null && pb === null) return nameOf(a.partyId).localeCompare(nameOf(b.partyId), 'de');
      if (pa === null) return 1;
      if (pb === null) return -1;
      if (pb !== pa) return pb - pa;
      return nameOf(a.partyId).localeCompare(nameOf(b.partyId), 'de');
    });
}

/**
 * Baut die SeatColoring-Struktur: Reihenfolge wie `rankMatchesByScope` (größter Block links),
 * Anteil = Übereinstimmung in % (wird in der Halle auf 100 % normiert). Ohne vergleichbare
 * Partei → null (neutrale Abgeordnete).
 */
export function coloringFromScope(
  key: string,
  items: ReadonlyArray<{ partyId: string; color: string; percent: number | null }>,
): SeatColoring | null {
  const parties = items
    .filter(
      (item): item is { partyId: string; color: string; percent: number } =>
        item.percent !== null && Number.isFinite(item.percent),
    )
    .map((item) => ({
      partyId: item.partyId,
      color: item.color,
      share: Math.max(0, item.percent),
    }));
  if (parties.length === 0) return null;
  return { key, parties };
}
