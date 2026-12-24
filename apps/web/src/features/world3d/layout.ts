/**
 * Geometrie- & Kamera-Layout der zusammenhängenden 3D-Welt („Wahlkampf“).
 *
 * Ein einziger Weltraum entlang eines Pfades:
 *   Vorplatz (z ≈ 32) → Portal → Eingangshalle (Halbkreis mit 5 Thementüren)
 *   → radiale Themenräume hinter den Türen → Seitenportal → Korridor → Plenarsaal.
 *
 * Alle Werte sind reine Zahlen (kein Three-Import), damit Layout, Kamera-Schiene und
 * Szenen-Komponenten dieselben Positionen verwenden.
 */
import type { Station } from './store';
import {
  PLENARY_CAMERA_PRESETS,
  PLENARY_GROUP_ORIGIN,
  type Vec3,
} from './plenaryLayout';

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
export const PLENARY_CORRIDOR_START_X = 16.55;
export const PLENARY_CORRIDOR_END_X = 34;
/** Korridorachse = Weltposition des Plenarsaal-Ursprungs (Tor liegt bei x=34, z=Korridorachse). */
export const PLENARY_CORRIDOR_Z = PLENARY_GROUP_ORIGIN[2];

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
  return [
    HALL_CENTER[0] + Math.sin(a) * HALL_WALL_RADIUS,
    0,
    HALL_CENTER[2] - Math.cos(a) * HALL_WALL_RADIUS,
  ];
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
        [0, 3.15, 1.6],
        [0, 3.1, 3.8],
        [0, 2.7, 6.5],
        [0, 2.3, 12.5],
        [0.6, 2.75, 22],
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
      const portalMidZ = hub[2] + (portal[2] - hub[2]) * 0.55;
      const base: Vec3[] = [
        hub,
        [portal[0] * 0.55, 3.15, portalMidZ],
        [portal[0], 3.15, portal[2]],
        [PLENARY_CORRIDOR_START_X + 4.0, 3.15, PLENARY_CORRIDOR_Z],
        [27, 3.15, PLENARY_CORRIDOR_Z],
        [PLENARY_CORRIDOR_END_X, 3.15, PLENARY_CORRIDOR_Z],
      ];
      if (station.view === 'arrival') return [...base, PLENARY_CAMERA_PRESETS.arrival.position];
      if (station.view === 'arena') {
        return [...base, PLENARY_CAMERA_PRESETS.arrival.position, PLENARY_CAMERA_PRESETS.arena.position];
      }
      if (station.view === 'seats') {
        // Aus dem Korridor durch die Seitentür hinein und über die Reihen hinauf
        // zur erhöhten Kamera über dem Präsidium (weiche Steigfahrt).
        return [...base, PLENARY_CAMERA_PRESETS.arrival.position, PLENARY_CAMERA_PRESETS.seats.position];
      }
      return [
        ...base,
        PLENARY_CAMERA_PRESETS.arrival.position,
        [PLENARY_CAMERA_PRESETS.arena.position[0], PLENARY_CAMERA_PRESETS.arena.position[1], PLENARY_CAMERA_PRESETS.arena.position[2]],
        PLENARY_CAMERA_PRESETS.board.position,
      ];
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
 * Wegpunkte für die Kamerafahrt von `from` nach `to` (Start = aktuelle Kameraposition).
 * Die Route wird physisch sinnvoll aus der aktuellen Region (Vorplatz, Halle, Raumkorridor,
 * Plenarsaalkorridor) über die Halle zur Zielstation gebaut – so bleiben auch
 * Fahrtunterbrechungen (neues Ziel während der Fahrt) sauber durch Türen und Gänge.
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
    const end = toPreset.position;
    const mid: Vec3 = [
      (currentPosition[0] + end[0]) / 2,
      Math.max(currentPosition[1], end[1]) + 0.35,
      (currentPosition[2] + end[2]) / 2,
    ];
    return buildPath([currentPosition, mid, end]);
  }

  const total = Math.max(1, orderedTopicIds.length);
  const hub = HALL_CAMERA.position;
  const toRoute = routeFromHallToStation(to, orderedTopicIds);

  // 1) In einem Raum / Raumkorridor? → zurück durch die eigene Tür in die Halle.
  const slot = findRoomSlotForPosition(currentPosition, total);
  if (slot) {
    const door = slot.doorPosition;
    const out = slot.outward;
    const inside: Vec3 = [door[0] + out[0] * 7.0, 3.05, door[2] + out[2] * 7.0];
    const doorPoint: Vec3 = [door[0], 3.05, door[2]];
    const front: Vec3 = [door[0] - out[0] * 3.4, 3.1, door[2] - out[2] * 3.4];
    return buildPath([currentPosition, inside, doorPoint, front, hub, ...toRoute.slice(1)]);
  }

  // 2) Im Plenarsaalkorridor / Plenarsaal? → zurück durch das Seitenportal in die Halle.
  if (isInPlenaryRegion(currentPosition)) {
    const portal = plenaryPortalPosition();
    const portalMidZ = hub[2] + (portal[2] - hub[2]) * 0.55;
    const base: Vec3[] = [
      currentPosition,
      [PLENARY_CORRIDOR_END_X, 3.15, PLENARY_CORRIDOR_Z],
      [27, 3.15, PLENARY_CORRIDOR_Z],
      [PLENARY_CORRIDOR_START_X + 4.0, 3.15, PLENARY_CORRIDOR_Z],
      [portal[0], 3.15, portal[2]],
      [portal[0] * 0.55, 3.15, portalMidZ],
      hub,
      ...toRoute.slice(1),
    ];
    return buildPath(base);
  }

  // 3) In der Eingangshalle? → über die Hallenmitte zum Ziel.
  if (isInHall(currentPosition)) {
    return buildPath([currentPosition, hub, ...toRoute.slice(1)]);
  }

  // 4) Draußen (Vorplatz): durch das Portal, die Treppe hinauf in die Halle.
  const approach: Vec3[] = [
    currentPosition,
    [0.6, 2.75, 22],
    [0, 2.3, 12.5],
    [0, 2.7, 6.5],
    [0, 3.1, 3.8],
    [0, 3.15, 1.6],
    hub,
    ...toRoute.slice(1),
  ];
  return buildPath(approach);
}

function findRoomSlotForPosition(pos: Vec3, total: number): DoorSlot | null {
  let best: { slot: DoorSlot; score: number } | null = null;
  for (let i = 0; i < total; i++) {
    const slot = getDoorSlot(i, total);
    const dx = pos[0] - slot.doorPosition[0];
    const dz = pos[2] - slot.doorPosition[2];
    const along = dx * slot.outward[0] + dz * slot.outward[2];
    const lateral = Math.abs(dx * slot.outward[2] - dz * slot.outward[0]);
    const inCorridor = along > -0.5 && along <= ROOM_CORRIDOR_LENGTH + 0.5 && lateral < 2.2;
    const inRoom =
      along > ROOM_CORRIDOR_LENGTH - 0.5 &&
      along < ROOM_CORRIDOR_LENGTH + ROOM_DEPTH + 2 &&
      lateral < ROOM_HALF_WIDTH + 1.2;
    if (!inCorridor && !inRoom) continue;
    if (!best || along > best.score) best = { slot, score: along };
  }
  return best?.slot ?? null;
}

function isInPlenaryRegion(pos: Vec3): boolean {
  if (pos[0] >= PLENARY_CORRIDOR_END_X - 0.5) {
    return Math.abs(pos[2] - PLENARY_CORRIDOR_Z) < 26;
  }
  return (
    pos[0] > PLENARY_CORRIDOR_START_X &&
    pos[0] < PLENARY_CORRIDOR_END_X &&
    Math.abs(pos[2] - PLENARY_CORRIDOR_Z) < 3.4
  );
}

function isInHall(pos: Vec3): boolean {
  const dx = pos[0] - HALL_CENTER[0];
  const dz = pos[2] - HALL_CENTER[2];
  return dx * dx + dz * dz <= 16.1 * 16.1 && pos[2] < 1.5;
}

/** Tür-/Portal-IDs, die beim Wechsel zwischen zwei Stationen geöffnet werden sollen. */
export function travelDoorIds(from: Station, to: Station, orderedTopicIds: string[]): string[] {
  const ids = new Set<string>();
  const add = (s: Station) => {
    if (s.kind === 'room') ids.add(`room:${s.topicId}`);
    if (s.kind === 'plenary') ids.add('plenary');
  };
  add(from);
  add(to);
  // Raum-IDs auf Gültigkeit prüfen und in echte Tür-Schlüssel auflösen.
  const total = Math.max(1, orderedTopicIds.length);
  const out: string[] = [];
  for (const id of ids) {
    if (id.startsWith('room:')) {
      const topicId = id.slice(5);
      const idx = orderedTopicIds.indexOf(topicId);
      if (idx >= 0) out.push(`door:${topicId}`);
      else if (total > 0) out.push(`door:${topicId}`);
    } else out.push(id);
  }
  return out;
}

/** Weltpositionen der Türen/Portale, die eine Fahrt passiert (für FOV-Kick/Flash). */
export function travelGates(from: Station, to: Station, orderedTopicIds: string[]): Vec3[] {
  const gates: Vec3[] = [];
  const total = Math.max(1, orderedTopicIds.length);
  const add = (s: Station) => {
    if (s.kind === 'room') {
      const idx = orderedTopicIds.indexOf(s.topicId);
      const slot = getDoorSlot(idx >= 0 ? idx : 0, total);
      gates.push([slot.doorPosition[0], 3.05, slot.doorPosition[2]]);
    } else if (s.kind === 'plenary') {
      const p = plenaryPortalPosition();
      gates.push([p[0], 3.0, p[2]]);
      gates.push([PLENARY_CORRIDOR_END_X, 3.15, PLENARY_CORRIDOR_Z]);
    } else if (s.kind === 'entrance') {
      gates.push([0, 3.2, 0.2]);
    }
  };
  add(from);
  add(to);
  return gates;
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
