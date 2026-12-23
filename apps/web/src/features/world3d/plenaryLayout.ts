/**
 * Layout des Plenarsaals in Weltkoordinaten.
 *
 * Der Plenarsaal liegt rechts neben der Eingangshalle und ist lokal um -90° gedreht:
 * lokale Tiefe (-z) zeigt in Weltrichtung +x. Ring, Bühne und Kamera-Presets werden hier
 * zentral exportiert, damit die Showdown-3D-Bühne (features/showdown3d) ihren Ring exakt
 * auf die freie Fläche in der Saalmitte setzen kann.
 */

export type Vec3 = [number, number, number];

export interface PlenaryCameraPreset {
  position: Vec3;
  target: Vec3;
}

/** Weltposition des lokalen Ursprungs des Plenarsaals (Eingangsebene). */
export const PLENARY_GROUP_ORIGIN: Vec3 = [34, 0, -7.5];

/** Drehung des Plenarsaal-Gruppenobjekts um die Y-Achse (lokal -z → Welt +x). */
export const PLENARY_ROTATION_Y = -Math.PI / 2;

/** Bodenhöhe des Plenarsaals (Weltkoordinaten). */
export const PLENARY_FLOOR_Y = 0;

/**
 * Freie Fläche in der Saalmitte: Mittelpunkt des Boxrings auf dem Boden (y = 0).
 * Die Ringfläche hat einen Radius von ca. 7 Weltmetern; der Ring selbst sollte
 * innerhalb von {@link PLENARY_RING_RADIUS} bleiben.
 */
export const PLENARY_RING_POSITION: Vec3 = [56, 0, -7.5];

/** Empfohlener maximaler Radius des Rings (Weltmeter). */
export const PLENARY_RING_RADIUS = 4.4;

/** Freie Bodenfläche um den Ring (Weltmeter). */
export const PLENARY_FREE_FLOOR_RADIUS = 7;

/** Weltposition der großen Anzeigetafel an der Stirnwand. */
export const PLENARY_BOARD_POSITION: Vec3 = [77.85, 7.1, -7.5];

/** Kuppelmittelpunkt (Basis) in Weltkoordinaten. */
export const PLENARY_DOME_CENTER: Vec3 = [56, 12.5, -7.5];

/** Kamerapresets je Plenarsaal-Ansicht (Weltkoordinaten, Blickziel). */
export const PLENARY_CAMERA_PRESETS: Record<'arrival' | 'arena' | 'board', PlenaryCameraPreset> = {
  /** Einzug: durch die Tür in den Saal, Blick über den freien Ring zur Anzeigetafel. */
  arrival: {
    position: [38.5, 3.5, -7.5],
    target: [56, 3.6, -7.5],
  },
  /** Arena: Blick auf den Boxring in der Saalmitte. */
  arena: {
    position: [46.5, 4.9, -7.5],
    target: [56, 2.0, -7.5],
  },
  /** Anzeigetafel: Blick auf die große Tafel an der Stirnwand (Auswertung). */
  board: {
    position: [45.5, 5.4, -7.5],
    target: [77.2, 6.6, -7.5],
  },
};

/** Rechnet lokale Plenarsaal-Koordinaten in Weltkoordinaten um. */
export function plenaryLocalToWorld([x, y, z]: Vec3): Vec3 {
  return [
    PLENARY_GROUP_ORIGIN[0] - z,
    PLENARY_GROUP_ORIGIN[1] + y,
    PLENARY_GROUP_ORIGIN[2] + x,
  ];
}
