import { describe, expect, it } from 'vitest';
import type { Perspective } from '@wk/content-schema';
import { pickPerspective, stableHash } from './perspective';

const PERSPECTIVES: Perspective[] = [
  { role: 'Rolle A', prompt: 'Frage A' },
  { role: 'Rolle B', prompt: 'Frage B' },
  { role: 'Rolle C', prompt: 'Frage C' },
];

describe('Rollenkarte fürs Handy', () => {
  it('wählt deterministisch aus Teilnehmer-ID + These', () => {
    const a = pickPerspective('p-1', 'migration-01', PERSPECTIVES);
    expect(a).toBe(pickPerspective('p-1', 'migration-01', PERSPECTIVES));
    expect(PERSPECTIVES).toContain(a);
  });

  it('verteilt Rollen über mehrere Personen und Thesen', () => {
    const roles = new Set<string>();
    for (let i = 0; i < 20; i++) roles.add(pickPerspective(`p-${i}`, 'migration-01', PERSPECTIVES)!.role);
    expect(roles.size).toBeGreaterThan(1);
  });

  it('liefert ohne Rollen null und hasht stabil', () => {
    expect(pickPerspective('p-1', 'these', [])).toBeNull();
    expect(stableHash('abc')).toBe(stableHash('abc'));
    expect(stableHash('abc')).not.toBe(stableHash('abd'));
  });
});
