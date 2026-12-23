import { useEffect } from 'react';
import { useWorld, type Station } from './store';

/** Setzt die Kamera-Station der 3D-Welt, solange die aufrufende Route gemountet ist. */
export function useStation(station: Station) {
  const setStation = useWorld((s) => s.setStation);
  const key = JSON.stringify(station);
  useEffect(() => {
    setStation(JSON.parse(key) as Station);
  }, [key, setStation]);
}
