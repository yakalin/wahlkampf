/**
 * Runde 10: Teilnehmende der Gruppen-Lobby als Figuren auf dem Vorplatz (mit Namen über dem Kopf).
 * Liest `useWorld().crowd` (nur in der Lobby gefüllt). STUB – wird ausgebaut.
 */
import type { WorldQuality } from './store';
import { useWorld } from './store';

export function LobbyCrowd({ quality }: { quality: WorldQuality }) {
  const crowd = useWorld((s) => s.crowd);
  void quality;
  if (crowd.length === 0) return null;
  return null;
}
