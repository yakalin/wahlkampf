import { describe, expect, it } from 'vitest';
import {
  FRACTION_TO_PARTY,
  aggregateVotesByFraction,
  partyIdForFraction,
  type ApiVote,
} from './import-votes.ts';

const vote = (fraction: string | null, value: string): ApiVote => ({
  vote: value,
  fraction: fraction === null ? null : { label: fraction },
});

describe('partyIdForFraction', () => {
  it('mappt die Fraktionsnamen der API auf Party-IDs', () => {
    expect(partyIdForFraction('CDU/CSU (Bundestag 2025 - 2029)')).toBe('cdu-csu');
    expect(partyIdForFraction('AfD (Bundestag 2025 - 2029)')).toBe('afd');
    expect(partyIdForFraction('SPD (Bundestag 2025 - 2029)')).toBe('spd');
    expect(partyIdForFraction('BÜNDNIS 90/\u00ADDIE GRÜNEN (Bundestag 2025 - 2029)')).toBe('gruene');
    expect(partyIdForFraction('Die Linke (Bundestag 2025 - 2029)')).toBe('linke');
  });

  it('toleriert führendes "Fraktion" und Klammerzusätze', () => {
    expect(partyIdForFraction('Fraktion Die Linke (Bundestag 2025 - 2029)')).toBe('linke');
    expect(partyIdForFraction('CDU/CSU')).toBe('cdu-csu');
  });

  it('liefert null für unbekannte oder fehlende Fraktionen', () => {
    expect(partyIdForFraction('fraktionslos (Bundestag 2025 - 2029)')).toBeNull();
    expect(partyIdForFraction('Piraten')).toBeNull();
    expect(partyIdForFraction(null)).toBeNull();
    expect(partyIdForFraction(undefined)).toBeNull();
    expect(partyIdForFraction('')).toBeNull();
  });

  it('enthält das geforderte Mapping als Konstante', () => {
    expect(FRACTION_TO_PARTY).toEqual({
      'CDU/CSU': 'cdu-csu',
      AfD: 'afd',
      SPD: 'spd',
      'BÜNDNIS 90/DIE GRÜNEN': 'gruene',
      'Die Linke': 'linke',
    });
  });
});

describe('aggregateVotesByFraction', () => {
  it('zählt yes/no/abstain/no_show je Fraktion und ordnet absent zu', () => {
    const result = aggregateVotesByFraction([
      vote('CDU/CSU (Bundestag 2025 - 2029)', 'yes'),
      vote('CDU/CSU (Bundestag 2025 - 2029)', 'yes'),
      vote('CDU/CSU (Bundestag 2025 - 2029)', 'no'),
      vote('CDU/CSU (Bundestag 2025 - 2029)', 'abstain'),
      vote('CDU/CSU (Bundestag 2025 - 2029)', 'no_show'),
      vote('SPD (Bundestag 2025 - 2029)', 'no'),
      vote('SPD (Bundestag 2025 - 2029)', 'no_show'),
      vote('BÜNDNIS 90/\u00ADDIE GRÜNEN (Bundestag 2025 - 2029)', 'yes'),
      vote('Die Linke (Bundestag 2025 - 2029)', 'abstain'),
      vote('AfD (Bundestag 2025 - 2029)', 'no'),
    ]);

    expect(result.unknownFractions).toEqual([]);
    expect(result.results).toEqual({
      'cdu-csu': { yes: 2, no: 1, abstain: 1, absent: 1 },
      afd: { yes: 0, no: 1, abstain: 0, absent: 0 },
      spd: { yes: 0, no: 1, abstain: 0, absent: 1 },
      gruene: { yes: 1, no: 0, abstain: 0, absent: 0 },
      linke: { yes: 0, no: 0, abstain: 1, absent: 0 },
    });
    expect(Object.keys(result.results)).toEqual(['cdu-csu', 'afd', 'spd', 'gruene', 'linke']);
  });

  it('überspringt unbekannte Fraktionen und meldet sie dedupliziert', () => {
    const result = aggregateVotesByFraction([
      vote('fraktionslos (Bundestag 2025 - 2029)', 'yes'),
      vote('fraktionslos (Bundestag 2025 - 2029)', 'no'),
      vote('Piraten', 'abstain'),
      vote(null, 'no_show'),
      vote('SPD (Bundestag 2025 - 2029)', 'yes'),
    ]);

    expect(result.results).toEqual({
      spd: { yes: 1, no: 0, abstain: 0, absent: 0 },
    });
    expect(result.unknownFractions).toEqual([
      '(ohne Fraktion)',
      'Piraten',
      'fraktionslos (Bundestag 2025 - 2029)',
    ]);
  });

  it('liefert leere Ergebnisse bei leerer Stimmliste', () => {
    expect(aggregateVotesByFraction([])).toEqual({ results: {}, unknownFractions: [] });
  });

  it('ignoriert unerwartete Abstimmungswerte', () => {
    const result = aggregateVotesByFraction([
      vote('SPD (Bundestag 2025 - 2029)', 'yes'),
      vote('SPD (Bundestag 2025 - 2029)', 'maybe'),
    ]);
    expect(result.results.spd).toEqual({ yes: 1, no: 0, abstain: 0, absent: 0 });
  });
});
