/**
 * Zufällige Rollenkarte fürs Handy in der Diskussionsphase.
 * Rein clientseitig aus Teilnehmer-ID + These abgeleitet – kein Server-Zustand und keine
 * Verknüpfung mit Meinungsantworten.
 */
import type { Perspective } from '@wk/content-schema';

/** Kleiner stabiler String-Hash (FNV-1a, 32 Bit): gleicher Seed → gleiche Rolle. */
export function stableHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function pickPerspective<T extends Pick<Perspective, 'role'>>(
  participantId: string,
  thesisId: string,
  perspectives: readonly T[],
): T | null {
  if (perspectives.length === 0) return null;
  return perspectives[stableHash(`${participantId}:${thesisId}`) % perspectives.length] ?? null;
}
