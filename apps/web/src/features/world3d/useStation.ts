import { useSetStation } from './transition';
import type { Station } from './store';

/**
 * Setzt die Kamera-Station der 3D-Welt, solange die aufrufende Route gemountet ist.
 * Bei einem Wechsel startet die Station eine choreografierte Kamerafahrt (sofern 3D aktiv);
 * im 2D-Fallback wird sie sofort gesetzt.
 */
export function useStation(station: Station) {
  useSetStation(station);
}
