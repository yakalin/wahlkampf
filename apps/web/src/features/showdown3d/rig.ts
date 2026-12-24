import type { VictoryTemplate } from '@wk/content-schema';
import type { ShowdownMove, ShowdownReaction } from '@wk/game-logic';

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
  shinLen: 0.26,
  shoeY: -0.27,
} as const;

export const DEG = Math.PI / 180;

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
  | 'triumph';

export interface AnimAction {
  type: ActionType;
  /** Startzeit auf der Animationsuhr (Sekunden) */
  start: number;
  move?: ShowdownMove;
  reaction?: ShowdownReaction;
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
