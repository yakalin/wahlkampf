import { describe, expect, it } from 'vitest';
import {
  DOOR_FRAME_WIDTH,
  DOOR_OUTER_WIDTH,
  DOOR_WIDTH,
  HALL_CENTER,
  HALL_DOOR_RADIUS,
  PLENARY_CORRIDOR_END_X,
  PLENARY_CORRIDOR_START_X,
  PLENARY_CORRIDOR_Z,
  PLENARY_PORTAL_ANGLE_DEG,
  PLENARY_PORTAL_WIDTH,
  ROOM_CORRIDOR_LENGTH,
  ROOM_DEPTH,
  ROOM_HALF_WIDTH,
  getDoorSlot,
  hallColumnAnglesDeg,
  hallDoorAnglesDeg,
  hallFovDeg,
  hallRequiredHalfHTan,
  plenaryPortalPosition,
  roomLocalToWorld,
  type DoorSlot,
  type Vec3,
} from './layout';
import { PLENARY_SIZE } from '../plenary3d/layout';
import { PLENARY_GROUP_ORIGIN } from './plenaryLayout';

type P2 = [number, number];

function doorPoint(slot: DoorSlot, x: number, z: number): P2 {
  const cosR = Math.cos(slot.rotationY);
  const sinR = Math.sin(slot.rotationY);
  return [
    slot.doorPosition[0] + x * cosR + z * sinR,
    slot.doorPosition[2] - x * sinR + z * cosR,
  ];
}

/** Rechteck in lokalen Türkoordinaten (x quer, z negativ = nach außen). */
function doorRect(slot: DoorSlot, x0: number, x1: number, z0: number, z1: number): P2[] {
  return [
    doorPoint(slot, x0, z0),
    doorPoint(slot, x1, z0),
    doorPoint(slot, x1, z1),
    doorPoint(slot, x0, z1),
  ];
}

function portalRect(x0: number, x1: number, z0: number, z1: number): P2[] {
  const pos = plenaryPortalPosition();
  const rot = (-PLENARY_PORTAL_ANGLE_DEG * Math.PI) / 180;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const pt = (x: number, z: number): P2 => [
    pos[0] + x * cosR + z * sinR,
    pos[2] - x * sinR + z * cosR,
  ];
  return [pt(x0, z0), pt(x1, z0), pt(x1, z1), pt(x0, z1)];
}

function axes(poly: P2[]): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    out.push([-dz / len, dx / len]);
  }
  return out;
}

function project(poly: P2[], axis: P2): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const v = p[0] * axis[0] + p[1] * axis[1];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/** SAT-Überlappung; optional mit Mindestabstand (negatives Ergebnis = Abstand in m). */
function polygonGap(a: P2[], b: P2[]): number {
  let gap = -Infinity;
  for (const axis of [...axes(a), ...axes(b)]) {
    const [aMin, aMax] = project(a, axis);
    const [bMin, bMax] = project(b, axis);
    gap = Math.max(gap, Math.max(bMin - aMax, aMin - bMax));
  }
  return gap;
}

function polygonsOverlap(a: P2[], b: P2[]): boolean {
  return polygonGap(a, b) < -1e-6;
}

function pointSegDist(p: P2, a: P2, b: P2): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
}

function pointInPolygon(p: P2, poly: P2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** Abstand eines Punkts zu einem konvexen Polygon (0, wenn innerhalb). */
function pointPolygonDist(p: P2, poly: P2[]): number {
  if (pointInPolygon(p, poly)) return 0;
  let min = Infinity;
  for (let i = 0; i < poly.length; i++) {
    min = Math.min(min, pointSegDist(p, poly[i]!, poly[(i + 1) % poly.length]!));
  }
  return min;
}

/** Kleinster Abstand zwischen zwei Polygonen (0, wenn sie sich schneiden). */
function polygonDistance(a: P2[], b: P2[]): number {
  if (polygonsOverlap(a, b)) return 0;
  let min = Infinity;
  for (const p of a) min = Math.min(min, pointPolygonDist(p, b));
  for (const p of b) min = Math.min(min, pointPolygonDist(p, a));
  return min;
}

/** Vereinigung aus Gang und Raum eines Tür-Slots als zwei Rechtecke (Türkoordinaten). */
function roomRectangles(slot: DoorSlot): P2[][] {
  const corridorHalf = 1.75; // Gangbreite 3.3 + Wandstärke (außen 1,74)
  const roomHalf = ROOM_HALF_WIDTH + 0.35; // Außenkanten von Wänden/Stirnwand
  // Gang: von der Tür (z=0) bis zum Raumbeginn.
  const corridor = doorRect(slot, -corridorHalf, corridorHalf, -slot.corridorLength, 0.3);
  // Raum: ab Raumbeginn bis zur Stirnwand (inkl. kleiner Wandüberstände).
  const room = doorRect(
    slot,
    -roomHalf,
    roomHalf,
    -slot.corridorLength - ROOM_DEPTH - 0.35,
    -slot.corridorLength + 0.25,
  );
  return [corridor, room];
}

describe('Eingangshalle 6–9 Türen (Variante A)', () => {
  const counts = [6, 7, 8, 9] as const;

  it('behält bei 6 Türen die bisherige Anordnung (±40°)', () => {
    expect(hallDoorAnglesDeg(6)).toEqual([-40, -24, -8, 8, 24, 40]);
  });

  it.each(counts)('Türabstand ≥ Türbreite + Säulen bei %i Türen', (count) => {
    const angles = hallDoorAnglesDeg(count);
    for (let i = 1; i < angles.length; i++) {
      const spacingDeg = angles[i]! - angles[i - 1]!;
      const arc = ((spacingDeg * Math.PI) / 180) * HALL_DOOR_RADIUS;
      // DOOR_WIDTH + seitliche Rahmenpfosten = DOOR_FRAME_WIDTH, plus 0,2 m Luft.
      expect(arc).toBeGreaterThanOrEqual(DOOR_FRAME_WIDTH + 0.2);
      expect(arc).toBeGreaterThan(DOOR_WIDTH);
    }
    // Sichtbare Türkörper (Sockel/Schild) überlappen sich nicht.
    for (let i = 0; i < count; i++) {
      const a = getDoorSlot(i, count);
      const b = getDoorSlot(i + 1, count);
      if (i + 1 >= count) break;
      const rectA = doorRect(
        a,
        -DOOR_OUTER_WIDTH / 2,
        DOOR_OUTER_WIDTH / 2,
        -0.25,
        0.65,
      );
      const rectB = doorRect(
        b,
        -DOOR_OUTER_WIDTH / 2,
        DOOR_OUTER_WIDTH / 2,
        -0.25,
        0.65,
      );
      expect(polygonsOverlap(rectA, rectB)).toBe(false);
    }
  });

  it('7–9 Türen: 15° Abstand, Bogen nach links versetzt, rechts ≥ 22° Abstand zum Plenar-Portal', () => {
    for (const count of [7, 8, 9] as const) {
      const angles = hallDoorAnglesDeg(count);
      const spacing = angles[1]! - angles[0]!;
      expect(spacing).toBeGreaterThanOrEqual(15 - 1e-9);
      expect(angles[angles.length - 1]! - angles[0]!).toBeLessThanOrEqual(120 + 1e-9);
      // Plenar-Portal (74°): Tür und Portal dürfen nicht ineinander stehen
      expect(PLENARY_PORTAL_ANGLE_DEG - angles[angles.length - 1]!).toBeGreaterThanOrEqual(22 - 1e-9);
      expect(angles[0]).toBeGreaterThanOrEqual(-70);
    }
    const angles9 = hallDoorAnglesDeg(9);
    expect(angles9[0]).toBeCloseTo(-68, 6);
    expect(angles9[8]).toBeCloseTo(52, 6);
  });

  it.each(counts)('Türen, Schilder und Säulen überlappen nicht (%i Türen)', (count) => {
    const columnAngles = hallColumnAnglesDeg(count);
    // Bei 7–9 Türen (15° Abstand) keine Säulen zwischen den eng stehenden Schildern.
    if (count >= 7) {
      for (const deg of columnAngles) {
        for (const doorDeg of hallDoorAnglesDeg(count)) {
          expect(Math.abs(deg - doorDeg)).toBeGreaterThanOrEqual(12 - 1e-9);
        }
      }
    }
    const columnRects: P2[][] = columnAngles.map((deg) => {
      const rad = (deg * Math.PI) / 180;
      const r = 13.1;
      const cx = HALL_CENTER[0] + Math.sin(rad) * r;
      const cz = HALL_CENTER[2] - Math.cos(rad) * r;
      const half = 0.62; // Sockel 1,05 + etwas Rand
      return [
        [cx - half, cz - half],
        [cx + half, cz - half],
        [cx + half, cz + half],
        [cx - half, cz + half],
      ];
    });
    for (let i = 0; i < count; i++) {
      const slot = getDoorSlot(i, count);
      const door = doorRect(slot, -DOOR_OUTER_WIDTH / 2, DOOR_OUTER_WIDTH / 2, -0.25, 0.65);
      for (const column of columnRects) {
        expect(polygonsOverlap(door, column)).toBe(false);
      }
    }
  });

  it.each(counts)('Plenar-Portal bleibt frei (%i Türen)', (count) => {
    const portalOuterHalf = Math.max(
      PLENARY_PORTAL_WIDTH / 2 + 0.46,
      2.3, // Schildbreite 4,6
    );
    const portal = portalRect(-portalOuterHalf, portalOuterHalf, -0.35, 0.48);
    for (let i = 0; i < count; i++) {
      const slot = getDoorSlot(i, count);
      const door = doorRect(slot, -DOOR_OUTER_WIDTH / 2, DOOR_OUTER_WIDTH / 2, -0.25, 0.65);
      expect(polygonsOverlap(door, portal)).toBe(false);
      expect(polygonDistance(door, portal)).toBeGreaterThan(0.15);
    }
  });

  it.each(counts)('Räume und Gänge durchdringen sich nicht (%i Türen)', (count) => {
    const slots = Array.from({ length: count }, (_, i) => getDoorSlot(i, count));
    // Alle Paare: Gang/Gang, Gang/Raum, Raum/Raum.
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const rectsA = roomRectangles(slots[i]!);
        const rectsB = roomRectangles(slots[j]!);
        for (const a of rectsA) {
          for (const b of rectsB) {
            expect(polygonsOverlap(a, b)).toBe(false);
          }
        }
      }
    }
  });

  it.each(counts)('Räume bleiben frei vom Plenarsaal und dessen Gang (%i Türen)', (count) => {
    const plenaryCenter: P2 = [PLENARY_GROUP_ORIGIN[0], PLENARY_GROUP_ORIGIN[2]];
    const corridor: P2[] = [
      [PLENARY_CORRIDOR_START_X - 0.5, PLENARY_CORRIDOR_Z - 2.0],
      [PLENARY_CORRIDOR_END_X, PLENARY_CORRIDOR_Z - 2.0],
      [PLENARY_CORRIDOR_END_X, PLENARY_CORRIDOR_Z + 2.0],
      [PLENARY_CORRIDOR_START_X - 0.5, PLENARY_CORRIDOR_Z + 2.0],
    ];
    for (let i = 0; i < count; i++) {
      const slot = getDoorSlot(i, count);
      for (const rect of roomRectangles(slot)) {
        expect(polygonsOverlap(rect, corridor)).toBe(false);
        // Abstand zur runden Saalwand (Radius 22) – mindestens 0,3 m Luft.
        const dist = pointPolygonDist(plenaryCenter, rect);
        expect(dist).toBeGreaterThan(PLENARY_SIZE.wallRadius + 0.3);
      }
    }
  });

  it('gestaffelte Gänge: 24/34 m abwechselnd', () => {
    const lengths = (count: number) =>
      Array.from({ length: count }, (_, i) => getDoorSlot(i, count).corridorLength);
    expect(lengths(6)).toEqual([24, 34, 24, 34, 24, 34]);
    expect(lengths(7)).toEqual([24, 34, 24, 34, 24, 34, 24]);
    expect(lengths(8)).toEqual([24, 34, 24, 34, 24, 34, 24, 34]);
    // Seit dem Bogenversatz (rechts max. 52°) braucht kein Gang mehr 50 m wegen des Plenarsaals
    expect(lengths(9)).toEqual([24, 34, 24, 34, 24, 34, 24, 34, 24]);
    // Benachbarte Gänge unterscheiden sich (Versatz), keine zwei langen Nachbarn.
    for (const count of counts) {
      const l = lengths(count);
      for (let i = 1; i < l.length; i++) expect(l[i]).not.toBe(l[i - 1]);
    }
  });

  it('lokale Raumkoordinaten bleiben gültig: Raumbeginn = Ganglänge vom Tor', () => {
    for (const count of counts) {
      for (let i = 0; i < count; i++) {
        const slot = getDoorSlot(i, count);
        // Raumbeginn in lokalen Raumkoordinaten liegt bei z = −ROOM_CORRIDOR_LENGTH (−24).
        const localEntrance: Vec3 = [0, 0, -ROOM_CORRIDOR_LENGTH];
        const world = roomLocalToWorld(slot, localEntrance);
        const expected: Vec3 = [
          slot.doorPosition[0] + slot.outward[0] * slot.corridorLength,
          0,
          slot.doorPosition[2] + slot.outward[2] * slot.corridorLength,
        ];
        expect(world[0]).toBeCloseTo(expected[0], 6);
        expect(world[2]).toBeCloseTo(expected[2], 6);
      }
    }
  });

  it.each([
    [1400, 900],
    [1920, 1080],
    [1366, 768],
    [390, 844],
  ])('Hallenkamera zeigt alle Türen bei %i×%i', (w, h) => {
    const aspect = w / h;
    for (const count of counts) {
      const fov = hallFovDeg(aspect, count);
      const tanHalfH = Math.tan((fov * Math.PI) / 360) * aspect;
      const required = hallRequiredHalfHTan(count);
      expect(tanHalfH).toBeGreaterThanOrEqual(required);
      expect(fov).toBeGreaterThanOrEqual(56);
      expect(fov).toBeLessThan(180);
    }
  });
});
