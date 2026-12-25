/**
 * Themenraum „Gesundheit & Pflege“ (Runde 12): Requisiten, Ambiente und Kamera-Anker.
 *
 * STUB – wird vom Raum-Agent ausgebaut. Regeln (AGENTS.md, Runden 6–8):
 * - Koordinaten lokal zum Raum (x rechts, y hoch, −z tief im Raum; Leinwand bei z ≈ −38.9,
 *   Raumbreite ±6). Requisiten links/rechts der Leinwand (|x| ≈ 2.5–5), nichts vor der Leinwand.
 * - Jede anklickbare Requisite in <HotspotTarget propKey=…> (Schlüssel = `topic.hotspots[].prop`
 *   im YAML) und mit passendem Anker in `GESUNDHEIT_SPEC.hotspots` (Mitte des Objekts).
 * - Szenen-Reaktionen über `useRoomRuntime()` + `inIntroScene(rt, i)` / `isQuizPhase(rt)`.
 */
import { HotspotTarget } from '../shared';
import type { RoomSpec } from '../viewpoints';

export const GESUNDHEIT_SPEC: RoomSpec = {
  quiz: 'placeholder',
  hotspots: {
    placeholder: { point: [-4.3, 1.2, -35.8], distance: 6 },
  },
};

export function GesundheitProps({ color }: { color: string }) {
  return (
    <group>
      <HotspotTarget propKey="placeholder" position={[-4.3, 0, -35.8]} marker={[0, 2.2, 0]}>
        <mesh position={[0, 0.6, 0]}>
          <boxGeometry args={[1.2, 1.2, 1.2]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
      </HotspotTarget>
    </group>
  );
}

export function GesundheitAmbience() {
  return null;
}
