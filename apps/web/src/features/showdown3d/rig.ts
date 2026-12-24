import type { VictoryTemplate } from '@wk/content-schema';
import type { ShowdownMove, ShowdownReaction } from '@wk/game-logic';
import type { Appearance } from '@wk/content-schema';
import { MODEL_SCALE } from './resolve';

export type V3 = [number, number, number];

export interface JointRotations {
  pelvis: V3;
  torso: V3;
  head: V3;
  armR: V3;
  forearmR: V3;
  armL: V3;
  forearmL: V3;
  legR: V3;
  shinR: V3;
  legL: V3;
  shinL: V3;
}

export interface BodyOffset {
  /** lokale Verschiebung (vorwärts = +z, seitlich = +x), Welt wird mit Blickrichtung rotiert */
  x: number;
  y: number;
  z: number;
  /** zusätzliche Drehung um die Hochachse (z. B. Spin-Kick) */
  yaw: number;
}

export interface RigPose {
  rot: JointRotations;
  offset: BodyOffset;
  /** Fußstellung (Knöchelwinkel) für IK-Laufanimationen; fehlt bei FK-Clips */
  footR?: V3;
  footL?: V3;
}

export const JOINT_NAMES: ReadonlyArray<keyof JointRotations> = [
  'pelvis',
  'torso',
  'head',
  'armR',
  'forearmR',
  'armL',
  'forearmL',
  'legR',
  'shinR',
  'legL',
  'shinL',
];

/** Skelett-Maße in Weltkoordinaten (vor Höhen-Skalierung). */
export const RIG_DIMS = {
  pelvisY: 0.62,
  headPivotY: 0.52,
  headCenterY: 0.13,
  headRadius: 0.31,
  shoulderX: 0.27,
  shoulderY: 0.4,
  upperArmLen: 0.25,
  forearmLen: 0.24,
  gloveY: -0.27,
  hipX: 0.12,
  thighLen: 0.27,
  shinLen: 0.29,
  shoeY: -0.27,
  /** Knöchelhöhe über dem Boden (Modell-Einheiten) */
  ankleY: 0.064,
  hipZ: 0.02,
} as const;

export const DEG = Math.PI / 180;

/** Breitenfaktor der Figur je Build (identisch zu Caricature). */
export const BUILD_WIDTH = { slim: 0.88, average: 1, broad: 1.18 } as const;

/* ------------------------------------------------------------------ */
/* Körpermaße & Abstände (Separation im Ring)                          */
/* ------------------------------------------------------------------ */

/**
 * Maximaler Vorwärts-Versatz (Modell-Einheiten, +Z) je Schlagclip. Die Clips
 * stammen aus einer Zeit, in der die Figuren fast aufeinanderstanden; mit
 * korrektem Körperabstand würden große Ausfallschritte (v. a. Body-Slam) den
 * ganzen Körper in den Gegner schieben. Der Lunge wird daher auf ein Maß
 * begrenzt, das die Reichweite der Arme/Beine ausfüllt statt die Figur
 * hineinzuziehen.
 */
export const MOVE_LUNGE_LIMIT: Record<ShowdownMove, number> = {
  jab: 0.16,
  hook: 0.16,
  uppercut: 0.16,
  kick: 0.16,
  spin_kick: 0.16,
  body_slam: 0.26,
  roundhouse: 0.18,
  backflip_kick: 0.16,
  flying_knee: 0.22,
  spinning_backfist: 0.18,
  dropkick: 0.28,
  superman_punch: 0.3,
  suplex: 0.26,
};

/**
 * Sicherheitsabstand zwischen zwei stehenden Figuren (Weltmeter). Die Figuren
 * haben große Köpfe/breite Schultern; ohne Luft dazwischen wirken sie beim
 * Kreuzen/Anlaufen wie aneinandergeklebt.
 */
export const SEPARATION_MARGIN = 0.24;

export interface FighterMetrics {
  /** Modell-Skalierung in Welt (Höhe × Grundskalierung) */
  scale: number;
  /** Breitenfaktor des Builds */
  width: number;
  /** Körperradius (Kopf/Schultern) für die Separation stehender Figuren */
  radius: number;
  /** Vorwärts-Halbtiefe des Rumpfs (Trefferfläche) */
  torsoDepth: number;
}

export function fighterMetrics(app: Pick<Appearance, 'height' | 'build'>): FighterMetrics {
  const scale = (app.height || 1) * MODEL_SCALE;
  const width = BUILD_WIDTH[app.build] ?? 1;
  // Kopf (0.31) bzw. Schulter + Oberarm (0.27·w + 0.085) – größtes Quermaß.
  const radius = Math.max(RIG_DIMS.headRadius, RIG_DIMS.shoulderX * width + 0.085) * scale;
  const torsoDepth = 0.19 * scale;
  return { scale, width, radius, torsoDepth };
}

export function minFighterSeparation(a: FighterMetrics, b: FighterMetrics): number {
  return a.radius + b.radius + SEPARATION_MARGIN;
}

/** Vorwärts-Versatz (Lunge) eines Angriffs in Weltmetern. */
export function moveLungeMeters(move: ShowdownMove, m: FighterMetrics): number {
  return MOVE_LUNGE_LIMIT[move] * m.scale;
}

/**
 * Maximale Vorwärts-Auslage (Modell-Einheiten bei Build average) der
 * Schlagpose inkl. begrenzter Lunge – gemessen per FK an den Clips in moves.ts.
 */
const MOVE_STRIKE_FRONT_MODEL: Record<ShowdownMove, number> = {
  jab: 0.963,
  hook: 0.988,
  uppercut: 1.007,
  kick: 0.854,
  spin_kick: 0.87,
  body_slam: 0.98,
  roundhouse: 1.0,
  backflip_kick: 0.98,
  flying_knee: 0.98,
  spinning_backfist: 1.0,
  dropkick: 1.02,
  superman_punch: 1.06,
  suplex: 0.99,
};

/** Weitester Körperpunkt des Angriffs (Handschuh/Fuß) in Weltmetern ab Wurzel. */
export function strikeFrontMeters(move: ShowdownMove, m: FighterMetrics): number {
  const punch =
    move === 'jab' ||
    move === 'hook' ||
    move === 'uppercut' ||
    move === 'spinning_backfist' ||
    move === 'superman_punch';
  const widthFactor = punch ? 1 + 0.14 * (m.width - 1) : 1;
  return MOVE_STRIKE_FRONT_MODEL[move] * m.scale * widthFactor;
}

/**
 * Abstand der Wurzeln (rt.pos) beim Anlaufen: Der Angreifer steht so, dass
 * sein weitester Körperpunkt beim Treffer die Rumpffläche des Gegners berührt
 * – Schläge landen mit ausgestrecktem Arm/Bein, nicht im Körper.
 */
export function strikeDistance(
  attacker: FighterMetrics,
  target: FighterMetrics,
  move: ShowdownMove,
): number {
  const touch = strikeFrontMeters(move, attacker) + target.torsoDepth;
  const bodyGap = moveLungeMeters(move, attacker) + minFighterSeparation(attacker, target);
  return Math.max(touch, bodyGap);
}

/** Abstand für gleichzeitige Schläge (Clash): Fäuste treffen sich in der Mitte. */
export function clashDistance(
  a: FighterMetrics,
  b: FighterMetrics,
  moveA: ShowdownMove,
  moveB: ShowdownMove,
): number {
  const reachSum = strikeFrontMeters(moveA, a) + strikeFrontMeters(moveB, b);
  const bodyGap =
    moveLungeMeters(moveA, a) + moveLungeMeters(moveB, b) + minFighterSeparation(a, b);
  return Math.max(bodyGap, reachSum * 0.94);
}

/** Freiraum um ein liegendes Ragdoll (Weltmeter ab Becken). */
export function ragdollClearance(app: Pick<Appearance, 'height' | 'build'>): number {
  return 0.6 * fighterMetrics(app).scale;
}

/**
 * Effektiver Radius eines liegenden Ragdolls um das Becken für Flug-/Tumble-
 * Bahnen und Requisiten-Abstände (Weltmeter). Der Körper ist ausgestreckt
 * etwa 1,4 m lang; 0,95 × Skalierung deckt Rumpf, Kopf und Beine grob ab,
 * ohne den halben Ring zu sperren.
 */
export function ragdollBodyRadius(app: Pick<Appearance, 'height' | 'build'>): number {
  return 0.95 * fighterMetrics(app).scale;
}

/* ------------------------------------------------------------------ */
/* Ring-Geometrie & Hindernisse (Kollisions-/Kamera-Absicherung)       */
/* ------------------------------------------------------------------ */

/** Sichtbare Ringseile (Mitte) und ihre Dicke (Weltmeter). */
export const RING_ROPE_HALF = 4.45;
export const RING_ROPE_RADIUS = 0.045;
/** Eckpfosten des Rings (Position in der Ringebene). */
export const RING_POST_HALF = 4.45;
export const RING_POST_RADIUS = 0.15;
export const RING_POST_HEIGHT = 1.6;
export const RING_POST_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [-RING_POST_HALF, -RING_POST_HALF],
  [RING_POST_HALF, -RING_POST_HALF],
  [RING_POST_HALF, RING_POST_HALF],
  [-RING_POST_HALF, RING_POST_HALF],
];

/** Maximaler radialer Abstand, den stehende Figuren einnehmen (clampToRing 0.74). */
export const RING_STAND_RADIUS = 4.5 - 0.74;

export interface RingObstacle {
  x: number;
  z: number;
  r: number;
}

/**
 * Kinematischer Kapsel-Collider einer stehenden Figur (Weltmeter).
 * Rapier-Kapsel: Gesamthöhe = 2·halfHeight + 2·radius, Mittelpunkt centerY.
 */
export interface StandingColliderDims {
  radius: number;
  halfHeight: number;
  centerY: number;
  height: number;
  topY: number;
}

export function standingColliderDims(
  app: Pick<Appearance, 'height' | 'build'>,
): StandingColliderDims {
  const m = fighterMetrics(app);
  const radius = m.radius;
  const height = 1.86 * m.scale;
  const halfHeight = Math.max(0.05, height / 2 - radius);
  const centerY = height / 2;
  return { radius, halfHeight, centerY, height, topY: height };
}

/**
 * Schnittweite eines Strahls (Punkt + t·Richtung) mit einem Kreis.
 * Liefert die Eintrittsdistanz ≥ 0 oder null, wenn der Strahl nicht trifft.
 * Startet der Punkt bereits im Kreis, wird 0 geliefert.
 */
export function rayCircleDistance(
  px: number,
  pz: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  radius: number,
): number | null {
  const ox = px - cx;
  const oz = pz - cz;
  const c = ox * ox + oz * oz - radius * radius;
  if (c <= 0) return 0;
  const b = ox * dx + oz * dz;
  if (b >= 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  return Math.max(0, -b - Math.sqrt(disc));
}

/**
 * Freie Wegstrecke einer Kugel/eines Körpers (Radius `radius`) entlang einer
 * geraden Bahn bis zum ersten Hindernis oder bis `maxDist`.
 * `obstacles` enthalten bereits die reinen Hindernisradien.
 */
export function freePathDistance(
  x: number,
  z: number,
  dx: number,
  dz: number,
  maxDist: number,
  radius: number,
  obstacles: ReadonlyArray<RingObstacle>,
): number {
  let best = Math.max(0, maxDist);
  for (const o of obstacles) {
    const hit = rayCircleDistance(x, z, dx, dz, o.x, o.z, o.r + radius);
    if (hit !== null && hit < best) best = hit;
  }
  return best;
}

/** Abstand bis zur Ringgrenze (Kreisradius, den stehende Figuren nicht überschreiten). */
export function ringBoundaryDistance(
  x: number,
  z: number,
  dx: number,
  dz: number,
  maxDist: number,
  maxRadius = RING_STAND_RADIUS,
): number {
  const r = Math.hypot(x, z);
  if (r >= maxRadius) return 0;
  // |p + t d| = maxRadius (d ist Einheitsvektor)
  const b = x * dx + z * dz;
  const c = r * r - maxRadius * maxRadius;
  const disc = b * b - c;
  if (disc <= 0) return Math.max(0, maxDist);
  const t = -b + Math.sqrt(disc);
  return Math.max(0, Math.min(maxDist, t));
}

/** Hindernisse der Pfosten (plus optional liegende Ragdolls/Figuren). */
export function ringPostObstacles(extraRadius = 0): RingObstacle[] {
  return RING_POST_POSITIONS.map(([x, z]) => ({
    x,
    z,
    r: RING_POST_RADIUS + extraRadius,
  }));
}

function v3(x = 0, y = 0, z = 0): V3 {
  return [x, y, z];
}

/** Boxer-Grundhaltung: Fäuste oben, Knie leicht gebeugt. */
export function baseGuardPose(): RigPose {
  return {
    rot: {
      pelvis: v3(0, 0, 0),
      torso: v3(0.06, -0.18, 0),
      head: v3(-0.02, 0.18, 0),
      armR: v3(-1.0, 0.06, 0.34),
      forearmR: v3(-1.55, 0, 0.12),
      armL: v3(-1.08, -0.06, -0.38),
      forearmL: v3(-1.45, 0, -0.12),
      legR: v3(-0.14, 0.05, 0.12),
      shinR: v3(0.24, 0, 0),
      legL: v3(0.08, -0.05, -0.12),
      shinL: v3(0.2, 0, 0),
    },
    offset: { x: 0, y: 0, z: 0, yaw: 0 },
  };
}

export function clonePose(p: RigPose): RigPose {
  return {
    rot: {
      pelvis: [...p.rot.pelvis] as V3,
      torso: [...p.rot.torso] as V3,
      head: [...p.rot.head] as V3,
      armR: [...p.rot.armR] as V3,
      forearmR: [...p.rot.forearmR] as V3,
      armL: [...p.rot.armL] as V3,
      forearmL: [...p.rot.forearmL] as V3,
      legR: [...p.rot.legR] as V3,
      shinR: [...p.rot.shinR] as V3,
      legL: [...p.rot.legL] as V3,
      shinL: [...p.rot.shinL] as V3,
    },
    offset: { ...p.offset },
    ...(p.footR ? { footR: [...p.footR] as V3 } : {}),
    ...(p.footL ? { footL: [...p.footL] as V3 } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Easing                                                              */
/* ------------------------------------------------------------------ */

export const easeInOut = (u: number): number =>
  u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
export const easeOut = (u: number): number => 1 - Math.pow(1 - u, 3);
export const easeIn = (u: number): number => u * u * u;
export const easeOutBack = (u: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/* ------------------------------------------------------------------ */
/* Bein-IK (Fußkontakt)                                                */
/* ------------------------------------------------------------------ */

/** Ziel für einen Fuß in Wurzel-lokalen Modell-Einheiten (Knöchelposition). */
export interface FootTarget {
  x: number;
  y: number;
  z: number;
  /** Fußneigung (Toe down positiv, Radiant) */
  pitch?: number;
}

export interface LegSolve {
  thigh: V3;
  shin: V3;
  foot: V3;
}

const LEG_L1 = RIG_DIMS.thighLen;
const LEG_L2 = RIG_DIMS.shinLen;

/**
 * Analytische Zwei-Gelenk-IK in der Sagittalebene: Bein geht vom Hüftgelenk
 * (lokal y = pelvisY, z = hipZ) zum Fußziel. Knie beugt nur nach hinten
 * (positiver shin-Winkel); der Fuß wird so gedreht, dass die Sohle flach bleibt
 * (`pitch` dreht zusätzlich um die Fußachse).
 */
export function solveLegIK(hipX: number, target: FootTarget): LegSolve {
  const hipY = RIG_DIMS.pelvisY;
  const hipZ = RIG_DIMS.hipZ;
  const dx = target.x - hipX;
  const dy = target.y - hipY;
  const dz = target.z - hipZ;
  const planar = Math.hypot(dy, dz);
  const maxReach = LEG_L1 + LEG_L2 - 0.002;
  const d = Math.min(maxReach, Math.max(0.07, planar));
  // Law of cosines: Kniebeuge k (0 = gestreckt)
  const cosK = (d * d - LEG_L1 * LEG_L1 - LEG_L2 * LEG_L2) / (2 * LEG_L1 * LEG_L2);
  const knee = Math.acos(Math.max(-1, Math.min(1, cosK)));
  const aTotal = Math.atan2(-dz, -dy);
  const alpha = Math.atan2(LEG_L2 * Math.sin(knee), LEG_L1 + LEG_L2 * Math.cos(knee));
  const thigh = aTotal - alpha;
  // Seitliches Aufspreizen des Beins (Hüfte → Fußziel)
  const splay = Math.atan2(dx, Math.max(0.14, -dy));
  const foot = -(thigh + knee) + (target.pitch ?? 0);
  return {
    thigh: [thigh, 0, splay],
    shin: [knee, 0, 0],
    foot: [foot, 0, 0],
  };
}

/** Setzt IK-Beinwinkel + Fußwinkel in eine Pose. */
export function applyLegTargets(pose: RigPose, left: FootTarget, right: FootTarget, hipX: number): void {
  const r = solveLegIK(hipX, right);
  const l = solveLegIK(-hipX, left);
  pose.rot.legR = r.thigh;
  pose.rot.shinR = r.shin;
  pose.footR = r.foot;
  pose.rot.legL = l.thigh;
  pose.rot.shinL = l.shin;
  pose.footL = l.foot;
}

/* ------------------------------------------------------------------ */
/* Prozedurale Grundhaltungen                                          */
/* ------------------------------------------------------------------ */

/** Idle-Boxen: Wippen auf den Fußballen, Fäuste kreisen, Schultern federn. */
export function idlePose(t: number, phase = 0): RigPose {
  const p = baseGuardPose();
  const bob = Math.sin(t * 3.4 + phase);
  const sway = Math.sin(t * 1.7 + phase * 0.7);
  const foot = Math.sin(t * 3.4 + phase);
  p.offset.y = -0.015 + bob * 0.028;
  p.offset.x = sway * 0.035;
  p.rot.pelvis[1] = sway * 0.08;
  p.rot.torso[1] = -0.18 + sway * 0.14;
  p.rot.torso[0] = 0.06 + bob * 0.035;
  p.rot.torso[2] = sway * 0.05;
  p.rot.head[1] = 0.16 - sway * 0.1;
  p.rot.head[2] = -sway * 0.04;
  p.rot.armR[0] += bob * 0.09;
  p.rot.armR[2] += bob * 0.04;
  p.rot.forearmR[0] += -bob * 0.07;
  p.rot.armL[0] += -bob * 0.09;
  p.rot.armL[2] -= bob * 0.04;
  p.rot.forearmL[0] += bob * 0.07;
  p.rot.legR[0] += foot * 0.05;
  p.rot.legL[0] -= foot * 0.05;
  p.rot.shinR[0] += Math.max(0, -foot) * 0.08;
  p.rot.shinL[0] += Math.max(0, foot) * 0.08;
  return p;
}

/** Laufen/Anlaufen mit Armen und Stampfen. */
export function runPose(t: number, phase = 0): RigPose {
  const p = baseGuardPose();
  const s = t * 10.5 + phase;
  const swing = Math.sin(s);
  const bob = Math.abs(Math.cos(s));
  p.offset.y = bob * 0.07 - 0.02;
  p.rot.pelvis[0] = 0.06;
  p.rot.torso[0] = 0.22;
  p.rot.torso[1] = swing * 0.24;
  p.rot.torso[2] = -swing * 0.05;
  p.rot.head[0] = -0.14;
  p.rot.head[1] = -swing * 0.16;
  p.rot.legR[0] = -0.15 + swing * 0.85;
  p.rot.legL[0] = -0.15 - swing * 0.85;
  p.rot.shinR[0] = 0.3 + Math.max(0, -Math.sin(s - 0.5)) * 1.0;
  p.rot.shinL[0] = 0.3 + Math.max(0, Math.sin(s - 0.5)) * 1.0;
  p.rot.armR[0] = -0.85 - swing * 0.55;
  p.rot.armL[0] = -0.85 + swing * 0.55;
  p.rot.armR[2] = 0.28;
  p.rot.armL[2] = -0.28;
  p.rot.forearmR[0] = -1.45 + swing * 0.2;
  p.rot.forearmL[0] = -1.45 - swing * 0.2;
  return p;
}

/** Deckung: Fäuste vors Gesicht, leicht geduckt. */
export function guardPose(t: number): RigPose {
  const p = baseGuardPose();
  const tremble = Math.sin(t * 24) * 0.012;
  p.offset.y = -0.07;
  p.rot.pelvis[0] = 0.05;
  p.rot.torso[0] = 0.16;
  p.rot.torso[1] = -0.08;
  p.rot.head[0] = 0.1;
  p.rot.armR[0] = -1.42 + tremble;
  p.rot.armR[2] = 0.06;
  p.rot.forearmR[0] = -2.1;
  p.rot.armL[0] = -1.42 - tremble;
  p.rot.armL[2] = -0.06;
  p.rot.forearmL[0] = -2.1;
  p.rot.legR[0] = -0.3;
  p.rot.legL[0] = -0.14;
  p.rot.shinR[0] = 0.5;
  p.rot.shinL[0] = 0.42;
  return p;
}

/** Zwischen zwei Posen interpolieren (für Reaktions-/Aufsteh-Clips). */
export function lerpPose(a: RigPose, b: RigPose, u: number): RigPose {
  const out = clonePose(a);
  for (const joint of JOINT_NAMES) {
    const ka = a.rot[joint];
    const kb = b.rot[joint];
    const o = out.rot[joint];
    o[0] = lerp(ka[0], kb[0], u);
    o[1] = lerp(ka[1], kb[1], u);
    o[2] = lerp(ka[2], kb[2], u);
  }
  out.offset.x = lerp(a.offset.x, b.offset.x, u);
  out.offset.y = lerp(a.offset.y, b.offset.y, u);
  out.offset.z = lerp(a.offset.z, b.offset.z, u);
  out.offset.yaw = lerp(a.offset.yaw, b.offset.yaw, u);
  if (a.footR || b.footR) {
    const ar = a.footR ?? [0, 0, 0];
    const br = b.footR ?? [0, 0, 0];
    out.footR = [lerp(ar[0], br[0], u), lerp(ar[1], br[1], u), lerp(ar[2], br[2], u)];
  }
  if (a.footL || b.footL) {
    const al = a.footL ?? [0, 0, 0];
    const bl = b.footL ?? [0, 0, 0];
    out.footL = [lerp(al[0], bl[0], u), lerp(al[1], bl[1], u), lerp(al[2], bl[2], u)];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Animations-Aktion (Stage → Rig)                                     */
/* ------------------------------------------------------------------ */

export type ActionType =
  | 'hidden'
  | 'idle'
  | 'run'
  | 'move'
  | 'hit'
  | 'guard'
  | 'dodge'
  | 'down'
  | 'getup'
  | 'tie'
  | 'cheer'
  | 'victory'
  | 'triumph'
  | 'taunt';

export interface AnimAction {
  type: ActionType;
  /** Startzeit auf der Animationsuhr (Sekunden) */
  start: number;
  move?: ShowdownMove;
  reaction?: ShowdownReaction;
  /** Variante einer Aktion (z. B. Rückwärts-Salto beim Ausweichen) */
  variant?: 'step' | 'backflip';
  /** Sieger-Template (bei type === 'victory') */
  template?: VictoryTemplate;
  /** Gleichstand: beide tanzen synchron */
  tie?: boolean;
  /** optionale Gesamtdauer, danach automatisch zurück zu idle */
  duration?: number;
  /** Startverzögerung (z. B. Intro-Staffelung) */
  delay?: number;
  /** bei Sprung-/Einlaufbahnen: Bogenhöhe */
  hop?: number;
}
