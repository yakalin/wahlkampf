/**
 * Kopf, Haare, Gesicht und Accessoires der prozeduralen Karikaturen.
 *
 * Haare werden als geschlossene, leicht vergrößerte Kappen-/Volumenflächen
 * mit eigener, sauberer Haarlinie aufgebaut (Patch über dem Kopfellipsoid mit
 * dünnem Rand, der unter die Haut reicht). So gibt es keine Schnittkanten
 * zwischen facettierter Kopfkugel und Haarkappe, kein Z-Fighting und keine
 * durchscheinende Haut. Alle Haarteile liegen in der Kopfgruppe und folgen
 * damit Kopfdrehungen im Rig.
 *
 * Runde 8: Gesichtsform, Kinn, Nase, Brauen, Augen, Ausdruck und Haar-Details
 * kommen additiv aus `fighter.appearance` (alle Felder optional). Die
 * Grundmaße des KOPFES (Kopfellipsoid, Augen-/Brillenhöhe, oberer Schädel)
 * bleiben unverändert, damit Brille, Augenklappe und Hüte weiter passen;
 * variiert wird vor allem die untere Gesichtshälfte und die Frisur.
 */
import { useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import type { Appearance } from '@wk/content-schema';
import { RIG_DIMS } from './rig';
import type { StageGeometries } from './assets';
import type { FighterMaterials } from './materials';

type V3 = [number, number, number];
type Table = Array<[number, number]>;

type FaceShape = NonNullable<Appearance['face_shape']>;
type ChinShape = NonNullable<Appearance['chin']>;
type NoseShape = NonNullable<Appearance['nose']>;
type BrowShape = NonNullable<Appearance['brows']>;
type EyeShape = NonNullable<Appearance['eyes']>;
type ExpressionShape = NonNullable<Appearance['expression']>;
type HairFront = NonNullable<Appearance['hair_front']>;

const HEAD_CENTER_Y = RIG_DIMS.headCenterY;
const DEG = Math.PI / 180;
/** Kopf-Halbachsen (identisch zur bisherigen Kopfkugel; oberer Schädel bleibt fix). */
const HEAD_R: V3 = [RIG_DIMS.headRadius, RIG_DIMS.headRadius * 1.05, RIG_DIMS.headRadius * 0.95];

/* ------------------------------------------------------------------ */
/* Mathematik-/Geometrie-Helfer                                        */
/* ------------------------------------------------------------------ */

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function bell(x: number, center: number, width: number): number {
  const t = (x - center) / width;
  return Math.exp(-t * t);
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
/* Gesichtsform (Kopf-Silhouette, Wangen/Kiefer unterhalb der Augen)   */
/* ------------------------------------------------------------------ */

interface HeadShape {
  face: FaceShape;
  chin: ChinShape;
}

interface FaceProportions {
  /** Gesamtproportion des Kopfes (Relativ zur Kopfmitte) */
  sx: number;
  sy: number;
  sz: number;
  /** Augenabstand und relative Augengröße je Gesichtsform */
  eyeSpacing: number;
  eyeScale: number;
  earScale: number;
}

/**
 * Grundproportionen je Gesichtsform. `round` bleibt bewusst bei 1/1/1,
 * damit die Kopf-Anker von Olaf Scholz (Piratenhut/Augenklappe/Pilotmütze)
 * unverändert passen; die Rundung entsteht dort über die Wangen/Kiefer-Regel.
 */
const FACE_PROPORTIONS: Record<FaceShape, FaceProportions> = {
  oval: { sx: 1, sy: 1, sz: 1, eyeSpacing: 0.105, eyeScale: 1, earScale: 1 },
  long: { sx: 0.91, sy: 1.11, sz: 0.96, eyeSpacing: 0.102, eyeScale: 0.86, earScale: 0.9 },
  round: { sx: 1, sy: 1, sz: 1, eyeSpacing: 0.109, eyeScale: 0.94, earScale: 1.02 },
  angular: { sx: 0.95, sy: 1.03, sz: 0.985, eyeSpacing: 0.102, eyeScale: 0.94, earScale: 0.94 },
  heart: { sx: 0.98, sy: 0.985, sz: 1, eyeSpacing: 0.103, eyeScale: 1.03, earScale: 1 },
  square: { sx: 1.02, sy: 1, sz: 1, eyeSpacing: 0.106, eyeScale: 0.98, earScale: 1 },
};

/**
 * Deformiert einen Punkt (relativ zur Kopfmitte) abhängig von der
 * normierten Höhe `ny` (−1 Kinn … +1 Scheitel) und Front-Anteil `fz`.
 * Die Grundproportionen (`FACE_PROPORTIONS`) wirken auf den ganzen Kopf,
 * die Wangen-/Kiefer-Regeln unterhalb der Augenlinie (ny < 0.06).
 */
function deformPoint(shape: HeadShape, p: V3, ny: number, fz: number): V3 {
  const y = clamp(ny, -1, 1);
  const f = clamp(fz, -1, 1);
  const g = FACE_PROPORTIONS[shape.face];
  const below = smoothstep(0.06, -0.62, y);
  const low = smoothstep(-0.05, -0.9, y);
  const front = smoothstep(0.02, 0.8, f);

  let sx = 1;
  let sy = 1;
  let sz = 1;

  switch (shape.face) {
    case 'long': {
      // Schmaleres, längeres Gesicht mit spitz zulaufendem Kiefer
      sx = 1 - 0.07 * below - 0.03 * smoothstep(-0.15, -0.85, y);
      sz = 1 - 0.015 * below;
      sy = 1 + 0.03 * low;
      break;
    }
    case 'round': {
      // Vollere Wangen und breiterer Kiefer, Kinn etwas kürzer
      sx = 1 + 0.085 * below + 0.02 * bell(y, -0.32, 0.35);
      sz = 1 + 0.035 * below;
      sy = 1 - 0.028 * low;
      break;
    }
    case 'angular': {
      // Betonte Wangenknochen, darunter schmaler Kiefer
      sx = 1 - 0.1 * below + 0.04 * bell(y, -0.12, 0.2) - 0.02 * smoothstep(-0.35, -0.85, y);
      sz = 1 + 0.02 * bell(y, -0.1, 0.22);
      sy = 1 + 0.015 * low;
      break;
    }
    case 'heart': {
      // Weiche Wangen, schmal zulaufendes Kinn
      sx = 1 + 0.04 * bell(y, 0.0, 0.3) - 0.105 * smoothstep(-0.05, -0.72, y);
      sz = 1 - 0.015 * below;
      sy = 1 - 0.005 * below;
      break;
    }
    case 'square': {
      sx = 1 + 0.05 * bell(y, -0.45, 0.35) + 0.02 * below;
      sz = 1 + 0.015 * below;
      break;
    }
    case 'oval':
    default: {
      sx = 1 - 0.025 * below;
      sz = 1 - 0.01 * below;
      break;
    }
  }

  let dy = 0;
  let dz = 0;

  // Kinn: nur unterer vorderer Bereich
  const chinMask = smoothstep(-0.28, -0.86, y) * front;
  switch (shape.chin) {
    case 'prominent': {
      // Markantes, leicht vorgeschobenes Kinn
      dz += 0.026 * chinMask;
      dy -= 0.006 * chinMask;
      sx -= 0.018 * chinMask;
      break;
    }
    case 'rounded': {
      // Rundliches, volles Kinn
      sx += 0.03 * chinMask;
      dz += 0.012 * chinMask;
      dy -= 0.003 * chinMask;
      break;
    }
    case 'pointed': {
      // Schmal zulaufendes Kinn
      const pointMask = smoothstep(-0.32, -0.95, y) * front;
      sx -= 0.055 * pointMask;
      dz += 0.008 * chinMask;
      dy -= 0.003 * pointMask;
      break;
    }
    case 'regular':
    default:
      break;
  }

  return [p[0] * g.sx * sx, p[1] * g.sy * sy + dy, p[2] * g.sz * sz + dz];
}

function resolveShape(app: Appearance): HeadShape {
  return { face: app.face_shape ?? 'oval', chin: app.chin ?? 'regular' };
}

/** Punkt relativ zur Kopfmitte (wie Haar-Koordinaten). */
function shapeCenterPoint(shape: HeadShape, p: V3): V3 {
  return deformPoint(shape, p, p[1] / HEAD_R[1], p[2] / HEAD_R[2]);
}

/** Punkt in Kopf-Rig-Koordinaten (Ursprung = Kopf-Gelenk, nicht Kopfmitte). */
function mapLocal(shape: HeadShape, p: V3): V3 {
  const c: V3 = [p[0], p[1] - HEAD_CENTER_Y, p[2]];
  const out = shapeCenterPoint(shape, c);
  return [out[0], out[1] + HEAD_CENTER_Y, out[2]];
}

/** Kopfgeometrie mit weicher Formvariation; oberer Schädel = bisheriges Ellipsoid. */
function buildHeadGeometry(shape: HeadShape): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 64, 48);
  const pos = geo.attributes.position;
  if (!pos) return geo;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const base: V3 = [v.x * HEAD_R[0], v.y * HEAD_R[1], v.z * HEAD_R[2]];
    const out = deformPoint(shape, base, v.y, v.z);
    pos.setXYZ(i, out[0], out[1], out[2]);
  }
  pos.needsUpdate = true;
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
  [100, 0.1],
  [115, -0.1],
  [135, -0.32],
  [155, -0.48],
  [180, -0.56],
];

/**
 * Stark zurückweichender Haaransatz: hohe Stirn, Geheimratsecken,
 * kurzes Haar seitlich/hinten. Die typische Stirnlocke ergänzt `hair_front: tuft`.
 */
const RECEDING_HAIRLINE: Table = [
  [0, 0.86],
  [12, 0.87],
  [24, 0.84],
  [36, 0.72],
  [48, 0.56],
  [60, 0.42],
  [72, 0.31],
  [82, 0.24],
  [90, 0.18],
  [98, 0.06],
  [108, -0.14],
  [122, -0.32],
  [140, -0.46],
  [158, -0.53],
  [180, -0.56],
];

/** Glatt nach hinten gekämmter Haaransatz (Pferdeschwanz). */
const PONYTAIL_HAIRLINE: Table = [
  [0, 0.68],
  [14, 0.68],
  [28, 0.63],
  [42, 0.54],
  [56, 0.43],
  [70, 0.33],
  [82, 0.25],
  [90, 0.18],
  [98, 0.06],
  [108, -0.16],
  [122, -0.34],
  [140, -0.46],
  [160, -0.52],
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

/** Langes Haar mit leichtem Mittelscheitel und offenen Seitensträhnen. */
const LONG_HAIRLINE: Table = [
  [0, 0.66],
  [12, 0.61],
  [22, 0.58],
  [34, 0.54],
  [46, 0.47],
  [58, 0.39],
  [70, 0.31],
  [80, 0.24],
  [88, 0.16],
  [93, 0.02],
  [98, -0.3],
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
  [102, -0.1],
  [112, -0.45],
  [125, -0.62],
  [140, -0.68],
  [160, -0.7],
  [180, -0.7],
];

/** Zerzaustes, mittellanges Haar (leicht seitlich gescheitelt). */
const TOUSLED_HAIRLINE: Table = [
  [0, 0.63],
  [12, 0.64],
  [24, 0.58],
  [36, 0.51],
  [48, 0.43],
  [60, 0.35],
  [72, 0.27],
  [84, 0.18],
  [92, 0.08],
  [100, -0.1],
  [112, -0.3],
  [128, -0.43],
  [146, -0.5],
  [165, -0.53],
  [180, -0.54],
];

/** Haarkranz bei Glatze: schmale Bänder über/hinter den Ohren bis zum Nacken. */
const BALD_TOP: Table = [
  [56, 0.16],
  [68, 0.27],
  [76, 0.35],
  [86, 0.38],
  [96, 0.34],
  [108, 0.25],
  [122, 0.17],
  [140, 0.11],
  [160, 0.075],
  [180, 0.06],
];
const BALD_BOTTOM: Table = [
  [56, -0.02],
  [68, -0.12],
  [76, -0.2],
  [86, -0.27],
  [96, -0.33],
  [108, -0.4],
  [122, -0.47],
  [140, -0.54],
  [160, -0.59],
  [180, -0.61],
];

/** Dezenter Dreitagebart-Schatten: Kinn, Kieferlinie, Wangenansatz (Wangen frei). */
const STUBBLE_TOP: Table = [
  [0, -0.47],
  [16, -0.45],
  [32, -0.42],
  [48, -0.39],
  [64, -0.37],
  [78, -0.35],
  [88, -0.32],
];
const STUBBLE_BOTTOM: Table = [
  [0, -0.97],
  [22, -0.94],
  [42, -0.86],
  [60, -0.74],
  [74, -0.58],
  [84, -0.42],
  [88, -0.3],
];

/* ------------------------------------------------------------------ */
/* Patches: Haarkappe (rundum) und Haarband (Teilbogen)                */
/* ------------------------------------------------------------------ */

function scalpPoint(d: THREE.Vector3, scale: number, shape: HeadShape): V3 {
  const base: V3 = [d.x * HEAD_R[0] * scale, d.y * HEAD_R[1] * scale, d.z * HEAD_R[2] * scale];
  return deformPoint(shape, base, d.y, d.z);
}

interface CapOptions {
  boundary: Table;
  outer: (d: THREE.Vector3) => V3;
  shape: HeadShape;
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
    const oBase = opts.outer(d);
    const o = deformPoint(opts.shape, oBase, d.y, d.z);
    const s = scalpPoint(d, scalpScale, opts.shape);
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
  const topP = deformPoint(opts.shape, opts.outer(topD), 1, 0);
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
    d.set(
      Math.sin(info.thetaEnd) * Math.sin(info.phi),
      Math.cos(info.thetaEnd),
      Math.sin(info.thetaEnd) * Math.cos(info.phi),
    );
    const s = scalpPoint(d, 1.004, opts.shape);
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
  shape: HeadShape;
  /** Übergangsbreite in normiertem y zum Scalp (0 = volle Dicke bis Kante) */
  taper: number;
  /** Radialer Faktor der Innenkante (Standard 1.01) */
  innerScale?: number;
  rows?: number;
  cols?: number;
}

function createBandGeometry(opts: BandOptions): THREE.BufferGeometry {
  const rows = opts.rows ?? 14;
  const cols = opts.cols ?? 120;
  const positions: number[] = [];
  const indices: number[] = [];
  const scale = opts.innerScale ?? 1.01;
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
      const o = deformPoint(opts.shape, opts.outer(d), d.y, d.z);
      const s = scalpPoint(d, scale, opts.shape);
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

function mapPoints(shape: HeadShape, points: V3[]): V3[] {
  return points.map((p) => shapeCenterPoint(shape, p));
}

/**
 * Typische kleine, flach anliegende Haarinsel bei zurückweichendem Haar:
 * ein schmaler, nach vorn gekämmter Fleck auf dem kahlen Oberkopf, mit
 * Lücke zum seitlichen Haar. Wird als dünner, der Kopfoberfläche folgender
 * Patch aufgebaut (keine abstehende Locke).
 */
function buildFrontTuft(shape: HeadShape): HairPart[] {
  const d0 = new THREE.Vector3(0, 0.68, 0.73).normalize();
  const e1 = new THREE.Vector3(1, 0, 0);
  const e2 = new THREE.Vector3(0, -d0.z, d0.y).normalize(); // Richtung Stirn/vorn
  const rings = 14;
  const segs = 36;
  const positions: number[] = [];
  const indices: number[] = [];
  const d = new THREE.Vector3();

  const pointAt = (r: number, theta: number): V3 => {
    const vv = r * Math.sin(theta); // -1 oben/hinten … +1 vorn/unten
    const uu = r * Math.cos(theta);
    const widthFactor = 0.78 + 0.22 * smoothstep(-1, 0.6, vv);
    d.copy(d0)
      .addScaledVector(e1, uu * 0.12 * widthFactor + 0.01 * vv)
      .addScaledVector(e2, vv * 0.16)
      .normalize();
    const edge = 1 - r;
    // Leichte Kamm-Rillen längs (angedeutete vorgekämmte Strähnen)
    const ridge = 0.0042 * Math.cos(uu * Math.PI * 2.8) * smoothstep(0.04, 0.62, edge);
    const scale = 0.997 + 0.02 * smoothstep(0, 0.62, edge) + ridge;
    return scalpPoint(d, scale, shape);
  };

  const center = pointAt(0, 0);
  positions.push(center[0], center[1], center[2]);
  for (let ri = 1; ri <= rings; ri++) {
    const r = ri / rings;
    for (let si = 0; si < segs; si++) {
      const theta = (Math.PI * 2 * si) / segs;
      const p = pointAt(r, theta);
      positions.push(p[0], p[1], p[2]);
    }
  }
  for (let si = 0; si < segs; si++) {
    const a = 1 + si;
    const b = 1 + ((si + 1) % segs);
    indices.push(0, b, a);
  }
  for (let ri = 1; ri < rings; ri++) {
    const rowA = 1 + (ri - 1) * segs;
    const rowB = rowA + segs;
    for (let si = 0; si < segs; si++) {
      const s1 = (si + 1) % segs;
      const a = rowA + si;
      const b = rowA + s1;
      const c = rowB + si;
      const e = rowB + s1;
      indices.push(a, b, c, b, e, c);
    }
  }
  return [{ geometry: finishGeometry(positions, indices) }];
}

/** Lange, gescheitelte Strähnen plus weiche Curtain-Strand-Fransen vorn. */
function buildLongStrands(shape: HeadShape): HairPart[] {
  const parts: HairPart[] = [];
  for (const s of [-1, 1] as const) {
    const points: V3[] = [
      [s * 0.045, 0.245, 0.12],
      [s * 0.14, 0.235, 0.195],
      [s * 0.235, 0.17, 0.2],
      [s * 0.284, 0.05, 0.178],
      [s * 0.29, -0.09, 0.16],
      [s * 0.276, -0.22, 0.15],
      [s * 0.25, -0.345, 0.136],
    ];
    parts.push({
      geometry: createTaperedTube(
        mapPoints(shape, points),
        [0.028, 0.04, 0.042, 0.038, 0.03, 0.022, 0.008],
        12,
        30,
      ),
    });
    const fringe: V3[] = [
      [s * 0.03, 0.24, 0.13],
      [s * 0.1, 0.215, 0.195],
      [s * 0.17, 0.175, 0.215],
      [s * 0.215, 0.14, 0.195],
    ];
    parts.push({
      geometry: createTaperedTube(
        mapPoints(shape, fringe),
        [0.02, 0.03, 0.026, 0.008],
        10,
        22,
      ),
    });
  }
  return parts;
}

/** Zerzauste, mittellange Haare: dünnere, unregelmäßige Strähnen statt großer Würste. */
function buildTousledLocks(shape: HeadShape): HairPart[] {
  const locks: Array<{ points: V3[]; radii: number[] }> = [
    {
      // großer Schwung über die Stirn
      points: [
        [-0.12, 0.262, 0.11],
        [-0.085, 0.272, 0.185],
        [-0.02, 0.258, 0.222],
        [0.055, 0.23, 0.24],
        [0.12, 0.19, 0.23],
        [0.17, 0.15, 0.195],
      ],
      radii: [0.028, 0.036, 0.038, 0.032, 0.024, 0.008],
    },
    {
      // zweite, feinere Strähne darunter
      points: [
        [0.01, 0.255, 0.17],
        [0.07, 0.245, 0.22],
        [0.13, 0.215, 0.235],
        [0.185, 0.17, 0.215],
        [0.215, 0.135, 0.175],
      ],
      radii: [0.022, 0.03, 0.028, 0.02, 0.007],
    },
    {
      // Schläfensträhne links
      points: [
        [-0.2, 0.225, 0.11],
        [-0.248, 0.19, 0.165],
        [-0.252, 0.14, 0.19],
        [-0.238, 0.105, 0.185],
      ],
      radii: [0.026, 0.03, 0.024, 0.007],
    },
    {
      // Schläfensträhne rechts
      points: [
        [0.205, 0.215, 0.1],
        [0.252, 0.175, 0.15],
        [0.262, 0.125, 0.17],
      ],
      radii: [0.024, 0.026, 0.008],
    },
    {
      // oberer Wirbel rechts
      points: [
        [0.03, 0.312, 0.05],
        [0.095, 0.32, 0.078],
        [0.165, 0.288, 0.095],
        [0.218, 0.242, 0.085],
      ],
      radii: [0.024, 0.032, 0.028, 0.01],
    },
    {
      // oberer Wirbel links
      points: [
        [-0.045, 0.315, 0.0],
        [-0.125, 0.318, 0.012],
        [-0.205, 0.28, 0.03],
        [-0.265, 0.224, 0.028],
      ],
      radii: [0.024, 0.032, 0.027, 0.01],
    },
    {
      // Hinterkopf-Welle rechts
      points: [
        [0.02, 0.305, -0.13],
        [0.065, 0.305, -0.205],
        [0.085, 0.265, -0.265],
        [0.07, 0.205, -0.288],
      ],
      radii: [0.025, 0.03, 0.026, 0.01],
    },
    {
      // Hinterkopf-Welle links
      points: [
        [-0.03, 0.28, -0.15],
        [-0.085, 0.252, -0.212],
        [-0.135, 0.205, -0.242],
        [-0.15, 0.16, -0.242],
      ],
      radii: [0.024, 0.03, 0.024, 0.009],
    },
  ];
  return locks.map((lock) => ({
    geometry: createTaperedTube(mapPoints(shape, lock.points), lock.radii, 10, 24),
  }));
}

const PONYTAIL_TIE_POS: V3 = [0, 0.152, -0.322];
const PONYTAIL_TIE_ROT: V3 = [Math.PI - 0.38, 0, 0];

function buildPonytailTail(shape: HeadShape): HairPart[] {
  const points: V3[] = [
    [0, 0.17, -0.245],
    [0, 0.15, -0.325],
    [0, 0.1, -0.385],
    [0, 0.0, -0.415],
    [0, -0.12, -0.405],
    [0, -0.24, -0.365],
    [0, -0.32, -0.3],
  ];
  return [
    {
      geometry: createTaperedTube(
        mapPoints(shape, points),
        [0.052, 0.072, 0.086, 0.086, 0.072, 0.05, 0.018],
        14,
        32,
      ),
    },
  ];
}

function buildHair(style: Appearance['hair_style'], shape: HeadShape, hairFront: HairFront): HairPart[] {
  const parts: HairPart[] = [];
  switch (style) {
    case 'bald': {
      const outer = superEllipsoidOuter([0.319, 0.333, 0.301], [0, 0.002, -0.006]);
      const geo = createBandGeometry({
        azStartDeg: 62,
        azEndDeg: 298,
        yRange: (azAbs) => {
          const side = smoothstep(62, 80, azAbs);
          // leicht ausgefranste, stufige Haarkante statt glattem Band
          const jag =
            0.014 * Math.sin(azAbs * DEG * 13 + 0.4) +
            0.008 * Math.sin(azAbs * DEG * 23 + 1.1) +
            0.004 * Math.sin(azAbs * DEG * 37 + 2.3);
          const top = sampleTable(BALD_TOP, azAbs) + jag * 0.65;
          const bottom = sampleTable(BALD_BOTTOM, azAbs) + jag * 0.35;
          const mid = (top + bottom) / 2;
          const half = ((top - bottom) / 2) * side;
          return [mid - half, mid + half];
        },
        outer,
        shape,
        taper: 0.12,
        rows: 22,
        cols: 168,
      });
      parts.push({ geometry: geo });
      break;
    }
    case 'receding': {
      const geo = createCapGeometry({
        boundary: RECEDING_HAIRLINE,
        outer: superEllipsoidOuter([0.321, 0.334, 0.303], [0, 0.003, -0.006]),
        shape,
      });
      parts.push({ geometry: geo });
      if (hairFront === 'tuft') parts.push(...buildFrontTuft(shape));
      break;
    }
    case 'buzz': {
      const geo = createCapGeometry({
        boundary: BUZZ_HAIRLINE,
        outer: superEllipsoidOuter([0.319, 0.335, 0.301], [0, 0.003, -0.006]),
        shape,
      });
      parts.push({ geometry: geo });
      break;
    }
    case 'long': {
      const geo = createCapGeometry({
        boundary: LONG_HAIRLINE,
        outer: longOuter([0.356, 0.392, 0.326], [0, -0.02, -0.018]),
        shape,
        bottomFull: (_az, yEnd) => smoothstep(-0.3, -0.64, yEnd),
        rows: 42,
        cols: 176,
      });
      parts.push({ geometry: geo });
      if (hairFront === 'strands') parts.push(...buildLongStrands(shape));
      break;
    }
    case 'tousled': {
      const geo = createCapGeometry({
        boundary: TOUSLED_HAIRLINE,
        outer: superEllipsoidOuter([0.34, 0.368, 0.323], [0, 0.016, -0.02], 2.12),
        shape,
      });
      parts.push({ geometry: geo });
      parts.push(...buildTousledLocks(shape));
      break;
    }
    case 'bob': {
      const geo = createCapGeometry({
        boundary: BOB_HAIRLINE,
        outer: longOuter([0.342, 0.37, 0.32], [0, -0.025, -0.01]),
        shape,
        bottomFull: (_az, yEnd) => smoothstep(-0.25, -0.55, yEnd),
        rows: 36,
        cols: 136,
      });
      parts.push({ geometry: geo });
      break;
    }
    case 'ponytail': {
      const baseOuter = superEllipsoidOuter([0.323, 0.341, 0.306], [0, 0.008, -0.014], 2.12);
      const outer = (d: THREE.Vector3): V3 => {
        const p = baseOuter(d);
        // Seitlicher Ansatz: linke Kopfseite leicht angehoben, nach hinten gezogen
        const top = smoothstep(0.15, 0.85, d.y);
        p[1] += 0.007 * top * (0.5 - 0.5 * d.x);
        // Feine Scheitellinie rechts der Mitte (leichter Einschnitt)
        const groove =
          bell(d.x, 0.22, 0.075) * smoothstep(-0.1, 0.25, d.y) * smoothstep(-0.45, 0.05, d.z);
        p[1] -= 0.004 * groove;
        // sauber nach hinten gekämmt: minimale Schubkraft am Hinterkopf
        const pull = smoothstep(0.05, 0.85, d.y) * smoothstep(-0.2, -0.75, d.z);
        p[2] -= 0.008 * pull;
        return p;
      };
      const geo = createCapGeometry({ boundary: PONYTAIL_HAIRLINE, outer, shape });
      parts.push({ geometry: geo });
      parts.push(...buildPonytailTail(shape));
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
      const geo = createCapGeometry({ boundary: CLASSIC_HAIRLINE, outer, shape });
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
        shape,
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
  shape,
  hairFront,
  mats,
  geoms,
  cast,
}: {
  style: Appearance['hair_style'];
  shape: HeadShape;
  hairFront: HairFront;
  mats: FighterMaterials;
  geoms: StageGeometries;
  cast: boolean;
}) {
  const parts = useMemo(() => buildHair(style, shape, hairFront), [style, shape, hairFront]);
  const tiePos = shapeCenterPoint(shape, PONYTAIL_TIE_POS);
  return (
    <group position={[0, HEAD_CENTER_Y, 0]}>
      {parts.map((part, i) => (
        <mesh key={i} geometry={part.geometry} material={mats.hair} castShadow={cast} />
      ))}
      {style === 'ponytail' && (
        <mesh
          geometry={geoms.torus}
          material={mats.hairTie}
          position={tiePos}
          rotation={PONYTAIL_TIE_ROT}
          scale={[0.068, 0.068, 0.2]}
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
  shape,
  mats,
  geoms,
}: {
  kind: Exclude<Appearance['glasses'], 'none'>;
  shape: HeadShape;
  mats: FighterMaterials;
  geoms: StageGeometries;
}) {
  const metal = kind === 'rimless';
  const templeMat = metal ? mats.gold : mats.frame;
  const templeThickness = metal ? 0.012 : 0.017;
  const z = 0.312;
  const y = 0.165;
  // Brille folgt der Kopfbreite auf Augen-/Schläfenhöhe (z. B. schmales Merz-Gesicht)
  const gx = mapLocal(shape, [0.105, 0.165, 0])[0] / 0.105;
  return (
    <group scale={[gx, 1, 1]}>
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
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Stoppelbart                                                         */
/* ------------------------------------------------------------------ */

function StubbleShell({
  shape,
  mats,
  cast,
}: {
  shape: HeadShape;
  mats: FighterMaterials;
  cast: boolean;
}) {
  const geo = useMemo(
    () =>
      createBandGeometry({
        azStartDeg: -92,
        azEndDeg: 92,
        yRange: (azAbs) => [sampleTable(STUBBLE_BOTTOM, azAbs), sampleTable(STUBBLE_TOP, azAbs)],
        outer: (d) => [
          d.x * HEAD_R[0] * 1.018,
          d.y * HEAD_R[1] * 1.018,
          d.z * HEAD_R[2] * 1.018,
        ],
        shape,
        taper: 0.2,
        innerScale: 1.002,
        rows: 24,
        cols: 112,
      }),
    [shape],
  );
  // Weicher Schatten der Oberlippe: dünnes, an den Enden auslaufendes Band
  const lipGeo = useMemo(
    () =>
      createBandGeometry({
        azStartDeg: -15,
        azEndDeg: 15,
        yRange: (azAbs) => {
          const c = -0.3;
          const half = 0.05 * (1 - smoothstep(4, 15, azAbs));
          return [c - half, c + half];
        },
        outer: (d) => [
          d.x * HEAD_R[0] * 1.006,
          d.y * HEAD_R[1] * 1.006,
          d.z * HEAD_R[2] * 1.006,
        ],
        shape,
        taper: 0.14,
        innerScale: 1.001,
        rows: 12,
        cols: 28,
      }),
    [shape],
  );
  return (
    <>
      <mesh geometry={geo} material={mats.stubble} position={[0, HEAD_CENTER_Y, 0]} castShadow={cast} />
      <mesh
        geometry={lipGeo}
        material={mats.stubble}
        position={[0, HEAD_CENTER_Y, 0]}
        castShadow={false}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Gesichtsmerkmale                                                    */
/* ------------------------------------------------------------------ */

const BROW_Y = 0.228;
const BROW_Z = 0.271;

interface BrowParams {
  w: number;
  thick: number;
  arch: number;
  innerDy: number;
  outerDy: number;
}

function browParams(kind: BrowShape, expression: ExpressionShape): BrowParams {
  let w = 0.049;
  let thick = 0.011;
  let arch = 0.007;
  let innerDy = 0;
  let outerDy = -0.002;
  switch (kind) {
    case 'thin':
      w = 0.047;
      thick = 0.0075;
      arch = 0.006;
      outerDy = -0.004;
      break;
    case 'thick':
      w = 0.05;
      thick = 0.015;
      arch = 0.006;
      outerDy = -0.002;
      break;
    case 'arched':
      w = 0.048;
      thick = 0.01;
      arch = 0.014;
      outerDy = -0.008;
      break;
    case 'straight':
      w = 0.05;
      thick = 0.011;
      arch = 0.002;
      outerDy = 0;
      break;
    case 'regular':
    default:
      break;
  }
  switch (expression) {
    case 'serious':
      // leicht nach innen unten gezogene Brauen (entschlossen, nicht böse)
      innerDy -= 0.011;
      outerDy += 0.002;
      arch *= 0.7;
      break;
    case 'relaxed':
      arch += 0.003;
      outerDy -= 0.002;
      break;
    case 'smile':
      arch += 0.002;
      outerDy -= 0.002;
      break;
    case 'grin':
      arch += 0.004;
      outerDy -= 0.003;
      break;
    case 'neutral':
    default:
      break;
  }
  return { w, thick, arch, innerDy, outerDy };
}

function Eyebrow({
  side,
  kind,
  expression,
  shape,
  spacing,
  mats,
  cast,
}: {
  side: number;
  kind: BrowShape;
  expression: ExpressionShape;
  shape: HeadShape;
  spacing: number;
  mats: FighterMaterials;
  cast: boolean;
}) {
  const p = browParams(kind, expression);
  const geometry = useMemo(() => {
    const w = p.w;
    const pts: V3[] = [
      [side * -w, p.innerDy, 0],
      [side * -w * 0.45, p.arch * 0.8, 0.004],
      [side * w * 0.15, p.arch, 0.006],
      [side * w * 0.7, p.arch * 0.55 + p.outerDy * 0.5, 0.004],
      [side * w, p.outerDy, 0],
    ];
    const radii = [p.thick * 0.7, p.thick, p.thick, p.thick * 0.85, p.thick * 0.5];
    return createTaperedTube(pts, radii, 8, 12);
  }, [p.w, p.thick, p.arch, p.innerDy, p.outerDy, side]);
  const yOffset = expression === 'serious' ? -0.006 : expression === 'grin' ? 0.001 : 0;
  const pos = mapLocal(shape, [side * spacing, BROW_Y + yOffset, BROW_Z]);
  const faceX = mapLocal(shape, [0.105, 0.16, 0])[0] / 0.105;
  const widthScale = (spacing / 0.105) * faceX;
  return (
    <mesh
      geometry={geometry}
      material={mats.brow}
      position={pos}
      scale={[widthScale, 1, 1]}
      castShadow={cast}
    />
  );
}

function Nose({
  kind,
  shape,
  mats,
  geoms,
  cast,
}: {
  kind: NoseShape;
  shape: HeadShape;
  mats: FighterMaterials;
  geoms: StageGeometries;
  cast: boolean;
}) {
  const specs: Record<NoseShape, { p: V3; s: V3 }> = {
    regular: { p: [0, 0.09, 0.304], s: [0.042, 0.052, 0.054] },
    long: { p: [0, 0.098, 0.308], s: [0.036, 0.068, 0.06] },
    broad: { p: [0, 0.096, 0.308], s: [0.05, 0.068, 0.062] },
    pointed: { p: [0, 0.097, 0.313], s: [0.031, 0.064, 0.064] },
    round: { p: [0, 0.088, 0.306], s: [0.058, 0.048, 0.06] },
  };
  const spec = specs[kind];
  const pos = mapLocal(shape, spec.p);
  return (
    <mesh
      geometry={geoms.sphere}
      material={mats.skin}
      position={pos}
      scale={spec.s}
      castShadow={cast}
    />
  );
}

function Mouth({
  expression,
  shape,
  mats,
  geoms,
}: {
  expression: ExpressionShape;
  shape: HeadShape;
  mats: FighterMaterials;
  geoms: StageGeometries;
}) {
  const baseY = expression === 'serious' || expression === 'grin' ? 0.012 : 0.016;
  const baseZ = 0.281;
  const root = mapLocal(shape, [0, baseY, baseZ]);
  const side = mapLocal(shape, [0.06, baseY, baseZ]);
  const widthScale = Math.max(0.75, Math.min(1.15, Math.abs(side[0] - root[0]) / 0.06));

  if (expression === 'grin') {
    // Breites, leicht schelmisches Grinsen mit dezent angedeuteten Zähnen
    return (
      <group position={root}>
        <mesh
          geometry={geoms.torusArc}
          material={mats.mouth}
          position={[0, 0.014, 0.006]}
          rotation={[0, 0, Math.PI]}
          scale={[0.074 * widthScale, 0.04, 0.044]}
        />
        <mesh
          geometry={geoms.sphere}
          material={mats.mouth}
          position={[0, -0.002, 0.002]}
          scale={[0.05 * widthScale, 0.015, 0.018]}
        />
        <mesh
          geometry={geoms.sphere}
          material={mats.white}
          position={[0, 0.002, 0.012]}
          scale={[0.029 * widthScale, 0.006, 0.01]}
        />
      </group>
    );
  }

  if (expression === 'serious') {
    return (
      <mesh
        geometry={geoms.torusArc}
        material={mats.mouth}
        position={root}
        rotation={[0, 0, 0]}
        scale={[0.061 * widthScale, 0.008, 0.04]}
      />
    );
  }

  if (expression === 'neutral') {
    return (
      <mesh
        geometry={geoms.torusArc}
        material={mats.mouth}
        position={root}
        rotation={[0, 0, Math.PI]}
        scale={[0.058 * widthScale, 0.022, 0.04]}
      />
    );
  }

  if (expression === 'relaxed') {
    return (
      <mesh
        geometry={geoms.torusArc}
        material={mats.mouth}
        position={[root[0] + 0.004, root[1], root[2]]}
        rotation={[0, 0, Math.PI + 0.07]}
        scale={[0.062 * widthScale, 0.03, 0.042]}
      />
    );
  }

  // smile
  return (
    <mesh
      geometry={geoms.torusArc}
      material={mats.mouth}
      position={root}
      rotation={[0, 0, Math.PI]}
      scale={[0.068 * widthScale, 0.038, 0.044]}
    />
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
  const shape = useMemo(() => resolveShape(app), [app.face_shape, app.chin]);
  const headGeo = useMemo(() => buildHeadGeometry(shape), [shape]);
  const props = FACE_PROPORTIONS[shape.face];

  const noseKind = app.nose ?? 'regular';
  const browKind = app.brows ?? 'regular';
  const eyeKind = app.eyes ?? 'regular';
  const expression = app.expression ?? 'neutral';
  const hairFront = app.hair_front ?? 'none';

  // Augen: Form (eng/wach), Ausdruck und Gesichtsproportion beeinflussen Größe/Abstand
  const eyeY =
    (eyeKind === 'narrow' ? 0.8 : eyeKind === 'wide' ? 1.05 : 1) *
    (expression === 'serious' ? 0.9 : expression === 'grin' ? 0.9 : 1) *
    props.eyeScale;
  const eyeX = (eyeKind === 'wide' ? 1.03 : 1) * props.eyeScale;
  const eyeDepth = props.sz;
  const eyeSpacing = props.eyeSpacing;
  const eyes = [-1, 1].map((s) => {
    const center = mapLocal(shape, [s * eyeSpacing, 0.16, 0.258]);
    const pupilWorld = mapLocal(shape, [s * (eyeSpacing - 0.006), 0.16, 0.294]);
    const pupilOffset: V3 = [
      pupilWorld[0] - center[0],
      pupilWorld[1] - center[1],
      pupilWorld[2] - center[2],
    ];
    return { s, center, pupilOffset };
  });
  const earScale = props.earScale;
  const earL = mapLocal(shape, [-0.305, 0.12, 0]);
  const earR = mapLocal(shape, [0.305, 0.12, 0]);
  const earringL = mapLocal(shape, [-0.318, 0.045, 0.018]);
  const earringR = mapLocal(shape, [0.318, 0.045, 0.018]);

  return (
    <>
      <mesh
        geometry={headGeo}
        material={mats.skin}
        position={[0, HEAD_CENTER_Y, 0]}
        castShadow={cast}
      />
      {!logo ? (
        <>
          {/* Ohren */}
          <mesh
            geometry={geoms.sphere}
            material={mats.skin}
            position={earL}
            scale={[0.05 * earScale, 0.072 * earScale, 0.045 * earScale]}
          />
          <mesh
            geometry={geoms.sphere}
            material={mats.skin}
            position={earR}
            scale={[0.05 * earScale, 0.072 * earScale, 0.045 * earScale]}
          />
          {app.accessory === 'earrings' && (
            <>
              <mesh
                geometry={geoms.sphere}
                material={mats.gold}
                position={earringL}
                scale={[0.028 * earScale, 0.038 * earScale, 0.028 * earScale]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.gold}
                position={earringR}
                scale={[0.028 * earScale, 0.038 * earScale, 0.028 * earScale]}
              />
            </>
          )}
          {/* Augen */}
          {eyes.map(({ s, center, pupilOffset }) => (
            <group key={s} position={center}>
              <mesh
                geometry={geoms.sphere}
                material={mats.eye}
                scale={[0.058 * eyeX, 0.068 * eyeY, 0.045 * eyeDepth]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.pupil}
                position={pupilOffset}
                scale={[0.027 * eyeX, 0.032 * eyeY, 0.022 * eyeDepth]}
              />
            </group>
          ))}
          {/* Brauen */}
          {[-1, 1].map((s) => (
            <Eyebrow
              key={s}
              side={s}
              kind={browKind}
              expression={expression}
              shape={shape}
              spacing={eyeSpacing}
              mats={mats}
              cast={cast}
            />
          ))}
          {/* Nase */}
          <Nose kind={noseKind} shape={shape} mats={mats} geoms={geoms} cast={cast} />
          {/* Mund */}
          <Mouth expression={expression} shape={shape} mats={mats} geoms={geoms} />
          {app.facial_hair === 'stubble' && (
            <StubbleShell shape={shape} mats={mats} cast={cast} />
          )}
          {app.facial_hair === 'mustache' && (
            <>
              <mesh
                geometry={geoms.sphere}
                material={mats.hair}
                position={[-0.055, 0.085, 0.295]}
                scale={[0.065, 0.026, 0.03]}
                rotation={[0, 0, 0.18]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.hair}
                position={[0.055, 0.085, 0.295]}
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
                position={[0, 0.085, 0.292]}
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
        <Hair
          style={app.hair_style}
          shape={shape}
          hairFront={hairFront}
          mats={mats}
          geoms={geoms}
          cast={cast}
        />
      )}
      {!logo && app.glasses !== 'none' && (
        <Glasses kind={app.glasses} shape={shape} mats={mats} geoms={geoms} />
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
