/**
 * Kopf, Haare, Gesicht und Accessoires der prozeduralen Karikaturen.
 *
 * Haare werden als geschlossene, leicht vergrößerte Kappen-/Volumenflächen
 * mit eigener, sauberer Haarlinie aufgebaut (Patch über dem Kopfellipsoid mit
 * dünnem Rand, der unter die Haut reicht). So gibt es keine Schnittkanten
 * zwischen facettierter Kopfkugel und Haarkappe, kein Z-Fighting und keine
 * durchscheinende Haut. Alle Haarteile liegen in der Kopfgruppe und folgen
 * damit Kopfdrehungen im Rig.
 */
import { useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import type { Appearance } from '@wk/content-schema';
import { RIG_DIMS } from './rig';
import type { StageGeometries } from './assets';
import type { FighterMaterials } from './materials';

type V3 = [number, number, number];
type Table = Array<[number, number]>;

const HEAD_CENTER_Y = RIG_DIMS.headCenterY;
const DEG = Math.PI / 180;
/** Kopf-Halbachsen (identisch zur Kopfkugel). */
const HEAD_R: V3 = [RIG_DIMS.headRadius, RIG_DIMS.headRadius * 1.05, RIG_DIMS.headRadius * 0.95];

/* ------------------------------------------------------------------ */
/* Mathematik-/Geometrie-Helfer                                        */
/* ------------------------------------------------------------------ */

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sampleTable(table: Table, deg: number): number {
  const first = table[0];
  const last = table[table.length - 1];
  if (!first || !last) return 0;
  if (deg <= first[0]) return first[1];
  if (deg >= last[0]) return last[1];
  for (let i = 0; i < table.length - 1; i++) {
    const a = table[i];
    const b = table[i + 1];
    if (!a || !b) continue;
    if (deg >= a[0] && deg <= b[0]) {
      const t = (deg - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return last[1];
}

function wrapDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function scalpPoint(d: THREE.Vector3, scale: number): V3 {
  return [d.x * HEAD_R[0] * scale, d.y * HEAD_R[1] * scale, d.z * HEAD_R[2] * scale];
}

function superEllipsoidOuter(radii: V3, center: V3, p = 2): (d: THREE.Vector3) => V3 {
  return (d) => {
    const s = Math.min(1, Math.abs(d.y));
    const horiz = Math.sqrt(Math.max(0, d.x * d.x + d.z * d.z));
    const h = p === 2 ? horiz : Math.pow(Math.max(0, 1 - Math.pow(s, p)), 1 / p);
    const ux = horiz > 1e-6 ? d.x / horiz : 0;
    const uz = horiz > 1e-6 ? d.z / horiz : 0;
    return [
      center[0] + ux * radii[0] * h,
      center[1] + d.y * radii[1],
      center[2] + uz * radii[2] * h,
    ];
  };
}

/** Für langes Haar: untere Hälfte voller (Vorhang) als obere Hälfte. */
function longOuter(radii: V3, center: V3): (d: THREE.Vector3) => V3 {
  return (d) => {
    const s = Math.min(1, Math.abs(d.y));
    const p = d.y < 0 ? 3.3 : 2.15;
    const h = Math.pow(Math.max(0, 1 - Math.pow(s, p)), 1 / p);
    const horiz = Math.sqrt(Math.max(0, d.x * d.x + d.z * d.z));
    const ux = horiz > 1e-6 ? d.x / horiz : 0;
    const uz = horiz > 1e-6 ? d.z / horiz : 0;
    return [
      center[0] + ux * radii[0] * h,
      center[1] + d.y * radii[1],
      center[2] + uz * radii[2] * h,
    ];
  };
}

function finishGeometry(positions: number[], indices: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/* ------------------------------------------------------------------ */
/* Haarlinien-Tabellen (Azimut in Grad, normierte Höhe d.y)            */
/* ------------------------------------------------------------------ */

/** Klassische Stirnlinie: vorne hoch, an den Schläfen/Ohren tief, hinten Nacken. */
const CLASSIC_HAIRLINE: Table = [
  [0, 0.55],
  [20, 0.55],
  [35, 0.51],
  [50, 0.44],
  [65, 0.35],
  [78, 0.27],
  [90, 0.22],
  [100, 0.10],
  [115, -0.10],
  [135, -0.32],
  [155, -0.48],
  [180, -0.56],
];

/** Zurückweichender Haaransatz (hohe Stirn, gegeelte Ecken). */
const RECEDING_HAIRLINE: Table = [
  [0, 0.73],
  [16, 0.76],
  [30, 0.68],
  [46, 0.52],
  [62, 0.39],
  [78, 0.28],
  [90, 0.22],
  [100, 0.10],
  [115, -0.10],
  [135, -0.32],
  [155, -0.48],
  [180, -0.56],
];

/** Sehr kurzer Buzz-Cut: etwas höhere Stirnlinie. */
const BUZZ_HAIRLINE: Table = [
  [0, 0.59],
  [25, 0.58],
  [42, 0.53],
  [58, 0.44],
  [74, 0.32],
  [86, 0.23],
  [95, 0.12],
  [112, -0.12],
  [135, -0.34],
  [155, -0.49],
  [180, -0.57],
];

/** Langes Haar: Stirnlinie + seitliche Haarkante, die hinter dem Ohr nach unten fällt. */
const LONG_HAIRLINE: Table = [
  [0, 0.55],
  [20, 0.55],
  [35, 0.51],
  [50, 0.44],
  [65, 0.35],
  [78, 0.27],
  [88, 0.22],
  [93, 0.15],
  [97, -0.22],
  [104, -0.68],
  [115, -0.86],
  [130, -0.92],
  [150, -0.95],
  [180, -0.95],
];

/** Bob: gleiche Stirnlinie, endet auf Kinnhöhe. */
const BOB_HAIRLINE: Table = [
  [0, 0.55],
  [20, 0.55],
  [35, 0.51],
  [50, 0.44],
  [65, 0.35],
  [78, 0.27],
  [90, 0.22],
  [95, 0.16],
  [102, -0.10],
  [112, -0.45],
  [125, -0.62],
  [140, -0.68],
  [160, -0.70],
  [180, -0.70],
];

/** Haarkranz bei Glatze: nur seitlich/hinten, Scheitel bleibt frei. */
const BALD_TOP: Table = [
  [86, 0.17],
  [96, 0.22],
  [110, 0.34],
  [130, 0.50],
  [150, 0.58],
  [165, 0.62],
  [180, 0.60],
];
const BALD_BOTTOM: Table = [
  [86, 0.13],
  [96, -0.20],
  [110, -0.36],
  [130, -0.46],
  [150, -0.51],
  [165, -0.54],
  [180, -0.55],
];

/** Dreitagebart: Kinn/Unterkiefer/Koteletten, Mund und Nase bleiben frei. */
const STUBBLE_TOP: Table = [
  [0, -0.38],
  [18, -0.38],
  [32, -0.30],
  [45, -0.16],
  [58, 0.02],
  [70, 0.08],
  [80, 0.06],
  [88, -0.05],
  [92, -0.20],
];
const STUBBLE_BOTTOM: Table = [
  [0, -0.97],
  [30, -0.92],
  [50, -0.78],
  [70, -0.60],
  [80, -0.50],
  [88, -0.38],
  [92, -0.20],
];

/* ------------------------------------------------------------------ */
/* Patches: Haarkappe (rundum) und Haarband (Teilbogen)                */
/* ------------------------------------------------------------------ */

interface CapOptions {
  boundary: Table;
  outer: (d: THREE.Vector3) => V3;
  /** Übergangsbreite in rad vom Haarlinienrand zur vollen Haardicke */
  taper?: number;
  /** Zusätzliche Mindestdicke unten (hängende Haarspitzen) je Azimut */
  bottomFull?: (azDeg: number, yEnd: number) => number;
  rows?: number;
  cols?: number;
}

function createCapGeometry(opts: CapOptions): THREE.BufferGeometry {
  const rows = opts.rows ?? 36;
  const cols = opts.cols ?? 160;
  const taper = opts.taper ?? 0.34;
  const positions: number[] = [];
  const indices: number[] = [];
  const d = new THREE.Vector3();
  const scalpScale = 1.01;

  const surface = (phi: number, theta: number, thetaEnd: number, azDeg: number, yEnd: number): V3 => {
    const sp = Math.sin(theta);
    d.set(sp * Math.sin(phi), Math.cos(theta), sp * Math.cos(phi));
    const o = opts.outer(d);
    const s = scalpPoint(d, scalpScale);
    const distFromEdge = (1 - theta / Math.max(1e-5, thetaEnd)) * thetaEnd;
    const hand = opts.bottomFull ? opts.bottomFull(azDeg, yEnd) : 0;
    const w = Math.max(smoothstep(0, taper, distFromEdge), hand);
    return [s[0] + (o[0] - s[0]) * w, s[1] + (o[1] - s[1]) * w, s[2] + (o[2] - s[2]) * w];
  };

  const colInfo: Array<{ phi: number; azDeg: number; thetaEnd: number; yEnd: number }> = [];
  for (let c = 0; c < cols; c++) {
    const phi = (Math.PI * 2 * c) / cols;
    const azDeg = Math.abs(wrapDeg(phi / DEG));
    const yEnd = Math.max(-0.97, Math.min(0.97, sampleTable(opts.boundary, azDeg)));
    colInfo.push({ phi, azDeg, thetaEnd: Math.acos(yEnd), yEnd });
  }

  // Nordpol
  const topD = new THREE.Vector3(0, 1, 0);
  const topP = opts.outer(topD);
  positions.push(topP[0], topP[1], topP[2]);

  // Ringe von oben zur Haarlinie
  for (let r = 1; r <= rows; r++) {
    const u = r / rows;
    for (let c = 0; c < cols; c++) {
      const info = colInfo[c]!;
      const theta = u * info.thetaEnd;
      const p = surface(info.phi, theta, info.thetaEnd, info.azDeg, info.yEnd);
      positions.push(p[0], p[1], p[2]);
    }
  }

  // Flächen oben
  for (let c = 0; c < cols; c++) {
    const a = 1 + c;
    const b = 1 + ((c + 1) % cols);
    indices.push(0, a, b);
  }
  for (let r = 1; r < rows; r++) {
    const rowA = 1 + (r - 1) * cols;
    const rowB = rowA + cols;
    for (let c = 0; c < cols; c++) {
      const c1 = (c + 1) % cols;
      const a = rowA + c;
      const b = rowA + c1;
      const ci = rowB + c;
      const di = rowB + c1;
      indices.push(a, ci, b, b, ci, di);
    }
  }

  // Rand: Außenrand (leicht über der Haut) mit Innenring unter der Haut verbinden
  const outerRing = 1 + (rows - 1) * cols;
  const innerRing = positions.length / 3;
  for (let c = 0; c < cols; c++) {
    const info = colInfo[c]!;
    d.set(Math.sin(info.thetaEnd) * Math.sin(info.phi), Math.cos(info.thetaEnd), Math.sin(info.thetaEnd) * Math.cos(info.phi));
    const s = scalpPoint(d, 1.004);
    positions.push(s[0], s[1], s[2]);
  }
  for (let c = 0; c < cols; c++) {
    const c1 = (c + 1) % cols;
    const o0 = outerRing + c;
    const o1 = outerRing + c1;
    const i0 = innerRing + c;
    const i1 = innerRing + c1;
    indices.push(o0, i0, o1, o1, i0, i1);
  }
  return finishGeometry(positions, indices);
}

interface BandOptions {
  azStartDeg: number;
  azEndDeg: number;
  /** [yBot, yTop] je Azimut (0..180) */
  yRange: (azAbsDeg: number) => [number, number];
  outer: (d: THREE.Vector3) => V3;
  /** Übergangsbreite in normiertem y zum Scalp (0 = volle Dicke bis Kante) */
  taper: number;
  rows?: number;
  cols?: number;
}

function createBandGeometry(opts: BandOptions): THREE.BufferGeometry {
  const rows = opts.rows ?? 14;
  const cols = opts.cols ?? 120;
  const positions: number[] = [];
  const indices: number[] = [];
  const scale = 1.01;
  const gridIndex = (r: number, c: number) => c * (rows + 1) + r;

  for (let c = 0; c <= cols; c++) {
    const phiDeg = opts.azStartDeg + ((opts.azEndDeg - opts.azStartDeg) * c) / cols;
    const azAbs = Math.abs(wrapDeg(phiDeg));
    const [yBotRaw, yTopRaw] = opts.yRange(azAbs);
    const yTop = Math.max(-0.97, Math.min(0.97, Math.max(yBotRaw, yTopRaw)));
    const yBot = Math.max(-0.97, Math.min(0.97, Math.min(yBotRaw, yTopRaw)));
    const phi = phiDeg * DEG;
    for (let r = 0; r <= rows; r++) {
      const u = r / rows;
      const y = yTop + (yBot - yTop) * u;
      const sy = Math.sqrt(Math.max(0, 1 - y * y));
      const d = new THREE.Vector3(sy * Math.sin(phi), y, sy * Math.cos(phi));
      const o = opts.outer(d);
      const s = scalpPoint(d, scale);
      const edgeDist = Math.min(y - yBot, yTop - y);
      const w = opts.taper > 0 ? smoothstep(0, opts.taper, edgeDist) : 1;
      positions.push(
        s[0] + (o[0] - s[0]) * w,
        s[1] + (o[1] - s[1]) * w,
        s[2] + (o[2] - s[2]) * w,
      );
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = gridIndex(r, c);
      const b = gridIndex(r, c + 1);
      const ci = gridIndex(r + 1, c);
      const di = gridIndex(r + 1, c + 1);
      indices.push(a, ci, b, b, ci, di);
    }
  }
  return finishGeometry(positions, indices);
}

/* ------------------------------------------------------------------ */
/* Haarteile                                                           */
/* ------------------------------------------------------------------ */

interface HairPart {
  geometry: THREE.BufferGeometry;
}

function createTaperedTube(
  points: V3[],
  radii: number[],
  radialSegments = 14,
  segments = 28,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    false,
    'centripetal',
    0.5,
  );
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const indices: number[] = [];
  const radiusAt = (t: number): number => {
    const k = t * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(k));
    const f = k - i;
    const r0 = radii[i] ?? radii[0] ?? 0.05;
    const r1 = radii[i + 1] ?? r0;
    return r0 + (r1 - r0) * f;
  };
  const ringStart: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const c = curve.getPoint(t);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    const r = radiusAt(t);
    if (!n || !b) continue;
    ringStart.push(positions.length / 3);
    for (let j = 0; j < radialSegments; j++) {
      const ang = (Math.PI * 2 * j) / radialSegments;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      positions.push(
        c.x + (n.x * cos + b.x * sin) * r,
        c.y + (n.y * cos + b.y * sin) * r,
        c.z + (n.z * cos + b.z * sin) * r,
      );
    }
  }
  for (let i = 0; i < ringStart.length - 1; i++) {
    const a0 = ringStart[i]!;
    const b0 = ringStart[i + 1]!;
    for (let j = 0; j < radialSegments; j++) {
      const j1 = (j + 1) % radialSegments;
      const a = a0 + j;
      const b = a0 + j1;
      const c = b0 + j;
      const d = b0 + j1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const startCenter = curve.getPoint(0);
  const startIdx = positions.length / 3;
  positions.push(startCenter.x, startCenter.y, startCenter.z);
  const r0 = ringStart[0]!;
  for (let j = 0; j < radialSegments; j++) {
    const j1 = (j + 1) % radialSegments;
    indices.push(startIdx, r0 + j1, r0 + j);
  }
  const endCenter = curve.getPoint(1);
  const endIdx = positions.length / 3;
  positions.push(endCenter.x, endCenter.y, endCenter.z);
  const rLast = ringStart[ringStart.length - 1]!;
  for (let j = 0; j < radialSegments; j++) {
    const j1 = (j + 1) % radialSegments;
    indices.push(endIdx, rLast + j, rLast + j1);
  }
  return finishGeometry(positions, indices);
}

function buildHair(style: Appearance['hair_style']): HairPart[] {
  const parts: HairPart[] = [];
  switch (style) {
    case 'bald': {
      const outer = superEllipsoidOuter([0.3145, 0.3305, 0.299], [0, 0.002, -0.005]);
      const geo = createBandGeometry({
        azStartDeg: 86,
        azEndDeg: 274,
        yRange: (azAbs) => {
          const side = smoothstep(86, 104, azAbs);
          const top = sampleTable(BALD_TOP, azAbs);
          const bottom = sampleTable(BALD_BOTTOM, azAbs);
          const mid = (top + bottom) / 2;
          const half = ((top - bottom) / 2) * side;
          return [mid - half, mid + half];
        },
        outer,
        taper: 0.04,
        rows: 14,
        cols: 104,
      });
      parts.push({ geometry: geo });
      break;
    }
    case 'receding': {
      const geo = createCapGeometry({
        boundary: RECEDING_HAIRLINE,
        outer: superEllipsoidOuter([0.326, 0.342, 0.306], [0, 0.004, -0.008]),
      });
      parts.push({ geometry: geo });
      break;
    }
    case 'buzz': {
      const geo = createCapGeometry({
        boundary: BUZZ_HAIRLINE,
        outer: superEllipsoidOuter([0.319, 0.335, 0.301], [0, 0.003, -0.006]),
      });
      parts.push({ geometry: geo });
      break;
    }
    case 'long': {
      const geo = createCapGeometry({
        boundary: LONG_HAIRLINE,
        outer: longOuter([0.368, 0.405, 0.334], [0, -0.015, -0.012]),
        bottomFull: (_az, yEnd) => smoothstep(-0.30, -0.64, yEnd),
        rows: 42,
        cols: 176,
      });
      parts.push({ geometry: geo });
      break;
    }
    case 'bob': {
      const geo = createCapGeometry({
        boundary: BOB_HAIRLINE,
        outer: longOuter([0.342, 0.37, 0.32], [0, -0.025, -0.01]),
        bottomFull: (_az, yEnd) => smoothstep(-0.25, -0.55, yEnd),
        rows: 36,
        cols: 136,
      });
      parts.push({ geometry: geo });
      break;
    }
    case 'ponytail': {
      const geo = createCapGeometry({
        boundary: CLASSIC_HAIRLINE,
        outer: superEllipsoidOuter([0.331, 0.347, 0.314], [0, 0.006, -0.011]),
      });
      parts.push({ geometry: geo });
      const tail = createTaperedTube(
        [
          [0, 0.16, -0.24],
          [0, 0.13, -0.345],
          [0, 0.06, -0.405],
          [0, -0.055, -0.425],
          [0, -0.17, -0.405],
          [0, -0.25, -0.355],
        ],
        [0.05, 0.07, 0.082, 0.075, 0.055, 0.018],
      );
      parts.push({ geometry: tail });
      break;
    }
    case 'swept_back': {
      const baseOuter = superEllipsoidOuter([0.338, 0.362, 0.323], [0, 0.014, -0.018], 2.15);
      const outer = (d: THREE.Vector3): V3 => {
        const p = baseOuter(d);
        const lift = smoothstep(0.18, 0.85, d.y) * smoothstep(-0.1, 0.85, d.z);
        p[1] += 0.014 * lift;
        p[2] += 0.009 * lift;
        return p;
      };
      const geo = createCapGeometry({ boundary: CLASSIC_HAIRLINE, outer });
      parts.push({ geometry: geo });
      break;
    }
    case 'short':
    case 'side_part':
    case 'curly':
    case 'bun':
    default: {
      const geo = createCapGeometry({
        boundary: CLASSIC_HAIRLINE,
        outer: superEllipsoidOuter([0.336, 0.352, 0.317], [0, 0.007, -0.01]),
      });
      parts.push({ geometry: geo });
      break;
    }
  }
  return parts;
}

const CURLS: Array<[number, number, number, number]> = [
  [0, 0.29, 0.02, 0.13],
  [-0.17, 0.25, 0.06, 0.115],
  [0.17, 0.25, 0.06, 0.115],
  [-0.24, 0.15, -0.08, 0.11],
  [0.24, 0.15, -0.08, 0.11],
  [-0.1, 0.21, -0.2, 0.115],
  [0.1, 0.21, -0.2, 0.115],
  [0, 0.27, -0.12, 0.12],
];

function Hair({
  style,
  mats,
  geoms,
  cast,
}: {
  style: Appearance['hair_style'];
  mats: FighterMaterials;
  geoms: StageGeometries;
  cast: boolean;
}) {
  const parts = useMemo(() => buildHair(style), [style]);
  return (
    <group position={[0, HEAD_CENTER_Y, 0]}>
      {parts.map((part, i) => (
        <mesh key={i} geometry={part.geometry} material={mats.hair} castShadow={cast} />
      ))}
      {style === 'ponytail' && (
        <mesh
          geometry={geoms.torus}
          material={mats.hairTie}
          position={[0, 0.13, -0.343]}
          rotation={[Math.PI - 0.42, 0, 0]}
          scale={[0.073, 0.073, 0.2]}
          castShadow={cast}
        />
      )}
      {style === 'bun' && (
        <mesh
          geometry={geoms.sphere}
          material={mats.hair}
          position={[0, 0.34, -0.09]}
          scale={[0.12, 0.12, 0.115]}
          castShadow={cast}
        />
      )}
      {style === 'curly' &&
        CURLS.map(([x, y, z, r], i) => (
          <mesh
            key={i}
            geometry={geoms.sphere}
            material={mats.hair}
            position={[x, y, z]}
            scale={[r, r * 0.92, r]}
            castShadow={cast && i < 3}
          />
        ))}
      {style === 'side_part' && (
        <mesh
          geometry={geoms.sphere}
          material={mats.hair}
          position={[0.085, 0.255, 0.095]}
          scale={[0.2, 0.085, 0.16]}
          rotation={[0.22, 0, -0.2]}
          castShadow={cast}
        />
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Brille                                                              */
/* ------------------------------------------------------------------ */

function BarBetween({
  a,
  b,
  thickness,
  geometry,
  material,
}: {
  a: V3;
  b: V3;
  thickness: number;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}) {
  const transform = useMemo(() => {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const mid = va.clone().add(vb).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      dir.normalize(),
    );
    const e = new THREE.Euler().setFromQuaternion(q);
    return {
      position: [mid.x, mid.y, mid.z] as V3,
      rotation: [e.x, e.y, e.z] as V3,
      length: len,
    };
  }, [a[0], a[1], a[2], b[0], b[1], b[2], a, b]);
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={transform.position}
      rotation={transform.rotation}
      scale={[thickness, thickness, transform.length]}
    />
  );
}

function Glasses({
  kind,
  mats,
  geoms,
}: {
  kind: Exclude<Appearance['glasses'], 'none'>;
  mats: FighterMaterials;
  geoms: StageGeometries;
}) {
  const metal = kind === 'rimless';
  const templeMat = metal ? mats.gold : mats.frame;
  const templeThickness = metal ? 0.012 : 0.017;
  const z = 0.312;
  const y = 0.165;
  return (
    <>
      <group position={[0, y, z]}>
        {kind === 'round' && (
          <>
            {[-1, 1].map((s) => (
              <group key={s} position={[s * 0.105, 0, 0]}>
                <mesh geometry={geoms.torus} material={mats.frame} scale={[0.082, 0.082, 0.045]} />
                <mesh geometry={geoms.sphere} material={mats.lens} scale={[0.062, 0.062, 0.016]} />
              </group>
            ))}
            <mesh
              geometry={geoms.box}
              material={mats.frame}
              position={[0, 0.012, 0]}
              scale={[0.07, 0.016, 0.02]}
            />
          </>
        )}
        {kind === 'rectangular' && (
          <>
            {[-1, 1].map((s) => (
              <group key={s} position={[s * 0.105, 0, 0]}>
                <mesh geometry={geoms.box} material={mats.frame} position={[0, 0.05, 0]} scale={[0.17, 0.02, 0.026]} />
                <mesh geometry={geoms.box} material={mats.frame} position={[0, -0.05, 0]} scale={[0.17, 0.02, 0.026]} />
                <mesh geometry={geoms.box} material={mats.frame} position={[s * 0.085, 0, 0]} scale={[0.02, 0.11, 0.026]} />
                <mesh geometry={geoms.box} material={mats.frame} position={[-s * 0.085, 0, 0]} scale={[0.02, 0.11, 0.026]} />
                <mesh geometry={geoms.box} material={mats.lens} position={[0, 0, 0]} scale={[0.15, 0.085, 0.008]} />
              </group>
            ))}
            <mesh
              geometry={geoms.box}
              material={mats.frame}
              position={[0, 0.02, 0]}
              scale={[0.05, 0.02, 0.022]}
            />
          </>
        )}
        {kind === 'rimless' && (
          <>
            {[-1, 1].map((s) => (
              <group key={s} position={[s * 0.105, 0, 0]}>
                <mesh geometry={geoms.sphere} material={mats.lens} scale={[0.083, 0.058, 0.014]} />
                <mesh
                  geometry={geoms.box}
                  material={mats.gold}
                  position={[s * 0.08, 0.018, -0.004]}
                  scale={[0.018, 0.014, 0.018]}
                />
              </group>
            ))}
            <mesh
              geometry={geoms.box}
              material={mats.gold}
              position={[0, 0.02, 0]}
              scale={[0.06, 0.011, 0.016]}
            />
          </>
        )}
      </group>
      {/* Bügel: vom Glasrand außen am Kopf vorbei hinter das Ohr */}
      {[-1, 1].map((s) => (
        <group key={`temple-${s}`}>
          <BarBetween
            a={[s * 0.19, 0.183, z - 0.01]}
            b={[s * 0.242, 0.185, 0.22]}
            thickness={templeThickness}
            geometry={geoms.box}
            material={templeMat}
          />
          <BarBetween
            a={[s * 0.242, 0.185, 0.22]}
            b={[s * 0.3, 0.188, 0.07]}
            thickness={templeThickness}
            geometry={geoms.box}
            material={templeMat}
          />
          <BarBetween
            a={[s * 0.3, 0.188, 0.07]}
            b={[s * 0.312, 0.188, -0.005]}
            thickness={templeThickness}
            geometry={geoms.box}
            material={templeMat}
          />
        </group>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Stoppelbart                                                         */
/* ------------------------------------------------------------------ */

function StubbleShell({
  mats,
  cast,
}: {
  mats: FighterMaterials;
  cast: boolean;
}) {
  const geo = useMemo(
    () =>
      createBandGeometry({
        azStartDeg: -92,
        azEndDeg: 92,
        yRange: (azAbs) => [sampleTable(STUBBLE_BOTTOM, azAbs), sampleTable(STUBBLE_TOP, azAbs)],
        outer: (d) => [d.x * HEAD_R[0] * 1.012, d.y * HEAD_R[1] * 1.012, d.z * HEAD_R[2] * 1.012],
        taper: 0.09,
        rows: 20,
        cols: 104,
      }),
    [],
  );
  return (
    <mesh geometry={geo} material={mats.stubble} position={[0, HEAD_CENTER_Y, 0]} castShadow={cast} />
  );
}

/* ------------------------------------------------------------------ */
/* Gesamtkopf                                                          */
/* ------------------------------------------------------------------ */

export interface CaricatureHeadProps {
  app: Appearance;
  logo: boolean;
  mats: FighterMaterials;
  geoms: StageGeometries;
  cast: boolean;
  pilotRef: RefObject<THREE.Group | null>;
}

export function CaricatureHead({
  app,
  logo,
  mats,
  geoms,
  cast,
  pilotRef,
}: CaricatureHeadProps) {
  // Eigene, feiner aufgelöste Kopfkugel für eine glatte Kopfkontur.
  const headGeo = useMemo(() => new THREE.SphereGeometry(1, 64, 48), []);
  return (
    <>
      <mesh
        geometry={headGeo}
        material={mats.skin}
        position={[0, RIG_DIMS.headCenterY, 0]}
        scale={[RIG_DIMS.headRadius, RIG_DIMS.headRadius * 1.05, RIG_DIMS.headRadius * 0.95]}
        castShadow={cast}
      />
      {!logo ? (
        <>
          {/* Ohren */}
          <mesh
            geometry={geoms.sphere}
            material={mats.skin}
            position={[-0.305, 0.12, 0]}
            scale={[0.05, 0.072, 0.045]}
          />
          <mesh
            geometry={geoms.sphere}
            material={mats.skin}
            position={[0.305, 0.12, 0]}
            scale={[0.05, 0.072, 0.045]}
          />
          {app.accessory === 'earrings' && (
            <>
              <mesh
                geometry={geoms.sphere}
                material={mats.gold}
                position={[-0.318, 0.045, 0.018]}
                scale={[0.028, 0.038, 0.028]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.gold}
                position={[0.318, 0.045, 0.018]}
                scale={[0.028, 0.038, 0.028]}
              />
            </>
          )}
          {/* Augen & Brauen */}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.105, 0.16, 0]}>
              <mesh
                geometry={geoms.sphere}
                material={mats.eye}
                position={[0, 0, 0.258]}
                scale={[0.058, 0.068, 0.045]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.pupil}
                position={[s * -0.006, 0, 0.294]}
                scale={[0.027, 0.032, 0.022]}
              />
              <mesh
                geometry={geoms.box}
                material={mats.brow}
                position={[0, 0.075, 0.275]}
                scale={[0.095, 0.024, 0.03]}
                rotation={[0, 0, s * -0.14]}
              />
            </group>
          ))}
          {/* Nase */}
          <mesh
            geometry={geoms.sphere}
            material={mats.skin}
            position={[0, 0.08, 0.305]}
            scale={[0.046, 0.052, 0.062]}
          />
          {/* Mund (Lächeln) */}
          <mesh
            geometry={geoms.torusArc}
            material={mats.mouth}
            position={[0, 0.082, 0.286]}
            rotation={[0, 0, Math.PI]}
            scale={[0.066, 0.042, 0.05]}
          />
          {app.facial_hair === 'stubble' && <StubbleShell mats={mats} cast={cast} />}
          {app.facial_hair === 'mustache' && (
            <>
              <mesh
                geometry={geoms.sphere}
                material={mats.hair}
                position={[-0.055, 0.105, 0.305]}
                scale={[0.065, 0.026, 0.03]}
                rotation={[0, 0, 0.18]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.hair}
                position={[0.055, 0.105, 0.305]}
                scale={[0.065, 0.026, 0.03]}
                rotation={[0, 0, -0.18]}
              />
            </>
          )}
          {app.facial_hair === 'beard' && (
            <>
              <mesh
                geometry={geoms.sphere}
                material={mats.hair}
                position={[0, 0.02, 0.055]}
                scale={[0.278, 0.2, 0.26]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.hair}
                position={[0, 0.105, 0.3]}
                scale={[0.115, 0.028, 0.03]}
              />
            </>
          )}
        </>
      ) : (
        <>
          {/* Crash-Test-Dummy: Visier + Belüftungslinien */}
          <mesh
            geometry={geoms.box}
            material={mats.visor}
            position={[0, 0.17, 0.235]}
            scale={[0.43, 0.17, 0.16]}
          />
          {[-1, 1].map((s) => (
            <mesh
              key={s}
              geometry={geoms.sphere}
              material={mats.white}
              position={[s * 0.105, 0.17, 0.312]}
              scale={[0.045, 0.03, 0.015]}
            />
          ))}
          <mesh
            geometry={geoms.box}
            material={mats.visor}
            position={[0, 0.0, 0.288]}
            scale={[0.17, 0.035, 0.03]}
          />
          {[-1, 0, 1].map((k) => (
            <mesh
              key={k}
              geometry={geoms.box}
              material={mats.shirt}
              position={[k * 0.055, 0.0, 0.306]}
              scale={[0.018, 0.035, 0.012]}
            />
          ))}
        </>
      )}
      {logo ? (
        <mesh
          geometry={geoms.hairCap}
          material={mats.hair}
          position={[0, 0.13, -0.01]}
          scale={[0.318, 0.33, 0.305]}
          rotation={[-0.18, 0, 0]}
          castShadow={cast}
        />
      ) : (
        <Hair style={app.hair_style} mats={mats} geoms={geoms} cast={cast} />
      )}
      {!logo && app.glasses !== 'none' && (
        <Glasses kind={app.glasses} mats={mats} geoms={geoms} />
      )}
      {/* Pilotmütze + Fliegerbrille (Sieger-Animation pilot_flyby) */}
      <group ref={pilotRef} visible={false}>
        <mesh
          geometry={geoms.hairCap}
          position={[0, 0.27, -0.01]}
          scale={[0.335, 0.24, 0.325]}
          rotation={[-0.12, 0, 0]}
        >
          <meshStandardMaterial color="#7c4f2d" roughness={0.72} metalness={0.05} />
        </mesh>
        <mesh geometry={geoms.sphere} position={[-0.3, 0.15, 0.0]} scale={[0.07, 0.17, 0.15]}>
          <meshStandardMaterial color="#6f4526" roughness={0.72} />
        </mesh>
        <mesh geometry={geoms.sphere} position={[0.3, 0.15, 0.0]} scale={[0.07, 0.17, 0.15]}>
          <meshStandardMaterial color="#6f4526" roughness={0.72} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={`gog-${s}`} position={[s * 0.11, 0.25, 0.335]}>
            <mesh geometry={geoms.torus} material={mats.frame} scale={[0.092, 0.092, 0.045]} />
            <mesh geometry={geoms.sphere} material={mats.lens} scale={[0.068, 0.068, 0.022]} />
          </group>
        ))}
        <mesh geometry={geoms.box} material={mats.frame} position={[0, 0.27, 0.325]} scale={[0.085, 0.024, 0.028]} />
        <mesh geometry={geoms.box} material={mats.frame} position={[0, 0.31, 0.16]} scale={[0.68, 0.05, 0.045]} />
      </group>
    </>
  );
}
