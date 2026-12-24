/**
 * Gemeinsamer, an den echten Plenarsaal des Deutschen Bundestags angelehnter Saal
 * (stilisierter Low-Poly-Nachbau, kein exakter Nachbau, kein Bundesadler/Wappen).
 *
 * Lokales Koordinatensystem (siehe layout.ts):
 *   Ursprung = Mitte des Rings auf Bodenhöhe, +Y oben, −Z Präsidium/Stirnwand,
 *   +Z Besucher-/Kameraseite. Einheiten ≈ Meter.
 *
 * Genutzt von der Tour-Welt (world3d) und der Showdown-Bühne (showdown3d).
 * Der Boxring selbst wird NICHT gerendert (ring=true hebt nur die freie Mitte hervor).
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Delegates } from './Delegates';
import { MeshBuilder, makeRng } from './geometry';
import type { SeatColoring, SeatSpec } from './seating';

export type { SeatColoring } from './seating';
import {
  PLENARY_BOARD_POSITION,
  PLENARY_BOARD_ROTATION_Y,
  PLENARY_ENTRANCE_ANGLE_DEG,
  PLENARY_ENTRANCE_BAY_DEG,
  PLENARY_FREE_RADIUS,
  PLENARY_PODIUM_POSITION,
  PLENARY_RING_RADIUS,
  PLENARY_SIZE,
  PLENARY_STENOGRAPHER_POSITION,
  plenaryPolar,
} from './layout';

export interface PlenaryHallProps {
  quality: 'high' | 'low';
  /** Showdown: freie Mitte dezent als Ringfläche hervorheben (Ring nicht selbst rendern). */
  ring?: boolean;
  /** Stilisierte Publikums-Figuren (Standard: true bei high, false bei low). */
  crowd?: boolean;
  /**
   * Runde 4: Abgeordnete auf den Sitzen, nach Übereinstimmung eingefärbt (Reveal).
   * null/undefined = alle Abgeordneten neutral (gedeckte Kleidung). Siehe SeatColoring.
   */
  seatColoring?: SeatColoring | null;
}

const DEG = Math.PI / 180;
const SEAT_ARC = PLENARY_SIZE.seatArcDeg * DEG;
const PODIUM_TARGET: [number, number] = [0, PLENARY_PODIUM_POSITION[2]];
/** Freier Eingangsgang (Sitzreihen, Pulte, Tribünenboden und Publikum ausgespart). */
const ENTRANCE_ANGLE = PLENARY_ENTRANCE_ANGLE_DEG * DEG;
const ENTRANCE_BAY = PLENARY_ENTRANCE_BAY_DEG * DEG;

function inEntranceBay(a: number): boolean {
  let diff = Math.abs(a - ENTRANCE_ANGLE);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff < ENTRANCE_BAY;
}

/** Ruft `cb` für die Teile von [a0, a1] außerhalb des Eingangsgangs auf (Reihenfolge bleibt). */
function forEachArcOutsideBay(
  a0: number,
  a1: number,
  cb: (from: number, to: number) => void,
): void {
  const lo = ENTRANCE_ANGLE - ENTRANCE_BAY;
  const hi = ENTRANCE_ANGLE + ENTRANCE_BAY;
  if (a1 <= a0) return;
  if (a1 <= lo || a0 >= hi) {
    cb(a0, a1);
    return;
  }
  if (a0 < lo) cb(a0, Math.min(a1, lo));
  if (a1 > hi) cb(Math.max(a0, hi), a1);
}

/* ------------------------------------------------------------------ */
/* Sitzreihen-Konfiguration                                            */
/* ------------------------------------------------------------------ */

interface RowConfig {
  rows: number;
  depth: number;
  rise: number;
  inner: number;
  baseY: number;
  seatSpacing: number;
}

function rowConfig(high: boolean): RowConfig {
  return high
    ? { rows: 11, depth: 0.92, rise: 0.33, inner: 8.5, baseY: 0.18, seatSpacing: 0.8 }
    : { rows: 8, depth: 1.24, rise: 0.45, inner: 8.5, baseY: 0.2, seatSpacing: 1.12 };
}

function rowFloorY(cfg: RowConfig, i: number): number {
  return cfg.baseY + i * cfg.rise;
}

/** Sitzblöcke je Saalseite (Grad ab +Z, positiv = +X-Seite). */
const BLOCKS_DEG: ReadonlyArray<readonly [number, number]> = [
  [2.0, 13.5],
  [16.5, 39.5],
  [42.5, 65.5],
  [68.5, 91.5],
  [94.5, 116.0],
];

const AISLES: ReadonlyArray<{ centreDeg: number; halfDeg: number }> = [
  { centreDeg: 0, halfDeg: 2.0 },
  { centreDeg: 15, halfDeg: 1.5 },
  { centreDeg: 41, halfDeg: 1.5 },
  { centreDeg: 67, halfDeg: 1.5 },
  { centreDeg: 93, halfDeg: 1.5 },
];

const SEAT_COLORS = ['#5a63b5', '#4c5aa8', '#5560b0', '#505cae', '#4b58a5'];
const GOV_COLORS = ['#4b566e', '#515d77', '#465068'];
const GALLERY_COLORS = ['#3d4a6c', '#445274', '#394568', '#414e70'];
const CROWD_BODY_COLORS = [
  '#33405c', '#4a4f5e', '#6b4b45', '#3f5a52', '#7a6a54',
  '#2f3a4a', '#5c4a63', '#8a857c', '#40506b', '#54473c',
];
const CROWD_HEAD_COLORS = ['#e8c1a0', '#d4a37f', '#b5815d', '#8d5e42', '#f0cfb2', '#6f4832'];

interface SeatData {
  seats: SeatSpec[];
  cushion: THREE.Matrix4[];
  back: THREE.Matrix4[];
  colors: THREE.Color[];
  terminals: THREE.Matrix4[];
}

function yawToward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

function buildSeatData(high: boolean): SeatData {
  const cfg = rowConfig(high);
  const rng = makeRng(0x51a7c0de);
  const pick = (palette: string[]): string => palette[Math.floor(rng() * palette.length) % palette.length] ?? palette[0] ?? '#5a63b5';
  const specs: SeatSpec[] = [];
  const terminals: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  // Halbrund-Reihen
  for (let i = 0; i < cfg.rows; i++) {
    const floorY = rowFloorY(cfg, i);
    const rowBase = cfg.inner + i * cfg.depth;
    const seatR = rowBase + 0.6;
    const rowY = floorY + 0.42;
    for (const [b0, b1] of BLOCKS_DEG) {
      for (const sign of [1, -1] as const) {
        // Beide Saalseiten gleichmäßig besetzen (früher ergab sign=-1 einen negativen
        // Winkel-Span → nur 1 Sitz pro Block und Reihe auf der linken Saalseite).
        const aLo = (sign > 0 ? b0 : -b1) * DEG;
        const aHi = (sign > 0 ? b1 : -b0) * DEG;
        const span = aHi - aLo;
        const usable = span * seatR - 0.36;
        const n = Math.max(1, Math.floor(usable / cfg.seatSpacing));
        const step = span / n;
        for (let k = 0; k < n; k++) {
          const a = aLo + (k + 0.5) * step;
          if (inEntranceBay(a)) continue;
          const x = seatR * Math.sin(a);
          const z = seatR * Math.cos(a);
          specs.push({
            x,
            y: rowY,
            z,
            yaw: yawToward(x, z, PODIUM_TARGET[0], PODIUM_TARGET[1]),
            kind: 'seat',
            color: pick(SEAT_COLORS),
          });
          if (k % 5 === 2) {
            const tr = rowBase + 0.27;
            dummy.position.set(tr * Math.sin(a), floorY + 0.87, tr * Math.cos(a));
            dummy.rotation.set(-0.24, yawToward(x, z, PODIUM_TARGET[0], PODIUM_TARGET[1]), 0, 'YXZ');
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            terminals.push(dummy.matrix.clone());
          }
        }
      }
    }
  }

  // Regierungsbank & Bundesratsbank: je 2 erhöhte Reihen links/rechts
  const govRows = [
    { r: 13.62, floor: 0.55, a0: 129, a1: 151 },
    { r: 14.82, floor: 0.78, a0: 129, a1: 151 },
  ];
  for (const row of govRows) {
    for (const sign of [1, -1] as const) {
      const aLo = (sign > 0 ? row.a0 : -row.a1) * DEG;
      const aHi = (sign > 0 ? row.a1 : -row.a0) * DEG;
      const usable = (aHi - aLo) * row.r - 0.5;
      const n = Math.max(2, Math.floor(usable / 0.85));
      const step = (aHi - aLo) / n;
      for (let k = 0; k < n; k++) {
        const a = aLo + (k + 0.5) * step;
        const x = row.r * Math.sin(a);
        const z = row.r * Math.cos(a);
        specs.push({
          x,
          y: row.floor + 0.42,
          z,
          yaw: yawToward(x, z, PODIUM_TARGET[0], PODIUM_TARGET[1]),
          kind: 'gov',
          color: pick(GOV_COLORS),
        });
      }
    }
  }

  // Untere Besuchertribüne: 2 Reihen umlaufend (hinten & Seiten)
  const galFloor = PLENARY_SIZE.galleryHeight;
  for (const r of [20.05, 20.78]) {
    const half = (high ? 138 : 132) * DEG;
    const usable = 2 * half * r - 0.6;
    const n = Math.max(2, Math.floor(usable / (high ? 0.8 : 1.0)));
    const step = (2 * half) / n;
    for (let k = 0; k < n; k++) {
      const a = -half + (k + 0.5) * step;
      if (inEntranceBay(a)) continue;
      const x = r * Math.sin(a);
      const z = r * Math.cos(a);
      specs.push({
        x,
        y: galFloor + 0.42,
        z,
        yaw: yawToward(x, z, 0, 0),
        kind: 'gallery',
        color: pick(GALLERY_COLORS),
      });
    }
  }

  // Obere Tribüne: eine Reihe über der Eingangsseite
  const upperFloor = PLENARY_SIZE.upperGalleryHeight;
  {
    const r = 21.2;
    const half = (high ? 72 : 62) * DEG;
    const usable = 2 * half * r - 0.6;
    const n = Math.max(2, Math.floor(usable / (high ? 0.82 : 1.05)));
    const step = (2 * half) / n;
    for (let k = 0; k < n; k++) {
      const a = -half + (k + 0.5) * step;
      const x = r * Math.sin(a);
      const z = r * Math.cos(a);
      specs.push({
        x,
        y: upperFloor + 0.42,
        z,
        yaw: yawToward(x, z, 0, 0),
        kind: 'gallery',
        color: pick(GALLERY_COLORS),
      });
    }
  }

  // Instanz-Matrizen
  const cushion: THREE.Matrix4[] = [];
  const back: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const localBack = new THREE.Matrix4().makeRotationX(0.13);
  localBack.setPosition(0, 0.34, 0.25);
  for (const s of specs) {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cushion.push(dummy.matrix.clone());
    back.push(dummy.matrix.clone().multiply(localBack));
    colors.push(new THREE.Color(s.color));
  }
  return { seats: specs, cushion, back, colors, terminals };
}

/* ------------------------------------------------------------------ */
/* Statische Architektur-Geometrien (gemergt)                          */
/* ------------------------------------------------------------------ */

interface ArchGeom {
  terraces: THREE.BufferGeometry;
  aisles: THREE.BufferGeometry;
  stone: THREE.BufferGeometry;
  rails: THREE.BufferGeometry;
  desks: THREE.BufferGeometry;
  panels: THREE.BufferGeometry;
  wallRibs: THREE.BufferGeometry;
  pilasters: THREE.BufferGeometry;
  nosings: THREE.BufferGeometry;
}

const GAL_ARC = 146 * DEG;
const UPPER_ARC = 74 * DEG;
/** Außenradius des Rings in der freien Mitte (nur dezente Bodenmarkierung). */
const RING_MARK_RADIUS = PLENARY_RING_RADIUS + 0.1;

function buildArchitecture(high: boolean): ArchGeom {
  const detail = high ? 1 : 1.8;
  const terraces = new MeshBuilder(detail);
  const aisles = new MeshBuilder(1.5);
  const stone = new MeshBuilder(detail);
  const rails = new MeshBuilder(1);
  const desks = new MeshBuilder(detail);
  const panels = new MeshBuilder(detail);
  const wallRibs = new MeshBuilder(1);
  const pilasters = new MeshBuilder(1);
  const nosings = new MeshBuilder(detail);
  const cfg = rowConfig(high);

  // Stufenförmiges Halbrund + Sitzreihen-Stufen
  for (let i = 0; i < cfg.rows; i++) {
    const r0 = cfg.inner + i * cfg.depth;
    const r1 = r0 + cfg.depth;
    const y = rowFloorY(cfg, i);
    const yPrev = i === 0 ? 0 : rowFloorY(cfg, i - 1);
    forEachArcOutsideBay(-SEAT_ARC, SEAT_ARC, (a0, a1) =>
      terraces.addSector({
        r0,
        r1,
        y0: yPrev,
        y1: y,
        a0,
        a1,
        top: true,
        inner: true,
        bottom: false,
        outer: false,
        caps: true,
      }),
    );
    forEachArcOutsideBay(-SEAT_ARC, SEAT_ARC, (a0, a1) =>
      nosings.addSector({
        r0: r0,
        r1: r0 + 0.07,
        y0: y,
        y1: y + 0.012,
        a0,
        a1,
        top: true,
        inner: false,
        outer: false,
        caps: false,
      }),
    );
  }
  const lastR = cfg.inner + cfg.rows * cfg.depth;
  const lastY = rowFloorY(cfg, cfg.rows - 1);
  forEachArcOutsideBay(-SEAT_ARC, SEAT_ARC, (a0, a1) =>
    terraces.addSector({
      r0: lastR - 0.02,
      r1: lastR,
      y0: 0,
      y1: lastY,
      a0,
      a1,
      top: false,
      inner: false,
      outer: true,
      caps: false,
    }),
  );

  // Gang-Streifen (dunkler Teppich) über die Stufen
  for (let i = 0; i < cfg.rows; i++) {
    const rowBase = cfg.inner + i * cfg.depth;
    const y = rowFloorY(cfg, i);
    for (const aisle of AISLES) {
      for (const sign of [1, -1] as const) {
        if (aisle.centreDeg === 0 && sign === -1) continue;
        const aA = (aisle.centreDeg - aisle.halfDeg) * DEG * sign;
        const aB = (aisle.centreDeg + aisle.halfDeg) * DEG * sign;
        const from = Math.min(aA, aB);
        const to = Math.max(aA, aB);
        forEachArcOutsideBay(from, to, (a0, a1) =>
          aisles.addSector({
            r0: rowBase + 0.02,
            r1: rowBase + cfg.depth - 0.02,
            y0: y,
            y1: y + 0.016,
            a0,
            a1,
            top: true,
            inner: false,
            outer: false,
            caps: false,
          }),
        );
      }
    }
  }

  // Sitzreihen-Tische (helle Pulte) + Frontblenden
  for (let i = 0; i < cfg.rows; i++) {
    const rowBase = cfg.inner + i * cfg.depth;
    const floorY = rowFloorY(cfg, i);
    const rMid = rowBase + 0.26;
    const margin = 0.24 / rMid;
    for (const [b0, b1] of BLOCKS_DEG) {
      for (const sign of [1, -1] as const) {
        const aA = Math.min(b0, b1) * DEG * sign;
        const aB = Math.max(b0, b1) * DEG * sign;
        const a0 = aA + margin;
        const a1 = aB - margin;
        if (a1 <= a0) continue;
        forEachArcOutsideBay(a0, a1, (s0, s1) => {
          desks.addSector({
            r0: rowBase + 0.08,
            r1: rowBase + 0.44,
            y0: floorY + 0.7,
            y1: floorY + 0.76,
            a0: s0,
            a1: s1,
            top: true,
            bottom: true,
            inner: true,
            outer: true,
            caps: true,
          });
          panels.addSector({
            r0: rowBase + 0.08,
            r1: rowBase + 0.125,
            y0: floorY + 0.38,
            y1: floorY + 0.71,
            a0: s0,
            a1: s1,
            top: true,
            bottom: true,
            inner: true,
            outer: true,
            caps: true,
          });
        });
      }
    }
  }

  // Regierungsbänke: Podeste, Stufe, Tische
  for (const sign of [1, -1] as const) {
    const a0 = (sign > 0 ? 128 : -152) * DEG;
    const a1 = (sign > 0 ? 152 : -128) * DEG;
    stone.addSector({ r0: 12.35, r1: 12.7, y0: 0, y1: 0.28, a0, a1, top: true, inner: true, outer: true, caps: true });
    stone.addSector({
      r0: 12.7,
      r1: 14.05,
      y0: 0,
      y1: 0.55,
      a0,
      a1,
      top: true,
      inner: true,
      outer: false,
      caps: true,
    });
    stone.addSector({
      r0: 14.05,
      r1: 15.55,
      y0: 0,
      y1: 0.78,
      a0,
      a1,
      top: true,
      inner: true,
      outer: true,
      caps: true,
    });
  }
  const govDesks = [
    { r0: 12.95, r1: 13.37, floor: 0.55, span: [129.2, 150.8] as const },
    { r0: 14.15, r1: 14.57, floor: 0.78, span: [129.2, 150.8] as const },
  ];
  for (const row of govDesks) {
    for (const sign of [1, -1] as const) {
      const aLo = (sign > 0 ? row.span[0] : -row.span[1]) * DEG;
      const aHi = (sign > 0 ? row.span[1] : -row.span[0]) * DEG;
      const margin = 0.28 / ((row.r0 + row.r1) / 2);
      const a0 = aLo + margin;
      const a1 = aHi - margin;
      desks.addSector({
        r0: row.r0,
        r1: row.r1,
        y0: row.floor + 0.7,
        y1: row.floor + 0.76,
        a0,
        a1,
        top: true,
        bottom: true,
        inner: true,
        outer: true,
        caps: true,
      });
      panels.addSector({
        r0: row.r0,
        r1: row.r0 + 0.045,
        y0: row.floor + 0.38,
        y1: row.floor + 0.71,
        a0,
        a1,
        top: true,
        bottom: true,
        inner: true,
        outer: true,
        caps: true,
      });
    }
  }

  // Besuchertribünen: Geschossdecken, Brüstungen, Handläufe, Stützen
  const gIn = PLENARY_SIZE.galleryRadius;
  const gY = PLENARY_SIZE.galleryHeight;
  forEachArcOutsideBay(-GAL_ARC, GAL_ARC, (a0, a1) =>
    stone.addSector({
      r0: gIn,
      r1: 22.0,
      y0: gY - 0.2,
      y1: gY,
      a0,
      a1,
      top: true,
      bottom: true,
      inner: true,
      outer: false,
      caps: true,
    }),
  );
  forEachArcOutsideBay(-GAL_ARC, GAL_ARC, (a0, a1) =>
    stone.addSector({
      r0: gIn,
      r1: gIn + 0.16,
      y0: gY,
      y1: gY + 0.57,
      a0,
      a1,
      top: true,
      inner: true,
      outer: true,
      caps: true,
    }),
  );
  forEachArcOutsideBay(-GAL_ARC, GAL_ARC, (a0, a1) =>
    rails.addSector({
      r0: gIn + 0.03,
      r1: gIn + 0.13,
      y0: gY + 1.17,
      y1: gY + 1.24,
      a0,
      a1,
      top: true,
      bottom: true,
      inner: true,
      outer: true,
      caps: true,
    }),
  );

  const uIn = 20.4;
  const uY = PLENARY_SIZE.upperGalleryHeight;
  stone.addSector({
    r0: uIn,
    r1: 22.0,
    y0: uY - 0.2,
    y1: uY,
    a0: -UPPER_ARC,
    a1: UPPER_ARC,
    top: true,
    bottom: true,
    inner: true,
    outer: false,
    caps: true,
  });
  stone.addSector({
    r0: uIn,
    r1: uIn + 0.16,
    y0: uY,
    y1: uY + 0.53,
    a0: -UPPER_ARC,
    a1: UPPER_ARC,
    top: true,
    inner: true,
    outer: true,
    caps: true,
  });
  rails.addSector({
    r0: uIn + 0.03,
    r1: uIn + 0.13,
    y0: uY + 1.07,
    y1: uY + 1.14,
    a0: -UPPER_ARC,
    a1: UPPER_ARC,
    top: true,
    bottom: true,
    inner: true,
    outer: true,
    caps: true,
  });

  for (const ang of [-140, -105, -70, -35, 0, 35, 70, 105, 140]) {
    if (inEntranceBay(ang * DEG)) continue;
    const [x, , z] = plenaryPolar(19.88, ang, 0);
    stone.addBox(x, (gY - 0.2) / 2, z, 0.32, gY - 0.2, 0.32, ang * DEG);
  }

  // Wandvertäfelung / vertikale Struktur der Stirnwand (hinter dem Präsidium)
  for (let k = -12; k <= 12; k++) {
    wallRibs.addBox(k * 0.825, 5.7, -19.06, 0.14, 10.9, 0.14);
  }

  // Vertikale Pilaster am oberen Wandkranz (verbindet Tribüne und Kuppel)
  for (let k = 0; k < 24; k++) {
    const ang = (k * 15 + 7.5) * DEG;
    const r = PLENARY_SIZE.wallRadius - 0.2;
    pilasters.addBox(
      r * Math.sin(ang),
      8.86,
      r * Math.cos(ang),
      0.34,
      4.55,
      0.26,
      ang,
    );
  }

  return {
    terraces: terraces.build(),
    aisles: aisles.build(),
    stone: stone.build(),
    rails: rails.build(),
    desks: desks.build(),
    panels: panels.build(),
    wallRibs: wallRibs.build(),
    pilasters: pilasters.build(),
    nosings: nosings.build(),
  };
}

/* ------------------------------------------------------------------ */
/* Spiegelkegel                                                        */
/* ------------------------------------------------------------------ */

interface MirrorData {
  matrices: THREE.Matrix4[];
  colors: THREE.Color[];
}

function buildMirror(high: boolean): MirrorData {
  const sizes = PLENARY_SIZE;
  const yB = sizes.mirrorConeBottomY;
  const yT = sizes.mirrorConeTopY;
  const rB = sizes.mirrorConeBottomRadius;
  const rT = sizes.mirrorConeTopRadius;
  const slope = (rT - rB) / (yT - yB);
  const tiltX = Math.PI / 2 + Math.atan(slope);
  const rings = high ? 9 : 6;
  const rng = makeRng(0x3f1c2b);
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const dummy = new THREE.Object3D();
  const mirrorPalette = [0.86, 0.93, 0.98, 1.0, 0.9];
  for (let j = 0; j < rings; j++) {
    const t = (j + 0.5) / rings;
    const y = yB + t * (yT - yB);
    const r = rB + t * (rT - rB);
    const count = Math.max(6, Math.round((2 * Math.PI * r) / 0.56));
    for (let k = 0; k < count; k++) {
      const a = ((k + 0.5) / count) * Math.PI * 2;
      dummy.position.set(r * Math.sin(a), y, r * Math.cos(a));
      dummy.rotation.set(tiltX, a, 0, 'YXZ');
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
      const v = mirrorPalette[Math.floor(rng() * mirrorPalette.length)] ?? 1;
      colors.push(new THREE.Color(v * 0.8, v * 0.9, v));
    }
  }
  return { matrices, colors };
}

/* ------------------------------------------------------------------ */
/* Texturen                                                            */
/* ------------------------------------------------------------------ */

function makeSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#dfeeff');
    g.addColorStop(0.45, '#b4d3f4');
    g.addColorStop(1, '#83aede');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoardTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#14243f');
    g.addColorStop(0.55, '#0c1a33');
    g.addColorStop(1, '#101d38');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(126,168,255,0.16)';
    ctx.lineWidth = 2;
    for (let r = 70; r <= 300; r += 52) {
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.96, r, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(240,197,110,0.28)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.2, h * (0.24 + i * 0.1));
      ctx.lineTo(w * (0.5 + i * 0.06), h * (0.24 + i * 0.1));
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(160,190,255,0.32)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = 'rgba(245,197,66,0.35)';
    for (const [x, y] of [
      [24, 24],
      [w - 24, 24],
      [24, h - 24],
      [w - 24, h - 24],
    ] as const) {
      ctx.fillRect(x - 6, y - 6, 12, 12);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Seilschaften / Spiegel-Aufhängung                                   */
/* ------------------------------------------------------------------ */

interface StrutSpec {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
}

const MIRROR_CABLES: StrutSpec[] = (() => {
  const out: StrutSpec[] = [];
  const topR = PLENARY_SIZE.mirrorConeTopRadius;
  const yTop = PLENARY_SIZE.mirrorConeTopY;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    out.push({
      from: [Math.sin(a) * topR, yTop + 0.05, Math.cos(a) * topR],
      to: [Math.sin(a) * 1.15, 20.05, Math.cos(a) * 1.15],
    });
  }
  return out;
})();

function Strut({ spec, radius = 0.035 }: { spec: StrutSpec; radius?: number }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...spec.from);
    const b = new THREE.Vector3(...spec.to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    return { position: mid.toArray() as [number, number, number], quaternion: q, length: len };
  }, [spec]);
  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[radius, radius, length, 6]} />
      <meshStandardMaterial
        color="#d0d8e3"
        metalness={0.22}
        roughness={0.45}
        emissive="#6f86a3"
        emissiveIntensity={0.3}
      />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Publikum (Instanced, leichtes Wippen)                               */
/* ------------------------------------------------------------------ */

interface CrowdSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  speed: number;
  scale: number;
  bodyColor: string;
  headColor: string;
}

function buildCrowd(seats: SeatSpec[], enabled: boolean, high: boolean): CrowdSpec[] {
  if (!enabled) return [];
  const rng = makeRng(0x77c0ffee);
  const cap = high ? 320 : 120;
  const out: CrowdSpec[] = [];
  const indices = seats.map((_, i) => i);
  // Fisher-Yates für gleichmäßige Auswahl
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = indices[i] ?? 0;
    indices[i] = indices[j] ?? 0;
    indices[j] = tmp;
  }
  for (const idx of indices) {
    if (out.length >= cap) break;
    const s = seats[idx];
    // Die Parlamentssitze sind mit Abgeordneten besetzt (Delegates) – Publikum nur auf der Tribüne.
    if (!s || s.kind !== 'gallery') continue;
    if (rng() > 0.58) continue;
    out.push({
      x: s.x,
      y: s.y,
      z: s.z,
      yaw: s.yaw,
      phase: rng() * Math.PI * 2,
      speed: 0.85 + rng() * 0.75,
      scale: 0.88 + rng() * 0.22,
      bodyColor: CROWD_BODY_COLORS[Math.floor(rng() * CROWD_BODY_COLORS.length)] ?? '#33405c',
      headColor: CROWD_HEAD_COLORS[Math.floor(rng() * CROWD_HEAD_COLORS.length)] ?? '#d4a37f',
    });
  }
  return out;
}

function Crowd({ specs, animate }: { specs: CrowdSpec[]; animate: boolean }) {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const headPos = useMemo(() => new THREE.Vector3(), []);
  const headOffset = useMemo(() => new THREE.Vector3(0, 0.44, 0.03), []);
  const bodyGeom = useMemo(() => new THREE.CapsuleGeometry(0.17, 0.36, 2, 6), []);
  const headGeom = useMemo(() => new THREE.IcosahedronGeometry(0.115, 1), []);

  useEffect(
    () => () => {
      bodyGeom.dispose();
      headGeom.dispose();
    },
    [bodyGeom, headGeom],
  );

  const apply = (t: number) => {
    const body = bodyRef.current;
    const head = headRef.current;
    if (!body || !head) return;
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      if (!s) continue;
      const bob = animate ? Math.sin(t * s.speed + s.phase) * 0.022 : 0;
      const tilt = animate ? Math.sin(t * s.speed * 0.62 + s.phase * 1.3) * 0.05 : 0;
      dummy.position.set(s.x, s.y + 0.41 + bob, s.z);
      dummy.rotation.set(0, s.yaw, tilt);
      dummy.scale.set(s.scale, s.scale, s.scale * 0.82);
      dummy.updateMatrix();
      body.setMatrixAt(i, dummy.matrix);

      headPos.copy(headOffset).multiplyScalar(s.scale).applyEuler(dummy.rotation);
      dummy.position.set(s.x + headPos.x, s.y + 0.41 + bob + headPos.y, s.z + headPos.z);
      dummy.rotation.set(0, s.yaw, tilt);
      dummy.scale.set(s.scale, s.scale, s.scale);
      dummy.updateMatrix();
      head.setMatrixAt(i, dummy.matrix);
    }
    body.instanceMatrix.needsUpdate = true;
    head.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const head = headRef.current;
    if (!body || !head) return;
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      if (!s) continue;
      body.setColorAt(i, new THREE.Color(s.bodyColor));
      head.setColorAt(i, new THREE.Color(s.headColor));
    }
    if (body.instanceColor) body.instanceColor.needsUpdate = true;
    if (head.instanceColor) head.instanceColor.needsUpdate = true;
    apply(0);
    body.computeBoundingSphere();
    head.computeBoundingSphere();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specs]);

  useFrame((state) => {
    if (!animate) return;
    apply(state.clock.elapsedTime);
  });

  return (
    <group>
      <instancedMesh
        ref={bodyRef}
        args={[bodyGeom, undefined, specs.length]}
        frustumCulled={false}
        castShadow={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.86} metalness={0.02} />
      </instancedMesh>
      <instancedMesh
        ref={headRef}
        args={[headGeom, undefined, specs.length]}
        frustumCulled={false}
        castShadow={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.78} metalness={0.02} />
      </instancedMesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Hauptkomponente                                                     */
/* ------------------------------------------------------------------ */

export const PlenaryHall = memo(function PlenaryHall({
  quality,
  ring = false,
  crowd,
  seatColoring,
}: PlenaryHallProps) {
  const high = quality === 'high';
  const crowdOn = crowd ?? high;
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false,
    [],
  );

  const arch = useMemo(() => buildArchitecture(high), [high]);
  const seatData = useMemo(() => buildSeatData(high), [high]);
  const mirror = useMemo(() => buildMirror(high), [high]);
  const crowdSpecs = useMemo(
    () => buildCrowd(seatData.seats, crowdOn, high),
    [seatData, crowdOn, high],
  );
  const skyTex = useMemo(() => makeSkyTexture(), []);
  const boardTex = useMemo(() => makeBoardTexture(), []);
  const seatGeom = useMemo(() => new THREE.BoxGeometry(0.5, 0.11, 0.48), []);
  const backGeom = useMemo(() => new THREE.BoxGeometry(0.5, 0.58, 0.09), []);
  const terminalGeom = useMemo(() => new THREE.BoxGeometry(0.32, 0.19, 0.035), []);
  const mirrorGeom = useMemo(() => new THREE.BoxGeometry(0.5, 0.05, 0.74), []);

  const seatRef = useRef<THREE.InstancedMesh>(null);
  const backRef = useRef<THREE.InstancedMesh>(null);
  const terminalRef = useRef<THREE.InstancedMesh>(null);
  const mirrorRef = useRef<THREE.InstancedMesh>(null);

  useEffect(
    () => () => {
      for (const g of Object.values(arch)) g.dispose();
      skyTex.dispose();
      boardTex.dispose();
      seatGeom.dispose();
      backGeom.dispose();
      terminalGeom.dispose();
      mirrorGeom.dispose();
    },
    [arch, skyTex, boardTex, seatGeom, backGeom, terminalGeom, mirrorGeom],
  );

  useLayoutEffect(() => {
    const seats = seatRef.current;
    if (seats) {
      seatData.cushion.forEach((m, i) => seats.setMatrixAt(i, m));
      seatData.colors.forEach((c, i) => seats.setColorAt(i, c));
      seats.instanceMatrix.needsUpdate = true;
      if (seats.instanceColor) seats.instanceColor.needsUpdate = true;
      seats.computeBoundingSphere();
    }
    const backs = backRef.current;
    if (backs) {
      seatData.back.forEach((m, i) => backs.setMatrixAt(i, m));
      seatData.colors.forEach((c, i) => backs.setColorAt(i, c));
      backs.instanceMatrix.needsUpdate = true;
      if (backs.instanceColor) backs.instanceColor.needsUpdate = true;
      backs.computeBoundingSphere();
    }
    const terms = terminalRef.current;
    if (terms) {
      seatData.terminals.forEach((m, i) => terms.setMatrixAt(i, m));
      terms.instanceMatrix.needsUpdate = true;
      terms.computeBoundingSphere();
    }
    const mirrors = mirrorRef.current;
    if (mirrors) {
      mirror.matrices.forEach((m, i) => mirrors.setMatrixAt(i, m));
      mirror.colors.forEach((c, i) => mirrors.setColorAt(i, c));
      mirrors.instanceMatrix.needsUpdate = true;
      if (mirrors.instanceColor) mirrors.instanceColor.needsUpdate = true;
      mirrors.computeBoundingSphere();
    }
  }, [seatData, mirror]);

  const ribCount = high ? 16 : 10;
  const domeRibGeom = useMemo(
    () => new THREE.TorusGeometry(22, high ? 0.17 : 0.22, 5, high ? 40 : 24, Math.PI / 2),
    [high],
  );
  const domeRingGeom = useMemo(
    () => new THREE.TorusGeometry(1, 0.075, 5, high ? 56 : 32),
    [high],
  );
  useEffect(
    () => () => {
      domeRibGeom.dispose();
      domeRingGeom.dispose();
    },
    [domeRibGeom, domeRingGeom],
  );
  const ringTs = useMemo(() => [0.24, 0.48, 0.7, 0.87], []);
  const wallR = PLENARY_SIZE.wallRadius;
  const wallH = PLENARY_SIZE.wallHeight;
  const domeHeight = PLENARY_SIZE.domeHeight;
  const domeStretch = domeHeight / wallR;
  const skyRadius = wallR + 0.25;
  const skyStretch = domeHeight / skyRadius;

  const doorAngles = [-50, 125, -125];
  const galleryGlassArcs: ReadonlyArray<readonly [number, number]> = [
    [-GAL_ARC, ENTRANCE_ANGLE - ENTRANCE_BAY],
    [ENTRANCE_ANGLE + ENTRANCE_BAY, GAL_ARC],
  ];
  const wallLights = useMemo(() => {
    const out: Array<{ x: number; y: number; h: number }> = [];
    for (let k = -5; k <= 5; k++) {
      const h = 2.0 + 1.7 * Math.cos((k / 6) * Math.PI * 0.5);
      const y = 7.55 + Math.sin(k * 0.55) * 0.5;
      out.push({ x: k * 1.55, y, h });
    }
    return out;
  }, []);

  const seatCount = seatData.seats.length;
  const terminalCount = seatData.terminals.length;
  const mirrorCount = mirror.matrices.length;

  const floorY = 0.002;
  const carpetR = Math.min(PLENARY_FREE_RADIUS, PLENARY_SIZE.ringCarpetRadius);

  return (
    <group>
      {/* ---------------- Licht ---------------- */}
      <hemisphereLight args={['#e4efff', '#8e8476', high ? 0.8 : 0.96]} />
      <ambientLight intensity={0.1} color="#ffffff" />
      <directionalLight
        position={[9, 17, 11]}
        intensity={high ? 0.95 : 1.0}
        color="#fff3e0"
        castShadow={high}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0006}
      />
      <spotLight
        position={[0, 17.5, -1]}
        angle={0.95}
        penumbra={0.75}
        intensity={high ? 145 : 132}
        distance={44}
        decay={1.8}
        color="#eef5ff"
        castShadow={false}
      />
      {high && (
        <>
          <pointLight position={[0, 8.9, -15.6]} intensity={18} distance={11} decay={2} color="#ffe9c8" />
          <pointLight position={[0, 15.5, 2]} intensity={14} distance={22} decay={2} color="#cfe4ff" />
          <pointLight position={[0, 2.9, -11.2]} intensity={7} distance={7} decay={2} color="#fff0d0" />
        </>
      )}

      {/* ---------------- Boden & Teppich ---------------- */}
      <mesh position={[0, -0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={high}>
        <circleGeometry args={[PLENARY_SIZE.floorRadius, 64]} />
        <meshStandardMaterial color="#83878d" roughness={0.93} metalness={0.02} />
      </mesh>
      <mesh
        position={[0, floorY, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={ring ? [0.995, 0.93, 1] : [1, 1, 1]}
        receiveShadow={high}
      >
        <circleGeometry args={[carpetR, 56]} />
        <meshStandardMaterial
          color={ring ? '#414c66' : '#62666e'}
          roughness={0.96}
          metalness={0.0}
        />
      </mesh>
      <mesh
        position={[0, floorY + 0.002, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={ring ? [0.995, 0.93, 1] : [1, 1, 1]}
      >
        <ringGeometry args={[carpetR - 0.22, carpetR - 0.04, 64]} />
        <meshBasicMaterial
          color={ring ? '#aebce0' : '#474c56'}
          transparent
          opacity={ring ? 0.55 : 0.45}
          depthWrite={false}
        />
      </mesh>
      {ring && (
        <>
          <mesh position={[0, floorY + 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[RING_MARK_RADIUS - 0.06, RING_MARK_RADIUS + 0.02, 64]} />
            <meshBasicMaterial color="#e8d9a8" transparent opacity={0.4} depthWrite={false} />
          </mesh>
          <mesh position={[0, floorY + 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[RING_MARK_RADIUS + 0.35, RING_MARK_RADIUS + 0.39, 64]} />
            <meshBasicMaterial color="#c9d6f4" transparent opacity={0.28} depthWrite={false} />
          </mesh>
        </>
      )}
      {!ring && (
        <mesh position={[0, floorY + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[4.5, 4.56, 64]} />
          <meshBasicMaterial color="#3f444d" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}

      {/* ---------------- Wände ---------------- */}
      <mesh position={[0, wallH / 2, 0]}>
        <cylinderGeometry args={[wallR, wallR, wallH, 64, 1, true]} />
        <meshStandardMaterial color="#cfc8bb" roughness={0.88} metalness={0.02} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[wallR - 0.05, wallR - 0.05, 2.4, 64, 1, true]} />
        <meshStandardMaterial color="#b7afa1" roughness={0.9} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, wallH - 0.28, 0]}>
        <cylinderGeometry args={[wallR - 0.05, wallR - 0.05, 0.34, 64, 1, true]} />
        <meshStandardMaterial color="#bcb4a5" roughness={0.8} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, 6.52, 0]}>
        <cylinderGeometry args={[wallR - 0.06, wallR - 0.06, 0.18, 64, 1, true]} />
        <meshStandardMaterial color="#b4ac9e" roughness={0.82} side={THREE.BackSide} />
      </mesh>
      <mesh geometry={arch.pilasters} castShadow={false} receiveShadow={high}>
        <meshStandardMaterial color="#c6beb0" roughness={0.82} metalness={0.02} />
      </mesh>

      {/* ---------------- Stirnwand hinter dem Präsidium ---------------- */}
      <group>
        <mesh position={[0, 5.68, -19.35]} receiveShadow={high}>
          <boxGeometry args={[21.0, 11.3, 0.36]} />
          <meshStandardMaterial color="#e2dbce" roughness={0.86} metalness={0.02} />
        </mesh>
        <mesh geometry={arch.wallRibs} receiveShadow={high}>
          <meshStandardMaterial color="#d2cabd" roughness={0.82} metalness={0.02} />
        </mesh>
        <mesh position={[0, 11.38, -19.12]}>
          <boxGeometry args={[21.1, 0.26, 0.52]} />
          <meshStandardMaterial color="#b9b1a3" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.09, -19.12]}>
          <boxGeometry args={[21.0, 0.18, 0.5]} />
          <meshStandardMaterial color="#5e554a" roughness={0.7} />
        </mesh>
        {wallLights.map((l, i) => (
          <mesh key={i} position={[l.x, l.y, -18.955]}>
            <boxGeometry args={[0.085, l.h, 0.05]} />
            <meshBasicMaterial
              color="#fff1d4"
              transparent
              opacity={0.72}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* ---------------- Stufen, Pulte, Tribünen ---------------- */}
      <mesh geometry={arch.terraces} castShadow={high} receiveShadow={high}>
        <meshStandardMaterial color="#c1b39a" roughness={0.82} metalness={0.02} />
      </mesh>
      <mesh geometry={arch.nosings} receiveShadow={high}>
        <meshStandardMaterial color="#a2957f" roughness={0.86} metalness={0.02} />
      </mesh>
      <mesh geometry={arch.aisles} receiveShadow={high}>
        <meshStandardMaterial color="#4f5669" roughness={0.95} />
      </mesh>
      <mesh geometry={arch.desks} castShadow={high} receiveShadow={high}>
        <meshStandardMaterial color="#d8ccb2" roughness={0.6} metalness={0.04} />
      </mesh>
      <mesh geometry={arch.panels} castShadow={false} receiveShadow={high}>
        <meshStandardMaterial color="#a99c84" roughness={0.72} />
      </mesh>
      <mesh geometry={arch.stone} castShadow={high} receiveShadow={high}>
        <meshStandardMaterial color="#bdb6a8" roughness={0.86} metalness={0.02} />
      </mesh>
      <mesh geometry={arch.rails}>
        <meshStandardMaterial color="#d5dce6" roughness={0.42} metalness={0.3} />
      </mesh>

      {/* Glasbrüstungen der Tribünen (untere Brüstung mit Lücke im Eingangsgang) */}
      {galleryGlassArcs.map(([a0, a1], i) => (
        <mesh key={`gal-glass-${i}`} position={[0, PLENARY_SIZE.galleryHeight + 0.87, 0]}>
          <cylinderGeometry
            args={[
              PLENARY_SIZE.galleryRadius + 0.08,
              PLENARY_SIZE.galleryRadius + 0.08,
              0.6,
              36,
              1,
              true,
              a0,
              a1 - a0,
            ]}
          />
          <meshPhysicalMaterial
            color="#cfe6ff"
            transparent
            opacity={0.22}
            roughness={0.12}
            metalness={0.05}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
      <mesh position={[0, PLENARY_SIZE.upperGalleryHeight + 0.8, 0]}>
        <cylinderGeometry args={[20.48, 20.48, 0.54, 40, 1, true, -UPPER_ARC, UPPER_ARC * 2]} />
        <meshPhysicalMaterial
          color="#cfe6ff"
          transparent
          opacity={0.22}
          roughness={0.12}
          metalness={0.05}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* ---------------- Sitze (Instanced) ---------------- */}
      <instancedMesh
        ref={seatRef}
        args={[seatGeom, undefined, seatCount]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.6} metalness={0.04} />
      </instancedMesh>
      <instancedMesh
        ref={backRef}
        args={[backGeom, undefined, seatCount]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.64} metalness={0.04} />
      </instancedMesh>
      {terminalCount > 0 && (
        <instancedMesh
          ref={terminalRef}
          args={[terminalGeom, undefined, terminalCount]}
          frustumCulled={false}
        >
          <meshStandardMaterial color="#1c2534" roughness={0.4} metalness={0.25} />
        </instancedMesh>
      )}
      {/* Sitzende Abgeordnete (alle Parlamentssitze, Reveal-Einfärbung) */}
      <Delegates
        seats={seatData.seats}
        high={high}
        animateIdle={high && !reducedMotion}
        seatColoring={seatColoring}
        reducedMotion={reducedMotion}
        backRef={backRef}
        seatBaseColors={seatData.colors}
      />
      {crowdOn && crowdSpecs.length > 0 && (
        <Crowd specs={crowdSpecs} animate={!reducedMotion} />
      )}

      {/* ---------------- Präsidium ---------------- */}
      <group>
        {/* Podest */}
        <mesh position={[0, 0.62, -17.88]} receiveShadow={high} castShadow={high}>
          <boxGeometry args={[16.4, 1.24, 2.56]} />
          <meshStandardMaterial color="#53483d" roughness={0.62} metalness={0.08} />
        </mesh>
        {[-7.2, -5.4, -3.6, -1.8, 1.8, 3.6, 5.4, 7.2].map((x) => (
          <mesh key={x} position={[x, 0.62, -16.585]}>
            <boxGeometry args={[0.09, 1.06, 0.05]} />
            <meshStandardMaterial color="#463c33" roughness={0.6} />
          </mesh>
        ))}
        <mesh position={[0, 0.16, -16.575]}>
          <boxGeometry args={[16.3, 0.16, 0.06]} />
          <meshStandardMaterial color="#3e352d" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.28, -17.88]} receiveShadow={high}>
          <boxGeometry args={[16.52, 0.09, 2.68]} />
          <meshStandardMaterial color="#c9bca3" roughness={0.7} metalness={0.03} />
        </mesh>
        <mesh position={[0, 1.215, -16.59]}>
          <boxGeometry args={[16.4, 0.045, 0.04]} />
          <meshBasicMaterial color="#ffe1ac" transparent opacity={0.7} toneMapped={false} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[s * 8.55, 0.31, -17.88]}>
              <boxGeometry args={[0.7, 0.62, 2.2]} />
              <meshStandardMaterial color="#b3aa9b" roughness={0.8} />
            </mesh>
            <mesh position={[s * 9.05, 0.16, -17.88]}>
              <boxGeometry args={[0.7, 0.32, 2.0]} />
              <meshStandardMaterial color="#b3aa9b" roughness={0.8} />
            </mesh>
          </group>
        ))}

        {/* Präsidiumstisch */}
        <mesh position={[0, 2.42, -18.08]} castShadow={high} receiveShadow={high}>
          <boxGeometry args={[8.6, 0.1, 1.02]} />
          <meshStandardMaterial color="#dbcfb6" roughness={0.56} metalness={0.05} />
        </mesh>
        <mesh position={[0, 1.98, -17.6]}>
          <boxGeometry args={[8.1, 0.82, 0.09]} />
          <meshStandardMaterial color="#5b4d3f" roughness={0.58} metalness={0.1} />
        </mesh>
        <mesh position={[0, 2.3, -17.55]}>
          <boxGeometry args={[7.85, 0.035, 0.025]} />
          <meshStandardMaterial color="#c9b99a" roughness={0.5} metalness={0.15} />
        </mesh>
        {[-3.9, 3.9].map((x) => (
          <mesh key={x} position={[x, 1.85, -18.08]}>
            <boxGeometry args={[0.16, 0.9, 0.86]} />
            <meshStandardMaterial color="#5b4d3f" roughness={0.58} metalness={0.1} />
          </mesh>
        ))}
        <mesh position={[0, 2.2, -18.48]}>
          <boxGeometry args={[7.6, 0.46, 0.08]} />
          <meshStandardMaterial color="#4b433c" roughness={0.6} />
        </mesh>

        {/* Drei Präsidiumsstühle */}
        {[-2.65, 0, 2.65].map((x) => (
          <group key={x} position={[x, 0, -18.68]}>
            <mesh position={[0, 1.84, 0.06]} castShadow={high}>
              <boxGeometry args={[0.76, 0.14, 0.62]} />
              <meshStandardMaterial color="#2e3a58" roughness={0.62} />
            </mesh>
            <mesh position={[0, 2.42, -0.27]} rotation={[-0.1, 0, 0]} castShadow={high}>
              <boxGeometry args={[0.76, 0.94, 0.13]} />
              <meshStandardMaterial color="#2e3a58" roughness={0.62} />
            </mesh>
            <mesh position={[0, 3.02, -0.32]} rotation={[-0.08, 0, 0]} castShadow={high}>
              <boxGeometry args={[0.58, 0.27, 0.13]} />
              <meshStandardMaterial color="#364465" roughness={0.62} />
            </mesh>
            {[-0.43, 0.43].map((ax) => (
              <mesh key={ax} position={[ax, 1.99, 0.02]}>
                <boxGeometry args={[0.09, 0.08, 0.58]} />
                <meshStandardMaterial color="#232b3f" roughness={0.5} />
              </mesh>
            ))}
            <mesh position={[0, 1.64, 0.02]}>
              <cylinderGeometry args={[0.07, 0.1, 0.36, 8]} />
              <meshStandardMaterial color="#222632" roughness={0.5} metalness={0.4} />
            </mesh>
          </group>
        ))}

        {/* Mikrofone auf dem Präsidiumstisch */}
        {[-2.65, 0, 2.65].map((x) => (
          <group key={`mic-${x}`} position={[x, 2.47, -17.82]}>
            <mesh position={[0, 0.24, 0]} rotation={[0.12, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.022, 0.5, 6]} />
              <meshStandardMaterial color="#1e222b" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[0, 0.47, -0.05]}>
              <sphereGeometry args={[0.045, 8, 6]} />
              <meshStandardMaterial color="#14171e" roughness={0.5} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ---------------- Rednerpult ---------------- */}
      <group position={PLENARY_PODIUM_POSITION}>
        <mesh position={[0, 0.07, 0]} receiveShadow={high} castShadow={high}>
          <boxGeometry args={[3.05, 0.14, 1.85]} />
          <meshStandardMaterial color="#b4ac9e" roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.72, 0]} castShadow={high} receiveShadow={high}>
          <boxGeometry args={[1.4, 1.18, 0.54]} />
          <meshStandardMaterial color="#c7b594" roughness={0.6} metalness={0.04} />
        </mesh>
        {[-0.86, 0.86].map((x) => (
          <mesh key={x} position={[x, 0.73, 0.02]} castShadow={high}>
            <boxGeometry args={[0.18, 1.2, 0.8]} />
            <meshStandardMaterial color="#d2bf9c" roughness={0.58} metalness={0.04} />
          </mesh>
        ))}
        <mesh position={[0, 0.76, 0.3]} castShadow={high}>
          <boxGeometry args={[1.62, 1.0, 0.11]} />
          <meshStandardMaterial color="#3c4457" roughness={0.52} metalness={0.16} />
        </mesh>
        <mesh position={[0, 0.92, 0.36]}>
          <boxGeometry args={[1.14, 0.3, 0.03]} />
          <meshStandardMaterial color="#56627b" roughness={0.45} metalness={0.2} />
        </mesh>
        <mesh position={[0, 1.37, 0.01]} rotation={[0.16, 0, 0]} castShadow={high} receiveShadow={high}>
          <boxGeometry args={[2.02, 0.1, 0.9]} />
          <meshStandardMaterial color="#2d3442" roughness={0.5} metalness={0.18} />
        </mesh>
        <mesh position={[0, 1.44, 0.42]} rotation={[0.16, 0, 0]}>
          <boxGeometry args={[1.28, 0.025, 0.34]} />
          <meshStandardMaterial color="#d8d2c4" roughness={0.7} />
        </mesh>
        {[-0.26, 0.26].map((x) => (
          <group key={x} position={[x, 1.4, 0.08]}>
            <mesh position={[0, 0.28, 0]} rotation={[0.28, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.022, 0.56, 6]} />
              <meshStandardMaterial color="#20242d" roughness={0.4} metalness={0.45} />
            </mesh>
            <mesh position={[0, 0.56, -0.08]}>
              <sphereGeometry args={[0.05, 8, 6]} />
              <meshStandardMaterial color="#12151b" roughness={0.5} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ---------------- Stenografentisch ---------------- */}
      <group position={PLENARY_STENOGRAPHER_POSITION}>
        <mesh position={[0, 0.78, 0]} castShadow={high} receiveShadow={high}>
          <boxGeometry args={[2.9, 0.08, 0.74]} />
          <meshStandardMaterial color="#4c443c" roughness={0.6} metalness={0.08} />
        </mesh>
        <mesh position={[0, 0.53, 0.33]}>
          <boxGeometry args={[2.78, 0.42, 0.06]} />
          <meshStandardMaterial color="#3a342e" roughness={0.62} />
        </mesh>
        {[-1.25, 1.25].map((x) => (
          <mesh key={x} position={[x, 0.37, 0.3]}>
            <boxGeometry args={[0.09, 0.74, 0.09]} />
            <meshStandardMaterial color="#2f2a25" roughness={0.6} />
          </mesh>
        ))}
        {[-0.85, 0.85].map((x) => (
          <group key={x} position={[x, 0.82, 0]}>
            <mesh position={[0, 0.17, 0]}>
              <cylinderGeometry args={[0.022, 0.03, 0.34, 6]} />
              <meshStandardMaterial color="#b08d4e" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[0, 0.37, 0]}>
              <cylinderGeometry args={[0.14, 0.1, 0.12, 10, 1, true]} />
              <meshStandardMaterial
                color="#e2bc6c"
                emissive="#ffca6e"
                emissiveIntensity={0.35}
                roughness={0.5}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh position={[0, 0.35, 0]}>
              <sphereGeometry args={[0.04, 8, 6]} />
              <meshBasicMaterial color="#ffe9b8" toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ---------------- Anzeigetafel an der Seitenwand ---------------- */}
      <group position={PLENARY_BOARD_POSITION} rotation={[0, PLENARY_BOARD_ROTATION_Y, 0]}>
        <mesh position={[0, 0, -0.1]}>
          <boxGeometry args={[8.05, 4.05, 0.16]} />
          <meshStandardMaterial color="#1a1f29" roughness={0.5} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.0]}>
          <planeGeometry args={[7.2, 3.2]} />
          <meshStandardMaterial
            color="#ffffff"
            map={boardTex}
            emissive="#ffffff"
            emissiveMap={boardTex}
            emissiveIntensity={0.42}
            roughness={0.32}
            metalness={0.15}
            toneMapped={false}
          />
        </mesh>
        {[
          [0, 1.93, 7.9, 0.12],
          [0, -1.93, 7.9, 0.12],
          [-3.95, 0, 0.12, 3.98],
          [3.95, 0, 0.12, 3.98],
        ].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x ?? 0, y ?? 0, 0.04]}>
            <boxGeometry args={[w ?? 0.1, h ?? 0.1, 0.12]} />
            <meshStandardMaterial color="#b3bcc9" roughness={0.42} metalness={0.35} />
          </mesh>
        ))}
        {[-2.6, 2.6].map((x) => (
          <mesh key={x} position={[x, 1.9, -0.5]}>
            <boxGeometry args={[0.12, 0.16, 1.0]} />
            <meshStandardMaterial color="#5b6474" roughness={0.5} metalness={0.5} />
          </mesh>
        ))}
      </group>

      {/* ---------------- Seitentüren ---------------- */}
      {doorAngles.map((ang) => {
        const [x, , z] = plenaryPolar(21.7, ang, 0);
        return (
          <group key={ang} position={[x, 0, z]} rotation={[0, ang * DEG - Math.PI, 0]}>
            {[-1.22, 1.22].map((fx) => (
              <mesh key={fx} position={[fx, 1.85, 0.02]}>
                <boxGeometry args={[0.2, 3.7, 0.34]} />
                <meshStandardMaterial color="#b6ac9a" roughness={0.78} />
              </mesh>
            ))}
            <mesh position={[0, 3.78, 0.02]}>
              <boxGeometry args={[2.64, 0.24, 0.34]} />
              <meshStandardMaterial color="#b6ac9a" roughness={0.78} />
            </mesh>
            {[-0.56, 0.56].map((lx) => (
              <group key={lx} position={[lx, 0, 0.04]}>
                <mesh position={[0, 1.74, 0]}>
                  <boxGeometry args={[1.08, 3.42, 0.1]} />
                  <meshStandardMaterial color="#7b6a56" roughness={0.68} metalness={0.04} />
                </mesh>
                <mesh position={[0, 2.28, 0.055]}>
                  <boxGeometry args={[0.34, 1.2, 0.03]} />
                  <meshStandardMaterial color="#283549" roughness={0.3} metalness={0.35} emissive="#3f5f96" emissiveIntensity={0.22} />
                </mesh>
                <mesh position={[lx > 0 ? -0.4 : 0.4, 1.42, 0.09]}>
                  <boxGeometry args={[0.05, 0.62, 0.06]} />
                  <meshStandardMaterial color="#c3ccd8" roughness={0.32} metalness={0.7} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 4.08, 0.1]}>
              <boxGeometry args={[0.68, 0.2, 0.1]} />
              <meshStandardMaterial color="#1f4a3a" emissive="#45d38a" emissiveIntensity={0.8} roughness={0.5} />
            </mesh>
            <mesh position={[0, 4.42, 0.14]}>
              <boxGeometry args={[0.56, 0.08, 0.1]} />
              <meshBasicMaterial color="#ffe4b4" transparent opacity={0.85} toneMapped={false} />
            </mesh>
          </group>
        );
      })}

      {/* ---------------- Glaskuppel mit Tageslicht ---------------- */}
      <group position={[0, wallH, 0]}>
        {/* Helle Himmelsfläche hinter der Glaskuppel */}
        <mesh scale={[1, skyStretch, 1]} renderOrder={-2}>
          <sphereGeometry args={[skyRadius, high ? 48 : 28, high ? 16 : 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshBasicMaterial map={skyTex} side={THREE.BackSide} toneMapped={false} />
        </mesh>

        {/* Glasfläche */}
        <mesh scale={[1, domeStretch, 1]} renderOrder={5}>
          <sphereGeometry args={[wallR, high ? 48 : 28, high ? 16 : 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial
            color="#cfe7ff"
            transparent
            opacity={0.18}
            roughness={0.08}
            metalness={0.1}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>

        {/* Meridian-Rippen */}
        {Array.from({ length: ribCount }, (_, i) => (
          <mesh
            key={`rib-${i}`}
            geometry={domeRibGeom}
            rotation={[0, (i * Math.PI * 2) / ribCount, 0]}
            scale={[1, domeStretch, 1]}
          >
            <meshStandardMaterial
              color="#d8e0eb"
              roughness={0.45}
              metalness={0.22}
              emissive="#7f97b4"
              emissiveIntensity={0.32}
            />
          </mesh>
        ))}

        {/* Horizontale Ringe */}
        {ringTs.map((t, i) => {
          const theta = t * (Math.PI / 2);
          const r = wallR * Math.cos(theta);
          const y = domeHeight * Math.sin(theta);
          return (
            <mesh
              key={`ring-${i}`}
              geometry={domeRingGeom}
              position={[0, y, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={[r, r, 1]}
            >
              <meshStandardMaterial
                color="#d2dbe7"
                roughness={0.45}
                metalness={0.22}
                emissive="#7f97b4"
                emissiveIntensity={0.32}
              />
            </mesh>
          );
        })}

        {/* Aufhängung des Spiegelkegels */}
        {MIRROR_CABLES.map((spec, i) => (
          <Strut key={i} spec={spec} radius={0.03} />
        ))}
      </group>

      {/* ---------------- Spiegelkegel ---------------- */}
      <group>
        {/* dunkler Trägerkegel hinter den Spiegelfacetten, damit keine Lücken aufscheinen */}
        <mesh
          position={[
            0,
            (PLENARY_SIZE.mirrorConeTopY + PLENARY_SIZE.mirrorConeBottomY) / 2,
            0,
          ]}
        >
          <cylinderGeometry
            args={[
              PLENARY_SIZE.mirrorConeTopRadius - 0.07,
              PLENARY_SIZE.mirrorConeBottomRadius - 0.03,
              PLENARY_SIZE.mirrorConeTopY - PLENARY_SIZE.mirrorConeBottomY,
              high ? 32 : 20,
              1,
              true,
            ]}
          />
          <meshStandardMaterial
            color="#3d4c63"
            roughness={0.5}
            metalness={0.25}
            side={THREE.DoubleSide}
          />
        </mesh>
        <instancedMesh
          ref={mirrorRef}
          args={[mirrorGeom, undefined, mirrorCount]}
          frustumCulled={false}
        >
          <meshStandardMaterial
            color="#eef5ff"
            roughness={0.18}
            metalness={0.32}
            emissive="#a8c8f2"
            emissiveIntensity={0.42}
          />
        </instancedMesh>
        <mesh position={[0, PLENARY_SIZE.mirrorConeTopY, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[PLENARY_SIZE.mirrorConeTopRadius, 0.075, 6, 48]} />
          <meshStandardMaterial color="#cdd7e3" roughness={0.42} metalness={0.3} />
        </mesh>
        <mesh position={[0, PLENARY_SIZE.mirrorConeBottomY, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[PLENARY_SIZE.mirrorConeBottomRadius, 0.06, 6, 24]} />
          <meshStandardMaterial color="#aeb9c8" roughness={0.42} metalness={0.35} />
        </mesh>
        <mesh position={[0, PLENARY_SIZE.mirrorConeBottomY - 0.25, 0]}>
          <cylinderGeometry args={[PLENARY_SIZE.mirrorConeBottomRadius, 0.12, 0.5, 20]} />
          <meshStandardMaterial
            color="#c6d5ea"
            roughness={0.32}
            metalness={0.35}
            emissive="#7fa6da"
            emissiveIntensity={0.2}
          />
        </mesh>
      </group>

      {/* ---------------- Volumenlicht (nur high) ---------------- */}
      {high && (
        <group>
          <mesh position={[0, 6.7, 0]}>
            <cylinderGeometry args={[2.6, 9.8, 12.8, 32, 1, true]} />
            <meshBasicMaterial
              color="#fff1d2"
              transparent
              opacity={0.04}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 6.5, 0]}>
            <cylinderGeometry args={[1.0, 6.4, 12.4, 24, 1, true]} />
            <meshBasicMaterial
              color="#e9f4ff"
              transparent
              opacity={0.034}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
          {[
            { x: 7.5, z: -3.5, rot: [0, 0, -0.14] as const },
            { x: -7.5, z: -3.5, rot: [0, 0, 0.14] as const },
            { x: 5.5, z: 5.5, rot: [0.14, 0, -0.1] as const },
            { x: -5.5, z: 5.5, rot: [0.14, 0, 0.1] as const },
          ].map((b, i) => (
            <mesh key={i} position={[b.x, 6.8, b.z]} rotation={[b.rot[0], b.rot[1], b.rot[2]]}>
              <cylinderGeometry args={[0.5, 2.3, 11.6, 14, 1, true]} />
              <meshBasicMaterial
                color="#dcecff"
                transparent
                opacity={0.022}
                side={THREE.DoubleSide}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                toneMapped={false}
              />
            </mesh>
          ))}
          <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[9.5, 40]} />
            <meshBasicMaterial
              color="#fff1d2"
              transparent
              opacity={0.028}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
});

export default PlenaryHall;
