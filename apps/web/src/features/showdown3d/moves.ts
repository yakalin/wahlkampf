import type { VictoryTemplate } from '@wk/content-schema';
import type { ShowdownMove, ShowdownReaction } from '@wk/game-logic';
import {
  baseGuardPose,
  clamp01,
  clonePose,
  easeInOut,
  easeOut,
  easeOutBack,
  guardPose,
  idlePose,
  lerp,
  lerpPose,
  runPose,
  type AnimAction,
  type BodyOffset,
  type JointRotations,
  type RigPose,
  type V3,
} from './rig';

/* ------------------------------------------------------------------ */
/* Keyframe-Engine                                                     */
/* ------------------------------------------------------------------ */

interface PoseSpec {
  rot?: Partial<Record<keyof JointRotations, V3>>;
  offset?: Partial<BodyOffset>;
}

interface Key {
  t: number;
  pose: RigPose;
}

export interface MoveClip {
  duration: number;
  /** Zeitpunkt des Treffers im Clip (Sekunden) */
  hit: number;
  keys: Key[];
}

function resolvePose(spec?: PoseSpec): RigPose {
  const pose = clonePose(baseGuardPose());
  if (spec?.rot) {
    for (const [joint, value] of Object.entries(spec.rot)) {
      if (value) pose.rot[joint as keyof JointRotations] = [...value] as V3;
    }
  }
  if (spec?.offset) {
    pose.offset = { ...pose.offset, ...spec.offset };
  }
  return pose;
}

function buildClip(
  duration: number,
  hit: number,
  raw: Array<[number, PoseSpec | undefined]>,
): MoveClip {
  const keys: Key[] = raw.map(([t, spec]) => ({ t, pose: resolvePose(spec) }));
  return { duration, hit, keys };
}

function sampleKeys(keys: Key[], t: number): RigPose {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (!first || !last) return baseGuardPose();
  if (t <= first.t) return clonePose(first.pose);
  if (t >= last.t) return clonePose(last.pose);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (!a || !b) continue;
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const u = span <= 0 ? 1 : (t - a.t) / span;
      return lerpPose(a.pose, b.pose, easeInOut(clamp01(u)));
    }
  }
  return clonePose(last.pose);
}

/* ------------------------------------------------------------------ */
/* Angriffs-Clips (gleicher Umfang/Timing-Struktur für alle)           */
/* ------------------------------------------------------------------ */

const JAB = buildClip(0.52, 0.15, [
  [0, undefined],
  [
    0.07,
    {
      rot: { torso: [0.03, 0.05, 0], armR: [-0.65, 0.1, 0.42], forearmR: [-1.95, 0, 0.15] },
      offset: { z: -0.05 },
    },
  ],
  [
    0.16,
    {
      rot: {
        torso: [0.14, -0.62, 0],
        head: [0.0, 0.5, 0],
        armR: [-1.62, 0.05, 0.02],
        forearmR: [-0.06, 0, 0],
        armL: [-1.15, 0, -0.5],
        forearmL: [-1.8, 0, -0.15],
        legR: [-0.38, 0.05, 0.1],
        shinR: [0.3, 0, 0],
        legL: [0.18, -0.05, -0.12],
      },
      offset: { z: 0.28, y: -0.02 },
    },
  ],
  [
    0.25,
    {
      rot: {
        torso: [0.12, -0.7, 0],
        head: [0.0, 0.55, 0],
        armR: [-1.68, 0.05, 0],
        forearmR: [-0.04, 0, 0],
        armL: [-1.15, 0, -0.5],
        forearmL: [-1.8, 0, -0.15],
        legR: [-0.38, 0.05, 0.1],
        shinR: [0.3, 0, 0],
        legL: [0.18, -0.05, -0.12],
      },
      offset: { z: 0.3, y: -0.02 },
    },
  ],
  [
    0.38,
    {
      rot: {
        torso: [0.06, -0.25, 0],
        head: [-0.02, 0.24, 0],
        armR: [-1.1, 0.06, 0.3],
        forearmR: [-1.3, 0, 0.1],
      },
      offset: { z: 0.05 },
    },
  ],
  [0.52, undefined],
]);

const HOOK = buildClip(0.68, 0.24, [
  [0, undefined],
  [
    0.1,
    {
      rot: {
        torso: [0.05, 0.32, 0],
        head: [-0.02, 0.05, 0],
        armR: [-0.85, 0.2, 1.05],
        forearmR: [-1.35, 0, 0.35],
        forearmL: [-1.5, 0, -0.2],
      },
      offset: { x: 0.05, y: -0.03, z: -0.04 },
    },
  ],
  [
    0.24,
    {
      rot: {
        pelvis: [0, -0.12, 0],
        torso: [0.1, -0.72, -0.1],
        head: [0, 0.55, 0],
        armR: [-1.3, 0.15, 0.9],
        forearmR: [-1.25, 0, 0.15],
        armL: [-1.0, 0, -0.55],
        forearmL: [-1.75, 0, -0.2],
      },
      offset: { x: -0.08, y: -0.01, z: 0.26 },
    },
  ],
  [
    0.38,
    {
      rot: {
        pelvis: [0, -0.2, 0],
        torso: [0.12, -0.95, -0.12],
        head: [0, 0.62, 0],
        armR: [-1.45, 0.1, -0.15],
        forearmR: [-1.45, 0, -0.2],
        armL: [-0.9, -0.1, -0.45],
        forearmL: [-1.7, 0, -0.2],
      },
      offset: { x: -0.12, z: 0.22 },
    },
  ],
  [
    0.54,
    {
      rot: {
        torso: [0.06, -0.35, 0],
        head: [-0.02, 0.3, 0],
        armR: [-1.1, 0.1, 0.5],
        forearmR: [-1.4, 0, 0.1],
      },
      offset: { x: -0.03, z: 0.04 },
    },
  ],
  [0.68, undefined],
]);

const UPPERCUT = buildClip(0.72, 0.28, [
  [0, undefined],
  [
    0.15,
    {
      rot: {
        pelvis: [0.12, 0, 0],
        torso: [0.42, 0.3, 0],
        head: [-0.16, 0.18, 0],
        armR: [-0.35, 0.05, 0.3],
        forearmR: [-1.9, 0, 0.1],
        armL: [-0.6, 0, -0.45],
        forearmL: [-1.8, 0, -0.1],
        legR: [-0.55, 0.05, 0.14],
        shinR: [0.95, 0, 0],
        legL: [-0.35, -0.05, -0.14],
        shinL: [0.85, 0, 0],
      },
      offset: { y: -0.2, z: 0.06 },
    },
  ],
  [
    0.29,
    {
      rot: {
        torso: [-0.28, -0.42, 0.05],
        head: [-0.25, 0.3, 0],
        armR: [-2.55, 0.05, 0.12],
        forearmR: [-0.55, 0, 0.05],
        armL: [-0.9, -0.1, -0.5],
        forearmL: [-1.35, 0, -0.15],
        legR: [-0.05, 0.05, 0.12],
        shinR: [0.1, 0, 0],
        legL: [0.1, -0.05, -0.12],
        shinL: [0.08, 0, 0],
      },
      offset: { y: 0.2, z: 0.22 },
    },
  ],
  [
    0.44,
    {
      rot: {
        torso: [-0.2, -0.3, 0],
        head: [-0.2, 0.2, 0],
        armR: [-2.75, 0.05, 0.1],
        forearmR: [-0.35, 0, 0],
        armL: [-0.9, -0.1, -0.5],
        forearmL: [-1.35, 0, -0.15],
        legR: [-0.05, 0.05, 0.12],
        shinR: [0.1, 0, 0],
        legL: [0.1, -0.05, -0.12],
        shinL: [0.08, 0, 0],
      },
      offset: { y: 0.15, z: 0.15 },
    },
  ],
  [
    0.6,
    {
      rot: {
        torso: [0.16, -0.1, 0],
        head: [-0.02, 0.16, 0],
        armR: [-1.2, 0.06, 0.3],
        forearmR: [-1.5, 0, 0.1],
        legR: [-0.35, 0.05, 0.14],
        shinR: [0.55, 0, 0],
        shinL: [0.45, 0, 0],
      },
      offset: { y: -0.06, z: 0.05 },
    },
  ],
  [0.72, undefined],
]);

const KICK = buildClip(0.72, 0.27, [
  [0, undefined],
  [
    0.1,
    {
      rot: {
        torso: [0.14, 0.05, 0],
        legR: [0.32, 0.05, 0.1],
        shinR: [0.75, 0, 0],
        armR: [-0.9, 0.05, 0.55],
        armL: [-1.0, -0.05, -0.55],
      },
      offset: { y: -0.03, z: -0.03 },
    },
  ],
  [
    0.27,
    {
      rot: {
        torso: [-0.3, -0.15, 0.06],
        head: [0.12, -0.05, 0],
        legR: [-1.62, 0.05, 0.08],
        shinR: [0.04, 0, 0],
        legL: [0.12, -0.05, -0.14],
        shinL: [0.16, 0, 0],
        armR: [-0.7, 0.1, 1.15],
        forearmR: [-1.5, 0, 0.2],
        armL: [-0.8, -0.1, -1.05],
        forearmL: [-1.45, 0, -0.2],
      },
      offset: { y: 0.08, z: 0.2 },
    },
  ],
  [
    0.44,
    {
      rot: {
        torso: [-0.18, -0.1, 0],
        head: [0.06, 0, 0],
        legR: [-1.35, 0.05, 0.06],
        shinR: [0.12, 0, 0],
        legL: [0.12, -0.05, -0.14],
        shinL: [0.16, 0, 0],
        armR: [-0.75, 0.1, 0.9],
        forearmR: [-1.5, 0, 0.2],
        armL: [-0.85, -0.1, -0.85],
        forearmL: [-1.45, 0, -0.2],
      },
      offset: { y: 0.04, z: 0.16 },
    },
  ],
  [
    0.58,
    {
      rot: {
        torso: [0.08, -0.12, 0],
        head: [-0.02, 0.12, 0],
        legR: [-0.5, 0.05, 0.12],
        shinR: [0.55, 0, 0],
      },
      offset: { z: 0.04 },
    },
  ],
  [0.72, undefined],
]);

const SPIN_KICK = buildClip(0.9, 0.4, [
  [0, undefined],
  [
    0.1,
    {
      rot: {
        torso: [0.08, 0.55, 0],
        armR: [-0.85, 0.15, 1.1],
        armL: [-0.9, -0.15, -1.1],
        legR: [-0.2, 0.05, 0.1],
        shinR: [0.4, 0, 0],
      },
      offset: { yaw: -0.35, y: -0.03 },
    },
  ],
  [
    0.24,
    {
      rot: {
        torso: [0.0, -0.2, 0],
        armR: [-0.8, 0.15, 1.2],
        forearmR: [-1.3, 0, 0.2],
        armL: [-0.85, -0.15, -1.2],
        forearmL: [-1.3, 0, -0.2],
        legR: [-0.85, 0.05, 0.55],
        shinR: [0.45, 0, 0],
        legL: [0.02, -0.05, -0.16],
        shinL: [0.3, 0, 0],
      },
      offset: { yaw: 1.8, y: 0.1, z: 0.05 },
    },
  ],
  [
    0.4,
    {
      rot: {
        torso: [-0.22, -0.35, 0],
        head: [0.05, 0.3, 0],
        armR: [-0.6, 0.1, 1.35],
        forearmR: [-1.2, 0, 0.2],
        armL: [-0.75, -0.1, -1.3],
        forearmL: [-1.2, 0, -0.2],
        legR: [-1.35, 0.05, 0.55],
        shinR: [0.02, 0, 0],
        legL: [-0.05, -0.05, -0.26],
        shinL: [0.35, 0, 0],
      },
      offset: { yaw: 3.8, y: 0.16, z: 0.12, x: 0.1 },
    },
  ],
  [
    0.52,
    {
      rot: {
        torso: [-0.05, -0.15, 0],
        armR: [-0.75, 0.1, 0.95],
        forearmR: [-1.35, 0, 0.15],
        armL: [-0.8, -0.1, -0.9],
        forearmL: [-1.35, 0, -0.15],
        legR: [-1.0, 0.05, 0.3],
        shinR: [0.3, 0, 0],
        legL: [-0.1, -0.05, -0.2],
        shinL: [0.4, 0, 0],
      },
      offset: { yaw: 5.0, y: 0.08, z: 0.06, x: 0.05 },
    },
  ],
  [
    0.64,
    {
      rot: {
        torso: [0.08, 0.05, 0],
        armR: [-1.0, 0.06, 0.4],
        forearmR: [-1.5, 0, 0.12],
        armL: [-1.05, -0.06, -0.42],
        forearmL: [-1.5, 0, -0.12],
        legR: [-0.3, 0.05, 0.14],
        shinR: [0.45, 0, 0],
        legL: [-0.1, -0.05, -0.14],
        shinL: [0.4, 0, 0],
      },
      offset: { yaw: 6.283, y: 0.02, z: 0.02 },
    },
  ],
  [0.78, { offset: { yaw: 6.283 } }],
  [0.9, { offset: { yaw: 6.283 } }],
]);

const BODY_SLAM = buildClip(1.0, 0.48, [
  [0, undefined],
  [
    0.14,
    {
      rot: {
        torso: [0.38, 0, 0],
        head: [-0.15, 0, 0],
        armR: [0.35, 0, 0.5],
        forearmR: [-0.35, 0, 0.1],
        armL: [0.35, 0, -0.5],
        forearmL: [-0.35, 0, -0.1],
        legR: [-0.55, 0.05, 0.14],
        shinR: [0.95, 0, 0],
        legL: [-0.45, -0.05, -0.14],
        shinL: [0.9, 0, 0],
      },
      offset: { y: -0.16, z: -0.06 },
    },
  ],
  [
    0.3,
    {
      rot: {
        torso: [-0.22, 0, 0],
        head: [-0.1, 0, 0],
        armR: [-2.2, 0, 0.45],
        forearmR: [-1.0, 0, 0.1],
        armL: [-2.2, 0, -0.45],
        forearmL: [-1.0, 0, -0.1],
        legR: [-1.0, 0.05, 0.14],
        shinR: [1.35, 0, 0],
        legL: [-0.85, -0.05, -0.14],
        shinL: [1.3, 0, 0],
      },
      offset: { y: 0.55, z: 0.3 },
    },
  ],
  [
    0.48,
    {
      rot: {
        torso: [1.25, 0, 0],
        head: [-0.55, 0, 0],
        armR: [-2.8, 0, 0.28],
        forearmR: [-0.15, 0, 0],
        armL: [-2.8, 0, -0.28],
        forearmL: [-0.15, 0, 0],
        legR: [0.45, 0.05, 0.16],
        shinR: [0.25, 0, 0],
        legL: [0.3, -0.05, -0.16],
        shinL: [0.3, 0, 0],
      },
      offset: { y: 0.16, z: 0.78 },
    },
  ],
  [
    0.64,
    {
      rot: {
        torso: [0.85, 0, 0],
        head: [-0.3, 0, 0],
        armR: [-1.9, 0, 0.5],
        forearmR: [-0.9, 0, 0.1],
        armL: [-1.9, 0, -0.5],
        forearmL: [-0.9, 0, -0.1],
        legR: [-0.75, 0.05, 0.14],
        shinR: [1.0, 0, 0],
        legL: [-0.65, -0.05, -0.14],
        shinL: [0.9, 0, 0],
      },
      offset: { y: 0.02, z: 0.68 },
    },
  ],
  [
    0.82,
    {
      rot: {
        torso: [0.25, 0, 0],
        head: [-0.05, 0, 0],
        legR: [-0.4, 0.05, 0.14],
        shinR: [0.65, 0, 0],
        legL: [-0.32, -0.05, -0.14],
        shinL: [0.6, 0, 0],
      },
      offset: { y: -0.04, z: 0.32 },
    },
  ],
  [1.0, undefined],
]);

export const CLIPS: Record<ShowdownMove, MoveClip> = {
  jab: JAB,
  hook: HOOK,
  uppercut: UPPERCUT,
  kick: KICK,
  spin_kick: SPIN_KICK,
  body_slam: BODY_SLAM,
};

/** Sichtbare Treffer-Reaktionen (Dauer in Sekunden). */
export const REACTION_DURATION: Record<ShowdownReaction, number> = {
  stagger: 0.5,
  knockback: 0.78,
  knockdown: 0.35,
};

export const GETUP_DURATION = 0.9;
export const TIE_DURATION = 1.05;

/* ------------------------------------------------------------------ */
/* Reaktionen / Gesten                                                 */
/* ------------------------------------------------------------------ */

function blendTo(base: RigPose, target: RigPose, u: number): RigPose {
  return lerpPose(base, target, clamp01(u));
}

function staggerPose(t: number): RigPose {
  const base = idlePose(0, 0);
  const recoil = clonePose(base);
  recoil.rot.pelvis = [0, 0.12, 0];
  recoil.rot.torso = [-0.42, 0.35, 0.12];
  recoil.rot.head = [-0.45, -0.25, 0.1];
  recoil.rot.armR = [-0.55, 0.1, 1.0];
  recoil.rot.forearmR = [-1.25, 0, 0.35];
  recoil.rot.armL = [-0.75, -0.1, -1.05];
  recoil.rot.forearmL = [-1.2, 0, -0.35];
  recoil.rot.legR = [0.18, 0.05, 0.2];
  recoil.rot.shinR = [0.4, 0, 0];
  recoil.rot.legL = [-0.32, -0.05, -0.18];
  recoil.rot.shinL = [0.55, 0, 0];
  recoil.offset.z = -0.16;
  recoil.offset.y = -0.03;
  const env =
    t < 0.1 ? easeOut(t / 0.1) : 1 - easeInOut(clamp01((t - 0.1) / 0.4));
  const wobble = Math.sin(t * 28) * 0.08 * env;
  const pose = blendTo(base, recoil, env);
  pose.rot.torso[1] += wobble;
  pose.rot.head[1] -= wobble * 1.5;
  return pose;
}

function knockbackPose(t: number): RigPose {
  const base = idlePose(0, 0);
  const flung = clonePose(base);
  flung.rot.torso = [-0.65, 0.15, 0];
  flung.rot.head = [-0.4, 0, 0];
  flung.rot.armR = [-1.4, 0.2, 1.0];
  flung.rot.forearmR = [-0.7, 0, 0.2];
  flung.rot.armL = [-1.5, -0.2, -1.0];
  flung.rot.forearmL = [-0.7, 0, -0.2];
  flung.rot.legR = [-0.7, 0.05, 0.16];
  flung.rot.shinR = [0.5, 0, 0];
  flung.rot.legL = [-0.25, -0.05, -0.2];
  flung.rot.shinL = [0.4, 0, 0];
  flung.offset.y = 0.1;
  flung.offset.z = -0.25;
  const env =
    t < 0.14 ? easeOut(t / 0.14) : 1 - easeInOut(clamp01((t - 0.32) / 0.46));
  return blendTo(base, flung, env);
}

function getupPose(t: number): RigPose {
  const crouch = baseGuardPose();
  crouch.offset.y = -0.36;
  crouch.rot.torso = [0.85, 0, 0.1];
  crouch.rot.head = [-0.35, 0.1, 0];
  crouch.rot.armR = [-0.4, 0.2, 0.75];
  crouch.rot.forearmR = [-1.6, 0, 0.2];
  crouch.rot.armL = [-0.55, -0.2, -0.7];
  crouch.rot.forearmL = [-1.7, 0, -0.2];
  crouch.rot.legR = [-1.15, 0.05, 0.16];
  crouch.rot.shinR = [1.75, 0, 0];
  crouch.rot.legL = [-0.95, -0.05, -0.16];
  crouch.rot.shinL = [1.6, 0, 0];
  const mid = baseGuardPose();
  mid.offset.y = -0.12;
  mid.rot.torso = [0.35, -0.05, 0];
  mid.rot.head = [-0.08, 0.1, 0];
  mid.rot.legR = [-0.6, 0.05, 0.14];
  mid.rot.shinR = [0.9, 0, 0];
  mid.rot.legL = [-0.5, -0.05, -0.14];
  mid.rot.shinL = [0.85, 0, 0];
  const stand = idlePose(0, 0);
  if (t < 0.42) {
    return lerpPose(crouch, mid, easeInOut(clamp01(t / 0.42)));
  }
  if (t < GETUP_DURATION) {
    const u = clamp01((t - 0.42) / (GETUP_DURATION - 0.42));
    const pose = lerpPose(mid, stand, easeOut(clamp01(u)));
    // kleiner Überschwinger nach dem Aufstehen
    const over = Math.sin(clamp01((u - 0.6) / 0.4) * Math.PI) * 0.03;
    pose.offset.y += over;
    return pose;
  }
  return stand;
}

const TIE_KEYS: Key[] = [
  [0, undefined],
  [
    0.18,
    {
      rot: {
        torso: [0.02, 0, 0],
        head: [0.05, 0.22, -0.08],
        armR: [-0.25, 0.2, 1.35],
        forearmR: [-1.15, 0, 0.15],
        armL: [-0.25, -0.2, -1.35],
        forearmL: [-1.15, 0, -0.15],
        legR: [-0.05, 0.05, 0.22],
        shinR: [0.2, 0, 0],
        legL: [-0.05, -0.05, -0.22],
        shinL: [0.2, 0, 0],
      },
      offset: { y: 0.05 },
    },
  ],
  [
    0.52,
    {
      rot: {
        torso: [0.02, 0, 0],
        head: [0.05, -0.22, 0.08],
        armR: [-0.25, 0.2, 1.35],
        forearmR: [-1.15, 0, 0.15],
        armL: [-0.25, -0.2, -1.35],
        forearmL: [-1.15, 0, -0.15],
        legR: [-0.05, 0.05, 0.22],
        shinR: [0.2, 0, 0],
        legL: [-0.05, -0.05, -0.22],
        shinL: [0.2, 0, 0],
      },
      offset: { y: 0.02 },
    },
  ],
  [
    0.78,
    {
      rot: {
        armR: [-0.6, 0.1, 0.8],
        forearmR: [-1.4, 0, 0.15],
        armL: [-0.65, -0.1, -0.8],
        forearmL: [-1.4, 0, -0.15],
      },
    },
  ],
  [TIE_DURATION, undefined],
].map(([t, spec]) => ({ t: t as number, pose: resolvePose(spec as PoseSpec | undefined) }));

function tiePose(t: number): RigPose {
  return sampleKeys(TIE_KEYS, t);
}

function cheerPose(t: number): RigPose {
  const p = baseGuardPose();
  const hop = Math.abs(Math.sin(t * Math.PI / 0.325));
  p.offset.y = hop * 0.24 - 0.02;
  p.rot.torso = [-0.05, Math.sin(t * 5.5) * 0.16, 0];
  p.rot.head = [-0.14, -Math.sin(t * 5.5) * 0.14, 0];
  p.rot.armR = [-2.7 - Math.sin(t * 9) * 0.15, 0.1, 0.5];
  p.rot.forearmR = [-0.25, 0, 0.1];
  p.rot.armL = [-2.7 + Math.sin(t * 9) * 0.15, -0.1, -0.5];
  p.rot.forearmL = [-0.25, 0, -0.1];
  p.rot.legR = [-0.16 - hop * 0.3, 0.05, 0.14];
  p.rot.shinR = [0.25 + hop * 0.5, 0, 0];
  p.rot.legL = [-0.16 - hop * 0.3, -0.05, -0.14];
  p.rot.shinL = [0.25 + hop * 0.5, 0, 0];
  return p;
}

/** Ausweichschritt: schneller seitlicher Hüpfer mit Oberkörper-Ausweichen. */
function dodgePose(t: number): RigPose {
  const p = baseGuardPose();
  const env = t < 0.08 ? easeOut(t / 0.08) : 1 - easeInOut(clamp01((t - 0.08) / 0.28));
  p.offset.y = env * 0.1;
  p.offset.x = -env * 0.18;
  p.offset.z = -env * 0.12;
  p.rot.pelvis = [0, 0, -env * 0.22];
  p.rot.torso = [0.1, 0.28 * env, -0.42 * env];
  p.rot.head = [0.04, -0.15 * env, 0.26 * env];
  p.rot.armR = [-1.05, 0.05, 0.45];
  p.rot.forearmR = [-1.7, 0, 0.1];
  p.rot.armL = [-1.2, -0.05, -0.55];
  p.rot.forearmL = [-1.65, 0, -0.1];
  p.rot.legR = [-0.22 - env * 0.12, 0.05, 0.16 + env * 0.1];
  p.rot.shinR = [0.32 + env * 0.25, 0, 0];
  p.rot.legL = [0.05, -0.05, -0.14];
  p.rot.shinL = [0.2, 0, 0];
  return p;
}

/** Sieger-Triumphpose: Fäuste hoch, Brust raus, leichte Schrittfederung. */
function triumphPose(t: number, phase = 0): RigPose {
  const p = baseGuardPose();
  const bob = Math.abs(Math.sin(t * 2.6 + phase * 0.2));
  const pump = Math.sin(t * 5.2 + phase);
  p.offset.y = bob * 0.06;
  p.offset.x = Math.sin(t * 1.1 + phase) * 0.03;
  p.rot.pelvis = [0, 0, 0];
  p.rot.torso = [-0.14, Math.sin(t * 1.4) * 0.18, 0];
  p.rot.head = [-0.18, -Math.sin(t * 1.4) * 0.12, 0];
  p.rot.armR = [-2.82 - pump * 0.12, 0.18, 0.32];
  p.rot.forearmR = [-0.18 - Math.max(0, pump) * 0.18, 0, 0.06];
  p.rot.armL = [-2.82 + pump * 0.12, -0.18, -0.32];
  p.rot.forearmL = [-0.18 - Math.max(0, -pump) * 0.18, 0, -0.06];
  p.rot.legR = [-0.05, 0.08, 0.2];
  p.rot.shinR = [0.12, 0, 0];
  p.rot.legL = [-0.05, -0.08, -0.2];
  p.rot.shinL = [0.12, 0, 0];
  return p;
}

function victoryPose(t: number, template: VictoryTemplate = 'generic_dance', phase = 0): RigPose {
  switch (template) {
    case 'pilot_flyby': {
      const p = baseGuardPose();
      const b = Math.abs(Math.sin(t * 3.4));
      const saluting = t < 0.85 ? 1 - clamp01((t - 0.55) / 0.3) : 0;
      const waving = clamp01((t - 0.85) / 0.3);
      p.offset.y = b * 0.06;
      p.rot.torso = [-0.08, Math.sin(t * 1.8) * 0.18, 0];
      p.rot.head = [-0.16, -Math.sin(t * 1.8) * 0.14, 0];
      // Rechte Hand: Mütze aufsetzen, dann winken
      p.rot.armR = [
        lerp(-2.65 - Math.sin(t * 6.2) * 0.22, -1.55, saluting),
        0.1,
        lerp(0.55, 0.95, saluting),
      ];
      p.rot.forearmR = [lerp(-0.4, -1.85, saluting), 0, 0.12];
      p.rot.armL = [-0.35, -0.05, -0.3];
      p.rot.forearmL = [-0.35, 0, -0.05];
      p.rot.legR = [-0.1 - b * 0.1, 0.05, 0.15];
      p.rot.shinR = [0.22 + b * 0.2, 0, 0];
      p.rot.legL = [-0.1 - b * 0.1, -0.05, -0.15];
      p.rot.shinL = [0.22 + b * 0.2, 0, 0];
      void waving;
      return p;
    }
    case 'deadpan_doppelwumms': {
      const p = baseGuardPose();
      // Regungslos dastehen: Arme locker, aufrechter Stand, kein Wippen
      p.offset.y = 0;
      p.rot.torso = [0.01, 0, 0];
      p.rot.head = [0, 0, 0];
      p.rot.armR = [-0.28, 0.05, 0.2];
      p.rot.forearmR = [-0.2, 0, 0.06];
      p.rot.armL = [-0.28, -0.05, -0.2];
      p.rot.forearmL = [-0.2, 0, -0.06];
      p.rot.legR = [-0.04, 0.04, 0.12];
      p.rot.shinR = [0.08, 0, 0];
      p.rot.legL = [-0.04, -0.04, -0.12];
      p.rot.shinL = [0.08, 0, 0];
      // Zwei knappe Nicksalven zu den Wumms-Explosionen
      const nod = (start: number): number => {
        if (t < start || t > start + 0.34) return 0;
        return Math.sin(((t - start) / 0.34) * Math.PI);
      };
      p.rot.head[0] += (nod(2.02) + nod(3.02)) * 0.3;
      if (t > 3.45) p.offset.y = 0.012 + Math.sin((t - 3.45) * 2.2) * 0.008;
      return p;
    }
    case 'kitchen_table': {
      const p = baseGuardPose();
      p.offset.y = -0.26;
      p.offset.z = 0.02;
      p.rot.pelvis = [0.05, 0, 0];
      p.rot.torso = [0.12, Math.sin(t * 2.4) * 0.16, 0];
      p.rot.head = [0.02, -Math.sin(t * 2.4) * 0.12 + Math.sin(t * 5) * 0.05, 0];
      p.rot.legR = [-1.35, 0.08, 0.16];
      p.rot.shinR = [1.25, 0, 0];
      p.rot.legL = [-1.35, -0.08, -0.16];
      p.rot.shinL = [1.25, 0, 0];
      p.rot.armR = [-0.85 + Math.sin(t * 3.2) * 0.25, 0.15, 0.55 + Math.sin(t * 2.1) * 0.2];
      p.rot.forearmR = [-1.35 + Math.sin(t * 4.1 + 0.7) * 0.35, 0, 0.1];
      p.rot.armL = [-0.8 + Math.sin(t * 2.7 + 1.2) * 0.22, -0.15, -0.55 - Math.sin(t * 2.3) * 0.18];
      p.rot.forearmL = [-1.3 + Math.sin(t * 3.6 + 2.1) * 0.3, 0, -0.1];
      return p;
    }
    case 'alphorn': {
      const p = baseGuardPose();
      const sway = Math.sin(t * 1.4 + phase * 0.1);
      p.offset.y = 0.02 + Math.sin(t * 2.2) * 0.015;
      p.offset.x = sway * 0.035;
      p.rot.pelvis = [0.04, 0, 0];
      p.rot.torso = [-0.12, sway * 0.08, 0];
      p.rot.head = [-0.24, 0, 0];
      p.rot.armR = [-1.75, 0.36, 0.42];
      p.rot.forearmR = [-1.55, 0, 0.25];
      p.rot.armL = [-1.65, -0.32, -0.38];
      p.rot.forearmL = [-1.7, 0, -0.22];
      p.rot.legR = [-0.12, 0.08, 0.16];
      p.rot.shinR = [0.22, 0, 0];
      p.rot.legL = [0.05, -0.08, -0.16];
      p.rot.shinL = [0.22, 0, 0];
      return p;
    }
    case 'selfie_viral': {
      const p = baseGuardPose();
      p.offset.y = Math.abs(Math.sin(t * 3.4)) * 0.05 - 0.02;
      p.offset.x = Math.sin(t * 1.6) * 0.04;
      p.rot.torso = [-0.05, Math.sin(t * 2.2) * 0.2, 0.04];
      p.rot.head = [-0.05, -Math.sin(t * 2.2) * 0.15, 0.12];
      p.rot.armR = [-2.35 + Math.sin(t * 3.1) * 0.12, 0.25, 0.38];
      p.rot.forearmR = [-0.55, 0.15, 0.05];
      p.rot.armL = [-1.9 + Math.sin(t * 6.5) * 0.35, -0.2, -0.75];
      p.rot.forearmL = [-0.4 - Math.sin(t * 6.5) * 0.25, 0, -0.15];
      p.rot.legR = [-0.12, 0.05, 0.16];
      p.rot.shinR = [0.25, 0, 0];
      p.rot.legL = [-0.05, -0.05, -0.15];
      p.rot.shinL = [0.2, 0, 0];
      return p;
    }
    case 'generic_dance':
    default: {
      const p = baseGuardPose();
      const bounce = Math.abs(Math.sin(t * 4.6));
      const pump = Math.sin(t * 7.2);
      p.offset.y = bounce * 0.12 - 0.02;
      p.offset.yaw = Math.sin(t * 1.4) * 0.14;
      p.rot.torso = [-0.08, Math.sin(t * 2.6) * 0.25, 0];
      p.rot.head = [-0.18, -Math.sin(t * 2.6) * 0.22, 0];
      p.rot.armR = [-2.55 - pump * 0.2, 0.1, 0.55];
      p.rot.forearmR = [-0.35 - Math.max(0, pump) * 0.25, 0, 0.1];
      p.rot.armL = [-2.55 + pump * 0.2, -0.1, -0.55];
      p.rot.forearmL = [-0.35 - Math.max(0, -pump) * 0.25, 0, -0.1];
      p.rot.legR = [-0.14 - bounce * 0.15, 0.05, 0.16];
      p.rot.shinR = [0.24 + bounce * 0.25, 0, 0];
      p.rot.legL = [-0.14 - bounce * 0.15, -0.05, -0.16];
      p.rot.shinL = [0.24 + bounce * 0.25, 0, 0];
      return p;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Zentrale Abtastung                                                  */
/* ------------------------------------------------------------------ */

/**
 * Liefert die Pose für eine Animations-Aktion zum Zeitpunkt `now` oder `null`,
 * wenn die Figur (noch) nicht sichtbar ist (verzögerter Einlauf / am Boden).
 */
export function sampleAction(action: AnimAction, now: number, phase = 0): RigPose | null {
  const elapsed = now - action.start - (action.delay ?? 0);
  switch (action.type) {
    case 'hidden':
    case 'down':
      return null;
    case 'run':
      if (elapsed < 0) return null;
      return runPose(elapsed, phase);
    case 'move': {
      const clip = CLIPS[action.move ?? 'jab'];
      if (elapsed < 0) return idlePose(now, phase);
      return sampleKeys(clip.keys, Math.min(elapsed, clip.duration + 0.08));
    }
    case 'hit': {
      if (elapsed < 0) return idlePose(now, phase);
      if (action.reaction === 'knockback') {
        return elapsed <= REACTION_DURATION.knockback
          ? knockbackPose(elapsed)
          : idlePose(now, phase);
      }
      if (action.reaction === 'knockdown') {
        return idlePose(now, phase);
      }
      return elapsed <= REACTION_DURATION.stagger ? staggerPose(elapsed) : idlePose(now, phase);
    }
    case 'guard':
      return guardPose(now);
    case 'dodge':
      if (elapsed < 0) return idlePose(now, phase);
      return dodgePose(Math.max(0, elapsed));
    case 'getup':
      return getupPose(Math.max(0, elapsed));
    case 'tie':
      return tiePose(Math.max(0, elapsed));
    case 'cheer':
      return cheerPose(Math.max(0, elapsed));
    case 'victory':
      return victoryPose(Math.max(0, elapsed), action.template ?? 'generic_dance', phase);
    case 'triumph':
      return triumphPose(Math.max(0, elapsed), phase);
    case 'idle':
    default:
      return idlePose(now, phase);
  }
}

/** Für Schatten-/Debug-Zwecke: Weltbewegungsfaktor einiger Moves. */
export const MOVE_NAMES: Record<ShowdownMove, string> = {
  jab: 'Jab',
  hook: 'Hook',
  uppercut: 'Uppercut',
  kick: 'Tritt',
  spin_kick: 'Spin-Kick',
  body_slam: 'Body-Slam',
};

export { easeOutBack, lerp };
