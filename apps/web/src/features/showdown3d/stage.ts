import type { VictoryTemplate } from '@wk/content-schema';
import {
  gaitCycleParams,
  type BrawlClashEvent,
  type BrawlHitEvent,
  type BrawlKoEvent,
  type BrawlStrikeEvent,
  type BrawlTauntEvent,
  type BrawlTimeline,
  type BrawlTimelineEvent,
  type ShowdownKoStyle,
  type ShowdownMove,
} from '@wk/game-logic';
import {
  MODEL_SCALE,
  cameraFacingYaw,
  clampToRing,
  hashString,
  seededRandom,
  type StagedFighter,
} from './resolve';
import {
  BACKFLIP_DODGE_DURATION,
  CLIPS,
  GETUP_DURATION,
  TAUNT_DURATION,
  type TumbleArc,
} from './moves';
import { updateVictoryCues } from './victoryCues';
import {
  BUILD_WIDTH,
  RIG_DIMS,
  RING_POST_HEIGHT,
  RING_POST_POSITIONS,
  RING_POST_RADIUS,
  RING_ROPE_HALF,
  clashDistance,
  clamp01,
  fighterMetrics,
  freePathDistance,
  minFighterSeparation,
  ragdollBodyRadius,
  ragdollClearance,
  ringBoundaryDistance,
  ringPostObstacles,
  standingColliderDims,
  strikeDistance,
  type AnimAction,
  type FighterMetrics,
  type RingObstacle,
} from './rig';
import type { GaitView } from './moves';

export interface RagdollConfig {
  token: number;
  /** Wurzelposition (Boden) zum Startzeitpunkt */
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  style: ShowdownKoStyle | 'knockdown';
  /** Zeitpunkt auf der Weltuhr, zu dem ein Knockdown wieder aufsteht (null = K.O.) */
  getUpAt: number | null;
  seed: number;
  /** Höhen-Skalierung der Figur */
  scale: number;
  /** Weltzeit beim Auslösen (für ruhiges Ablegen/Abbremsen) */
  startedAt: number;
}

type TravelKind = 'intro' | 'toCenter';

interface Travel {
  kind: TravelKind;
  from: { x: number; z: number };
  to: { x: number; z: number };
  start: number;
  duration: number;
  hop: number;
  faceYaw?: number;
}

interface SteerGoal {
  x: number;
  z: number;
  speed: number;
  arrive: number;
  /** dynamisches Ziel: Punkt im Abstand `standDist` um diese Figur */
  targetId?: string;
  standDist?: number;
  /** Winkelversatz um das Ziel (Vielfache von π/9) */
  side?: number;
  /** fixer Anlaufwinkel (Weltradiant) um das Ziel – verhindert Umkreisen */
  standAngle?: number;
  /** späteste Ankunftszeit (für Annäherung vor einem Schlag) */
  deadline?: number;
}

interface PendingStrike {
  strikeAt: number;
  attackStart: number;
  approachAt: number;
  move: ShowdownMove;
  targetId: string;
  side: number;
  standDist: number;
  kind: 'hit' | 'block' | 'dodge' | 'ko' | 'clash';
  launched: boolean;
}

interface PendingDefense {
  at: number;
  endAt: number;
  kind: 'block' | 'dodge';
  /** Ausweich-Stil: normaler Schritt oder Rückwärts-Salto */
  variant?: 'step' | 'backflip';
  attackerId: string;
  dodgeVx: number;
  dodgeVz: number;
  started: boolean;
}

export type SlowmoKind = 'none' | 'bounce' | 'counter' | 'knockdown' | 'ko';

const SLOWMO_PRIORITY: Record<SlowmoKind, number> = {
  none: 0,
  bounce: 1,
  counter: 1,
  knockdown: 2,
  ko: 3,
};

/** Aufwirbelnde Staubwolke bei Ragdoll-/Tumble-Aufprall (rein visuell). */
export interface DustBurst {
  start: number;
  x: number;
  z: number;
  power: number;
  seed: number;
}

/** Rein optischer Sprungbogen eines Angriffs (Sprungangriff/Flying Kick). */
export interface JumpArc {
  start: number;
  dur: number;
  height: number;
}

export interface PaperBurst {
  start: number;
  x: number;
  y: number;
  z: number;
  color: string;
  big: boolean;
  count: number;
  seed: number;
}

export interface RagdollPush {
  token: number;
  x: number;
  y: number;
  z: number;
}

export interface FighterRuntime {
  data: StagedFighter;
  index: number;
  home: { x: number; z: number };
  homeYaw: number;
  pos: { x: number; z: number };
  yaw: number;
  targetYaw: number;
  /** zusätzliche Sprunghöhe (z. B. über die Seile beim Einlauf) */
  yHop: number;
  phase: number;
  action: AnimAction;
  /** Aktion automatisch zurück zu idle (Weltzeit in Sekunden) */
  actionEnd: number | null;
  ragdoll: RagdollConfig | null;
  ragdollPelvis: [number, number, number];
  ragdollYaw: number;
  travel: Travel | null;
  moveStart: number | null;
  returnStarted: boolean;
  /** Richtung des letzten Treffers (für den Ragdoll-Impuls beim K.O.) */
  lastHitDir: { x: number; z: number } | null;
  /** Sieger-Animation: Pilotmütze sichtbar */
  showPilotGear: boolean;
  /** Im Finale K.O. gegangen – keine Aktionen mehr */
  ko: boolean;
  /** Aktueller Sprungbogen (Sprungangriff/Flying Kick, rein optisch) */
  jump?: JumpArc | null;
  /** Optischer Schleuderbogen (Uppercut/Suplex/…-Treffer, rein visuell) */
  tumble: TumbleArc | null;
  /** Letzter Seil-Abpraller (Weltzeit) gegen Dauer-Flattern */
  lastBounceAt?: number;
  /** Laufende Annäherung an einen kommenden Schlag */
  approachFor: { time: number; targetId: string } | null;
  /** Idle-Umkreisen (Altfeld, nicht mehr für Gleiten genutzt) */
  idleAngle: number;
  idleRadius: number;
  idleSpeed: number;
  /** Bodenbewegung */
  velX: number;
  velZ: number;
  friction: number;
  goal: SteerGoal | null;
  /** Geplante Schläge (Antizipation/Wind-up vor dem Trefferzeitpunkt) */
  pending: PendingStrike[];
  /** Geplante Deckungs-/Ausweichreaktionen */
  defenses: PendingDefense[];
  gait: GaitView;
  idleWanderTimer: number;
  wanderCount: number;
}

export interface CameraState {
  focus: { x: number; z: number };
  focusStrength: number;
  focusUntil: number;
  shake: number;
  focusPriority: number;
  side: number;
  sideTarget: number;
  shotKind: 'none' | 'action' | 'knockdown' | 'ko';
  shotUntil: number;
  punch: number;
  cutToken: number;
  /** Weitwinkel-Seite (wechselt bei Schnitten für abwechslungsreiche Totale) */
  wideSide: number;
  /** Orbit-Winkel um das fliegende Ragdoll (Echtzeit, v. a. in Zeitlupe) */
  orbitAngle: number;
  /** Blickhöhe der Nah-/Verfolgungskamera */
  targetY: number;
  /** Tiefe Heldenkamera für große Moves */
  lowAngle: boolean;
  /** Figur, der die Kamera bei Knockdown/K.O. folgt */
  followId: string | null;
  /** K.O.-Regie: Angreifer, der bei der K.O.-Einstellung mit gerahmt wird */
  koAttackerId: string | null;
  /** K.O.-Regie: geplanter Beginn / Treffer / Ende der Einstellung (Weltzeit) */
  koStartAt: number;
  koHitAt: number;
  koEndAt: number;
  /** K.O.-Regie: Kamerawinkel um das Ziel (Welt-Azimut) */
  koAzimuth: number;
  /** K.O.-Regie: vorausberechnete Landezone + seitliche Achse */
  koLandX: number;
  koLandZ: number;
  koLandPX: number;
  koLandPZ: number;
  /** K.O.-Regie: Angriffsachse (Angreifer → Opfer) + Wurfrichtung */
  koAxisX: number;
  koAxisZ: number;
  koLaunchX: number;
  koLaunchZ: number;
}

/** K.O.-Kamera: Vorlauf vor dem Treffer, Rahmen für Paar + Flug-/Landezone. */
export const KO_PREROLL_SEC = 1.3;
export const KO_CAMERA_SAFE_RADIUS = 6.85;
const KO_END_HOLD_SEC = 2.35;
const KO_FOV_LANDSCAPE = 43;
const KO_DIST_LANDSCAPE = 5.5;
const KO_DIST_PORTRAIT = 6.4;
const KO_HEIGHT = 3.15;

/** Abstand/Höhe/Blickwinkel der K.O.-Kamera (Hochformat weiter + weiteres Objektiv). */
export function koCameraDistance(aspect: number): number {
  const a = Number.isFinite(aspect) && aspect > 0.2 ? aspect : 16 / 9;
  const t = clamp01((4 / 3 - a) / (4 / 3 - 0.45));
  return KO_DIST_LANDSCAPE + (KO_DIST_PORTRAIT - KO_DIST_LANDSCAPE) * t;
}

export function koCameraHeight(_aspect: number): number {
  return KO_HEIGHT;
}

export function koCameraFovDeg(aspect: number): number {
  const a = Number.isFinite(aspect) && aspect > 0.2 ? aspect : 16 / 9;
  if (a >= 16 / 9) return KO_FOV_LANDSCAPE;
  const tanV = Math.tan((KO_FOV_LANDSCAPE * Math.PI) / 360) * ((16 / 9) / Math.max(0.35, a));
  return Math.min(96, (2 * Math.atan(tanV) * 180) / Math.PI);
}

export interface ImpactBurst {
  start: number;
  x: number;
  y: number;
  z: number;
  color: string;
  big: boolean;
}

export interface VictoryState {
  template: VictoryTemplate;
  winnerIds: string[];
  tie: boolean;
  caption: string;
  startSec: number;
  animDurationSec: number;
  center: { x: number; z: number };
  color: string;
  textColor: string;
  short: string;
  partyName: string;
}

/** Dauer der individuellen Sieger-Animation (danach Triumphpose). */
export const VICTORY_ANIM_SEC = 5.8;
/** Orbit-Winkelgeschwindigkeit der Siegerkamera (rad/s) */
export const VICTORY_ORBIT_SPEED = 0.13;
export const VICTORY_ORBIT_START = 0.55;

const LOOKAHEAD_SEC = 1.5;
const KNOCKDOWN_GETUP_SEC = 1.45;
const WALK_SPEED = 5.2;
const TRAVEL_LOOKAHEAD = 1.3;
/** Rückprall an den Ringseilen (arcade-typisch federnd). */
const ROPE_RESTITUTION = 0.82;
/** Kollisionsauflösung: Iterationen und maximale Korrektur pro Frame/Paar. */
const SEPARATION_ITERATIONS = 12;
const SEPARATION_STIFFNESS = 0.9;
const SEPARATION_MAX_STEP = 0.12;

const METRICS_CACHE = new WeakMap<object, FighterMetrics>();
function metricsOf(rt: FighterRuntime): FighterMetrics {
  const key = rt.data.appearance as object;
  let m = METRICS_CACHE.get(key);
  if (!m) {
    m = fighterMetrics(rt.data.appearance);
    METRICS_CACHE.set(key, m);
  }
  return m;
}

/** Optische Sprunghöhe je Schlagart (Sprungangriffe für alle gleich verteilt). */
const MOVE_HOP: Record<ShowdownMove, number> = {
  jab: 0.1,
  hook: 0.18,
  uppercut: 0.34,
  kick: 0.44,
  spin_kick: 0.62,
  body_slam: 0.58,
  roundhouse: 0.52,
  backflip_kick: 0.96,
  flying_knee: 1.02,
  spinning_backfist: 0.56,
  dropkick: 0.86,
  superman_punch: 1.06,
  suplex: 0.46,
};

/** Startgeschwindigkeiten eines Ragdolls je Move (Multiplikator auf Basiswerte). */
const MOVE_LAUNCH: Record<ShowdownMove, { speed: number; up: number }> = {
  jab: { speed: 0.9, up: 0.85 },
  hook: { speed: 1, up: 0.95 },
  uppercut: { speed: 0.78, up: 1.55 },
  kick: { speed: 1.05, up: 1 },
  spin_kick: { speed: 1.18, up: 1.05 },
  body_slam: { speed: 1.02, up: 1.12 },
  roundhouse: { speed: 1.28, up: 1.08 },
  backflip_kick: { speed: 0.95, up: 1.4 },
  flying_knee: { speed: 1.12, up: 1.04 },
  spinning_backfist: { speed: 1.24, up: 1.08 },
  dropkick: { speed: 1.16, up: 0.96 },
  superman_punch: { speed: 1.38, up: 0.92 },
  suplex: { speed: 0.84, up: 1.48 },
};

/** Optischer Schleuderbogen für Treffer ohne Ragdoll (Stagger/Knockback). */
const MOVE_TUMBLE: Partial<Record<ShowdownMove, { dur: number; height: number; spin: number }>> = {
  uppercut: { dur: 0.82, height: 1.3, spin: -Math.PI * 2 },
  suplex: { dur: 0.9, height: 1.42, spin: -Math.PI * 2 },
  superman_punch: { dur: 0.78, height: 1.1, spin: -Math.PI * 2 },
  flying_knee: { dur: 0.7, height: 0.95, spin: -Math.PI * 2 },
  dropkick: { dur: 0.74, height: 0.9, spin: -Math.PI * 2 },
  roundhouse: { dur: 0.66, height: 0.75, spin: -Math.PI * 2 },
  backflip_kick: { dur: 0.7, height: 0.95, spin: -Math.PI * 2 },
  spinning_backfist: { dur: 0.64, height: 0.7, spin: -Math.PI * 2 },
  body_slam: { dur: 0.6, height: 0.65, spin: -Math.PI * 2 },
};

/** Requisiten-Flächen im rotierenden Victory-Frame (lokal x/z, Radius). */
const VICTORY_PROP_ZONES: Record<VictoryTemplate, ReadonlyArray<RingObstacle>> = {
  generic_dance: [],
  pilot_flyby: [],
  deadpan_doppelwumms: [],
  kitchen_table: [],
  alphorn: [],
  selfie_viral: [],
  // Uhr links + Koffer rechts
  money_rain: [
    { x: -1.92, z: -0.42, r: 0.85 },
    { x: 2.32, z: 0.15, r: 0.95 },
  ],
  // Riesiger Topfdeckel + Hochhaus + herunterpurzelnde Schilder
  rent_cap_smash: [{ x: 1.98, z: -0.35, r: 1.55 }],
  // Parkendes Flugzeug + Tür/Gangway
  deportation_flight: [{ x: 1.7, z: -0.1, r: 1.2 }],
  // Schatztruhe + Fahne
  pirate_patch: [
    { x: 1.58, z: 0.34, r: 0.85 },
    { x: -1.62, z: -0.55, r: 0.6 },
  ],
  // Wärmepumpen landen absichtlich neben den liegenden Figuren (keine feste Zone)
  heat_pump_rain: [],
};

const wrapAngle = (a: number): number => {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
};

const smooth01 = (u: number): number => {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
};

interface KoObstacle {
  x: number;
  z: number;
  y0: number;
  y1: number;
  radius: number;
}

/** Kürzester Abstand zweier 3D-Strecken (Ericson, Real-Time Collision Detection). */
function segmentSegmentDistance3D(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
): number {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = dx - cx;
  const vy = dy - cy;
  const vz = dz - cz;
  const wx = ax - cx;
  const wy = ay - cy;
  const wz = az - cz;
  const a = ux * ux + uy * uy + uz * uz;
  const b = ux * vx + uy * vy + uz * vz;
  const c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz;
  const e = vx * wx + vy * wy + vz * wz;
  const D = a * c - b * b;
  let sN: number;
  let sD = D;
  let tN: number;
  let tD = D;
  if (D < 1e-8) {
    sN = 0;
    sD = 1;
    tN = e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0) {
      sN = 0;
      tN = e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = e + b;
      tD = c;
    }
  }
  if (tN < 0) {
    tN = 0;
    if (-d < 0) {
      sN = 0;
    } else if (-d > a) {
      sN = sD;
    } else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0) {
      sN = 0;
    } else if (-d + b > a) {
      sN = sD;
    } else {
      sN = -d + b;
      sD = a;
    }
  }
  const sc = Math.abs(sN) < 1e-9 ? 0 : sN / (sD || 1);
  const tc = Math.abs(tN) < 1e-9 ? 0 : tN / (tD || 1);
  const px = ax + ux * sc;
  const py = ay + uy * sc;
  const pz = az + uz * sc;
  const qx = cx + vx * tc;
  const qy = cy + vy * tc;
  const qz = cz + vz * tc;
  return Math.hypot(px - qx, py - qy, pz - qz);
}

function koSegmentHitsObstacle(
  cam: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  obs: KoObstacle,
  extra = 0,
): boolean {
  const dist = segmentSegmentDistance3D(
    cam.x,
    cam.y,
    cam.z,
    target.x,
    target.y,
    target.z,
    obs.x,
    obs.y0,
    obs.z,
    obs.x,
    obs.y1,
    obs.z,
  );
  return dist < obs.radius + extra;
}

/**
 * Prüft, ob die Sichtlinie beim Verlassen/Übertreten des Ringrahmens unterhalb
 * der Seile/Pfosten durchläuft (dann steht ein Seil/Pfosten im Weg).
 */
function koRopeLineClear(
  cam: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
): boolean {
  const H = RING_ROPE_HALF;
  const minY = RING_POST_HEIGHT + 0.35;
  const check = (axis: 'x' | 'z', plane: number): boolean => {
    const a = axis === 'x' ? cam.x - plane : cam.z - plane;
    const b = axis === 'x' ? target.x - plane : target.z - plane;
    if (a * b >= 0) return true;
    const t = a / (a - b);
    if (t < 0 || t > 1) return true;
    const y = cam.y + (target.y - cam.y) * t;
    const other = axis === 'x' ? cam.z + (target.z - cam.z) * t : cam.x + (target.x - cam.x) * t;
    if (Math.abs(other) > H + 0.08) return true;
    return y >= minY;
  };
  return (
    check('x', H) &&
    check('x', -H) &&
    check('z', H) &&
    check('z', -H)
  );
}

/** Projektion eines Weltpunkts in NDC der K.O.-Kamera (Blick auf target). */
function koProjectNdc(
  cam: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  p: { x: number; y: number; z: number },
  aspect: number,
  fovDeg: number,
): { x: number; y: number } {
  let fx = target.x - cam.x;
  let fy = target.y - cam.y;
  let fz = target.z - cam.z;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  const rl = Math.hypot(fz, fx) || 1;
  const rx = -fz / rl;
  const ry = 0;
  const rz = fx / rl;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  const vx = p.x - cam.x;
  const vy = p.y - cam.y;
  const vz = p.z - cam.z;
  const depth = vx * fx + vy * fy + vz * fz;
  const tanV = Math.tan((fovDeg * Math.PI) / 360);
  const tanH = tanV * aspect;
  if (depth <= 0.15) return { x: Math.sign(vx * rx + vy * ry + vz * rz) * 4, y: 4 };
  return {
    x: (vx * rx + vy * ry + vz * rz) / (depth * tanH),
    y: (vx * ux + vy * uy + vz * uz) / (depth * tanV),
  };
}

/** Grobe Vordergrund-Bewertung: andere Figuren groß/zentral zwischen Kamera und Aktion. */
function koObstacleForegroundPenalty(
  cam: { x: number; y: number; z: number },
  look: { x: number; y: number; z: number },
  obs: KoObstacle,
  aspect: number,
  fovDeg: number,
  D: number,
): number {
  let fx = look.x - cam.x;
  let fy = look.y - cam.y;
  let fz = look.z - cam.z;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  const cy = (obs.y0 + obs.y1) / 2;
  const depth = (obs.x - cam.x) * fx + (cy - cam.y) * fy + (obs.z - cam.z) * fz;
  if (depth <= 0.35 || depth >= D * 0.93) return 0;
  const ndc = koProjectNdc(cam, look, { x: obs.x, y: cy, z: obs.z }, aspect, fovDeg);
  const tanV = Math.tan((fovDeg * Math.PI) / 360);
  const tanH = tanV * aspect;
  const rx = obs.radius / (depth * tanH);
  const ry = ((obs.y1 - obs.y0) / 2) / (depth * tanV);
  if (Math.abs(ndc.x) > 1 + rx * 0.8 || Math.abs(ndc.y) > 1 + ry * 0.8) return 0;
  const prox = obs.radius / depth;
  const cover = Math.max(0, 1 - Math.max(Math.abs(ndc.x), Math.abs(ndc.y)));
  let pen = 2.0 + 16 * prox + 7 * cover * cover;
  if (depth < 1.8) pen += (1.8 - depth) * 25;
  return pen;
}

interface KoFrame {
  aspect: number;
  D: number;
  H: number;
  fov: number;
  focusX: number;
  focusZ: number;
  lookY: number;
  projPts: Array<{ x: number; y: number; z: number }>;
  keyTargets: Array<{ x: number; y: number; z: number; mid: boolean }>;
  figureObs: KoObstacle[];
  allObs: KoObstacle[];
  axisX: number;
  axisZ: number;
  launchX: number;
  launchZ: number;
}

const hitClipHit = (move: ShowdownMove): number => CLIPS[move]?.hit ?? 0.2;
const hitClipDuration = (move: ShowdownMove): number => CLIPS[move]?.duration ?? 0.6;

const easeInOutQuad = (u: number): number =>
  u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;

export class ShowdownWorld {
  readonly seed: string;
  readonly timeline: BrawlTimeline;
  /** Animations- und Timeline-Uhr in Sekunden */
  time = 0;
  /** Benutzer-Tempo (1 oder 2) */
  speed = 1;
  /** Aktuelles Kamera-Seitenverhältnis (von der Szene gesetzt, für Rahmung) */
  viewAspect = 16 / 9;
  fighters = new Map<string, FighterRuntime>();
  order: string[] = [];
  camera: CameraState = {
    focus: { x: 0, z: 0 },
    focusStrength: 0,
    focusUntil: 0,
    shake: 0,
    focusPriority: 0,
    side: 0,
    sideTarget: 0,
    shotKind: 'none',
    shotUntil: 0,
    punch: 0,
    cutToken: 0,
    wideSide: 1,
    orbitAngle: 0,
    targetY: 1.2,
    lowAngle: false,
    followId: null,
    koAttackerId: null,
    koStartAt: 0,
    koHitAt: 0,
    koEndAt: 0,
    koAzimuth: 0,
    koLandX: 0,
    koLandZ: 0,
    koLandPX: 1,
    koLandPZ: 0,
    koAxisX: 0,
    koAxisZ: 1,
    koLaunchX: 0,
    koLaunchZ: 1,
  };
  bursts: ImpactBurst[] = [];
  paperBursts: PaperBurst[] = [];
  dustBursts: DustBurst[] = [];
  ballotRainStart = -1;
  confettiStart = -1;
  victory: VictoryState | null = null;
  triumphStarted = false;
  triumphStart: number | null = null;
  ended = false;
  onEvent: ((ev: BrawlTimelineEvent) => void) | null = null;
  onCue: ((cue: string) => void) | null = null;
  /** Zuletzt wirksame Zeitrate (Tempo × Slowmo) für Physik-Synchronisation */
  lastRate = 1;

  private eventIndex = 0;
  private cueIndex = 0;
  private hitStop = 0;
  /** Restlaufzeit der Zeitlupe in Echtzeit-Sekunden */
  private slowmo = 0;
  private slowmoRate = 0.34;
  private slowmoKind: SlowmoKind = 'none';
  /** Echtzeit-Uhr (läuft auch in Zeitlupe/Hitstop weiter) */
  private realTime = 0;
  private slowmoCooldownReal = 0;
  private nextBounceSlowmoAt = 0;
  private cuesFired = new Set<string>();
  private winnerSlots = new Map<string, { x: number; z: number }>();
  private ragdollToken = 0;
  private ragdollVersion = 0;
  private listeners = new Set<() => void>();
  private paperSeq = 0;
  private dustSeq = 0;
  private ragdollPushes = new Map<string, RagdollPush>();
  private nextWideCutAt = 9;
  private pendingKoPlans: Array<{ hitAt: number; attackerId: string | null; victimId: string }> = [];

  constructor(fighters: StagedFighter[], seed: string, timeline: BrawlTimeline) {
    this.seed = seed;
    this.timeline = timeline;
    const ids: string[] = [];
    fighters.forEach((f, i) => {
      const heightScale = f.appearance.height * MODEL_SCALE;
      const buildW = BUILD_WIDTH[f.appearance.build] ?? 1;
      const rt: FighterRuntime = {
        data: f,
        index: i,
        home: { x: 0, z: 0 },
        homeYaw: 0,
        pos: { x: 0, z: 0 },
        yaw: 0,
        targetYaw: 0,
        yHop: 0,
        phase: (hashString(`${seed}:${f.partyId}`) % 628) / 100,
        action: { type: 'hidden', start: 0 },
        actionEnd: null,
        ragdoll: null,
        ragdollPelvis: [0, 0.7, 0],
        ragdollYaw: 0,
        travel: null,
        moveStart: null,
        returnStarted: false,
        lastHitDir: null,
        showPilotGear: false,
        ko: false,
        jump: null,
        tumble: null,
        lastBounceAt: 0,
        approachFor: null,
        idleAngle: (hashString(`${seed}:angle:${f.partyId}`) % 628) / 100,
        idleRadius: 1.4 + ((hashString(`${seed}:radius:${f.partyId}`) % 100) / 100) * 1.5,
        idleSpeed:
          (0.16 + ((hashString(`${seed}:speed:${f.partyId}`) % 100) / 100) * 0.18) *
          (hashString(`${seed}:dir:${f.partyId}`) % 2 === 0 ? 1 : -1),
        velX: 0,
        velZ: 0,
        friction: 24,
        goal: null,
        pending: [],
        defenses: [],
        gait: {
          phase: 0,
          speed: 0,
          runBlend: 0,
          dirX: 0,
          dirZ: 1,
          turnPhase: 0,
          turnAmt: 0,
          bounce: (hashString(`${seed}:bounce:${f.partyId}`) % 628) / 100,
          scale: heightScale,
          hipX: RIG_DIMS.hipX * buildW,
        },
        idleWanderTimer: 1.0 + ((hashString(`${seed}:wander:${f.partyId}`) % 100) / 100) * 1.8,
        wanderCount: 0,
      };
      this.fighters.set(f.partyId, rt);
      ids.push(f.partyId);
    });
    this.order = ids;
    this.assignSlots();
  }

  private assignSlots(): void {
    const count = this.order.length;
    const mid = (count - 1) / 2;
    // Startformation: benachbarte Duelle stehen nah beieinander, aber die
    // Paare verteilen sich über den Ring (kein Knäuel in der Mitte).
    const spacing = count <= 2 ? 1.35 : count <= 4 ? 1.7 : 1.35;
    const depth = count <= 2 ? 0.15 : count <= 4 ? 0.4 : 0.72;
    this.order.forEach((id, i) => {
      const rt = this.fighters.get(id);
      if (!rt) return;
      const slot =
        count === 1
          ? { x: 0, z: 0.2 }
          : { x: (i - mid) * spacing, z: i % 2 === 0 ? depth : -depth };
      rt.home = { x: slot.x, z: slot.z };
      rt.homeYaw = cameraFacingYaw(slot.x, slot.z);
      rt.pos = { x: slot.x, z: slot.z };
      rt.yaw = rt.homeYaw;
      rt.targetYaw = rt.homeYaw;
      rt.ragdollPelvis = [slot.x, 0.72 * rt.gait.scale, slot.z];
    });
  }

  /* ---------------- Subscription für Ragdoll-Mounts ---------------- */

  subscribeRagdolls(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  getRagdollVersion(): number {
    return this.ragdollVersion;
  }

  /** Läuft gerade eine Zeitlupen-Sequenz (großer Treffer / K.O.)? */
  isSlowmo(): boolean {
    return this.slowmo > 0;
  }

  /** Art der aktuellen Zeitlupe (für Speedlines/Comic-Overlays). */
  getSlowmoKind(): SlowmoKind {
    return this.slowmo > 0 ? this.slowmoKind : 'none';
  }

  /** Aktuelle Zeitlupen-Rate (×1 = normal). */
  getSlowmoRate(): number {
    return this.slowmo > 0 ? this.slowmoRate : 1;
  }

  private enterSlowmo(kind: SlowmoKind, duration: number, rate: number): void {
    const prio = SLOWMO_PRIORITY[kind];
    const cur = this.slowmo > 0 ? SLOWMO_PRIORITY[this.slowmoKind] : 0;
    if (prio > cur) {
      this.slowmoKind = kind;
      this.slowmo = Math.max(duration, this.slowmo > 0 ? Math.min(this.slowmo, duration) : 0);
      this.slowmoRate = rate;
    } else if (prio === cur && prio > 0) {
      this.slowmo = Math.max(this.slowmo, duration);
      this.slowmoRate = Math.min(this.slowmoRate, rate);
    }
  }

  /** Aufprall eines Ragdolls/Tumbles (Staubwolke, Shake, Comic-Burst, dumpfer Sound). */
  reportRagdollImpact(x: number, z: number, power: number): void {
    const last = this.dustBursts[this.dustBursts.length - 1];
    if (last && this.time - last.start < 0.14) return;
    this.spawnDust(x, z, power);
    this.camera.shake = Math.max(this.camera.shake, 0.62 * power);
    this.camera.punch = Math.max(this.camera.punch, 0.32 * power);
    this.spawnBurst(x, 0.32, z, '#f6e7c4', power > 1.15);
    this.spawnPaperBurst(x, 0.42, z, '#f6e7c4', power > 1.15, power > 1.15 ? 14 : 7);
    this.onCue?.('thud');
  }

  private spawnDust(x: number, z: number, power: number): void {
    this.dustBursts.push({
      start: this.time,
      x,
      z,
      power,
      seed: hashString(`${this.seed}:dust:${this.dustSeq++}`),
    });
    if (this.dustBursts.length > 6) this.dustBursts.shift();
  }

  /** Einmaliger, sanfter Schubs für ein liegendes Ragdoll (z. B. Sieger-Ehrung). */
  takeRagdollPush(partyId: string, token: number): RagdollPush | null {
    const p = this.ragdollPushes.get(partyId);
    if (!p) return null;
    if (p.token !== token) {
      this.ragdollPushes.delete(partyId);
      return null;
    }
    this.ragdollPushes.delete(partyId);
    return p;
  }

  private notifyRagdolls(): void {
    this.ragdollVersion++;
    for (const cb of this.listeners) cb();
  }

  setSpeed(speed: number): void {
    this.speed = Math.max(0.25, Math.min(4, speed));
  }

  getTimeMs(): number {
    return this.time * 1000;
  }

  reportRagdollPelvis(
    fighterId: string,
    x: number,
    y: number,
    z: number,
    yaw?: number,
  ): void {
    const rt = this.fighters.get(fighterId);
    if (!rt || !rt.ragdoll) return;
    rt.ragdollPelvis = [x, y, z];
    if (typeof yaw === 'number' && Number.isFinite(yaw)) rt.ragdollYaw = yaw;
  }

  /* ---------------- Helfer ---------------- */

  private startTravel(
    rt: FighterRuntime,
    kind: TravelKind,
    to: { x: number; z: number },
    duration: number,
    hop: number,
    faceYaw?: number,
  ): void {
    const from = { ...rt.pos };
    const clampedTo = clampToRing(to.x, to.z, 0.72);
    rt.travel = {
      kind,
      from,
      to: clampedTo,
      start: this.time,
      duration: Math.max(0.06, duration),
      hop,
      faceYaw,
    };
    const dx = clampedTo.x - from.x;
    const dz = clampedTo.z - from.z;
    if (Math.hypot(dx, dz) > 0.06) rt.targetYaw = Math.atan2(dx, dz);
  }

  private face(rt: FighterRuntime, x: number, z: number): void {
    const dx = x - rt.pos.x;
    const dz = z - rt.pos.z;
    if (Math.hypot(dx, dz) > 0.01) rt.targetYaw = Math.atan2(dx, dz);
  }

  private spawnBurst(x: number, y: number, z: number, color: string, big: boolean): void {
    this.bursts.push({ start: this.time, x, y, z, color, big });
    if (this.bursts.length > 10) this.bursts.shift();
  }

  /** Papier-/Konfetti-Explosion bei großen Treffern (rein visuell). */
  private spawnPaperBurst(
    x: number,
    y: number,
    z: number,
    color: string,
    big: boolean,
    count = big ? 20 : 8,
  ): void {
    this.paperBursts.push({
      start: this.time,
      x,
      y,
      z,
      color,
      big,
      count,
      seed: hashString(`${this.seed}:paper:${this.paperSeq++}`),
    });
    if (this.paperBursts.length > 6) this.paperBursts.shift();
  }

  /** Startet den optischen Sprungbogen eines Angriffs (Apex kurz vor dem Treffer). */
  private startJump(rt: FighterRuntime, move: ShowdownMove, strikeTime: number): void {
    if (rt.ragdoll || rt.ko) return;
    const hitT = hitClipHit(move);
    const dur = Math.max(0.34, hitT * 2);
    rt.jump = {
      start: strikeTime - dur * 0.5,
      dur,
      height: MOVE_HOP[move] ?? 0.2,
    };
  }

  private updateJump(rt: FighterRuntime): void {
    const j = rt.jump;
    if (!j) {
      rt.yHop = 0;
      return;
    }
    const u = (this.time - j.start) / j.dur;
    if (u <= 0) {
      rt.yHop = 0;
      return;
    }
    if (u >= 1) {
      rt.jump = null;
      rt.yHop = 0;
      return;
    }
    rt.yHop = Math.sin(Math.PI * u) * j.height;
  }

  private cueOnce(key: string, condition: boolean, cue: string): void {
    if (!condition || this.cuesFired.has(key)) return;
    this.cuesFired.add(key);
    this.onCue?.(cue);
  }

  private nearestOpponent(rt: FighterRuntime): FighterRuntime | null {
    let best: FighterRuntime | null = null;
    let bestD = Infinity;
    for (const other of this.fighters.values()) {
      if (other === rt || other.ragdoll || other.ko) continue;
      const d = Math.hypot(other.pos.x - rt.pos.x, other.pos.z - rt.pos.z);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  }

  /** Sucht einen freien Anlaufwinkel um das Ziel (nicht auf andere Figuren/Ragdolls). */
  private pickStandAngle(
    rt: FighterRuntime,
    tgt: FighterRuntime,
    baseAng: number,
    side: number,
    standDist: number,
  ): number {
    const rtM = metricsOf(rt);
    const step = Math.PI / 9;
    const candidates = [
      baseAng + side * step,
      baseAng - side * step,
      baseAng + side * 2 * step,
      baseAng - side * 2 * step,
      baseAng + side * 3 * step,
      baseAng - side * 3 * step,
      baseAng + side * 4 * step,
      baseAng - side * 4 * step,
      baseAng,
    ];
    let bestAng = candidates[0]!;
    let bestClear = -Infinity;
    for (const ang of candidates) {
      const p = clampToRing(
        tgt.pos.x + Math.sin(ang) * standDist,
        tgt.pos.z + Math.cos(ang) * standDist,
        0.78,
      );
      let clear = 6;
      for (const other of this.fighters.values()) {
        if (other === rt || other === tgt) continue;
        if (other.ragdoll) {
          const req = rtM.radius + ragdollClearance(other.data.appearance) + 0.12;
          const d =
            Math.hypot(other.ragdollPelvis[0] - p.x, other.ragdollPelvis[2] - p.z) - req;
          clear = Math.min(clear, d);
          continue;
        }
        if (other.ko || other.action.type === 'hidden' || other.action.type === 'down') continue;
        const req = minFighterSeparation(rtM, metricsOf(other)) + 0.16;
        const d = Math.hypot(other.pos.x - p.x, other.pos.z - p.z) - req;
        clear = Math.min(clear, d);
      }
      if (clear > bestClear) {
        bestClear = clear;
        bestAng = ang;
      }
      if (clear >= 0.45) return ang;
    }
    return bestAng;
  }

  /**
   * Hindernisse für Flug-/Schleuderbahnen einer Figur: Pfosten, stehende
   * Figuren (Körperradius) und liegende Ragdolls (effektiver Körperradius).
   * Der Ringrand wird separat über `ringBoundaryDistance` behandelt (Abpraller).
   */
  private pathObstacles(self: FighterRuntime, includeRagdolls = true): RingObstacle[] {
    const list = ringPostObstacles();
    for (const other of this.fighters.values()) {
      if (other === self) continue;
      if (other.ragdoll) {
        if (!includeRagdolls) continue;
        const [rx, , rz] = other.ragdollPelvis;
        list.push({
          x: rx,
          z: rz,
          r: ragdollBodyRadius(other.data.appearance),
        });
        continue;
      }
      if (other.ko || other.action.type === 'hidden' || other.action.type === 'down') continue;
      list.push({ x: other.pos.x, z: other.pos.z, r: metricsOf(other).radius });
    }
    return list;
  }

  /**
   * Wählt für einen Rückstoß/Schleuderbogen eine freie Richtung und begrenzt
   * die Startgeschwindigkeit so, dass die Figur vor Figuren/Ragdolls/Pfosten
   * bremst statt durch sie hindurchzufliegen. Der Ringrand bleibt als
   * federnder Abpraller erhalten (kein künstliches Abbremsen an den Seilen).
   */
  private planKnockback(
    rt: FighterRuntime,
    dir: { x: number; z: number },
    desiredSpeed: number,
    friction: number,
  ): { x: number; z: number; speed: number } {
    const bodyR = metricsOf(rt).radius * 0.85;
    const obstacles = this.pathObstacles(rt);
    const maxDist = (desiredSpeed * desiredSpeed) / (2 * friction);
    const baseAng = Math.atan2(dir.x, dir.z);
    const offsets = [0, 0.21, -0.21, 0.42, -0.42, 0.65, -0.65, 0.9, -0.9];
    let best = { x: dir.x, z: dir.z, speed: desiredSpeed };
    let bestScore = -Infinity;
    for (const off of offsets) {
      const ang = baseAng + off;
      const dx = Math.sin(ang);
      const dz = Math.cos(ang);
      const free = freePathDistance(
        rt.pos.x,
        rt.pos.z,
        dx,
        dz,
        maxDist,
        bodyR,
        obstacles,
      );
      const boundary = ringBoundaryDistance(rt.pos.x, rt.pos.z, dx, dz, maxDist);
      const usable = Math.min(free, boundary);
      const score = usable - Math.abs(off) * 0.28;
      if (score > bestScore) {
        bestScore = score;
        let speed = desiredSpeed;
        // Nur ein Hindernis vor dem Ringrand bremst ab; der Ringrand federt.
        if (free < boundary - 0.02 && free < maxDist) {
          const targetDist = Math.max(0.04, free * 0.88);
          speed = Math.min(desiredSpeed, Math.sqrt(2 * friction * targetDist));
        }
        best = { x: dx, z: dz, speed };
      }
      if (offsets.length > 0 && off === 0 && free >= maxDist) {
        // Freie Bahn in Wurfrichtung: nichts weiter suchen.
        break;
      }
    }
    return best;
  }

  private setCameraFocus(
    x: number,
    z: number,
    strength: number,
    duration: number,
    priority: number,
    side: number,
    shotKind: CameraState['shotKind'] = 'action',
  ): void {
    const cam = this.camera;
    const expired = this.time >= cam.focusUntil || cam.focusStrength < 0.12;
    if (!expired && priority < cam.focusPriority) return;
    cam.focus = { x, z };
    cam.focusStrength = expired ? strength : Math.max(cam.focusStrength, strength);
    cam.focusUntil = this.time + duration;
    cam.focusPriority = priority;
    cam.sideTarget = Math.max(-1, Math.min(1, side));
    if (shotKind !== 'action' || priority >= cam.focusPriority) {
      cam.shotKind = shotKind;
      cam.shotUntil = this.time + duration;
    }
  }

  /* ---------------- Timeline-Abarbeitung ---------------- */

  private handleCue(ev: BrawlTimelineEvent): void {
    if (ev.time <= 0) return;
    const timeSec = ev.time / 1000;
    if (ev.type === 'hit') {
      this.cueStrike(ev.attackerId, ev.defenderId, timeSec, 'hit', ev.move, undefined, undefined, ev.comboIndex > 0);
    } else if (ev.type === 'block' || ev.type === 'dodge') {
      this.cueStrike(ev.attackerId, ev.defenderId, timeSec, ev.type, ev.move);
      this.queueDefense(ev.defenderId, ev.attackerId, ev.type, timeSec);
    } else if (ev.type === 'ko') {
      this.pendingKoPlans.push({
        hitAt: Math.max(timeSec, this.time + 0.05),
        attackerId: ev.attackerId ?? null,
        victimId: ev.fighterId,
      });
      if (ev.attackerId) {
        this.cueStrike(
          ev.attackerId,
          ev.fighterId,
          timeSec,
          'ko',
          ev.move ?? 'body_slam',
        );
      }
    } else if (ev.type === 'clash') {
      this.cueClash(ev, timeSec);
    }
  }

  private cueStrike(
    attackerId: string,
    targetId: string,
    strikeTime: number,
    kind: PendingStrike['kind'],
    move: ShowdownMove,
    sideOverride?: number,
    explicitStandDist?: number,
    comboFollow?: boolean,
  ): void {
    const atk = this.fighters.get(attackerId);
    const tgt = this.fighters.get(targetId);
    if (!atk || !tgt || atk.ragdoll || atk.ko || this.victory) return;
    if (atk.pending.some((p) => Math.abs(p.strikeAt - strikeTime) < 0.03)) return;
    const hitTime = hitClipHit(move);
    const attackStart = strikeTime - hitTime;
    const prevCombo = atk.pending
      .filter((p) => p.targetId === targetId && p.strikeAt < strikeTime)
      .sort((a, b) => a.strikeAt - b.strikeAt)
      .at(-1);
    const combo =
      comboFollow ?? Boolean(prevCombo && strikeTime - prevCombo.strikeAt < 0.75);
    const approachLead = combo ? 0.08 : hitTime + TRAVEL_LOOKAHEAD;
    const approachAt = Math.max(this.time, strikeTime - approachLead);
    const side =
      sideOverride !== undefined
        ? sideOverride
        : combo
          ? 0
          : atk.index % 2 === 0
            ? 1
            : -1;
    const standDist =
      explicitStandDist ?? strikeDistance(metricsOf(atk), metricsOf(tgt), move);
    const pending: PendingStrike = {
      strikeAt: strikeTime,
      attackStart,
      approachAt,
      move,
      targetId,
      side,
      standDist,
      kind,
      launched: false,
    };
    atk.pending.push(pending);
    atk.pending.sort((a, b) => a.strikeAt - b.strikeAt);
    atk.approachFor = { time: strikeTime, targetId };
    // Ziel schaut zum Angreifer, sobald der Schlag angekündigt ist
    if (!tgt.travel && tgt.action.type === 'idle' && !tgt.goal) {
      this.face(tgt, atk.pos.x, atk.pos.z);
    }
  }

  private queueDefense(
    defenderId: string,
    attackerId: string,
    kind: 'block' | 'dodge',
    strikeTime: number,
  ): void {
    const def = this.fighters.get(defenderId);
    const atk = this.fighters.get(attackerId);
    if (!def || !atk || def.ragdoll || def.ko || this.victory) return;
    let dx = def.pos.x - atk.pos.x;
    let dz = def.pos.z - atk.pos.z;
    let d = Math.hypot(dx, dz);
    if (d < 0.001) {
      const ang = Math.atan2(def.pos.x, def.pos.z);
      dx = Math.sin(ang);
      dz = Math.cos(ang);
      d = 1;
    }
    dx /= d;
    dz /= d;
    // Seite: bevorzugt zur Ringmitte hin ausweichen
    const perpX = -dz;
    const perpZ = dx;
    const radial = Math.hypot(def.pos.x, def.pos.z);
    let sign: number;
    if (radial > 0.55) {
      sign = perpX * def.pos.x + perpZ * def.pos.z >= 0 ? -1 : 1;
    } else {
      sign = def.index % 2 === 0 ? 1 : -1;
    }
    // Rückwärts-Salto als Ausweichmanöver (deterministisch, rein optisch)
    const backflip =
      kind === 'dodge' &&
      hashString(`${this.seed}:dodge:${def.data.partyId}:${Math.round(strikeTime * 100)}`) % 10 < 7;
    const dodgeSpeed = backflip ? 2.4 : 3.5;
    const defense: PendingDefense = {
      at: strikeTime - 0.16,
      endAt: strikeTime + (kind === 'block' ? 0.36 : backflip ? BACKFLIP_DODGE_DURATION - 0.1 : 0.4),
      kind,
      variant: backflip ? 'backflip' : 'step',
      attackerId,
      dodgeVx: perpX * sign * dodgeSpeed + dx * 0.2,
      dodgeVz: perpZ * sign * dodgeSpeed + dz * 0.2,
      started: false,
    };
    def.defenses.push(defense);
    def.defenses.sort((a, b) => a.at - b.at);
  }

  private cueClash(ev: BrawlClashEvent, timeSec: number): void {
    const a = this.fighters.get(ev.fighterAId);
    const b = this.fighters.get(ev.fighterBId);
    if (!a || !b) return;
    const dist = clashDistance(metricsOf(a), metricsOf(b), ev.moveA, ev.moveB);
    this.cueStrike(ev.fighterAId, ev.fighterBId, timeSec, 'clash', ev.moveA, 0, dist);
    this.cueStrike(ev.fighterBId, ev.fighterAId, timeSec, 'clash', ev.moveB, 0, dist);
  }

  private dispatch(ev: BrawlTimelineEvent): void {
    switch (ev.type) {
      case 'intro':
        this.playIntro(ev.order);
        break;
      case 'round_start':
        // Schnitt auf eine neue Weitwinkel-Position zum Rundenbeginn
        this.camera.focusStrength = 0;
        this.camera.focusUntil = 0;
        this.camera.focusPriority = 0;
        this.camera.shotKind = 'none';
        this.camera.shotUntil = 0;
        this.camera.wideSide *= -1;
        this.camera.cutToken++;
        this.camera.lowAngle = false;
        this.camera.followId = null;
        this.nextWideCutAt = this.time + 6;
        break;
      case 'hit':
        this.fireHit(ev);
        break;
      case 'block':
      case 'dodge':
        this.fireStrikeReaction(ev);
        break;
      case 'clash':
        this.fireClash(ev);
        break;
      case 'taunt':
        this.fireTaunt(ev);
        break;
      case 'tie':
        this.triggerTie(ev.fighterIds);
        break;
      case 'finale':
        this.camera.focus = { x: 0, z: 0 };
        this.camera.focusStrength = Math.max(this.camera.focusStrength, 0.55);
        this.camera.focusPriority = Math.max(this.camera.focusPriority, 1.3);
        this.camera.focusUntil = this.time + 1.1;
        this.camera.shotKind = 'action';
        this.camera.shotUntil = this.time + 1.1;
        this.camera.wideSide *= -1;
        this.camera.cutToken++;
        this.camera.lowAngle = false;
        this.camera.followId = null;
        break;
      case 'ko':
        this.fireKo(ev);
        break;
      case 'victory':
        this.startVictory(ev.winnerIds);
        break;
      case 'end':
        this.ended = true;
        break;
    }
    this.onEvent?.(ev);
  }

  private playIntro(order: string[]): void {
    this.order.forEach((id) => {
      const rt = this.fighters.get(id);
      if (!rt) return;
      const delayIdx = Math.max(0, order.indexOf(id));
      // Einläufe seitlich nach außen staffeln, damit Figuren schon beim
      // Erscheinen nicht ineinander stehen (auch wenn sie gleichzeitig starten).
      const outward = rt.home.x > 0.05 ? 1 : rt.home.x < -0.05 ? -1 : delayIdx % 2 === 0 ? -1 : 1;
      const entry = { x: rt.home.x * 1.15 + outward * 0.45, z: -5.4 };
      rt.pos = { ...entry };
      rt.velX = 0;
      rt.velZ = 0;
      rt.goal = null;
      rt.friction = 24;
      rt.pending = [];
      rt.defenses = [];
      rt.travel = null;
      rt.ragdoll = null;
      rt.ko = false;
      rt.actionEnd = null;
      rt.showPilotGear = false;
      rt.jump = null;
      rt.tumble = null;
      rt.lastBounceAt = 0;
      rt.moveStart = null;
      rt.returnStarted = false;
      rt.approachFor = null;
      rt.gait.speed = 0;
      rt.gait.runBlend = 0;
      rt.gait.dirX = 0;
      rt.gait.dirZ = 1;
      rt.gait.turnAmt = 0;
      const delay = 0.12 + delayIdx * 0.28;
      rt.action = { type: 'run', start: this.time, delay };
      rt.travel = {
        kind: 'intro',
        from: { ...entry },
        to: { ...rt.home },
        start: this.time + delay,
        duration: 1.25,
        hop: 0.62,
        faceYaw: rt.homeYaw,
      };
      const dx = rt.home.x - entry.x;
      const dz = rt.home.z - entry.z;
      rt.targetYaw = Math.atan2(dx, dz);
      rt.yaw = rt.targetYaw;
      rt.ragdollPelvis = [rt.home.x, 0.72 * rt.gait.scale, rt.home.z];
    });
    this.camera.focusStrength = 0;
    this.camera.focusUntil = 0;
    this.camera.focusPriority = 0;
    this.camera.shotKind = 'none';
    this.camera.shotUntil = 0;
    this.camera.side = 0;
    this.camera.wideSide = 1;
    this.camera.sideTarget = 0;
    this.camera.punch = 0;
    this.camera.shake = 0;
    this.camera.orbitAngle = 0;
    this.camera.targetY = 1.2;
    this.camera.lowAngle = false;
    this.camera.followId = null;
    this.camera.koAttackerId = null;
    this.camera.koStartAt = 0;
    this.camera.koHitAt = 0;
    this.camera.koEndAt = 0;
    this.camera.koAzimuth = 0;
    this.camera.koLandX = 0;
    this.camera.koLandZ = 0;
    this.camera.koLandPX = 1;
    this.camera.koLandPZ = 0;
    this.camera.koAxisX = 0;
    this.camera.koAxisZ = 1;
    this.camera.koLaunchX = 0;
    this.camera.koLaunchZ = 1;
    this.pendingKoPlans = [];
    this.ballotRainStart = -1;
    this.confettiStart = -1;
    this.ragdollPushes.clear();
    this.nextWideCutAt = this.time + 8;
    // Stehende Collider (StageScene) für den Einlauf aktivieren
    this.notifyRagdolls();
  }

  private ensureAttackClip(atk: FighterRuntime, move: ShowdownMove): void {
    const hitAt = hitClipHit(move);
    const dur = hitClipDuration(move);
    const ok = atk.action.type === 'move' && atk.action.move === move;
    if (!ok) {
      atk.action = { type: 'move', move, start: this.time - hitAt };
    }
    atk.actionEnd = Math.max(
      atk.actionEnd ?? 0,
      this.time + Math.max(0.14, dur - hitAt) + 0.12,
    );
    atk.returnStarted = false;
    atk.moveStart = this.time;
  }

  private clearPendingFor(fighterId: string, beforeTime: number): void {
    const rt = this.fighters.get(fighterId);
    if (!rt) return;
    rt.pending = rt.pending.filter((p) => p.strikeAt > beforeTime + 0.02);
  }

  private fireHit(ev: BrawlHitEvent): void {
    const atk = this.fighters.get(ev.attackerId);
    const def = this.fighters.get(ev.defenderId);
    if (!atk || !def || def.ragdoll || def.ko || this.victory) return;
    this.clearPendingFor(ev.attackerId, this.time);
    atk.goal = null;
    atk.friction = 28;
    atk.velX *= 0.15;
    atk.velZ *= 0.15;
    atk.targetYaw = Math.atan2(def.pos.x - atk.pos.x, def.pos.z - atk.pos.z);
    this.ensureAttackClip(atk, ev.move);
    this.startJump(atk, ev.move, this.time);

    const dx = def.pos.x - atk.pos.x;
    const dz = def.pos.z - atk.pos.z;
    const dist = Math.hypot(dx, dz);
    const dir = dist > 0.001 ? { x: dx / dist, z: dz / dist } : { x: 0, z: 1 };
    def.lastHitDir = dir;
    def.targetYaw = Math.atan2(-dir.x, -dir.z);
    def.goal = null;
    def.defenses = [];
    def.jump = null;
    def.tumble = null;

    const height = def.data.appearance.height;
    const impactPos = {
      x: (atk.pos.x + def.pos.x) / 2,
      y: 1.28 * height,
      z: (atk.pos.z + def.pos.z) / 2,
    };
    const side = ((atk.index % 2 === 0 ? 1 : -1) * 0.55 + clamp01((impactPos.x + 4) / 8) * 0.35 - 0.175) * 1.4;
    const launch = MOVE_LAUNCH[ev.move] ?? { speed: 1, up: 1 };
    const tumbleSpec = MOVE_TUMBLE[ev.move];

    // Treffer-Freeze: Großtreffer/Konter frieren kurz ein (Comic-Freeze-Frame)
    this.hitStop = Math.max(
      this.hitStop,
      ev.big ? 0.11 : ev.counter ? 0.09 : 0.038 + Math.min(0.02, ev.damage * 0.002),
    );
    this.camera.shake = Math.max(
      this.camera.shake,
      ev.big ? 1.2 : ev.counter ? 0.8 : 0.44,
    );
    this.camera.punch = Math.max(this.camera.punch, ev.big ? 0.95 : ev.counter ? 0.68 : 0.38);
    this.spawnBurst(
      impactPos.x,
      impactPos.y,
      impactPos.z,
      ev.big ? '#ffe07a' : ev.counter ? '#ffd166' : '#ffcf6a',
      ev.big || ev.counter || Boolean(tumbleSpec),
    );
    if (ev.big) {
      this.spawnPaperBurst(impactPos.x, impactPos.y + 0.15, impactPos.z, '#ffe07a', true, 28);
    } else if (ev.counter || tumbleSpec) {
      this.spawnPaperBurst(impactPos.x, impactPos.y, impactPos.z, '#ffd166', false, 11);
    }

    const isKnockdown = ev.big && ev.reaction === 'knockdown';
    const isBigMove = Boolean(tumbleSpec);
    const shotKind: CameraState['shotKind'] = isKnockdown ? 'knockdown' : 'action';

    // Schnellere Schnitte: Großtreffer/Kombo-Finale/Signature-Move schneiden um
    if (ev.big || isBigMove || (ev.comboIndex === ev.comboLength - 1 && ev.comboLength >= 2)) {
      this.camera.wideSide *= -1;
      this.camera.cutToken++;
    }

    this.setCameraFocus(
      impactPos.x,
      impactPos.z,
      ev.big ? 1.04 : isBigMove ? 0.82 : ev.counter ? 0.78 : 0.48,
      ev.big ? 1.7 : isBigMove ? 1.05 : ev.counter ? 0.95 : 0.85,
      ev.big ? 3 : isBigMove ? 2.4 : ev.counter ? 2.3 : 1.1,
      side,
      shotKind,
    );
    if (isKnockdown) {
      this.camera.followId = def.data.partyId;
      this.camera.targetY = 1.15;
      this.camera.orbitAngle = 0;
      this.camera.lowAngle = true;
    } else if (ev.big || isBigMove) {
      this.camera.lowAngle = true;
    }

    if (ev.big) {
      if (isKnockdown) {
        this.enterSlowmo('knockdown', 1.2, 0.25);
      } else if (ev.reaction === 'knockback' && this.realTime >= this.slowmoCooldownReal) {
        this.enterSlowmo('knockdown', 0.55, 0.32);
      }
      if (isKnockdown) {
        def.velX = 0;
        def.velZ = 0;
        def.pending = [];
        def.defenses = [];
        def.goal = null;
        this.spawnRagdoll(def, dir, 'knockdown', this.time + KNOCKDOWN_GETUP_SEC + 0.15, ev.move);
        return;
      }
      if (ev.reaction === 'knockback') {
        // Kräftiger Rückstoß: fliegt oft bis in die Seile und federt dort zurück.
        // Bahn vorher prüfen: nicht durch Figuren/Ragdolls/Pfosten hindurch.
        const knockFriction = 10.5;
        const plan = this.planKnockback(def, dir, 8.6 * launch.speed, knockFriction);
        def.lastHitDir = { x: plan.x, z: plan.z };
        def.velX = plan.x * plan.speed;
        def.velZ = plan.z * plan.speed;
        def.friction = knockFriction;
        def.action = { type: 'hit', start: this.time, reaction: 'knockback', move: ev.move };
        if (tumbleSpec) {
          def.tumble = {
            start: this.time,
            dur: tumbleSpec.dur,
            height: tumbleSpec.height * 0.82,
            spin: tumbleSpec.spin,
          };
          def.actionEnd = this.time + Math.max(0.9, tumbleSpec.dur + 0.06);
        } else {
          def.actionEnd = this.time + 0.9;
        }
        return;
      }
    }
    if (ev.counter && this.realTime >= this.slowmoCooldownReal) {
      // Konter-Moment: kurzer Slow-Mo-Funken nach dem Freeze
      this.enterSlowmo('counter', 0.4, 0.42);
      this.slowmoCooldownReal = this.realTime + 2.6;
    }
    if (ev.reaction === 'knockback') {
      const knockFriction = 13.5;
      const plan = this.planKnockback(def, dir, 5.4 * launch.speed, knockFriction);
      def.lastHitDir = { x: plan.x, z: plan.z };
      def.velX = plan.x * plan.speed;
      def.velZ = plan.z * plan.speed;
      def.friction = knockFriction;
    } else {
      def.velX = dir.x * 1.6;
      def.velZ = dir.z * 1.6;
      def.friction = 24;
    }
    if (ev.reaction === 'knockdown') {
      def.velX = 0;
      def.velZ = 0;
      def.pending = [];
      def.defenses = [];
      this.spawnRagdoll(def, dir, 'knockdown', this.time + KNOCKDOWN_GETUP_SEC, ev.move);
      return;
    }
    def.action = {
      type: 'hit',
      start: this.time,
      reaction: ev.reaction === 'knockback' ? 'knockback' : 'stagger',
      move: ev.move,
    };
    if (tumbleSpec) {
      // Uppercut/Suplex & Co. schleudern auch ohne Ragdoll kurz in die Luft
      def.tumble = {
        start: this.time,
        dur: tumbleSpec.dur,
        height: tumbleSpec.height * (ev.reaction === 'knockback' ? 0.9 : 0.78),
        spin: tumbleSpec.spin,
      };
      def.actionEnd = this.time + Math.max(ev.reaction === 'knockback' ? 0.84 : 0.46, tumbleSpec.dur + 0.06);
    } else {
      def.actionEnd = this.time + (ev.reaction === 'knockback' ? 0.84 : 0.46);
    }
  }

  private fireStrikeReaction(ev: BrawlStrikeEvent): void {
    const atk = this.fighters.get(ev.attackerId);
    const def = this.fighters.get(ev.defenderId);
    if (!atk || !def || atk.ragdoll || atk.ko || def.ragdoll || def.ko || this.victory) return;
    this.clearPendingFor(ev.attackerId, this.time);
    atk.goal = null;
    atk.friction = 28;
    atk.targetYaw = Math.atan2(def.pos.x - atk.pos.x, def.pos.z - atk.pos.z);
    this.ensureAttackClip(atk, ev.move);
    this.startJump(atk, ev.move, this.time);
    def.jump = null;
    def.tumble = null;

    const dx = def.pos.x - atk.pos.x;
    const dz = def.pos.z - atk.pos.z;
    const dist = Math.hypot(dx, dz);
    const dir = dist > 0.001 ? { x: dx / dist, z: dz / dist } : { x: 0, z: 1 };
    def.targetYaw = Math.atan2(-dir.x, -dir.z);
    def.goal = null;
    const side = ((atk.index % 2 === 0 ? 1 : -1) * 0.5 + clamp01((def.pos.x + 4) / 8) * 0.3 - 0.15) * 1.3;

    if (ev.type === 'block') {
      if (def.action.type !== 'guard') {
        def.action = { type: 'guard', start: this.time };
        def.actionEnd = this.time + 0.5;
      } else if (def.actionEnd !== null) {
        def.actionEnd = Math.max(def.actionEnd, this.time + 0.32);
      }
      def.velX = dir.x * 1.2;
      def.velZ = dir.z * 1.2;
      def.friction = 16;
      this.hitStop = Math.max(this.hitStop, 0.02);
      this.camera.shake = Math.max(this.camera.shake, 0.24);
      this.spawnBurst(
        (atk.pos.x + def.pos.x) / 2,
        1.15 * def.data.appearance.height,
        (atk.pos.z + def.pos.z) / 2,
        '#bcd8ff',
        false,
      );
      this.setCameraFocus(
        (atk.pos.x + def.pos.x) / 2,
        (atk.pos.z + def.pos.z) / 2,
        0.4,
        0.72,
        1.0,
        side,
        'action',
      );
    } else {
      if (def.action.type !== 'dodge') {
        const backflip =
          hashString(`${this.seed}:dodge:${def.data.partyId}:${Math.round(this.time * 100)}`) % 10 <
          7;
        const variant = backflip ? ('backflip' as const) : ('step' as const);
        def.action = { type: 'dodge', start: this.time, variant };
        def.actionEnd = this.time + (backflip ? BACKFLIP_DODGE_DURATION : 0.46);
        const perpX = -dir.z;
        const perpZ = dir.x;
        const radial = Math.hypot(def.pos.x, def.pos.z);
        let sign: number;
        if (radial > 0.55) {
          sign = perpX * def.pos.x + perpZ * def.pos.z >= 0 ? -1 : 1;
        } else {
          sign = def.index % 2 === 0 ? 1 : -1;
        }
        const hasGoal = def.goal !== null;
        const speed = 3.4 * (backflip ? 0.68 : 1);
        def.velX = (hasGoal ? def.velX * 0.55 : 0) + perpX * sign * speed * (hasGoal ? 0.45 : 1) + dir.x * 0.2;
        def.velZ = (hasGoal ? def.velZ * 0.55 : 0) + perpZ * sign * speed * (hasGoal ? 0.45 : 1) + dir.z * 0.2;
        def.friction = hasGoal ? 24 : 15;
      }
      this.setCameraFocus(
        (atk.pos.x + def.pos.x) / 2,
        (atk.pos.z + def.pos.z) / 2,
        0.32,
        0.68,
        0.8,
        side,
        'action',
      );
    }
  }

  private fireClash(ev: BrawlClashEvent): void {
    const a = this.fighters.get(ev.fighterAId);
    const b = this.fighters.get(ev.fighterBId);
    if (!a || !b || a.ragdoll || a.ko || b.ragdoll || b.ko || this.victory) return;
    this.clearPendingFor(ev.fighterAId, this.time);
    this.clearPendingFor(ev.fighterBId, this.time);
    a.goal = null;
    b.goal = null;
    a.friction = 16;
    b.friction = 16;
    a.targetYaw = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
    b.targetYaw = Math.atan2(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
    this.ensureAttackClip(a, ev.moveA);
    this.ensureAttackClip(b, ev.moveB);
    this.startJump(a, ev.moveA, this.time);
    this.startJump(b, ev.moveB, this.time);

    const dx = b.pos.x - a.pos.x;
    const dz = b.pos.z - a.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const ux = dx / dist;
    const uz = dz / dist;
    const mx = (a.pos.x + b.pos.x) / 2;
    const mz = (a.pos.z + b.pos.z) / 2;
    const my = 1.2 * ((a.data.appearance.height + b.data.appearance.height) / 2);
    this.hitStop = Math.max(this.hitStop, 0.032);
    this.camera.shake = Math.max(this.camera.shake, 0.46);
    this.camera.punch = Math.max(this.camera.punch, 0.5);
    this.spawnBurst(mx, my, mz, '#ffe6a0', true);
    this.spawnPaperBurst(mx, my, mz, '#ffe6a0', false, 12);
    // kleiner Rückstoß für beide (rein optisch, kein Schaden)
    a.velX = -ux * 1.9;
    a.velZ = -uz * 1.9;
    b.velX = ux * 1.9;
    b.velZ = uz * 1.9;
    const side = ((a.index % 2 === 0 ? 1 : -1) * 0.5 + clamp01((mx + 4) / 8) * 0.3 - 0.15) * 1.3;
    this.setCameraFocus(mx, mz, 0.55, 0.9, 1.4, side, 'action');
  }

  private triggerTie(fighterIds: string[]): void {
    if (this.victory) return;
    for (const id of fighterIds) {
      const rt = this.fighters.get(id);
      if (!rt || rt.ragdoll || rt.ko) continue;
      if (rt.action.type === 'victory' || rt.action.type === 'triumph') continue;
      rt.action = { type: 'tie', start: this.time };
      rt.actionEnd = this.time + 0.85;
      rt.travel = null;
      rt.goal = null;
      rt.velX = 0;
      rt.velZ = 0;
      rt.friction = 24;
      if (fighterIds.length === 2) {
        const otherId = fighterIds.find((x) => x !== id);
        const other = otherId ? this.fighters.get(otherId) : undefined;
        if (other) rt.targetYaw = Math.atan2(other.pos.x - rt.pos.x, other.pos.z - rt.pos.z);
      } else {
        rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
      }
    }
    this.setCameraFocus(0, 0, 0.48, 0.9, 1.6, 0, 'action');
  }

  /** Vorausberechnete Landezone eines K.O.-Ragdoolls (Flugrichtung + Seilgrenze). */
  private predictKoLanding(
    vx: number,
    vz: number,
    ldx: number,
    ldz: number,
  ): { x: number; z: number; px: number; pz: number } {
    const R = 3.6;
    const b = vx * ldx + vz * ldz;
    const c = vx * vx + vz * vz - R * R;
    const disc = b * b - c;
    let t = 4.1;
    if (disc > 0) {
      const t1 = -b + Math.sqrt(disc);
      t = t1 > 0.25 ? Math.min(4.1, t1) : 0.85;
    } else {
      t = Math.min(4.1, Math.max(0.85, R - Math.hypot(vx, vz)));
    }
    let lx = vx + ldx * t;
    let lz = vz + ldz * t;
    const lr = Math.hypot(lx, lz);
    if (lr > 3.85) {
      lx = (lx / lr) * 3.85;
      lz = (lz / lr) * 3.85;
    }
    return { x: lx, z: lz, px: -ldz, pz: ldx };
  }

  /** Baut die K.O.-Rahmung aus Angreifer, Opfer, Flug- und Landezone. */
  private buildKoFrame(
    cam: CameraState,
    victim: FighterRuntime,
    attacker: FighterRuntime | undefined,
    overrideA?: { x: number; z: number },
  ): KoFrame {
    const aspect = this.viewAspect;
    const D = koCameraDistance(aspect);
    const H = koCameraHeight(aspect);
    const fov = koCameraFovDeg(aspect);
    const after = this.time - cam.koHitAt;
    let vx = victim.pos.x;
    let vz = victim.pos.z;
    let vy = 0.92 * victim.data.appearance.height;
    if (victim.ragdoll) {
      vx = victim.ragdollPelvis[0];
      vy = victim.ragdollPelvis[1];
      vz = victim.ragdollPelvis[2];
    }
    const attackerAlive =
      Boolean(attacker) &&
      !attacker!.ragdoll &&
      !attacker!.ko &&
      attacker!.action.type !== 'hidden' &&
      attacker!.action.type !== 'down';
    const includeA = overrideA !== undefined || (attackerAlive && after < 0.45);
    const ax = includeA ? overrideA?.x ?? attacker!.pos.x : null;
    const az = includeA ? overrideA?.z ?? attacker!.pos.z : null;

    const pts2: Array<[number, number]> = [];
    const add2 = (x: number, z: number): void => {
      pts2.push([x, z]);
    };
    add2(vx, vz);
    add2(cam.koLandX, cam.koLandZ);
    for (const s of [1.15, -1.15]) {
      add2(cam.koLandX + cam.koLandPX * s, cam.koLandZ + cam.koLandPZ * s);
    }
    add2(
      cam.koLandX - cam.koLaunchX * 0.8,
      cam.koLandZ - cam.koLaunchZ * 0.8,
    );
    if (includeA && ax !== null && az !== null) add2(ax, az);
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;
    for (const [x, z] of pts2) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const focusX = (minX + maxX) / 2;
    const focusZ = (minZ + maxZ) / 2;
    let topY = 1.15;
    if (includeA) topY = Math.max(topY, 1.95);
    topY = Math.max(topY, vy + 0.55);
    const lookY = Math.max(1.25, Math.min(1.85, topY * 0.55 + 0.18));

    const projPts: Array<{ x: number; y: number; z: number }> = [];
    const addProj = (x: number, y: number, z: number): void => {
      projPts.push({ x, y, z });
    };
    const victimTop = Math.max(1.15, vy + 0.7);
    addProj(vx, 0.12, vz);
    addProj(vx, victimTop, vz);
    for (const [x, z] of [
      [cam.koLandX, cam.koLandZ],
      [cam.koLandX + cam.koLandPX * 1.15, cam.koLandZ + cam.koLandPZ * 1.15],
      [cam.koLandX - cam.koLandPX * 1.15, cam.koLandZ - cam.koLandPZ * 1.15],
      [cam.koLandX - cam.koLaunchX * 0.8, cam.koLandZ - cam.koLaunchZ * 0.8],
    ] as Array<[number, number]>) {
      addProj(x, 0.12, z);
      addProj(x, 0.95, z);
    }
    if (includeA && ax !== null && az !== null) {
      addProj(ax, 0.12, az);
      addProj(ax, 2.0, az);
    }

    const lineA =
      overrideA ??
      (attackerAlive && attacker
        ? { x: attacker.pos.x, z: attacker.pos.z }
        : null);
    const keyTargets: Array<{ x: number; y: number; z: number; mid: boolean }> = [];
    if (lineA && this.time < cam.koHitAt + 0.8) {
      keyTargets.push({
        x: (vx + lineA.x) / 2,
        y: 1.02,
        z: (vz + lineA.z) / 2,
        mid: true,
      });
    } else {
      keyTargets.push({ x: vx, y: Math.max(0.55, vy + 0.15), z: vz, mid: true });
    }
    keyTargets.push({ x: vx, y: Math.max(0.45, Math.min(2.7, vy + 0.15)), z: vz, mid: false });
    keyTargets.push({ x: cam.koLandX, y: 0.55, z: cam.koLandZ, mid: false });
    if (includeA && ax !== null && az !== null) {
      keyTargets.push({ x: ax, y: 1.0, z: az, mid: false });
    }

    const figureObs: KoObstacle[] = [];
    for (const rt of this.fighters.values()) {
      if (rt === victim || rt === attacker) continue;
      if (rt.ragdoll) {
        const scale = metricsOf(rt).scale;
        const px = rt.ragdollPelvis[0];
        const py = rt.ragdollPelvis[1];
        const pz = rt.ragdollPelvis[2];
        figureObs.push({
          x: px,
          z: pz,
          y0: py - 0.28,
          y1: py + 0.28,
          radius: Math.max(0.5, 0.78 * scale),
        });
      } else if (
        !rt.ko &&
        rt.action.type !== 'hidden' &&
        rt.action.type !== 'down'
      ) {
        const dims = standingColliderDims(rt.data.appearance);
        figureObs.push({
          x: rt.pos.x,
          z: rt.pos.z,
          y0: 0,
          y1: dims.topY,
          radius: dims.radius + 0.24,
        });
      }
    }
    const allObs = [...figureObs];
    for (const [px, pz] of RING_POST_POSITIONS) {
      allObs.push({
        x: px,
        z: pz,
        y0: 0,
        y1: RING_POST_HEIGHT + 0.25,
        radius: RING_POST_RADIUS + 0.28,
      });
    }

    return {
      aspect,
      D,
      H,
      fov,
      focusX,
      focusZ,
      lookY,
      projPts,
      keyTargets,
      figureObs,
      allObs,
      axisX: cam.koAxisX,
      axisZ: cam.koAxisZ,
      launchX: cam.koLaunchX,
      launchZ: cam.koLaunchZ,
    };
  }

  /** Bewertung eines K.O.-Kamerawinkels: seitlich, frei, Rahmen enthält Zone. */
  private koPosePenalty(frame: KoFrame, theta: number): number {
    const dx = Math.sin(theta);
    const dz = Math.cos(theta);
    const cam = {
      x: frame.focusX + dx * frame.D,
      y: frame.H,
      z: frame.focusZ + dz * frame.D,
    };
    let pen = 0;
    const rad = Math.hypot(cam.x, cam.z);
    if (rad > KO_CAMERA_SAFE_RADIUS) {
      pen += 900 + (rad - KO_CAMERA_SAFE_RADIUS) * 90;
    }
    // Grob senkrecht zur Achse Angreifer→Getroffener (Seitenansicht, nicht von hinten).
    const dotAxis = dx * frame.axisX + dz * frame.axisZ;
    pen += Math.abs(dotAxis) * 14;
    // Nicht in Flugrichtung vor der Landezone stehen.
    const dotLaunch = dx * frame.launchX + dz * frame.launchZ;
    if (dotLaunch > 0) pen += dotLaunch * 3.2;

    const look = { x: frame.focusX, y: frame.lookY + 0.18, z: frame.focusZ };
    // Kamera nicht in/zu nah an einer Figur; keine große Figur im Vordergrund.
    for (const obs of frame.figureObs) {
      const hd = Math.hypot(cam.x - obs.x, cam.z - obs.z);
      const minD = obs.radius + 0.6;
      if (hd < minD) pen += 260 + (minD - hd) * 90;
      pen += koObstacleForegroundPenalty(cam, look, obs, frame.aspect, frame.fov, frame.D);
    }
    // Sichtlinien zu Mittelpunkt/Figuren/Landezone: Segment-Kapsel-Test
    // gegen alle Figuren, Ragdolls und Pfosten + Seilhöhenprüfung.
    for (const target of frame.keyTargets) {
      let blocked = !koRopeLineClear(cam, target);
      if (!blocked) {
        for (const obs of frame.allObs) {
          if (koSegmentHitsObstacle(cam, target, obs)) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) pen += target.mid ? 700 : 190;
    }
    // Rahmung: Angreifer, Opfer und erwartete Flug-/Landezone mit Luft im Bild.
    for (const p of frame.projPts) {
      const ndc = koProjectNdc(cam, look, p, frame.aspect, frame.fov);
      const ox = Math.max(0, Math.abs(ndc.x) - 0.8);
      const oy = Math.max(0, Math.abs(ndc.y) - 0.8);
      pen += (ox * ox + oy * oy) * 260 + (ox + oy) * 40;
    }
    return pen;
  }

  private beginKoShot(plan: {
    hitAt: number;
    attackerId: string | null;
    victimId: string;
  }): void {
    const victim = this.fighters.get(plan.victimId);
    if (!victim) return;
    const attacker = plan.attackerId ? this.fighters.get(plan.attackerId) ?? null : null;
    const cam = this.camera;
    const vx = victim.pos.x;
    const vz = victim.pos.z;
    const hasA = Boolean(attacker) && !attacker!.ragdoll && !attacker!.ko;
    let predAx = vx;
    let predAz = vz;
    if (hasA && attacker) {
      predAx = attacker.pos.x;
      predAz = attacker.pos.z;
      const goal = attacker.goal;
      if (goal && goal.targetId === victim.data.partyId) {
        const ang =
          goal.standAngle ??
          Math.atan2(attacker.pos.x - vx, attacker.pos.z - vz) +
            (goal.side ?? 0) * (Math.PI / 9);
        const stand =
          goal.standDist ?? minFighterSeparation(metricsOf(attacker), metricsOf(victim)) + 0.5;
        predAx = vx + Math.sin(ang) * stand;
        predAz = vz + Math.cos(ang) * stand;
      } else if (Math.hypot(attacker.pos.x - vx, attacker.pos.z - vz) < 0.05) {
        predAx = vx;
        predAz = vz + 0.9;
      }
      const pr = Math.hypot(predAx, predAz);
      if (pr > 4.1) {
        predAx = (predAx / pr) * 4.1;
        predAz = (predAz / pr) * 4.1;
      }
    }
    let ldx = 0;
    let ldz = 1;
    if (hasA) {
      const dx = vx - predAx;
      const dz = vz - predAz;
      const d = Math.hypot(dx, dz) || 1;
      const rl = Math.hypot(vx, vz);
      const rx = rl > 0.4 ? vx / rl : 0;
      const rz = rl > 0.4 ? vz / rl : 1;
      const lx = (dx / d) * 0.45 + rx * 0.78;
      const lz = (dz / d) * 0.45 + rz * 0.78;
      const ll = Math.hypot(lx, lz) || 1;
      ldx = lx / ll;
      ldz = lz / ll;
    } else {
      const rl = Math.hypot(vx, vz);
      if (rl > 0.3) {
        ldx = vx / rl;
        ldz = vz / rl;
      }
    }
    const axisDx = vx - predAx;
    const axisDz = vz - predAz;
    const axisLen = Math.hypot(axisDx, axisDz);
    cam.koAxisX = axisLen > 0.06 ? axisDx / axisLen : ldx;
    cam.koAxisZ = axisLen > 0.06 ? axisDz / axisLen : ldz;
    cam.koLaunchX = ldx;
    cam.koLaunchZ = ldz;
    const landing = this.predictKoLanding(vx, vz, ldx, ldz);
    cam.koLandX = landing.x;
    cam.koLandZ = landing.z;
    cam.koLandPX = landing.px;
    cam.koLandPZ = landing.pz;

    cam.shotKind = 'ko';
    cam.followId = victim.data.partyId;
    cam.koAttackerId = attacker ? attacker.data.partyId : null;
    cam.koStartAt = this.time;
    cam.koHitAt = plan.hitAt;
    cam.koEndAt = plan.hitAt + KO_END_HOLD_SEC;
    cam.focusPriority = 6;
    cam.focusStrength = 0.95;
    cam.focusUntil = cam.koEndAt;
    cam.shotUntil = cam.koEndAt;
    cam.lowAngle = false;
    cam.orbitAngle = 0;

    // Besten seitlichen Blickwinkel rund um die Zone suchen.
    const frame = this.buildKoFrame(
      cam,
      victim,
      attacker ?? undefined,
      hasA ? { x: predAx, z: predAz } : undefined,
    );
    let bestPen = Number.POSITIVE_INFINITY;
    let bestTheta = 0;
    for (let k = 0; k < 72; k++) {
      const theta = (k / 72) * Math.PI * 2;
      const pen = this.koPosePenalty(frame, theta);
      if (pen < bestPen) {
        bestPen = pen;
        bestTheta = theta;
      }
    }
    cam.koAzimuth = bestTheta;
    cam.focus.x = frame.focusX;
    cam.focus.z = frame.focusZ;
    cam.targetY = frame.lookY;
  }

  /** Aktiviert anstehende K.O.-Einstellungen (mit Vorlauf) und führt die Kamera nach. */
  private updateKoShot(real: number): void {
    const cam = this.camera;
    for (;;) {
      const next = this.pendingKoPlans[0];
      if (!next || this.time < next.hitAt - KO_PREROLL_SEC) break;
      this.pendingKoPlans.shift();
      if (this.victory || this.time > next.hitAt + 0.4) continue;
      this.beginKoShot(next);
      break;
    }
    if (cam.shotKind !== 'ko') return;
    if (this.time > cam.koEndAt) {
      cam.shotKind = 'none';
      cam.shotUntil = 0;
      cam.koAttackerId = null;
      cam.followId = null;
      cam.lowAngle = false;
      return;
    }
    const victim = cam.followId ? this.fighters.get(cam.followId) : undefined;
    if (!victim) {
      cam.shotKind = 'none';
      cam.shotUntil = 0;
      cam.koAttackerId = null;
      cam.followId = null;
      return;
    }
    const attacker = cam.koAttackerId ? this.fighters.get(cam.koAttackerId) : undefined;
    const frame = this.buildKoFrame(cam, victim, attacker);
    cam.focus.x = frame.focusX;
    cam.focus.z = frame.focusZ;
    cam.targetY = frame.lookY;

    const curPen = this.koPosePenalty(frame, cam.koAzimuth);
    let target = cam.koAzimuth;
    if (curPen > 0.35) {
      let bestScore = curPen;
      let bestTheta = cam.koAzimuth;
      for (let step = 1; step <= 36; step++) {
        for (const sign of [1, -1]) {
          const delta = sign * step * 0.075;
          const cand = wrapAngle(cam.koAzimuth + delta);
          const pen = this.koPosePenalty(frame, cand);
          const sc = pen + step * 0.075 * 2.0;
          if (sc < bestScore - 0.5) {
            bestScore = sc;
            bestTheta = cand;
          }
        }
      }
      target = bestTheta;
    }
    const diff = wrapAngle(target - cam.koAzimuth);
    if (Math.abs(diff) > 0.004) {
      const rate = curPen > 400 ? 1.8 : 1.0;
      const maxStep = Math.max(0, real) * rate;
      const step = Math.min(Math.abs(diff), maxStep);
      cam.koAzimuth = wrapAngle(cam.koAzimuth + Math.sign(diff) * step);
    }
  }

  private fireKo(ev: BrawlKoEvent): void {
    const victim = this.fighters.get(ev.fighterId);
    if (!victim) return;
    const attacker = ev.attackerId ? this.fighters.get(ev.attackerId) : null;
    let dir: { x: number; z: number };
    if (attacker) {
      this.clearPendingFor(attacker.data.partyId, this.time);
      const dx = victim.pos.x - attacker.pos.x;
      const dz = victim.pos.z - attacker.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const radialLen = Math.hypot(victim.pos.x, victim.pos.z);
      const rx = radialLen > 0.4 ? victim.pos.x / radialLen : 0;
      const rz = radialLen > 0.4 ? victim.pos.z / radialLen : 1;
      dir = {
        x: ((dx / d) * 0.45 + rx * 0.78),
        z: ((dz / d) * 0.45 + rz * 0.78),
      };
      const dl = Math.hypot(dir.x, dir.z) || 1;
      dir = { x: dir.x / dl, z: dir.z / dl };
      attacker.targetYaw = Math.atan2(dx, dz);
      attacker.goal = null;
      attacker.friction = 28;
      attacker.travel = null;
      this.ensureAttackClip(attacker, ev.move ?? 'body_slam');
      this.startJump(attacker, ev.move ?? 'body_slam', this.time);
      attacker.actionEnd = this.time + 0.85;
    } else {
      const radialLen = Math.hypot(victim.pos.x, victim.pos.z);
      dir =
        radialLen > 0.3
          ? { x: victim.pos.x / radialLen, z: victim.pos.z / radialLen }
          : { x: 0, z: 1 };
    }
    victim.ko = true;
    victim.lastHitDir = dir;
    victim.showPilotGear = false;
    victim.actionEnd = null;
    victim.travel = null;
    victim.approachFor = null;
    victim.goal = null;
    victim.velX = 0;
    victim.velZ = 0;
    victim.pending = [];
    victim.defenses = [];
    victim.jump = null;
    victim.tumble = null;
    const move = ev.move ?? 'body_slam';

    this.camera.shake = Math.max(this.camera.shake, 1.55);
    this.camera.punch = 1;
    if (
      this.camera.shotKind !== 'ko' ||
      this.camera.followId !== victim.data.partyId
    ) {
      // Sicherheitsnetz, falls der Vorlauf (noch) nicht aktiv war.
      this.beginKoShot({
        hitAt: this.time,
        attackerId: attacker ? attacker.data.partyId : null,
        victimId: victim.data.partyId,
      });
    }
    this.enterSlowmo('ko', 1.7, 0.17);
    this.hitStop = Math.max(this.hitStop, 0.12);
    this.spawnBurst(
      victim.pos.x,
      1.35 * victim.data.appearance.height,
      victim.pos.z,
      '#fff0b0',
      true,
    );
    this.spawnPaperBurst(
      victim.pos.x,
      1.45 * victim.data.appearance.height,
      victim.pos.z,
      '#fff0b0',
      true,
      38,
    );
    this.spawnRagdoll(victim, dir, ev.koStyle, null, move);
    if (this.ballotRainStart < 0) this.ballotRainStart = this.time;
  }

  /** Provokation: rein visuelle Geste (kein Schaden), wird bei Annäherung abgebrochen. */
  private fireTaunt(ev: BrawlTauntEvent): void {
    if (this.victory) return;
    const rt = this.fighters.get(ev.fighterId);
    if (!rt || rt.ragdoll || rt.ko || rt.travel) return;
    if (
      rt.action.type !== 'idle' &&
      rt.action.type !== 'run'
    ) {
      return;
    }
    rt.goal = null;
    rt.velX = 0;
    rt.velZ = 0;
    rt.friction = 24;
    rt.action = { type: 'taunt', start: this.time };
    rt.actionEnd = this.time + TAUNT_DURATION;
    const opp = this.nearestOpponent(rt);
    if (opp) rt.targetYaw = Math.atan2(opp.pos.x - rt.pos.x, opp.pos.z - rt.pos.z);
    else rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
    this.setCameraFocus(
      rt.pos.x,
      rt.pos.z,
      0.3,
      0.7,
      0.9,
      rt.index % 2 === 0 ? 0.45 : -0.45,
      'action',
    );
  }

  private startVictory(winnerIds: string[]): void {
    const winners = winnerIds
      .map((id) => this.fighters.get(id))
      .filter((f): f is FighterRuntime => Boolean(f));
    if (winners.length === 0) return;
    const first = winners[0]!;
    const tie = winners.length > 1;
    const template: VictoryTemplate = tie
      ? 'generic_dance'
      : first.data.victory?.template ?? 'generic_dance';
    const caption = tie ? 'KOALITIONSVERHANDLUNGEN!' : first.data.victory?.caption ?? 'Siegertanz!';
    this.victory = {
      template,
      winnerIds: winners.map((w) => w.data.partyId),
      tie,
      caption,
      startSec: this.time,
      animDurationSec: VICTORY_ANIM_SEC,
      center: { x: 0, z: 0.05 },
      color: first.data.color,
      textColor: first.data.textColor,
      short: first.data.short,
      partyName: first.data.partyName,
    };
    this.triumphStarted = false;
    this.triumphStart = null;
    this.cuesFired.clear();
    this.camera.focusStrength = 0;
    this.camera.focusUntil = 0;
    this.camera.focusPriority = 0;
    this.camera.shotKind = 'none';
    this.camera.shotUntil = 0;
    this.camera.lowAngle = false;
    this.camera.followId = null;
    this.camera.koAttackerId = null;
    this.camera.koStartAt = 0;
    this.camera.koHitAt = 0;
    this.camera.koEndAt = 0;
    this.camera.orbitAngle = 0;
    this.camera.targetY = 1.2;
    // Sieger-Animation läuft immer in Normaltempo
    this.slowmo = 0;
    this.slowmoKind = 'none';
    this.slowmoRate = 0.34;
    this.hitStop = 0;
    this.confettiStart = this.time;
    if (this.ballotRainStart < 0) this.ballotRainStart = this.time;

    this.winnerSlots.clear();
    const count = winners.length;
    // Bei Gleichstand stehen beide Sieger für die gesamte Orbitfahrt nebeneinander
    // (Versatz senkrecht zur mittleren Kamerarichtung).
    const midAngle = VICTORY_ORBIT_START + VICTORY_ORBIT_SPEED * 7.5;
    const rightX = Math.cos(midAngle);
    const rightZ = -Math.sin(midAngle);
    // Gleichstands-Sieger nebeneinander, aber nie enger als ihre Körpermaße.
    let spacing = count <= 1 ? 0 : Math.min(1.95, 4.8 / (count - 1));
    for (let a = 0; a < winners.length; a++) {
      for (let b = a + 1; b < winners.length; b++) {
        spacing = Math.max(
          spacing,
          minFighterSeparation(metricsOf(winners[a]!), metricsOf(winners[b]!)) + 0.18,
        );
      }
    }
    winners.forEach((rt, i) => {
      const offset = count === 1 ? 0 : (i - (count - 1) / 2) * spacing;
      const slot = clampToRing(
        this.victory!.center.x + rightX * offset,
        this.victory!.center.z + rightZ * offset,
        0.9,
      );
      this.winnerSlots.set(rt.data.partyId, slot);
      rt.ko = false;
      rt.ragdoll = null;
      rt.showPilotGear = false;
      rt.jump = null;
      rt.tumble = null;
      rt.lastBounceAt = 0;
      rt.yHop = 0;
      rt.approachFor = null;
      rt.travel = null;
      rt.actionEnd = null;
      rt.pending = [];
      rt.defenses = [];
      rt.goal = null;
      rt.velX = 0;
      rt.velZ = 0;
      rt.friction = 24;
      rt.action = { type: 'run', start: this.time };
      const faceYaw = cameraFacingYaw(slot.x, slot.z);
      const dist = Math.hypot(slot.x - rt.pos.x, slot.z - rt.pos.z);
      this.startTravel(
        rt,
        'toCenter',
        slot,
        Math.min(0.62, Math.max(0.22, dist / 4.5)),
        0.18,
        faceYaw,
      );
    });
    // Alle übrigen liegen am Boden: kein Jubeln, niemand steht wieder auf.
    // (Die Timeline führt alle Nicht-Sieger vor dem Siegerzeitpunkt als K.O.;
    //  hier zusätzlich rein visuell abgesichert – HP-Anzeige bleibt hpAt.)
    for (const rt of this.fighters.values()) {
      if (this.winnerSlots.has(rt.data.partyId)) continue;
      rt.travel = null;
      rt.goal = null;
      rt.velX = 0;
      rt.velZ = 0;
      rt.yHop = 0;
      rt.jump = null;
      rt.tumble = null;
      rt.pending = [];
      rt.defenses = [];
      rt.friction = 24;
      rt.approachFor = null;
      rt.actionEnd = null;
      rt.showPilotGear = false;
      rt.ko = true;
      if (rt.ragdoll) {
        // Ein laufender Knockdown darf im Finale nicht mehr aufstehen.
        rt.ragdoll.getUpAt = null;
        rt.action = { type: 'down', start: this.time };
      } else {
        // Sicherheitsnetz: wer irgendwie noch steht, fällt jetzt um (nur Optik)
        const dx = rt.pos.x - this.victory!.center.x;
        const dz = rt.pos.z - this.victory!.center.z;
        const d = Math.hypot(dx, dz) || 1;
        this.spawnRagdoll(rt, { x: dx / d, z: dz / d }, 'ko_crumple', null);
        rt.ko = true;
      }
      // Liegende werden in updateVictory() kontinuierlich sanft aus Sieger-
      // bühne, Requisitenbereich und voneinander weggerollt.
    }
    // Stehende Collider der Sieger / (de)aktivierte Rollen aktualisieren
    this.notifyRagdolls();
  }

  /**
   * Hält liegende Verlierer von Siegerbühne, rotierenden Sieger-Requisiten,
   * Siegern und anderen Liegenden frei (weiches, kontinuierliches Wegschieben).
   */
  private applyVictoryClearance(v: VictoryState, elapsed: number): void {
    const theta = elapsed * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    // Requisiten-Zonen (lokal im rotierenden Victory-Frame) → Weltkoordinaten
    const propZones: RingObstacle[] = [];
    for (const zone of VICTORY_PROP_ZONES[v.template]) {
      propZones.push({
        x: v.center.x + zone.x * cosT + zone.z * sinT,
        z: v.center.z - zone.x * sinT + zone.z * cosT,
        r: zone.r,
      });
    }
    const losers: FighterRuntime[] = [];
    for (const rt of this.fighters.values()) {
      if (v.winnerIds.includes(rt.data.partyId)) continue;
      if (rt.ragdoll) losers.push(rt);
    }
    if (losers.length === 0) return;
    for (const rt of losers) {
      const rg = rt.ragdoll;
      if (!rg) continue;
      const [px, , pz] = rt.ragdollPelvis;
      const bodyR = ragdollBodyRadius(rt.data.appearance);
      let ux = 0;
      let uz = 0;
      let deepest = 0;
      const repel = (ox: number, oz: number, need: number, weight = 1) => {
        const dx = px - ox;
        const dz = pz - oz;
        const d = Math.hypot(dx, dz);
        if (d >= need) return;
        const overlap = need - d;
        deepest = Math.max(deepest, overlap);
        if (d > 1e-3) {
          ux += (dx / d) * overlap * weight;
          uz += (dz / d) * overlap * weight;
        } else {
          const a = rt.index * 2.1 + 0.7 + rt.data.partyId.length * 0.7;
          ux += Math.cos(a) * overlap * weight;
          uz += Math.sin(a) * overlap * weight;
        }
      };
      // Bühnenmitte (Siegerpodest)
      repel(v.center.x, v.center.z, 2.75 + bodyR * 0.35, 1.0);
      // Aktuelle Requisiten (Haus/Deckel, Koffer, Uhr, Flugzeug, Kiste, Fahne …)
      for (const zone of propZones) {
        repel(zone.x, zone.z, zone.r + bodyR + 0.3, 1.25);
      }
      // Sieger selbst
      for (const id of v.winnerIds) {
        const w = this.fighters.get(id);
        if (!w) continue;
        repel(w.pos.x, w.pos.z, metricsOf(w).radius + bodyR + 0.35, 1.0);
      }
      // Andere liegende Verlierer (nicht ineinander liegen)
      for (const other of losers) {
        if (other === rt || !other.ragdoll) continue;
        const [ox, , oz] = other.ragdollPelvis;
        repel(ox, oz, bodyR * 1.55, 0.75);
      }
      const len = Math.hypot(ux, uz);
      if (deepest <= 0.001 || len < 1e-4) continue;
      const speed = Math.min(2.1, 0.35 + deepest * 2.4);
      this.ragdollPushes.set(rt.data.partyId, {
        token: rg.token,
        x: (ux / len) * speed,
        y: 0,
        z: (uz / len) * speed,
      });
    }
  }

  private updateVictory(): void {
    const v = this.victory;
    if (!v) return;
    const elapsed = this.time - v.startSec;
    this.applyVictoryClearance(v, elapsed);
    updateVictoryCues(v.template, elapsed, {
      cueOnce: (key, condition, cue) => this.cueOnce(key, condition, cue),
      setPilotGear: (on) => {
        for (const id of v.winnerIds) {
          const rt = this.fighters.get(id);
          if (rt) rt.showPilotGear = on;
        }
      },
    });

    if (elapsed >= v.animDurationSec && !this.triumphStarted) {
      this.triumphStarted = true;
      this.triumphStart = this.time;
      for (const id of v.winnerIds) {
        const rt = this.fighters.get(id);
        if (!rt) continue;
        const slot = this.winnerSlots.get(id) ?? v.center;
        rt.pos = { ...slot };
        rt.travel = null;
        rt.yHop = 0;
        rt.velX = 0;
        rt.velZ = 0;
        rt.action = { type: 'triumph', start: this.time };
        rt.actionEnd = null;
        rt.targetYaw = cameraFacingYaw(slot.x, slot.z);
        rt.showPilotGear = false;
      }
      this.camera.shake = Math.max(this.camera.shake, 0.22);
      this.onCue?.('triumph');
    }
  }

  /* ---------------- Ragdoll ---------------- */

  private spawnRagdoll(
    rt: FighterRuntime,
    dir: { x: number; z: number },
    style: ShowdownKoStyle | 'knockdown',
    getUpAt: number | null,
    move?: ShowdownMove | null,
  ): void {
    const token = ++this.ragdollToken;
    const seed = hashString(`${this.seed}:${rt.data.partyId}:${token}`);
    const rnd = seededRandom(seed);
    const jitter = (rnd() - 0.5) * 0.5;
    const ang = Math.atan2(dir.z, dir.x) + jitter;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const launch = move ? (MOVE_LAUNCH[move] ?? { speed: 1, up: 1 }) : { speed: 1, up: 1 };
    let speed: number;
    let up: number;
    if (style === 'knockdown') {
      speed = 3.8;
      up = 3.3;
    } else if (style === 'ko_launch') {
      speed = 5.9;
      up = 4.9;
    } else {
      speed = 2.5;
      up = 2.1;
    }
    speed *= launch.speed;
    up *= launch.up;
    rt.ragdoll = {
      token,
      x: rt.pos.x,
      z: rt.pos.z,
      yaw: rt.yaw,
      vx: dx * speed,
      vz: dz * speed,
      vy: up,
      style,
      getUpAt,
      seed,
      scale: rt.data.appearance.height * MODEL_SCALE,
      startedAt: this.time,
    };
    rt.ragdollYaw = rt.yaw;
    rt.ragdollPelvis = [rt.pos.x, 0.72 * rt.data.appearance.height * MODEL_SCALE, rt.pos.z];
    rt.action = { type: 'down', start: this.time };
    rt.actionEnd = null;
    rt.travel = null;
    rt.moveStart = null;
    rt.returnStarted = false;
    rt.approachFor = null;
    rt.goal = null;
    rt.pending = [];
    rt.defenses = [];
    rt.velX = 0;
    rt.velZ = 0;
    rt.yHop = 0;
    rt.jump = null;
    rt.tumble = null;
    rt.gait.speed = 0;
    rt.gait.runBlend = 0;
    this.notifyRagdolls();
  }

  /* ---------------- Frame-Update ---------------- */

  advance(deltaReal: number): void {
    const real = Math.min(Math.max(deltaReal, 0), 0.2);
    this.realTime += real;
    this.camera.shake = Math.max(0, this.camera.shake - real * 2.35);
    if (this.camera.focusStrength > 0 && this.time > this.camera.focusUntil) {
      this.camera.focusStrength = Math.max(0, this.camera.focusStrength - real * 1.7);
      if (this.camera.focusStrength <= 0.001) {
        this.camera.focusPriority = 0;
        this.camera.shotKind = 'none';
      }
    }
    if (
      this.camera.shotKind !== 'none' &&
      this.camera.shotKind !== 'ko' &&
      this.time > this.camera.shotUntil
    ) {
      this.camera.shotKind = 'none';
      this.camera.lowAngle = false;
      this.camera.followId = null;
    }
    // K.O.-Regie: Vorlauf, gemeinsame Rahmung und Flugverfolgung
    this.updateKoShot(real);
    // Knockdown-Kamera verfolgt das fliegende Ragdoll (Orbit)
    if (this.camera.shotKind === 'knockdown') {
      this.camera.orbitAngle += real * 0.55 * (this.victory ? 0 : 1);
      if (this.camera.followId) {
        const v = this.fighters.get(this.camera.followId);
        if (v?.ragdoll) {
          const [px, py, pz] = v.ragdollPelvis;
          const k = Math.min(1, real * 8);
          this.camera.focus.x += (px - this.camera.focus.x) * k;
          this.camera.focus.z += (pz - this.camera.focus.z) * k;
          const wantY = Math.max(0.95, Math.min(2.5, py + 0.35));
          this.camera.targetY += (wantY - this.camera.targetY) * Math.min(1, real * 5);
        } else if (v && !v.ragdoll) {
          this.camera.followId = null;
        }
      }
    }
    this.camera.side +=
      (this.camera.sideTarget - this.camera.side) * Math.min(1, real * 4.5);
    this.camera.punch = Math.max(0, this.camera.punch - real * 4.2);

    let dt: number;
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - real);
      this.lastRate = this.speed * (this.slowmo > 0 ? this.slowmoRate : 1);
      dt = 0;
    } else {
      let rate = this.speed;
      if (this.slowmo > 0) {
        this.slowmo = Math.max(0, this.slowmo - real);
        rate *= this.slowmoRate;
        if (this.slowmo <= 0) {
          this.slowmoKind = 'none';
          this.slowmoRate = 0.34;
        }
      }
      this.lastRate = rate;
      dt = real * rate;
    }
    if (dt <= 0) return;
    this.time += dt;

    // Events mit Vorlauf (Antizipation/Annäherung) und zum exakten Zeitpunkt abarbeiten
    const events = this.timeline.events;
    while (this.cueIndex < events.length) {
      const ev = events[this.cueIndex]!;
      if (ev.time / 1000 > this.time + LOOKAHEAD_SEC) break;
      this.handleCue(ev);
      this.cueIndex++;
    }
    while (this.eventIndex < events.length) {
      const ev = events[this.eventIndex]!;
      if (ev.time / 1000 > this.time + 1e-6) break;
      this.eventIndex++;
      this.dispatch(ev);
    }

    // Victory-Timing (Cues, Übergang zur Triumphpose)
    this.updateVictory();

    // Impact-Bursts aufräumen
    if (this.bursts.length > 0) {
      this.bursts = this.bursts.filter((b) => this.time - b.start < 0.7);
    }
    if (this.paperBursts.length > 0) {
      this.paperBursts = this.paperBursts.filter((b) => this.time - b.start < 1.5);
    }
    if (this.dustBursts.length > 0) {
      this.dustBursts = this.dustBursts.filter((b) => this.time - b.start < 1.6);
    }

    // Regelmäßiger Schnitt zurück auf eine Weitwinkel-Totale (Weitwinkel ↔ Close-up)
    if (!this.victory && this.time >= this.nextWideCutAt) {
      if (this.camera.focusStrength > 0.35 && this.time < this.camera.focusUntil) {
        this.nextWideCutAt = this.time + 1.0;
      } else {
        this.camera.wideSide *= -1;
        this.camera.cutToken++;
        this.camera.focusStrength = 0;
        this.camera.focusUntil = 0;
        this.camera.focusPriority = 0;
        this.camera.shotKind = 'none';
        this.camera.shotUntil = 0;
        this.camera.lowAngle = false;
        this.camera.followId = null;
        this.camera.shake = Math.max(this.camera.shake, 0.12);
        this.nextWideCutAt = this.time + 5.5;
      }
    }

    this.updateFighters(dt);
  }

  private canSteer(rt: FighterRuntime): boolean {
    if (rt.travel || rt.ragdoll || rt.ko) return false;
    if (rt.action.type === 'idle' || rt.action.type === 'run') return true;
    // Deckung/Ausweichen darf parallel zu einer anstehenden Annäherung laufen
    return (rt.action.type === 'guard' || rt.action.type === 'dodge') && rt.goal !== null;
  }

  private canApproach(rt: FighterRuntime): boolean {
    if (rt.travel || rt.ragdoll || rt.ko) return false;
    const t = rt.action.type;
    return (
      t === 'idle' ||
      t === 'run' ||
      t === 'guard' ||
      t === 'dodge'
    );
  }

  private processPending(rt: FighterRuntime): void {
    // fällige Kämpfe aufräumen (Event wurde bereits dispatched)
    rt.pending = rt.pending.filter(
      (p) => !(p.launched && this.time >= p.strikeAt - 1e-4) && this.time < p.strikeAt + 0.5,
    );
    if (rt.pending.length === 0) {
      rt.approachFor = null;
      return;
    }
    const next = rt.pending.find((p) => !p.launched);
    if (!next) return;
    if (rt.action.type === 'taunt' && this.time >= next.approachAt - 0.05) {
      // Provokation weicht einer anstehenden Annäherung
      rt.action = { type: 'idle', start: this.time };
      rt.actionEnd = null;
    }
    const tgt = this.fighters.get(next.targetId);
    if (this.time >= next.attackStart) {
      if (rt.ragdoll || rt.ko || this.victory) return;
      const clip = CLIPS[next.move];
      const hitTime = clip?.hit ?? 0.2;
      const dur = clip?.duration ?? 0.6;
      rt.action = { type: 'move', move: next.move, start: next.attackStart };
      rt.actionEnd = next.strikeAt + Math.max(0.12, dur - hitTime) + 0.12;
      rt.goal = null;
      rt.friction = 28;
      rt.moveStart = next.strikeAt;
      rt.returnStarted = false;
      next.launched = true;
      this.startJump(rt, next.move, next.strikeAt);
      if (tgt && !tgt.ragdoll && !tgt.ko) {
        this.face(rt, tgt.pos.x, tgt.pos.z);
      }
      return;
    }
    // Annäherung erst ab approachAt
    if (this.time < next.approachAt) return;
    if (!this.canApproach(rt)) return;
    if (!tgt || tgt.ragdoll || tgt.ko) return;
    const dx = tgt.pos.x - rt.pos.x;
    const dz = tgt.pos.z - rt.pos.z;
    const dist = Math.hypot(dx, dz);
    const desired = next.standDist;
    // Zu nah (z. B. nach Rückstoß/Gedränge): vor dem Schlag sanft auf
    // Schlagdistanz zurücktreten, damit der Angriff nicht im Körper landet.
    const tooClose = dist < desired - 0.12 && this.time < next.attackStart - 0.06;
    if (dist > desired - 0.04 || tooClose) {
      const existing = rt.goal;
      if (
        !existing ||
        existing.targetId !== next.targetId ||
        existing.deadline !== next.attackStart - 0.16
      ) {
        const baseAng = Math.atan2(rt.pos.x - tgt.pos.x, rt.pos.z - tgt.pos.z);
        rt.goal = {
          x: tgt.pos.x,
          z: tgt.pos.z,
          speed: WALK_SPEED,
          arrive: 0.05,
          targetId: next.targetId,
          standDist: desired,
          side: next.side,
          standAngle: this.pickStandAngle(rt, tgt, baseAng, next.side, desired),
          deadline: next.attackStart - 0.16,
        };
      }
      this.face(rt, tgt.pos.x, tgt.pos.z);
    } else if (rt.action.type === 'idle' || rt.action.type === 'run') {
      rt.goal = null;
    }
  }

  private processDefenses(rt: FighterRuntime): void {
    if (rt.defenses.length === 0) return;
    for (const d of rt.defenses) {
      if (d.started) continue;
      if (this.time < d.at) continue;
      if (this.time > d.at + 0.22) {
        d.started = true;
        continue;
      }
      if (rt.ragdoll || rt.ko || this.victory) {
        d.started = true;
        continue;
      }
      if (
        rt.action.type === 'hit' ||
        rt.action.type === 'move' ||
        rt.action.type === 'down' ||
        rt.action.type === 'getup' ||
        rt.action.type === 'tie' ||
        rt.action.type === 'cheer' ||
        rt.action.type === 'victory' ||
        rt.action.type === 'triumph'
      ) {
        // von einem Treffer unterbrochen: Deckung entfällt
        d.started = true;
        continue;
      }
      const atk = this.fighters.get(d.attackerId);
      if (atk) {
        rt.targetYaw = Math.atan2(atk.pos.x - rt.pos.x, atk.pos.z - rt.pos.z);
      }
      rt.travel = null;
      // Eine anstehende eigene Annäherung (Deadline-Ziel) nicht abbrechen –
      // Deckung/Ausweichen soll den Angreifer nicht vom Ziel wegreißen.
      if (rt.pending.length === 0) rt.goal = null;
      d.started = true;
      rt.tumble = null;
      if (d.kind === 'block') {
        rt.action = { type: 'guard', start: this.time };
        rt.actionEnd = Math.max(d.endAt + 0.12, this.time + 0.42);
        rt.velX *= 0.2;
        rt.velZ *= 0.2;
        rt.friction = 26;
      } else {
        const backflip = d.variant === 'backflip';
        rt.action = { type: 'dodge', start: this.time, variant: backflip ? 'backflip' : 'step' };
        rt.actionEnd = Math.max(
          d.endAt + 0.08,
          this.time + (backflip ? BACKFLIP_DODGE_DURATION : 0.44),
        );
        const hasGoal = rt.goal !== null;
        rt.velX = (hasGoal ? rt.velX * 0.55 : 0) + d.dodgeVx * (hasGoal ? 0.45 : 1);
        rt.velZ = (hasGoal ? rt.velZ * 0.55 : 0) + d.dodgeVz * (hasGoal ? 0.45 : 1);
        rt.friction = hasGoal ? 24 : 15;
      }
    }
    rt.defenses = rt.defenses.filter((d) => this.time < d.at + 1.0);
  }

  private steer(rt: FighterRuntime, dt: number): void {
    if (rt.goal && this.canSteer(rt)) {
      const goal = rt.goal;
      let gx = goal.x;
      let gz = goal.z;
      if (goal.targetId) {
        const tgt = this.fighters.get(goal.targetId);
        if (tgt && !tgt.ragdoll && !tgt.ko) {
          const ang =
            goal.standAngle ??
            Math.atan2(rt.pos.x - tgt.pos.x, rt.pos.z - tgt.pos.z) + (goal.side ?? 0) * (Math.PI / 9);
          const stand =
            goal.standDist ?? minFighterSeparation(metricsOf(rt), metricsOf(tgt)) + 0.5;
          const cl = clampToRing(
            tgt.pos.x + Math.sin(ang) * stand,
            tgt.pos.z + Math.cos(ang) * stand,
            0.78,
          );
          gx = cl.x;
          gz = cl.z;
        }
      }
      const dx = gx - rt.pos.x;
      const dz = gz - rt.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= goal.arrive) {
        rt.goal = null;
      } else {
        const ux = dx / dist;
        const uz = dz / dist;
        // Einfache Hindernisvermeidung: nicht durch andere Figuren/Ragdolls pflügen
        let sx = ux;
        let sz = uz;
        if (dist > 0.35) {
          const rtM = metricsOf(rt);
          for (const other of this.fighters.values()) {
            if (other === rt || other.data.partyId === goal.targetId) continue;
            let ox: number;
            let oz: number;
            let avoidR: number;
            if (other.ragdoll) {
              ox = other.ragdollPelvis[0] - rt.pos.x;
              oz = other.ragdollPelvis[2] - rt.pos.z;
              avoidR = rtM.radius + ragdollClearance(other.data.appearance) + 0.35;
            } else {
              if (
                other.ko ||
                other.action.type === 'hidden' ||
                other.action.type === 'down'
              ) {
                continue;
              }
              ox = other.pos.x - rt.pos.x;
              oz = other.pos.z - rt.pos.z;
              avoidR = minFighterSeparation(rtM, metricsOf(other)) + 0.38;
            }
            const od = Math.hypot(ox, oz);
            if (od > 0.001 && od < avoidR) {
              const ahead = (ox * ux + oz * uz) / od;
              if (ahead > 0.15) {
                const px = -uz;
                const pz = ux;
                const sideDot = ox * px + oz * pz;
                const w = (1 - od / avoidR) * 2.0 * ahead;
                const sideSign =
                  Math.abs(sideDot) < 0.12 && od < avoidR * 0.6
                    ? rt.index % 2 === 0
                      ? 1
                      : -1
                    : sideDot >= 0
                      ? 1
                      : -1;
                const ax = px * w * sideSign;
                const az = pz * w * sideSign;
                sx -= ax;
                sz -= az;
              }
            }
          }
          const sl = Math.hypot(sx, sz);
          if (sl > 0.001) {
            sx /= sl;
            sz /= sl;
          } else {
            sx = ux;
            sz = uz;
          }
        }
        let desiredSpeed: number;
        let maxAccel = 26;
        if (goal.deadline !== undefined) {
          const remain = Math.max(0.06, goal.deadline - this.time);
          const need = dist / remain;
          const stopCap = Math.sqrt(2 * 30 * Math.max(0, dist - goal.arrive)) + 0.25;
          desiredSpeed = Math.min(10.5, Math.max(0.8, need * 1.03), stopCap);
          if (need > 6) maxAccel = 34;
        } else {
          desiredSpeed = Math.min(goal.speed, Math.sqrt(Math.max(0, 2 * 14 * dist)));
        }
        const desVx = sx * desiredSpeed;
        const desVz = sz * desiredSpeed;
        const curSpeed = Math.hypot(rt.velX, rt.velZ);
        const maxDelta = (desiredSpeed < curSpeed ? 32 : maxAccel) * dt;
        const dvx = desVx - rt.velX;
        const dvz = desVz - rt.velZ;
        const dvl = Math.hypot(dvx, dvz);
        if (dvl > maxDelta && dvl > 1e-6) {
          rt.velX += (dvx / dvl) * maxDelta;
          rt.velZ += (dvz / dvl) * maxDelta;
        } else {
          rt.velX = desVx;
          rt.velZ = desVz;
        }
        return;
      }
    }
    const curSpeed = Math.hypot(rt.velX, rt.velZ);
    if (curSpeed > 0.001) {
      const decel = rt.friction * dt;
      if (curSpeed <= decel) {
        rt.velX = 0;
        rt.velZ = 0;
      } else {
        const k = (curSpeed - decel) / curSpeed;
        rt.velX *= k;
        rt.velZ *= k;
      }
    } else {
      rt.velX = 0;
      rt.velZ = 0;
    }
  }

  private startIdleWander(rt: FighterRuntime): void {
    const rng = seededRandom(hashString(`${this.seed}:${rt.data.partyId}:w:${rt.wanderCount++}`));
    const ang = rng() * Math.PI * 2;
    const rad = 0.25 + rng() * 0.45;
    const tx = rt.home.x + Math.cos(ang) * rad;
    const tz = rt.home.z + Math.sin(ang) * rad;
    const clamped = clampToRing(tx, tz, 0.86);
    rt.goal = {
      x: clamped.x,
      z: clamped.z,
      speed: 1.35 + rng() * 0.35,
      arrive: 0.1,
    };
    rt.idleWanderTimer = 1.5 + rng() * 2.4;
  }

  /** Nächster freier Platz um `pref` (Abstand zu stehenden Figuren/Ragdolls). */
  private findFreeStandPos(
    self: FighterRuntime,
    prefX: number,
    prefZ: number,
  ): { x: number; z: number } {
    const selfM = metricsOf(self);
    const evaluate = (x: number, z: number) => {
      const p = clampToRing(x, z, 0.8);
      let worst = Infinity;
      for (const other of this.fighters.values()) {
        if (other === self) continue;
        if (other.ragdoll) {
          const req = selfM.radius + ragdollClearance(other.data.appearance) + 0.05;
          worst = Math.min(
            worst,
            Math.hypot(p.x - other.ragdollPelvis[0], p.z - other.ragdollPelvis[2]) - req,
          );
        } else if (
          !other.ko &&
          other.action.type !== 'hidden' &&
          other.action.type !== 'down'
        ) {
          const req = minFighterSeparation(selfM, metricsOf(other)) + 0.05;
          worst = Math.min(worst, Math.hypot(p.x - other.pos.x, p.z - other.pos.z) - req);
        }
      }
      return { p, worst };
    };
    let best = evaluate(prefX, prefZ);
    if (best.worst >= 0) return best.p;
    const rings = [0.16, 0.32, 0.5, 0.72, 0.95, 1.2];
    for (const r of rings) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + r * 3.7;
        const cand = evaluate(prefX + Math.cos(a) * r, prefZ + Math.sin(a) * r);
        if (cand.worst >= 0) return cand.p;
        if (cand.worst > best.worst) best = cand;
      }
    }
    return best.p;
  }

  /**
   * Hält Schleuder-/Rückstoßbahnen während der Bewegung frei von Figuren,
   * liegenden Ragdolls und Pfosten (falls sich Hindernisse nach dem Start
   * noch in die Bahn bewegen).
   */
  private keepKnockPathClear(rt: FighterRuntime): void {
    if (rt.action.type !== 'hit' && !rt.tumble) return;
    const bodyR = metricsOf(rt).radius * 0.85;
    const obstacles = this.pathObstacles(rt);
    let px = rt.pos.x;
    let pz = rt.pos.z;
    let hitSomething = false;
    for (const o of obstacles) {
      let dx = px - o.x;
      let dz = pz - o.z;
      let d = Math.hypot(dx, dz);
      const minD = bodyR + o.r;
      if (d >= minD) continue;
      hitSomething = true;
      if (d < 1e-4) {
        const a = (rt.index * 1.9 + 0.6) % (Math.PI * 2);
        dx = Math.cos(a);
        dz = Math.sin(a);
        d = 1;
      }
      const ux = dx / d;
      const uz = dz / d;
      const overlap = minD - d;
      px += ux * overlap;
      pz += uz * overlap;
      // Geschwindigkeit in Richtung Hindernis nehmen (tangential weiterrutschen)
      const vn = rt.velX * -ux + rt.velZ * -uz;
      if (vn > 0) {
        rt.velX += ux * vn;
        rt.velZ += uz * vn;
      }
    }
    if (hitSomething) {
      const cl = clampToRing(px, pz, 0.74);
      rt.pos.x = cl.x;
      rt.pos.z = cl.z;
    }
  }

  private updateFighters(dt: number): void {
    const starts = new Map<string, { x: number; z: number }>();

    for (const rt of this.fighters.values()) {
      let worldBusy = false;
      for (const other of this.fighters.values()) {
        if (
          other.pending.length > 0 ||
          other.defenses.length > 0 ||
          other.action.type === 'move' ||
          other.action.type === 'hit' ||
          other.action.type === 'guard' ||
          other.action.type === 'dodge'
        ) {
          worldBusy = true;
          break;
        }
      }

      // Get-up nach Knockdown (Ragdoll → Figur, an der Liegeposition)
      if (rt.ragdoll) {
        if (rt.ragdoll.getUpAt !== null && this.time >= rt.ragdoll.getUpAt) {
          const [px, , pz] = rt.ragdollPelvis;
          const free = this.findFreeStandPos(rt, px, pz);
          rt.pos = free;
          rt.yHop = 0;
          rt.ragdoll = null;
          rt.ragdollPelvis = [rt.pos.x, 0.72 * rt.gait.scale, rt.pos.z];
          rt.yaw = rt.ragdollYaw;
          rt.targetYaw = rt.ragdollYaw;
          rt.action = { type: 'getup', start: this.time };
          rt.actionEnd = this.time + GETUP_DURATION;
          rt.travel = null;
          rt.goal = null;
          rt.velX = 0;
          rt.velZ = 0;
          rt.friction = 24;
          rt.pending = [];
          rt.defenses = [];
          rt.approachFor = null;
          rt.ko = false;
          rt.tumble = null;
          rt.gait.speed = 0;
          rt.gait.runBlend = 0;
          rt.gait.dirX = 0;
          rt.gait.dirZ = 1;
          rt.gait.turnAmt = 0;
          this.notifyRagdolls();
        }
        continue;
      }
      if (rt.ko) continue;

      // Landung eines Schleuderbogens (Tumble): Staubwolke + dumpfer Aufprall
      if (rt.tumble && this.time >= rt.tumble.start + rt.tumble.dur) {
        rt.tumble = null;
        this.spawnDust(rt.pos.x, rt.pos.z, 0.85);
        this.camera.shake = Math.max(this.camera.shake, 0.42);
        this.spawnBurst(rt.pos.x, 0.28, rt.pos.z, '#f4e6c8', false);
        this.onCue?.('thud');
      }

      starts.set(rt.data.partyId, { x: rt.pos.x, z: rt.pos.z });

      // Aktionsende → zurück in die Boxer-Stance
      if (rt.actionEnd !== null && this.time >= rt.actionEnd) {
        rt.action = { type: 'idle', start: this.time };
        rt.actionEnd = null;
      }

      this.processDefenses(rt);
      this.processPending(rt);

      if (rt.travel) {
        const tr = rt.travel;
        if (this.time >= tr.start) {
          const u = Math.min(1, (this.time - tr.start) / tr.duration);
          const e = easeInOutQuad(u);
          rt.pos.x = tr.from.x + (tr.to.x - tr.from.x) * e;
          rt.pos.z = tr.from.z + (tr.to.z - tr.from.z) * e;
          rt.yHop = tr.hop > 0 ? Math.sin(Math.PI * u) * tr.hop : 0;
          if (u >= 1) this.completeTravel(rt, tr);
        }
        rt.velX = 0;
        rt.velZ = 0;
      } else {
        this.updateJump(rt);
        // Laufziel (Rückkehr/Leerlauf) abbrechen, sobald irgendwo gekämpft wird –
        // Ziele sollen beim Anlauf nicht aus dem Weg schlendern.
        if (worldBusy && rt.goal && !rt.goal.targetId) {
          rt.goal = null;
        }
        // Leerlauf: kleine Fußarbeit statt Gleiten
        if (
          this.canSteer(rt) &&
          !this.victory &&
          rt.action.type === 'idle' &&
          rt.pending.length === 0 &&
          this.time > 1.4 &&
          !worldBusy
        ) {
          const hx = rt.home.x - rt.pos.x;
          const hz = rt.home.z - rt.pos.z;
          if (Math.hypot(hx, hz) > 0.95) {
            // nach Kampf/Rückstoß zurück in die Ausgangsformation laufen
            rt.goal = { x: rt.home.x, z: rt.home.z, speed: 2.8, arrive: 0.12 };
          } else if (!rt.goal) {
            rt.idleWanderTimer -= dt;
            if (rt.idleWanderTimer <= 0) this.startIdleWander(rt);
          }
        }
        this.steer(rt, dt);
        const nx = rt.pos.x + rt.velX * dt;
        const nz = rt.pos.z + rt.velZ * dt;
        const cl = clampToRing(nx, nz, 0.74);
        if (cl.x !== nx || cl.z !== nz) {
          // Seil-Abpraller: freie Figuren (z. B. nach Knockback) federn von den
          // Ringseilen zurück in den Ring statt hart abzubremsen.
          const rlen = Math.hypot(cl.x, cl.z) || 1;
          const ox = cl.x / rlen;
          const oz = cl.z / rlen;
          const preSpeed = Math.hypot(rt.velX, rt.velZ);
          const vn = rt.velX * ox + rt.velZ * oz;
          rt.pos.x = cl.x;
          rt.pos.z = cl.z;
          const canBounce = rt.action.type === 'hit' || !rt.goal;
          if (canBounce && vn > 0.9) {
            rt.velX -= ox * vn * (1 + ROPE_RESTITUTION);
            rt.velZ -= oz * vn * (1 + ROPE_RESTITUTION);
            if (preSpeed > 1.7 && this.time - (rt.lastBounceAt ?? 0) > 0.32) {
              rt.lastBounceAt = this.time;
              const hy = 0.92 * rt.data.appearance.height;
              this.spawnBurst(cl.x, hy, cl.z, '#9ad8ff', false);
              this.spawnPaperBurst(cl.x, hy, cl.z, '#cfe8ff', false, 6);
              this.camera.shake = Math.max(this.camera.shake, 0.34);
              this.onCue?.('rope');
              // Gelegentlicher Seil-Abpraller in Zeitlupe (nur bei hohem Tempo)
              if (preSpeed > 4.2 && this.realTime >= this.nextBounceSlowmoAt) {
                this.nextBounceSlowmoAt = this.realTime + 4.2;
                this.enterSlowmo('bounce', 0.62, 0.3);
              }
            }
          } else {
            rt.velX *= 0.7;
            rt.velZ *= 0.7;
          }
        } else {
          rt.pos.x = cl.x;
          rt.pos.z = cl.z;
        }
      }

      if (!rt.travel && rt.action.type === 'hit') this.keepKnockPathClear(rt);

      // Im Leerlauf zum nächsten Gegner schauen (Boxer-Stance)
      if (
        rt.action.type === 'idle' &&
        !rt.travel &&
        !rt.goal &&
        !this.victory &&
        rt.pending.length === 0 &&
        rt.defenses.length === 0
      ) {
        const opp = this.nearestOpponent(rt);
        if (opp) rt.targetYaw = Math.atan2(opp.pos.x - rt.pos.x, opp.pos.z - rt.pos.z);
      }

      if (rt.travel || rt.ragdoll) {
        // während Skript-Travel/Intro nicht anrempeln
        continue;
      }
    }

    // Weiche Separation aller stehenden Figuren (auch Kampfpartner, damit
    // Körper nie ineinandergleiten; Schläge landen auf Reichweite).
    const standers = Array.from(this.fighters.values()).filter(
      (f) =>
        !f.ragdoll &&
        !f.ko &&
        f.action.type !== 'hidden' &&
        f.action.type !== 'down',
    );
    const cancelInward = (
      f: FighterRuntime,
      nx: number,
      nz: number,
      strength: number,
    ): void => {
      if (f.travel || strength <= 0) return;
      const vn = f.velX * nx + f.velZ * nz;
      if (vn > 0) {
        const k = Math.min(1, strength * 1.2);
        f.velX -= nx * vn * k;
        f.velZ -= nz * vn * k;
      }
    };
    for (let iter = 0; iter < SEPARATION_ITERATIONS; iter++) {
      let any = false;
      // Stehende Figuren treten nicht in liegende Ragdolls (Becken als Hindernis).
      for (const rg of this.fighters.values()) {
        if (!rg.ragdoll) continue;
        const rx = rg.ragdollPelvis[0];
        const rz = rg.ragdollPelvis[2];
        const clearance = ragdollClearance(rg.data.appearance);
        for (const f of standers) {
          if (f.travel) continue;
          const req = metricsOf(f).radius + clearance + 0.02;
          const dx = f.pos.x - rx;
          const dz = f.pos.z - rz;
          const d = Math.hypot(dx, dz);
          if (d >= req) continue;
          any = true;
          const ang =
            d > 0.0001 ? Math.atan2(dz, dx) : (f.index * 1.7 + 0.4) % (Math.PI * 2);
          const ux = Math.cos(ang);
          const uz = Math.sin(ang);
          const step = Math.min((req - d) * 0.7, 0.06);
          const p = clampToRing(f.pos.x + ux * step, f.pos.z + uz * step, 0.74);
          f.pos.x = p.x;
          f.pos.z = p.z;
          // Geschwindigkeit in Richtung Ragdoll abdämpfen
          const vn = -(f.velX * ux + f.velZ * uz);
          if (vn > 0) {
            f.velX += ux * vn;
            f.velZ += uz * vn;
          }
        }
      }
      for (let i = 0; i < standers.length; i++) {
        for (let j = i + 1; j < standers.length; j++) {
          const a = standers[i]!;
          const b = standers[j]!;
          const aTrav = Boolean(a.travel);
          const bTrav = Boolean(b.travel);
          if (aTrav && bTrav) continue;
          let dx = b.pos.x - a.pos.x;
          let dz = b.pos.z - a.pos.z;
          let d = Math.hypot(dx, dz);
          if (d < 0.0001) {
            const ang = (a.index * 2.1 + b.index * 1.3 + 0.7) % (Math.PI * 2);
            dx = Math.sin(ang) * 0.01;
            dz = Math.cos(ang) * 0.01;
            d = Math.hypot(dx, dz);
          }
          const req = minFighterSeparation(metricsOf(a), metricsOf(b));
          if (d >= req) continue;
          any = true;
          const ux = dx / d;
          const uz = dz / d;
          // Wer sich bewegt, weicht zurück; bei beiden Bewegten nimmt der
          // Schnellere mehr Korrektur auf (kein Schieben durch Deckung/Guard).
          const aSpeed = Math.hypot(a.velX, a.velZ);
          const bSpeed = Math.hypot(b.velX, b.velZ);
          let aWeight: number;
          if (aTrav) aWeight = 0;
          else if (bTrav) aWeight = 1;
          else if (aSpeed < 0.3 && bSpeed < 0.3) aWeight = 0.5;
          else if (aSpeed < 0.3) aWeight = 0;
          else if (bSpeed < 0.3) aWeight = 1;
          else aWeight = aSpeed / (aSpeed + bSpeed);
          const bWeight = 1 - aWeight;
          const corr = (req - d) * SEPARATION_STIFFNESS;
          const stepA = Math.min(corr * aWeight, SEPARATION_MAX_STEP);
          const stepB = Math.min(corr * bWeight, SEPARATION_MAX_STEP);
          if (stepA > 0) {
            const pa = clampToRing(a.pos.x - ux * stepA, a.pos.z - uz * stepA, 0.74);
            a.pos.x = pa.x;
            a.pos.z = pa.z;
          }
          if (stepB > 0) {
            const pb = clampToRing(b.pos.x + ux * stepB, b.pos.z + uz * stepB, 0.74);
            b.pos.x = pb.x;
            b.pos.z = pb.z;
          }
          cancelInward(a, ux, uz, aWeight);
          cancelInward(b, -ux, -uz, bWeight);
        }
      }
      if (!any) break;
    }

    // Gait-Phase aus tatsächlicher Strecke, Blickrichtung weich nachführen
    for (const rt of this.fighters.values()) {
      if (rt.ragdoll || rt.ko) continue;
      const start = starts.get(rt.data.partyId);
      if (!start) continue;
      const dx = rt.pos.x - start.x;
      const dz = rt.pos.z - start.z;
      const dist = Math.hypot(dx, dz);

      const diff = wrapAngle(rt.targetYaw - rt.yaw);
      const turnRate =
        rt.action.type === 'move' || rt.action.type === 'hit' || rt.action.type === 'guard'
          ? 14
          : 8.5;
      const maxTurn = turnRate * dt;
      const step = Math.max(-maxTurn, Math.min(maxTurn, diff));
      rt.yaw += step;
      const g = rt.gait;
      g.turnPhase += Math.abs(step) / (Math.PI / 3);

      const actualSpeed = dist / Math.max(dt, 1e-4);
      const kSpeed = 1 - Math.exp(-dt * 22);
      g.speed += (actualSpeed - g.speed) * kSpeed;
      if (g.speed < 0.01) g.speed = 0;
      const targetBlend = clamp01((actualSpeed - 1.5) / 2.5);
      g.runBlend += (targetBlend - g.runBlend) * (1 - Math.exp(-dt * 9));

      if (dist > 1e-5) {
        const params = gaitCycleParams(actualSpeed, g.scale, g.runBlend);
        g.phase += dist / params.cycleLenWorld;
        const cos = Math.cos(rt.yaw);
        const sin = Math.sin(rt.yaw);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const dl = Math.hypot(lx, lz);
        if (dl > 1e-5) {
          const tx = lx / dl;
          const tz = lz / dl;
          const k = 1 - Math.exp(-dt * 14);
          g.dirX += (tx - g.dirX) * k;
          g.dirZ += (tz - g.dirZ) * k;
          const nd = Math.hypot(g.dirX, g.dirZ);
          if (nd > 1e-5) {
            g.dirX /= nd;
            g.dirZ /= nd;
          } else {
            g.dirX = 0;
            g.dirZ = 1;
          }
        }
      }
      g.bounce += dt * 5.2;
      const turning = actualSpeed < 0.9 && Math.abs(diff) > 0.08 ? 1 : 0;
      g.turnAmt += (turning - g.turnAmt) * (1 - Math.exp(-dt * 10));

      // Sieger schauen immer zur Kamera (Orbit)
      if (this.victory && this.victory.winnerIds.includes(rt.data.partyId)) {
        const t = this.time - this.victory.startSec;
        const angle = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
        const cx = Math.sin(angle) * 5.4;
        const cz = Math.cos(angle) * 5.4;
        rt.targetYaw = Math.atan2(cx - rt.pos.x, cz - rt.pos.z);
      }
    }
  }

  private completeTravel(rt: FighterRuntime, tr: Travel): void {
    rt.travel = null;
    rt.yHop = 0;
    rt.pos = { ...tr.to };
    switch (tr.kind) {
      case 'intro':
        rt.action = { type: 'idle', start: this.time };
        rt.actionEnd = null;
        rt.targetYaw = rt.homeYaw;
        break;
      case 'toCenter': {
        const v = this.victory;
        if (v && v.winnerIds.includes(rt.data.partyId)) {
          rt.action = { type: 'victory', start: v.startSec, template: v.template, tie: v.tie };
          rt.actionEnd = null;
          rt.targetYaw = cameraFacingYaw(rt.pos.x, rt.pos.z);
        } else {
          rt.action = { type: 'idle', start: this.time };
          rt.actionEnd = null;
        }
        break;
      }
    }
  }
}
