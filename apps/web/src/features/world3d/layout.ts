/**
 * Geometrie- & Kamera-Layout der zusammenhängenden 3D-Welt („Plenum“).
 *
 * Ein einziger Weltraum entlang eines Pfades:
 *   Vorplatz (z ≈ 32) → Portal → Eingangshalle (Halbkreis mit 5 Thementüren)
 *   → radiale Themenräume hinter den Türen → Seitenportal → Korridor → Plenarsaal.
 *
 * Alle Werte sind reine Zahlen (kein Three-Import), damit Layout, Kamera-Schiene und
 * Szenen-Komponenten dieselben Positionen verwenden.
 */
import type { Station } from './store';
import { PLENARY_CAMERA_PRESETS, type Vec3 } from './plenaryLayout';

export type { Vec3 };

export interface CameraPreset {
  position: Vec3;
  target: Vec3;
}

/* ------------------------------------------------------------------ */
/* Grundkoordinaten                                                    */
/* ------------------------------------------------------------------ */

/** Mittelpunkt der Eingangshalle (Bodenhöhe). */
export const HALL_CENTER: Vec3 = [0, 0, -3.5];
/** Radius, auf dem die Türen in der halbrunden Hallenwand sitzen. */
export const HALL_DOOR_RADIUS = 15.5;
/** Radius der gekrümmten Hallenwand. */
export const HALL_WALL_RADIUS = 16.4;
/** Höhe der Hallenwand / Decke. */
export const HALL_WALL_HEIGHT = 9.8;
/** Winkelbereich der Türen (Grad, 0 = geradeaus nach -z). */
export const HALL_DOOR_SPREAD_DEG = 37;
/** Bei 6+ Themen (30-Thesen-Pack) weiter gefächert, damit die Räume nicht überlappen. */
export const HALL_DOOR_SPREAD_WIDE_DEG = 40;
/** Seitenportal zum Plenarsaal (Grad). */
export const PLENARY_PORTAL_ANGLE_DEG = 74;
export const PLENARY_PORTAL_WIDTH = 3.6;
export const PLENARY_PORTAL_HEIGHT = 5.2;
/** Korridorlänge vom Hallenportal bis zum Plenarsaal. */
export const PLENARY_CORRIDOR_START_X = 15.2;
export const PLENARY_CORRIDOR_END_X = 34;
export const PLENARY_CORRIDOR_Z = -7.5;

/** Ganglänge vom Hallentor bis zum Raum. */
export const ROOM_CORRIDOR_LENGTH = 24;
/** Raumtiefe (lokal) und Maße. */
export const ROOM_DEPTH = 15.5;
export const ROOM_HALF_WIDTH = 6;
export const ROOM_HEIGHT = 8.4;
/** Lokale Kameraposition/-ziel im Raum (Blick zur Leinwand). */
export const ROOM_CAMERA_LOCAL: CameraPreset = {
  position: [0, 3.05, -26.6],
  target: [0, 3.05, -38.6],
};

export const ENTRANCE_CAMERA: CameraPreset = {
  position: [6, 3.9, 32],
  target: [-5, 7.0, -4],
};

export const HALL_CAMERA: CameraPreset = {
  position: [0, 3.15, -0.3],
  target: [0, 2.95, -17.5],
};

/* ------------------------------------------------------------------ */
/* Türen / Räume                                                       */
/* ------------------------------------------------------------------ */

export function hallDoorAnglesDeg(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const spread = count >= 6 ? HALL_DOOR_SPREAD_WIDE_DEG : HALL_DOOR_SPREAD_DEG;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(-spread + (i * 2 * spread) / (count - 1));
  }
  return out;
}

export interface DoorSlot {
  index: number;
  angleDeg: number;
  angleRad: number;
  /** Position der Tür auf dem Hallenboden (Weltkoordinaten). */
  doorPosition: Vec3;
  /** Einheitsvektor vom Hallenzentrum nach außen (durch die Tür). */
  outward: Vec3;
  /** Einheitsvektor von außen ins Hallenzentrum. */
  inward: Vec3;
  /** Drehung der Tür-/Raumgruppe um Y. */
  rotationY: number;
  /** Lokale z-Position, an der der Raum beginnt (negativ). */
  roomStartZ: number;
  roomEndZ: number;
}

export function getDoorSlot(index: number, total: number): DoorSlot {
  const angles = hallDoorAnglesDeg(total);
  const angleDeg = angles[Math.max(0, Math.min(index, angles.length - 1))] ?? 0;
  const a = (angleDeg * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  const doorPosition: Vec3 = [
    HALL_CENTER[0] + sin * HALL_DOOR_RADIUS,
    0,
    HALL_CENTER[2] - cos * HALL_DOOR_RADIUS,
  ];
  return {
    index,
    angleDeg,
    angleRad: a,
    doorPosition,
    outward: [sin, 0, -cos],
    inward: [-sin, 0, cos],
    rotationY: -a,
    roomStartZ: -ROOM_CORRIDOR_LENGTH,
    roomEndZ: -ROOM_CORRIDOR_LENGTH - ROOM_DEPTH,
  };
}

export function plenaryPortalPosition(): Vec3 {
  const a = (PLENARY_PORTAL_ANGLE_DEG * Math.PI) / 180;
  return [HALL_CENTER[0] + Math.sin(a) * HALL_DOOR_RADIUS, 0, HALL_CENTER[2] - Math.cos(a) * HALL_DOOR_RADIUS];
}

export function roomCameraPreset(slot: DoorSlot): CameraPreset {
  const add = (local: Vec3, y: number): Vec3 => [
    slot.doorPosition[0] + slot.outward[0] * -local[2],
    y,
    slot.doorPosition[2] + slot.outward[2] * -local[2],
  ];
  return {
    position: add(ROOM_CAMERA_LOCAL.position, ROOM_CAMERA_LOCAL.position[1]),
    target: add(ROOM_CAMERA_LOCAL.target, ROOM_CAMERA_LOCAL.target[1]),
  };
}

/** Lokale Raumkoordinate (x rechts, y hoch, z negativ = tief im Raum) → Welt. */
export function roomLocalToWorld(slot: DoorSlot, [x, y, z]: Vec3): Vec3 {
  const sin = Math.sin(slot.angleRad);
  const cos = Math.cos(slot.angleRad);
  // Rotation um Y mit rotationY = -angleRad, plus Verschiebung zum Türpunkt.
  // lokal (x, y, z) → (x*cos(-a) + z*sin(-a), y, -x*sin(-a) + z*cos(-a))
  const cosR = Math.cos(slot.rotationY);
  const sinR = Math.sin(slot.rotationY);
  return [
    slot.doorPosition[0] + x * cosR + z * sinR,
    y,
    slot.doorPosition[2] - x * sinR + z * cosR,
  ];
}

/* ------------------------------------------------------------------ */
/* Kamera-Presets je Station                                           */
/* ------------------------------------------------------------------ */

export function topicSlotIndex(topicId: string, orderedTopicIds: string[]): number {
  const idx = orderedTopicIds.indexOf(topicId);
  return idx >= 0 ? idx : 0;
}

export function stationPreset(station: Station, orderedTopicIds: string[]): CameraPreset {
  switch (station.kind) {
    case 'entrance':
      return ENTRANCE_CAMERA;
    case 'hall':
      return HALL_CAMERA;
    case 'room': {
      const total = Math.max(1, orderedTopicIds.length);
      const slot = getDoorSlot(topicSlotIndex(station.topicId, orderedTopicIds), total);
      return roomCameraPreset(slot);
    }
    case 'plenary':
      return PLENARY_CAMERA_PRESETS[station.view];
    case 'none':
    default:
      return HALL_CAMERA;
  }
}

export function stationKey(station: Station): string {
  switch (station.kind) {
    case 'room':
      return `room:${station.topicId}`;
    case 'plenary':
      return `plenary:${station.view}`;
    default:
      return station.kind;
  }
}

export function stationLookTarget(station: Station, orderedTopicIds: string[]): Vec3 {
  return stationPreset(station, orderedTopicIds).target;
}

/* ------------------------------------------------------------------ */
/* Routen (Wegpunkte vom Hallenzentrum zur Station)                    */
/* ------------------------------------------------------------------ */

function yOffset(p: Vec3, y: number): Vec3 {
  return [p[0], y, p[2]];
}

function routeFromHallToStation(station: Station, orderedTopicIds: string[]): Vec3[] {
  const hub = HALL_CAMERA.position;
  switch (station.kind) {
    case 'entrance':
      return [
        hub,
        [0, 3.15, 1.2],
        [0, 3.4, 8.5],
        ENTRANCE_CAMERA.position,
      ];
    case 'hall':
      return [hub];
    case 'room': {
      const total = Math.max(1, orderedTopicIds.length);
      const slot = getDoorSlot(topicSlotIndex(station.topicId, orderedTopicIds), total);
      const out = slot.outward;
      const doorFloor = slot.doorPosition;
      const front: Vec3 = [doorFloor[0] - out[0] * 3.4, 3.1, doorFloor[2] - out[2] * 3.4];
      const door: Vec3 = [doorFloor[0], 3.05, doorFloor[2]];
      const inside: Vec3 = [doorFloor[0] + out[0] * 6.5, 3.0, doorFloor[2] + out[2] * 6.5];
      const cam = roomCameraPreset(slot).position;
      return [hub, front, door, inside, cam];
    }
    case 'plenary': {
      const portal = plenaryPortalPosition();
      const base: Vec3[] = [
        hub,
        [portal[0] * 0.55, 3.15, -5.4],
        [portal[0], 3.15, portal[2]],
        [19.5, 3.15, PLENARY_CORRIDOR_Z],
        [27, 3.15, PLENARY_CORRIDOR_Z],
        [PLENARY_CORRIDOR_END_X, 3.15, PLENARY_CORRIDOR_Z],
        PLENARY_CAMERA_PRESETS.arrival.position,
      ];
      if (station.view === 'arrival') return base;
      if (station.view === 'arena') {
        return [...base, [42.6, 4.3, -7.5], PLENARY_CAMERA_PRESETS.arena.position];
      }
      return [...base, [42.6, 4.2, -7.5], [45.5, 5.0, -7.5], PLENARY_CAMERA_PRESETS.board.position];
    }
    case 'none':
    default:
      return [hub];
  }
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function buildPath(points: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (prev && dist(prev, p) < 0.35) continue;
    out.push(p);
  }
  return out;
}

/**
 * Wegpunkte für die Kamerafahrt von `from` (aktuelle Kameraposition als Startpunkt)
 * nach `to`. Führt über die Hallenmitte, außer bei Ansichtswechseln im Plenarsaal.
 */
export function buildTravelPath(
  from: Station,
  to: Station,
  currentPosition: Vec3,
  orderedTopicIds: string[],
): Vec3[] {
  if (to.kind === 'none') return [currentPosition];
  const toPreset = stationPreset(to, orderedTopicIds);
  if (from.kind === 'none') return [toPreset.position];

  // Ansichtswechsel innerhalb des Plenarsaals: kurze lokale Fahrt.
  if (from.kind === 'plenary' && to.kind === 'plenary') {
    if (from.view === to.view) return [toPreset.position];
    const mid: Vec3 =
      to.view === 'arena'
        ? [46.5, 5.0, -7.5]
        : to.view === 'board'
          ? [44.6, 4.9, -7.5]
          : [43.5, 4.2, -7.5];
    return buildPath([currentPosition, mid, toPreset.position]);
  }

  const toRoute = routeFromHallToStation(to, orderedTopicIds);
  const fromRoute = routeFromHallToStation(from, orderedTopicIds);
  const exit = [...fromRoute].reverse();

  const points: Vec3[] = [currentPosition, ...exit, ...toRoute.slice(1)];
  return buildPath(points);
}

export function pathLength(points: Vec3[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a && b) total += dist(a, b);
  }
  return total;
}
