/**
 * Runde 10: Auswahl (Quelle + Bereich) der 3D-Gruppenauswertung im Host.
 *
 * Die Auswertungs-Panels (HostPlenarySummary) und die Sitzfärbung im Plenarsaal
 * (useHostWorld) müssen dieselbe Quelle und denselben Bereich (Gesamt / Raum)
 * verwenden. Da die Host-Route (`routes/Host.tsx`) unverändert bleibt und
 * `useHostWorld` dort ohne Argumente aufgerufen wird, teilen sich beide diesen
 * kleinen Zustand. Standard: Wahlprogramm · Gesamt (entspricht dem bisherigen
 * Verhalten); außerhalb der Summary setzt HostSummary die Auswahl zurück.
 */
import { create } from 'zustand';
import type { GroupPartyMatch } from '@wk/matching';

export type HostSummarySource = 'program' | 'votes';
export const HOST_TOTAL_SCOPE = 'total';

export interface HostSummarySelection {
  source: HostSummarySource;
  scopeId: string;
}

interface HostSummarySelectionStore extends HostSummarySelection {
  setSource(source: HostSummarySource): void;
  setScope(scopeId: string): void;
  reset(): void;
}

export const useHostSummarySelection = create<HostSummarySelectionStore>((set) => ({
  source: 'program',
  scopeId: HOST_TOTAL_SCOPE,
  setSource: (source) => set({ source }),
  setScope: (scopeId) => set({ scopeId }),
  reset: () => set({ source: 'program', scopeId: HOST_TOTAL_SCOPE }),
}));

export interface ScopedGroupMatch {
  partyId: string;
  /** 0–100 oder null (keine vergleichbaren Antworten im Bereich) */
  percent: number | null;
}

/** Prozentwert einer Gruppen-Partei im gewählten Bereich (Gesamt oder Raum). */
export function groupScopePercent(match: GroupPartyMatch, scopeId: string): number | null {
  if (scopeId === HOST_TOTAL_SCOPE) return match.percent;
  return match.byTopic[scopeId] ?? null;
}

/**
 * Sortiert die Gruppenwerte nach Übereinstimmung absteigend (null zuletzt,
 * Gleichstand alphabetisch nach Parteiname). Reihenfolge = Sitzblock-Reihenfolge.
 */
export function scopeGroupMatches(
  matches: ReadonlyArray<GroupPartyMatch>,
  scopeId: string,
  nameOf: (partyId: string) => string,
): ScopedGroupMatch[] {
  return matches
    .map((match) => ({ partyId: match.partyId, percent: groupScopePercent(match, scopeId) }))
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

/** Mindestens eine Partei hat im Raum einen vergleichbaren Gruppenwert. */
export function groupTopicComparable(matches: ReadonlyArray<GroupPartyMatch>, topicId: string): boolean {
  return matches.some((match) => groupScopePercent(match, topicId) !== null);
}
