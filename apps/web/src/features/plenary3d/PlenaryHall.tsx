/**
 * Gemeinsamer, an den echten Plenarsaal angelehnter Saal – PLATZHALTER.
 * Wird vom Plenarsaal-Agent ersetzt; Props bleiben stabil:
 *  - quality: 'high' | 'low'
 *  - ring: Boxring in der Mitte anzeigen (Showdown) – in der Tour optional
 */
import { PlenaryHall as LegacyHall } from '../showdown3d/PlenaryHall';

export interface PlenaryHallProps {
  quality: 'high' | 'low';
  ring?: boolean;
}

export function PlenaryHall({ quality }: PlenaryHallProps) {
  return <LegacyHall quality={quality} />;
}
