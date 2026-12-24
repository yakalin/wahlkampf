/**
 * Layout des Plenarsaals in Weltkoordinaten.
 *
 * Der gemeinsame Saal (features/plenary3d) ist lokal um den Ring zentriert
 * (Ursprung = Ring-Mitte, -Z = Präsidium). In der Tour-Welt wird er so platziert und
 * gedreht, dass seine Seitentür (lokaler Winkel +50°, Radius 22) exakt am Ende des
 * Korridors (Welt x=34, z=-7.5) liegt – der Einzug erfolgt also durch die Seitentür.
 */
import {
  PLENARY_BOARD_POSITION as LOCAL_BOARD_POSITION,
  PLENARY_BOARD_ROTATION_Y as LOCAL_BOARD_ROTATION_Y,
  PLENARY_BOARD_SIZE as LOCAL_BOARD_SIZE,
  PLENARY_ENTRANCE_POSITION,
  PLENARY_ENTRANCE_TARGET,
  PLENARY_SEATS_CAMERA,
  PLENARY_SIZE,
} from '../plenary3d/layout';

export type Vec3 = [number, number, number];

export interface PlenaryCameraPreset {
  position: Vec3;
  target: Vec3;
}

/** Weltposition des lokalen Ursprungs des Plenarsaals (= Ring-Mitte auf Bodenhöhe). */
export const PLENARY_GROUP_ORIGIN: Vec3 = [56, 0, -7.5];

/**
 * Drehung des Plenarsaal-Gruppenobjekts um die Y-Achse.
 * Lokale Seitentür (+50° ab +Z) zeigt in Weltrichtung -X zum Korridor.
 */
export const PLENARY_ROTATION_Y = (-140 * Math.PI) / 180;

/** Bodenhöhe des Plenarsaals (Weltkoordinaten). */
export const PLENARY_FLOOR_Y = 0;

/** Mitte des freien Rings (Weltkoordinaten). */
export const PLENARY_RING_POSITION: Vec3 = [...PLENARY_GROUP_ORIGIN] as Vec3;

/** Empfohlener maximaler Radius des Rings (Weltmeter). */
export const PLENARY_RING_RADIUS = 4.4;

/** Freie Bodenfläche um den Ring (Weltmeter). */
export const PLENARY_FREE_FLOOR_RADIUS = 7;

/** Rechnet lokale Saal-Koordinaten (Ring=Ursprung) in Weltkoordinaten um. */
export function plenaryLocalToWorld([x, y, z]: Vec3): Vec3 {
  const c = Math.cos(PLENARY_ROTATION_Y);
  const s = Math.sin(PLENARY_ROTATION_Y);
  return [
    PLENARY_GROUP_ORIGIN[0] + x * c + z * s,
    PLENARY_GROUP_ORIGIN[1] + y,
    PLENARY_GROUP_ORIGIN[2] - x * s + z * c,
  ];
}

/** Weltposition der Anzeigetafel an der Seitenwand. */
export const PLENARY_BOARD_POSITION: Vec3 = plenaryLocalToWorld(LOCAL_BOARD_POSITION);
/** Weltdrehung der Anzeigetafel (Front zeigt zur Saalmitte). */
export const PLENARY_BOARD_ROTATION_Y = PLENARY_ROTATION_Y + LOCAL_BOARD_ROTATION_Y;
/** Maße der Anzeigetafel. */
export const PLENARY_BOARD_SIZE: { width: number; height: number } = LOCAL_BOARD_SIZE;

/** Weltposition unmittelbar innerhalb der Einzugstür und Blickziel. */
export const PLENARY_ENTRANCE_WORLD: Vec3 = plenaryLocalToWorld(PLENARY_ENTRANCE_POSITION);
export const PLENARY_ENTRANCE_TARGET_WORLD: Vec3 = plenaryLocalToWorld(PLENARY_ENTRANCE_TARGET);

/** Kuppelmittelpunkt (Basis) in Weltkoordinaten. */
export const PLENARY_DOME_CENTER: Vec3 = [
  PLENARY_GROUP_ORIGIN[0],
  PLENARY_SIZE.wallHeight,
  PLENARY_GROUP_ORIGIN[2],
];

/** Kamerapresets je Plenarsaal-Ansicht (Weltkoordinaten, Blickziel). */
export const PLENARY_CAMERA_PRESETS: Record<'arrival' | 'arena' | 'board' | 'seats', PlenaryCameraPreset> = {
  /** Einzug: durch die Seitentür in den Saal, über die Sitzreihen zum Ring/Präsidium. */
  arrival: {
    position: plenaryLocalToWorld([12.8, 6.2, 10.8]),
    target: plenaryLocalToWorld([0, 2.6, -6.5]),
  },
  /** Arena: Blick von der Besucherseite (Mittelgang) auf den Ring in der Saalmitte. */
  arena: {
    position: plenaryLocalToWorld([0, 6.4, 13.5]),
    target: plenaryLocalToWorld([0, 1.4, -1.0]),
  },
  /** Anzeigetafel: Blick auf die große Tafel an der Seitenwand (Auswertung). */
  board: {
    position: plenaryLocalToWorld([9.5, 5.8, 2.5]),
    target: plenaryLocalToWorld(LOCAL_BOARD_POSITION),
  },
  /** Sitze: erhöht über dem Präsidium/Rednerpult mit Blick auf das ganze Halbrund (Auswertung). */
  seats: {
    position: plenaryLocalToWorld(PLENARY_SEATS_CAMERA.position),
    target: plenaryLocalToWorld(PLENARY_SEATS_CAMERA.target),
  },
};
