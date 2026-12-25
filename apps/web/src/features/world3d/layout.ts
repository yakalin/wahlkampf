/**
 * Geometrie- & Kamera-Layout der zusammenhängenden 3D-Welt („Wahlkampf“).
 *
 * Ein einziger Weltraum entlang eines Pfades:
 *   Vorplatz (z ≈ 32) → Portal → Eingangshalle (Halbkreis mit Themen-Türen, 6–9)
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
/** Bei 6 Themen: wie bisher etwas weiter gefächert. */
export const HALL_DOOR_SPREAD_WIDE_DEG = 40;
/** Maximaler Winkelbereich bei 9 Türen (Variante A: ±60° ≈ 15° Abstand). */
export const HALL_DOOR_SPREAD_MAX_DEG = 60;
/** Minimaler Winkelabstand zwischen benachbarten Türen ab 7 Türen. */
export const HALL_DOOR_MIN_SPACING_DEG = 15;
/** Breite des Türblatts bzw. der Wandöffnung. */
export const DOOR_WIDTH = 3.2;
/** Breite des sichtbaren Türrahmens (Pfosten außen) – max. Platzbedarf einer Tür. */
export const DOOR_FRAME_WIDTH = 3.78;
/** Breite von Sockel und Schild (etwas schmaler als der Rahmen, damit bei 15° ein Spalt bleibt). */
export const DOOR_OUTER_WIDTH = 3.7;
/** Seitenportal zum Plenarsaal (Grad). */
export const PLENARY_PORTAL_ANGLE_DEG = 74;
/**
 * Mindestabstand (Grad) der äußersten rechten Tür zum Plenar-Portal. Das Portal hat einen
 * breiten Rahmen/Schild; bei 14° (Tür bei 60°) standen Tür und Portal ineinander.
 */
export const HALL_DOOR_PORTAL_CLEARANCE_DEG = 22;
export const PLENARY_PORTAL_WIDTH = 3.6;
export const PLENARY_PORTAL_HEIGHT = 5.2;
/** Korridorlänge vom Hallenportal bis zum Plenarsaal. */
export const PLENARY_CORRIDOR_START_X = 16.55;
export const PLENARY_CORRIDOR_END_X = 34;
/** Korridorachse = Weltposition des Plenarsaal-Ursprungs (Tor liegt bei x=34, z=Korridorachse). */
export const PLENARY_CORRIDOR_Z = PLENARY_GROUP_ORIGIN[2];

/**
 * Ganglänge vom Hallentor bis zum Raum (Basismaß, entspricht dem Ursprung der lokalen
 * Raumkoordinaten: Leinwand bei z ≈ −38.9 usw.). Benachbarte Räume werden abwechselnd
 * 24 m / 34 m tief gestaffelt, damit sich die 12 m breiten Räume nicht durchdringen.
 */
export const ROOM_CORRIDOR_LENGTH = 24;
/** Längerer Nachbargang (Staffelung). */
export const ROOM_CORRIDOR_LONG = 34;
/**
 * Bei 9 Türen (±60°): Der äußerste Gang streift tangential den Plenarsaal (Kreis um
 * [56, −8], Radius 22). Mit 24/34 m läge der Raum (Breite 12 m) mitten im Saal; erst
 * ab 50 m beginnt er jenseits des Tangentialbereichs und bleibt frei vom Plenarsaal.
 */
export const ROOM_CORRIDOR_OUTER_9 = 50;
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

/**
 * Hallenkamera: etwas weiter hinten (an der Rückwand) und mit türzahl-/seitenverhältnis-
 * abhängigem Blickwinkel (`hallFovDeg`), damit auch bei 9 Türen (±60°) alle Türen im Bild
 * sind – auf 390×844 hochkant entsprechend weiter.
 */
export const HALL_CAMERA: CameraPreset = {
  position: [0, 3.25, 1.05],
  target: [0, 3.0, -15.5],
};

/** Minimaler vertikaler Blickwinkel der Halle (wie bisher). */
export const HALL_MIN_FOV_DEG = 56;

/* ------------------------------------------------------------------ */
/* Türen / Räume                                                       */
/* ------------------------------------------------------------------ */

/** Winkelbereich der Türanordnung: 6 Türen wie bisher (±40°), 7–9 mit 15° Abstand bis ±60°. */
export function hallDoorSpreadDeg(count: number): number {
  if (count <= 1) return 0;
  if (count <= 5) return HALL_DOOR_SPREAD_DEG;
  if (count === 6) return HALL_DOOR_SPREAD_WIDE_DEG;
  return Math.min(
    HALL_DOOR_SPREAD_MAX_DEG,
    ((count - 1) * HALL_DOOR_MIN_SPACING_DEG) / 2,
  );
}

/**
 * Versatz des Türbogens (Grad, negativ = nach links). Das Plenar-Portal liegt nur rechts
 * (74°); bei vielen Türen rückt der Bogen deshalb nach links, sodass die rechte Tür
 * höchstens bei 74° − 22° = 52° steht (9 Türen: −68° … +52°).
 */
export function hallDoorArcOffsetDeg(count: number): number {
  if (count < 7) return 0;
  const maxRight = PLENARY_PORTAL_ANGLE_DEG - HALL_DOOR_PORTAL_CLEARANCE_DEG;
  return Math.min(0, maxRight - hallDoorSpreadDeg(count));
}

export function hallDoorAnglesDeg(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const spread = hallDoorSpreadDeg(count);
  const offset = hallDoorArcOffsetDeg(count);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(-spread + (i * 2 * spread) / (count - 1) + offset);
  }
  return out;
}

/** Hallenkamera für `count` Türen: gleiche Position, Blick zur Mitte des (ggf. versetzten) Bogens. */
export function hallCameraPreset(count: number): CameraPreset {
  const yaw = (hallDoorArcOffsetDeg(count) * Math.PI) / 180;
  if (yaw === 0) return HALL_CAMERA;
  const [px, py, pz] = HALL_CAMERA.position;
  const dx = HALL_CAMERA.target[0] - px;
  const dz = HALL_CAMERA.target[2] - pz;
  // Drehung um Y: Winkel wie bei den Türen (0 = −z, positiv = nach rechts/+x)
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  return {
    position: HALL_CAMERA.position,
    target: [px + dx * c - dz * sn, HALL_CAMERA.target[1], pz + dx * sn + dz * c],
  };
}

/**
 * Ganglänge eines Raums: benachbarte Räume abwechselnd 24 m / 34 m (index-gerade = kurz),
 * damit versetzte Nachbarräume sich nicht durchdringen. Bei 9 Türen sind die äußersten
 * Räume (±60°) auf 50 m verlängert (Abstand zum Plenarsaal; Nachbar bleibt 34 m).
 */
export function roomCorridorLength(index: number, total: number): number {
  if (total <= 0) return ROOM_CORRIDOR_LENGTH;
  const i = Math.max(0, Math.min(index, total - 1));
  const angles = hallDoorAnglesDeg(total);
  const angle = Math.abs(angles[i] ?? 0);
  // Nur auf der Portalseite (rechts) relevant; seit dem Bogenversatz (rechts max. 52°) i. d. R. ungenutzt.
  if (total >= 9 && (angles[i] ?? 0) >= 58 && angle >= 58) return ROOM_CORRIDOR_OUTER_9;
  return i % 2 === 0 ? ROOM_CORRIDOR_LENGTH : ROOM_CORRIDOR_LONG;
}

/**
 * Säulen zwischen den Türen (und ggf. zum Plenarsaal-Portal). Ab 7 Türen (15° Abstand)
 * ist zwischen den Schildern kein Platz mehr für freistehende Säulen – sie würden die
 * Schilder verdecken; deshalb nur noch in breiten Lücken (z. B. letzte Tür → Portal,
 * ab 24° Abstand) aufstellen. Bei 6 Türen bleibt die bisherige Aufstellung (±16°/34°).
 */
export function hallColumnAnglesDeg(count: number): number[] {
  const centers = [...hallDoorAnglesDeg(count), PLENARY_PORTAL_ANGLE_DEG].sort((a, b) => a - b);
  const minGap = count >= 7 ? 24 : 8;
  const out: number[] = [];
  for (let i = 1; i < centers.length; i++) {
    const a = centers[i - 1];
    const b = centers[i];
    if (a !== undefined && b !== undefined && b - a > minGap) out.push((a + b) / 2);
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
  /** Ganglänge von der Hallentür bis zum Raumbeginn (Weltmeter). */
  corridorLength: number;
  /**
   * Versatz des Raum-Ursprungs gegenüber der Tür entlang `outward`
   * (= corridorLength − ROOM_CORRIDOR_LENGTH). Die lokalen Raumkoordinaten (Leinwand bei
   * z ≈ −38.9) bleiben unverändert; nur der Ursprung rückt mit dem längeren Gang nach außen.
   */
  roomOriginOffset: number;
  /** Lokale z-Position (Türkoordinaten), an der der Raum beginnt (negativ). */
  roomStartZ: number;
  roomEndZ: number;
}

export function getDoorSlot(index: number, total: number): DoorSlot {
  const angles = hallDoorAnglesDeg(total);
  const safeIndex = Math.max(0, Math.min(index, Math.max(0, angles.length - 1)));
  const angleDeg = angles[safeIndex] ?? 0;
  const a = (angleDeg * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  const doorPosition: Vec3 = [
    HALL_CENTER[0] + sin * HALL_DOOR_RADIUS,
    0,
    HALL_CENTER[2] - cos * HALL_DOOR_RADIUS,
  ];
  const corridorLength = roomCorridorLength(safeIndex, total);
  return {
    index,
    angleDeg,
    angleRad: a,
    doorPosition,
    outward: [sin, 0, -cos],
    inward: [-sin, 0, cos],
    rotationY: -a,
    corridorLength,
    roomOriginOffset: corridorLength - ROOM_CORRIDOR_LENGTH,
    roomStartZ: -corridorLength,
    roomEndZ: -corridorLength - ROOM_DEPTH,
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
  return {
    position: roomLocalToWorld(slot, ROOM_CAMERA_LOCAL.position),
    target: roomLocalToWorld(slot, ROOM_CAMERA_LOCAL.target),
  };
}

/** Lokale Raumkoordinate (x rechts, y hoch, z negativ = tief im Raum) → Welt. */
export function roomLocalToWorld(slot: DoorSlot, [x, y, z]: Vec3): Vec3 {
  // Rotation um Y mit rotationY = -angleRad, plus Verschiebung zum Türpunkt.
  // Der Raum-Ursprung ist bei gestaffelten Gängen um `roomOriginOffset` nach außen gerückt;
  // in Türkoordinaten entspricht das zTür = z − roomOriginOffset (negativ = nach außen).
  const zDoor = z - slot.roomOriginOffset;
  const cosR = Math.cos(slot.rotationY);
  const sinR = Math.sin(slot.rotationY);
  return [
    slot.doorPosition[0] + x * cosR + zDoor * sinR,
    y,
    slot.doorPosition[2] - x * sinR + zDoor * cosR,
  ];
}

/**
 * Benötigter horizontaler Tangens (halber Bildwinkel) der Hallenkamera, damit alle Türen
 * inkl. Rahmen/Schilder im Bild liegen. Berücksichtigt die äußersten Tür-Ecken.
 */
export function hallRequiredHalfHTan(count: number): number {
  const preset = hallCameraPreset(count);
  const cam = preset.position;
  // Blickrichtung (horizontal) der Kamera – Tangens relativ dazu messen
  const vx = preset.target[0] - cam[0];
  const vz = preset.target[2] - cam[2];
  const vl = Math.hypot(vx, vz) || 1;
  const fx = vx / vl;
  const fz = vz / vl;
  const angles = hallDoorAnglesDeg(count);
  let maxTan = 0;
  for (const angleDeg of angles) {
    const a = (angleDeg * Math.PI) / 180;
    const doorX = HALL_CENTER[0] + Math.sin(a) * HALL_DOOR_RADIUS;
    const doorZ = HALL_CENTER[2] - Math.cos(a) * HALL_DOOR_RADIUS;
    const cosR = Math.cos(-a);
    const sinR = Math.sin(-a);
    // Relevante äußere Ecken der Tür (Sockel/Schild/Rahmen) in lokalen x/z.
    for (const lx of [-DOOR_OUTER_WIDTH / 2, DOOR_OUTER_WIDTH / 2, -DOOR_FRAME_WIDTH / 2, DOOR_FRAME_WIDTH / 2]) {
      for (const lz of [-0.3, 0.7]) {
        const wx = doorX + lx * cosR + lz * sinR;
        const wz = doorZ - lx * sinR + lz * cosR;
        const rx = wx - cam[0];
        const rz = wz - cam[2];
        const forward = rx * fx + rz * fz;
        if (forward <= 0.1) continue;
        const t = Math.abs(rx * fz - rz * fx) / forward;
        if (t > maxTan) maxTan = t;
      }
    }
  }
  return maxTan;
}

/**
 * Vertikaler Blickwinkel der Hallenkamera für das Seitenverhältnis und die Türzahl.
 * Landschaft: 6 Türen ≈ 56°, 9 Türen ≈ 80°; Hochkant (390×844) entsprechend weiter,
 * damit alle Türen sichtbar bleiben.
 */
export function hallFovDeg(aspect: number, count: number): number {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.2 ? aspect : 16 / 9;
  const tanHalfH = hallRequiredHalfHTan(Math.max(1, count)) * 1.06;
  const tanHalfV = tanHalfH / safeAspect;
  const fov = (2 * Math.atan(tanHalfV) * 180) / Math.PI;
  return Math.max(HALL_MIN_FOV_DEG, Math.min(160, fov));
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
      return hallCameraPreset(Math.max(1, orderedTopicIds.length));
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
      const insideAt = Math.min(6.5, slot.corridorLength * 0.5);
      const inside: Vec3 = [doorFloor[0] + out[0] * insideAt, 3.0, doorFloor[2] + out[2] * insideAt];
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
    const insideAt = Math.min(7.0, slot.corridorLength * 0.5);
    const inside: Vec3 = [door[0] + out[0] * insideAt, 3.05, door[2] + out[2] * insideAt];
    const doorPoint: Vec3 = [door[0], 3.05, door[2]];
    const front: Vec3 = [door[0] - out[0] * 3.4, 3.1, door[2] - out[2] * 3.4];
    // Aus dem Raum heraus zuerst mittig durch den Raumzugang (kein Schnitt durch die
    // Eingangswand, besonders bei langen/versetzten Gängen).
    const dx = currentPosition[0] - door[0];
    const dz = currentPosition[2] - door[2];
    const along = dx * out[0] + dz * out[2];
    const exitInsideRoom = along > slot.corridorLength + 0.3;
    const entrance: Vec3 = [
      door[0] + out[0] * (slot.corridorLength + 0.8),
      3.05,
      door[2] + out[2] * (slot.corridorLength + 0.8),
    ];
    return buildPath([
      currentPosition,
      ...(exitInsideRoom ? [entrance] : []),
      inside,
      doorPoint,
      front,
      hub,
      ...toRoute.slice(1),
    ]);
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
    const corridorLength = slot.corridorLength;
    const inCorridor = along > -0.5 && along <= corridorLength + 0.5 && lateral < 2.2;
    const inRoom =
      along > corridorLength - 0.5 &&
      along < corridorLength + ROOM_DEPTH + 2 &&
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
