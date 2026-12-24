import type { VictoryTemplate } from '@wk/content-schema';
import { gaitCycleParams, gaitFootSample, type ShowdownMove, type ShowdownReaction } from '@wk/game-logic';
import {
  RIG_DIMS,
  MOVE_LUNGE_LIMIT,
  applyLegTargets,
  baseGuardPose,
  clamp01,
  clonePose,
  easeInOut,
  easeOut,
  easeOutBack,
  lerp,
  lerpPose,
  smoothstep,
  idlePose,
  type AnimAction,
  type BodyOffset,
  type JointRotations,
  type RigPose,
  type V3,
} from './rig';
import { victoryPose } from './victoryPoses';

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

const JAB = buildClip(0.56, 0.17, [
  [0, undefined],
  [
    0.1,
    {
      rot: {
        torso: [0.02, 0.26, 0],
        head: [0, -0.18, 0],
        armR: [-0.55, 0.12, 0.42],
        forearmR: [-2.05, 0, 0.18],
      },
      offset: { z: -0.06 },
    },
  ],
  [
    0.18,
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
    0.27,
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
    0.41,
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
  [0.56, undefined],
]);

const HOOK = buildClip(0.74, 0.27, [
  [0, undefined],
  [
    0.13,
    {
      rot: {
        torso: [0.03, 0.46, 0],
        head: [-0.02, -0.24, 0],
        armR: [-0.7, 0.25, 1.25],
        forearmR: [-1.5, 0, 0.42],
        forearmL: [-1.55, 0, -0.2],
      },
      offset: { x: 0.07, y: -0.05, z: -0.06 },
    },
  ],
  [
    0.27,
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
    0.42,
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
    0.59,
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
  [0.74, undefined],
]);

const UPPERCUT = buildClip(0.78, 0.31, [
  [0, undefined],
  [
    0.17,
    {
      rot: {
        pelvis: [0.14, 0, 0],
        torso: [0.64, 0.38, 0],
        head: [-0.24, 0.2, 0],
        armR: [-0.28, 0.05, 0.34],
        forearmR: [-2.05, 0, 0.1],
        armL: [-0.62, 0, -0.48],
        forearmL: [-1.85, 0, -0.1],
        legR: [-0.66, 0.05, 0.14],
        shinR: [1.15, 0, 0],
        legL: [-0.44, -0.05, -0.14],
        shinL: [1.02, 0, 0],
      },
      offset: { y: -0.31, z: 0.02 },
    },
  ],
  [
    0.32,
    {
      rot: {
        torso: [0.26, -0.42, 0.05],
        head: [-0.34, 0.3, 0],
        armR: [-2.22, 0.05, 0.12],
        forearmR: [-0.28, 0, 0.05],
        armL: [-0.9, -0.1, -0.5],
        forearmL: [-1.35, 0, -0.15],
        legR: [-0.05, 0.05, 0.12],
        shinR: [0.1, 0, 0],
        legL: [0.1, -0.05, -0.12],
        shinL: [0.08, 0, 0],
      },
      offset: { y: 0.28, z: 0.22 },
    },
  ],
  [
    0.48,
    {
      rot: {
        torso: [0.2, -0.3, 0],
        head: [-0.26, 0.2, 0],
        armR: [-2.36, 0.05, 0.1],
        forearmR: [-0.26, 0, 0],
        armL: [-0.9, -0.1, -0.5],
        forearmL: [-1.35, 0, -0.15],
        legR: [-0.05, 0.05, 0.12],
        shinR: [0.1, 0, 0],
        legL: [0.1, -0.05, -0.12],
        shinL: [0.08, 0, 0],
      },
      offset: { y: 0.2, z: 0.15 },
    },
  ],
  [
    0.65,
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
  [0.78, undefined],
]);

const KICK = buildClip(0.76, 0.3, [
  [0, undefined],
  [
    0.13,
    {
      rot: {
        torso: [0.08, 0.24, 0],
        head: [0, -0.1, 0],
        legR: [0.5, 0.05, 0.12],
        shinR: [1.02, 0, 0],
        legL: [-0.12, -0.05, -0.1],
        shinL: [0.16, 0, 0],
        armR: [-0.85, 0.12, 0.7],
        armL: [-0.95, -0.1, -0.68],
      },
      offset: { y: -0.05, z: -0.05 },
    },
  ],
  [
    0.3,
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
    0.47,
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
    0.63,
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
  [0.76, undefined],
]);

const SPIN_KICK = buildClip(0.94, 0.44, [
  [0, undefined],
  [
    0.13,
    {
      rot: {
        torso: [0.06, 0.78, 0],
        head: [0, -0.3, 0],
        armR: [-0.75, 0.18, 1.25],
        armL: [-0.8, -0.18, -1.25],
        legR: [-0.2, 0.05, 0.1],
        shinR: [0.4, 0, 0],
      },
      offset: { yaw: -0.5, y: -0.05 },
    },
  ],
  [
    0.27,
    {
      rot: {
        torso: [0.0, -0.2, 0],
        armR: [-1.15, 0.15, 0.5],
        forearmR: [-1.75, 0, 0.12],
        armL: [-1.2, -0.15, -0.5],
        forearmL: [-1.75, 0, -0.12],
        legR: [-0.85, 0.05, 0.12],
        shinR: [0.45, 0, 0],
        legL: [0.02, -0.05, -0.16],
        shinL: [0.3, 0, 0],
      },
      offset: { yaw: 2.4, y: 0.1, z: 0.05 },
    },
  ],
  [
    0.44,
    {
      rot: {
        torso: [-0.22, -0.35, 0],
        head: [0.05, 0.3, 0],
        armR: [-1.2, 0.1, 0.55],
        forearmR: [-1.75, 0, 0.12],
        armL: [-1.25, -0.1, -0.55],
        forearmL: [-1.75, 0, -0.12],
        legR: [-1.5, 0.05, 0.1],
        shinR: [0.02, 0, 0],
        legL: [-0.05, -0.05, -0.26],
        shinL: [0.35, 0, 0],
      },
      offset: { yaw: 6.283, y: 0.16, z: 0.16, x: 0.1 },
    },
  ],
  [
    0.57,
    {
      rot: {
        torso: [-0.05, -0.15, 0],
        armR: [-1.1, 0.1, 0.65],
        forearmR: [-1.6, 0, 0.14],
        armL: [-1.15, -0.1, -0.65],
        forearmL: [-1.6, 0, -0.14],
        legR: [-1.05, 0.05, 0.15],
        shinR: [0.3, 0, 0],
        legL: [-0.1, -0.05, -0.2],
        shinL: [0.4, 0, 0],
      },
      offset: { yaw: 6.283, y: 0.08, z: 0.06, x: 0.05 },
    },
  ],
  [
    0.7,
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
  [0.84, { offset: { yaw: 6.283 } }],
  [0.94, { offset: { yaw: 6.283 } }],
]);

const BODY_SLAM = buildClip(1.04, 0.52, [
  [0, undefined],
  [
    0.17,
    {
      rot: {
        torso: [0.46, 0, 0],
        head: [-0.2, 0, 0],
        armR: [0.45, 0, 0.55],
        forearmR: [-0.3, 0, 0.1],
        armL: [0.45, 0, -0.55],
        forearmL: [-0.3, 0, -0.1],
        legR: [-0.62, 0.05, 0.14],
        shinR: [1.05, 0, 0],
        legL: [-0.52, -0.05, -0.14],
        shinL: [1.0, 0, 0],
      },
      offset: { y: -0.2, z: -0.08 },
    },
  ],
  [
    0.33,
    {
      rot: {
        torso: [0.12, 0, 0],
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
    0.52,
    {
      rot: {
        torso: [0.55, 0, 0],
        head: [-0.25, 0, 0],
        armR: [-2.35, 0, 0.28],
        forearmR: [-0.3, 0, 0],
        armL: [-2.35, 0, -0.28],
        forearmL: [-0.3, 0, 0],
        legR: [0.45, 0.05, 0.16],
        shinR: [0.25, 0, 0],
        legL: [0.3, -0.05, -0.16],
        shinL: [0.3, 0, 0],
      },
      offset: { y: 0.16, z: 0.78 },
    },
  ],
  [
    0.69,
    {
      rot: {
        torso: [0.35, 0, 0],
        head: [-0.15, 0, 0],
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
    0.86,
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
  [1.04, undefined],
]);

/* ------------------------------------------------------------------ */
/* Runde 7: Große Signature-Moves & Taunt                               */
/* ------------------------------------------------------------------ */

const ROUNDHOUSE = buildClip(1.02, 0.42, [
  [0, undefined],
  [
    0.14,
    {
      rot: {
        pelvis: [0, -0.2, 0],
        torso: [0.16, 0.72, 0],
        head: [0, -0.3, 0],
        armR: [-1.15, 0.1, 0.55],
        forearmR: [-1.75, 0, 0.15],
        armL: [-0.9, -0.1, -0.5],
        forearmL: [-1.7, 0, -0.15],
        legR: [-0.35, 0.05, 0.18],
        shinR: [0.6, 0, 0],
        legL: [-0.12, -0.05, -0.12],
        shinL: [0.35, 0, 0],
      },
      offset: { yaw: -0.55, y: -0.08, z: -0.05 },
    },
  ],
  [
    0.28,
    {
      rot: {
        pelvis: [0, 0.3, 0],
        torso: [0.08, -0.35, 0.1],
        head: [0, 0.2, 0],
        armR: [-1.2, 0.18, 1.15],
        forearmR: [-1.4, 0, 0.2],
        armL: [-1.15, -0.18, -1.1],
        forearmL: [-1.4, 0, -0.2],
        legR: [-1.0, 0.2, 0.65],
        shinR: [0.95, 0, 0],
        legL: [-0.1, -0.05, -0.16],
        shinL: [0.35, 0, 0],
      },
      offset: { yaw: 1.95, y: 0.05, z: 0.02 },
    },
  ],
  [
    0.42,
    {
      rot: {
        pelvis: [0, 0.45, 0.1],
        torso: [-0.18, -0.55, 0.18],
        head: [0.08, 0.45, 0],
        armR: [-1.25, 0.2, 1.25],
        forearmR: [-1.3, 0, 0.2],
        armL: [-1.1, -0.2, -1.15],
        forearmL: [-1.35, 0, -0.2],
        legR: [-1.52, 0.12, 0.42],
        shinR: [0.02, 0, 0],
        legL: [-0.08, -0.05, -0.2],
        shinL: [0.28, 0, 0],
      },
      offset: { yaw: 4.3, y: 0.14, z: 0.18, x: 0.06 },
    },
  ],
  [
    0.56,
    {
      rot: {
        pelvis: [0, 0.3, 0.06],
        torso: [0.06, -0.25, 0.1],
        head: [0, 0.28, 0],
        armR: [-1.15, 0.15, 0.95],
        forearmR: [-1.45, 0, 0.15],
        armL: [-1.05, -0.15, -0.85],
        forearmL: [-1.5, 0, -0.15],
        legR: [-1.15, 0.1, 0.5],
        shinR: [0.3, 0, 0],
        legL: [-0.1, -0.05, -0.16],
        shinL: [0.35, 0, 0],
      },
      offset: { yaw: 6.283, y: 0.06, z: 0.1, x: 0.03 },
    },
  ],
  [
    0.76,
    {
      rot: {
        pelvis: [0, 0.05, 0],
        torso: [0.1, 0.05, 0],
        head: [0, 0.1, 0],
        armR: [-1.1, 0.08, 0.5],
        forearmR: [-1.5, 0, 0.1],
        armL: [-1.05, -0.08, -0.5],
        forearmL: [-1.5, 0, -0.1],
        legR: [-0.35, 0.05, 0.16],
        shinR: [0.5, 0, 0],
        legL: [-0.05, -0.05, -0.12],
        shinL: [0.3, 0, 0],
      },
      offset: { yaw: 6.283, y: 0.01, z: 0.02 },
    },
  ],
  [1.02, { offset: { yaw: 6.283 } }],
]);

const BACKFLIP_KICK = buildClip(1.06, 0.44, [
  [0, undefined],
  [
    0.13,
    {
      rot: {
        pelvis: [0.05, 0, 0],
        torso: [0.55, 0.1, 0],
        head: [-0.2, 0, 0],
        armR: [0.3, 0, 0.55],
        forearmR: [-0.4, 0, 0.1],
        armL: [0.3, 0, -0.55],
        forearmL: [-0.4, 0, -0.1],
        legR: [-0.65, 0.05, 0.14],
        shinR: [1.15, 0, 0],
        legL: [-0.58, -0.05, -0.14],
        shinL: [1.1, 0, 0],
      },
      offset: { y: -0.3, z: -0.04 },
    },
  ],
  [
    0.29,
    {
      rot: {
        pelvis: [-1.2, 0, 0],
        torso: [0.3, 0, 0],
        head: [0.1, 0, 0],
        armR: [-1.0, 0, 0.7],
        forearmR: [-1.4, 0, 0.1],
        armL: [-1.0, 0, -0.7],
        forearmL: [-1.4, 0, -0.1],
        legR: [-0.95, 0, 0.22],
        shinR: [1.35, 0, 0],
        legL: [-0.85, 0, -0.22],
        shinL: [1.25, 0, 0],
      },
      offset: { y: 0.18, z: 0.04 },
    },
  ],
  [
    0.44,
    {
      rot: {
        pelvis: [-2.35, 0, 0],
        torso: [0.18, -0.1, 0],
        head: [0.1, 0, 0],
        armR: [-1.15, 0, 0.85],
        forearmR: [-1.2, 0, 0.1],
        armL: [-1.1, 0, -0.85],
        forearmL: [-1.25, 0, -0.1],
        legR: [-1.68, 0.05, 0.12],
        shinR: [0.04, 0, 0],
        legL: [-0.7, 0, -0.25],
        shinL: [1.45, 0, 0],
      },
      offset: { y: 0.22, z: 0.2 },
    },
  ],
  [
    0.59,
    {
      rot: {
        pelvis: [-4.3, 0, 0],
        torso: [0.32, 0, 0],
        head: [0.06, 0, 0],
        armR: [-0.95, 0, 0.65],
        forearmR: [-1.4, 0, 0.1],
        armL: [-0.95, 0, -0.65],
        forearmL: [-1.4, 0, -0.1],
        legR: [-0.85, 0, 0.18],
        shinR: [1.35, 0, 0],
        legL: [-0.8, 0, -0.18],
        shinL: [1.3, 0, 0],
      },
      offset: { y: 0.1, z: 0.08 },
    },
  ],
  [
    0.78,
    {
      rot: {
        pelvis: [-6.283, 0.02, 0],
        torso: [0.46, 0, 0],
        head: [-0.18, 0, 0],
        armR: [-0.6, 0.1, 0.75],
        forearmR: [-1.55, 0, 0.15],
        armL: [-0.65, -0.1, -0.75],
        forearmL: [-1.55, 0, -0.15],
        legR: [-0.72, 0.05, 0.16],
        shinR: [1.22, 0, 0],
        legL: [-0.62, -0.05, -0.16],
        shinL: [1.1, 0, 0],
      },
      offset: { y: -0.22, z: 0.02 },
    },
  ],
  [
    0.93,
    {
      rot: {
        pelvis: [-6.283, 0, 0],
        torso: [0.14, -0.12, 0],
        head: [-0.04, 0.1, 0],
        armR: [-1.0, 0.06, 0.36],
        forearmR: [-1.52, 0, 0.12],
        armL: [-1.05, -0.06, -0.36],
        forearmL: [-1.5, 0, -0.12],
        legR: [-0.26, 0.05, 0.13],
        shinR: [0.42, 0, 0],
        legL: [-0.16, -0.05, -0.13],
        shinL: [0.32, 0, 0],
      },
      offset: { y: -0.04 },
    },
  ],
  [1.06, { rot: { pelvis: [-6.283, 0, 0] }, offset: { y: 0 } }],
]);

const FLYING_KNEE = buildClip(0.94, 0.4, [
  [0, undefined],
  [
    0.12,
    {
      rot: {
        torso: [0.5, 0.18, 0],
        head: [-0.18, -0.1, 0],
        armR: [0.35, 0, 0.5],
        forearmR: [-0.5, 0, 0.1],
        armL: [0.35, 0, -0.5],
        forearmL: [-0.5, 0, -0.1],
        legR: [-0.55, 0.05, 0.15],
        shinR: [1.05, 0, 0],
        legL: [-0.45, -0.05, -0.15],
        shinL: [0.95, 0, 0],
      },
      offset: { y: -0.22, z: -0.04 },
    },
  ],
  [
    0.26,
    {
      rot: {
        torso: [0.32, -0.15, 0],
        head: [-0.12, 0.1, 0],
        armR: [0.25, 0.1, 0.65],
        forearmR: [-0.9, 0, 0.15],
        armL: [0.25, -0.1, -0.65],
        forearmL: [-0.9, 0, -0.15],
        legR: [-1.35, 0.05, 0.14],
        shinR: [1.7, 0, 0],
        legL: [-0.35, -0.05, -0.16],
        shinL: [0.85, 0, 0],
      },
      offset: { y: 0.16, z: 0.18 },
    },
  ],
  [
    0.4,
    {
      rot: {
        torso: [0.2, -0.28, 0],
        head: [-0.1, 0.16, 0],
        armR: [-0.35, 0.15, 0.85],
        forearmR: [-1.5, 0, 0.15],
        armL: [-0.45, -0.15, -0.8],
        forearmL: [-1.45, 0, -0.15],
        legR: [-1.68, 0.05, 0.12],
        shinR: [1.2, 0, 0],
        legL: [-0.85, -0.05, -0.16],
        shinL: [0.35, 0, 0],
      },
      offset: { y: 0.3, z: 0.34 },
    },
  ],
  [
    0.56,
    {
      rot: {
        torso: [0.3, -0.12, 0],
        head: [-0.08, 0.1, 0],
        armR: [-0.7, 0.1, 0.6],
        forearmR: [-1.55, 0, 0.12],
        armL: [-0.75, -0.1, -0.6],
        forearmL: [-1.55, 0, -0.12],
        legR: [-1.05, 0.05, 0.14],
        shinR: [1.25, 0, 0],
        legL: [-0.45, -0.05, -0.14],
        shinL: [0.75, 0, 0],
      },
      offset: { y: 0.12, z: 0.22 },
    },
  ],
  [
    0.72,
    {
      rot: {
        torso: [0.42, 0.02, 0],
        head: [-0.16, 0.04, 0],
        armR: [-0.9, 0.08, 0.42],
        forearmR: [-1.55, 0, 0.12],
        armL: [-0.95, -0.08, -0.42],
        forearmL: [-1.55, 0, -0.12],
        legR: [-0.68, 0.05, 0.14],
        shinR: [1.15, 0, 0],
        legL: [-0.58, -0.05, -0.14],
        shinL: [1.05, 0, 0],
      },
      offset: { y: -0.2, z: 0.08 },
    },
  ],
  [0.94, undefined],
]);

const SPINNING_BACKFIST = buildClip(0.96, 0.4, [
  [0, undefined],
  [
    0.14,
    {
      rot: {
        pelvis: [0, 0.3, 0],
        torso: [0.12, 0.85, 0],
        head: [0, -0.4, 0],
        armR: [-0.9, 0.1, 0.1],
        forearmR: [-2.0, 0, 0.15],
        armL: [-1.2, -0.1, -0.55],
        forearmL: [-1.7, 0, -0.15],
        legR: [-0.3, 0.05, 0.16],
        shinR: [0.55, 0, 0],
        legL: [-0.1, -0.05, -0.14],
        shinL: [0.35, 0, 0],
      },
      offset: { yaw: -0.55, y: -0.06, z: -0.04 },
    },
  ],
  [
    0.28,
    {
      rot: {
        pelvis: [0, -0.25, 0],
        torso: [0.1, -0.65, 0],
        head: [0, 0.35, 0],
        armR: [-1.42, 0.3, 1.05],
        forearmR: [-0.2, 0, 0.05],
        armL: [-1.1, -0.1, -0.6],
        forearmL: [-1.8, 0, -0.15],
        legR: [-0.35, 0.05, 0.18],
        shinR: [0.6, 0, 0],
        legL: [-0.12, -0.05, -0.14],
        shinL: [0.4, 0, 0],
      },
      offset: { yaw: 2.25, y: 0.04, z: 0.06 },
    },
  ],
  [
    0.4,
    {
      rot: {
        pelvis: [0, -0.35, 0],
        torso: [0.14, -0.95, 0.1],
        head: [0, 0.6, 0],
        armR: [-1.55, 0.25, 1.25],
        forearmR: [-0.05, 0, 0],
        armL: [-1.0, -0.15, -0.7],
        forearmL: [-1.8, 0, -0.15],
        legR: [-0.2, 0.05, 0.22],
        shinR: [0.45, 0, 0],
        legL: [-0.18, -0.05, -0.16],
        shinL: [0.45, 0, 0],
      },
      offset: { yaw: 5.35, y: 0.07, z: 0.24 },
    },
  ],
  [
    0.55,
    {
      rot: {
        pelvis: [0, -0.15, 0],
        torso: [0.12, -0.35, 0.04],
        head: [0, 0.32, 0],
        armR: [-1.3, 0.15, 0.7],
        forearmR: [-0.9, 0, 0.1],
        armL: [-1.05, -0.08, -0.5],
        forearmL: [-1.6, 0, -0.12],
        legR: [-0.18, 0.05, 0.16],
        shinR: [0.35, 0, 0],
        legL: [-0.08, -0.05, -0.14],
        shinL: [0.3, 0, 0],
      },
      offset: { yaw: 6.283, y: 0.03, z: 0.08 },
    },
  ],
  [
    0.74,
    {
      rot: {
        torso: [0.08, 0.02, 0],
        head: [0, 0.1, 0],
        armR: [-1.05, 0.06, 0.4],
        forearmR: [-1.5, 0, 0.12],
        armL: [-1.05, -0.06, -0.4],
        forearmL: [-1.5, 0, -0.12],
      },
      offset: { yaw: 6.283, y: 0.01 },
    },
  ],
  [0.96, { offset: { yaw: 6.283 } }],
]);

const DROPKICK = buildClip(1.36, 0.42, [
  [0, undefined],
  [
    0.13,
    {
      rot: {
        pelvis: [0.06, 0, 0],
        torso: [0.52, 0.05, 0],
        head: [-0.2, 0, 0],
        armR: [0.35, 0, 0.55],
        forearmR: [-0.55, 0, 0.1],
        armL: [0.35, 0, -0.55],
        forearmL: [-0.55, 0, -0.1],
        legR: [-0.68, 0.05, 0.14],
        shinR: [1.18, 0, 0],
        legL: [-0.6, -0.05, -0.14],
        shinL: [1.1, 0, 0],
      },
      offset: { y: -0.3, z: -0.04 },
    },
  ],
  [
    0.26,
    {
      rot: {
        pelvis: [-0.85, 0, 0],
        torso: [0.1, 0, 0],
        head: [0.12, 0, 0],
        armR: [-0.7, 0.1, 0.9],
        forearmR: [-1.3, 0, 0.1],
        armL: [-0.7, -0.1, -0.9],
        forearmL: [-1.3, 0, -0.1],
        legR: [-1.15, 0.05, 0.14],
        shinR: [0.8, 0, 0],
        legL: [-1.0, -0.05, -0.14],
        shinL: [0.85, 0, 0],
      },
      offset: { y: 0.18, z: 0.18 },
    },
  ],
  [
    0.42,
    {
      rot: {
        pelvis: [-1.25, 0, 0],
        torso: [-0.12, 0, 0],
        head: [0.16, 0, 0],
        armR: [-0.55, 0.15, 1.1],
        forearmR: [-1.1, 0, 0.1],
        armL: [-0.55, -0.15, -1.1],
        forearmL: [-1.1, 0, -0.1],
        legR: [-1.62, 0.05, 0.1],
        shinR: [0.03, 0, 0],
        legL: [-1.55, -0.05, -0.1],
        shinL: [0.04, 0, 0],
      },
      offset: { y: 0.14, z: 0.28 },
    },
  ],
  [
    0.6,
    {
      rot: {
        pelvis: [-1.52, 0, 0],
        torso: [-0.06, 0, 0],
        head: [0.14, 0, 0],
        armR: [-0.25, 0.15, 1.15],
        forearmR: [-0.7, 0, 0.1],
        armL: [-0.25, -0.15, -1.15],
        forearmL: [-0.7, 0, -0.1],
        legR: [-1.15, 0.05, 0.14],
        shinR: [0.55, 0, 0],
        legL: [-1.05, -0.05, -0.14],
        shinL: [0.6, 0, 0],
      },
      offset: { y: 0.02, z: 0.22 },
    },
  ],
  [
    0.78,
    {
      rot: {
        pelvis: [-1.57, 0, 0],
        torso: [0.14, 0.05, 0],
        head: [0.3, 0, 0],
        armR: [0.1, 0.2, 1.2],
        forearmR: [-0.35, 0, 0.1],
        armL: [0.1, -0.2, -1.2],
        forearmL: [-0.35, 0, -0.1],
        legR: [-0.85, 0.05, 0.18],
        shinR: [1.15, 0, 0],
        legL: [-0.75, -0.05, -0.18],
        shinL: [1.05, 0, 0],
      },
      offset: { y: -0.42, z: 0.16 },
    },
  ],
  [
    0.94,
    {
      rot: {
        pelvis: [-1.05, 0, 0],
        torso: [0.55, 0.05, 0],
        head: [0.1, 0, 0],
        armR: [-0.35, 0.2, 0.85],
        forearmR: [-1.15, 0, 0.15],
        armL: [-0.35, -0.2, -0.85],
        forearmL: [-1.15, 0, -0.15],
        legR: [-0.45, 0.05, 0.16],
        shinR: [1.0, 0, 0],
        legL: [-0.35, -0.05, -0.16],
        shinL: [0.9, 0, 0],
      },
      offset: { y: -0.3, z: 0.12 },
    },
  ],
  [
    1.1,
    {
      rot: {
        pelvis: [0.08, 0, 0],
        torso: [0.3, 0, 0],
        head: [-0.08, 0, 0],
        armR: [-0.85, 0.1, 0.6],
        forearmR: [-1.45, 0, 0.12],
        armL: [-0.9, -0.1, -0.6],
        forearmL: [-1.45, 0, -0.12],
        legR: [-0.45, 0.05, 0.14],
        shinR: [0.8, 0, 0],
        legL: [-0.35, -0.05, -0.14],
        shinL: [0.7, 0, 0],
      },
      offset: { y: 0.04, z: 0.05 },
    },
  ],
  [
    1.24,
    {
      rot: {
        torso: [0.1, -0.1, 0],
        head: [-0.02, 0.1, 0],
        armR: [-0.98, 0.06, 0.36],
        forearmR: [-1.52, 0, 0.12],
        armL: [-1.04, -0.06, -0.36],
        forearmL: [-1.5, 0, -0.12],
        legR: [-0.18, 0.05, 0.13],
        shinR: [0.3, 0, 0],
        legL: [-0.02, -0.05, -0.13],
        shinL: [0.24, 0, 0],
      },
      offset: { y: -0.02 },
    },
  ],
  [1.36, undefined],
]);

const SUPERMAN_PUNCH = buildClip(1.14, 0.44, [
  [0, undefined],
  [
    0.14,
    {
      rot: {
        pelvis: [0.05, 0.15, 0],
        torso: [0.32, 0.6, 0],
        head: [-0.12, -0.3, 0],
        armR: [0.3, 0.15, 0.45],
        forearmR: [-1.35, 0, 0.2],
        armL: [-1.15, -0.1, -0.55],
        forearmL: [-1.7, 0, -0.15],
        legR: [-0.55, 0.05, 0.14],
        shinR: [1.0, 0, 0],
        legL: [-0.45, -0.05, -0.14],
        shinL: [0.9, 0, 0],
      },
      offset: { y: -0.22, z: -0.06 },
    },
  ],
  [
    0.28,
    {
      rot: {
        pelvis: [0.75, 0, 0],
        torso: [0.15, -0.25, 0],
        head: [-0.25, 0.15, 0],
        armR: [-1.5, 0.05, 0.2],
        forearmR: [-0.25, 0, 0.05],
        armL: [0.45, 0, -0.4],
        forearmL: [-0.5, 0, -0.1],
        legR: [0.15, 0, 0.12],
        shinR: [0.6, 0, 0],
        legL: [0.05, 0, -0.12],
        shinL: [0.65, 0, 0],
      },
      offset: { y: 0.26, z: 0.26 },
    },
  ],
  [
    0.44,
    {
      rot: {
        pelvis: [1.12, 0, 0],
        torso: [0.08, -0.32, 0],
        head: [-0.32, 0.2, 0],
        armR: [-1.58, 0.05, 0.16],
        forearmR: [-0.03, 0, 0],
        armL: [0.55, 0, -0.45],
        forearmL: [-0.4, 0, -0.1],
        legR: [0.35, 0.05, 0.1],
        shinR: [0.42, 0, 0],
        legL: [0.25, -0.05, -0.1],
        shinL: [0.48, 0, 0],
      },
      offset: { y: 0.34, z: 0.38 },
    },
  ],
  [
    0.62,
    {
      rot: {
        pelvis: [0.78, 0, 0],
        torso: [0.2, -0.1, 0],
        head: [-0.15, 0.08, 0],
        armR: [-0.95, 0.12, 0.55],
        forearmR: [-1.25, 0, 0.1],
        armL: [-0.65, -0.1, -0.6],
        forearmL: [-1.3, 0, -0.1],
        legR: [-0.1, 0.05, 0.14],
        shinR: [0.95, 0, 0],
        legL: [-0.25, -0.05, -0.14],
        shinL: [1.0, 0, 0],
      },
      offset: { y: 0.12, z: 0.26 },
    },
  ],
  [
    0.79,
    {
      rot: {
        pelvis: [0.32, 0, 0],
        torso: [0.5, 0.04, 0],
        head: [-0.2, 0, 0],
        armR: [-0.6, 0.15, 0.8],
        forearmR: [-1.45, 0, 0.15],
        armL: [-0.65, -0.15, -0.8],
        forearmL: [-1.45, 0, -0.15],
        legR: [-0.78, 0.05, 0.16],
        shinR: [1.3, 0, 0],
        legL: [-0.68, -0.05, -0.16],
        shinL: [1.18, 0, 0],
      },
      offset: { y: -0.26, z: 0.12 },
    },
  ],
  [
    1.0,
    {
      rot: {
        torso: [0.18, -0.08, 0],
        head: [-0.04, 0.08, 0],
        armR: [-0.97, 0.06, 0.36],
        forearmR: [-1.52, 0, 0.12],
        armL: [-1.04, -0.06, -0.36],
        forearmL: [-1.5, 0, -0.12],
        legR: [-0.22, 0.05, 0.13],
        shinR: [0.36, 0, 0],
        legL: [-0.04, -0.05, -0.13],
        shinL: [0.28, 0, 0],
      },
      offset: { y: -0.03 },
    },
  ],
  [1.14, undefined],
]);

const SUPLEX = buildClip(1.22, 0.5, [
  [0, undefined],
  [
    0.15,
    {
      rot: {
        torso: [0.34, 0.12, 0],
        head: [-0.14, -0.08, 0],
        armR: [-1.38, 0.05, 0.16],
        forearmR: [-0.38, 0, 0.02],
        armL: [-1.38, -0.05, -0.16],
        forearmL: [-0.38, 0, -0.02],
        legR: [-0.45, 0.05, 0.14],
        shinR: [0.82, 0, 0],
        legL: [-0.35, -0.05, -0.14],
        shinL: [0.72, 0, 0],
      },
      offset: { y: -0.14, z: -0.05 },
    },
  ],
  [
    0.31,
    {
      rot: {
        pelvis: [-0.2, 0, 0],
        torso: [-0.28, 0, 0],
        head: [0.12, 0.06, 0],
        armR: [-2.3, 0.08, 0.26],
        forearmR: [-0.52, 0, 0.04],
        armL: [-2.3, -0.08, -0.26],
        forearmL: [-0.52, 0, -0.04],
        legR: [-0.35, 0.05, 0.16],
        shinR: [0.72, 0, 0],
        legL: [-0.28, -0.05, -0.16],
        shinL: [0.64, 0, 0],
      },
      offset: { y: 0.1, z: 0.05 },
    },
  ],
  [
    0.5,
    {
      rot: {
        pelvis: [-0.16, 0, 0],
        torso: [-0.42, 0, 0],
        head: [0.18, 0.08, 0],
        armR: [-2.78, 0.1, 0.2],
        forearmR: [-0.22, 0, 0.02],
        armL: [-2.78, -0.1, -0.2],
        forearmL: [-0.22, 0, -0.02],
        legR: [-0.3, 0.05, 0.18],
        shinR: [0.7, 0, 0],
        legL: [-0.22, -0.05, -0.18],
        shinL: [0.6, 0, 0],
      },
      offset: { y: 0.16, z: 0.2 },
    },
  ],
  [
    0.67,
    {
      rot: {
        pelvis: [0.12, 0, 0],
        torso: [0.38, 0, 0],
        head: [-0.15, 0.05, 0],
        armR: [-1.2, 0.15, 0.5],
        forearmR: [-1.15, 0, 0.1],
        armL: [-1.2, -0.15, -0.5],
        forearmL: [-1.15, 0, -0.1],
        legR: [-0.32, 0.05, 0.16],
        shinR: [0.6, 0, 0],
        legL: [-0.22, -0.05, -0.16],
        shinL: [0.52, 0, 0],
      },
      offset: { y: -0.12, z: 0.08 },
    },
  ],
  [
    0.9,
    {
      rot: {
        torso: [0.16, -0.1, 0],
        head: [-0.04, 0.1, 0],
        armR: [-0.98, 0.06, 0.36],
        forearmR: [-1.52, 0, 0.12],
        armL: [-1.04, -0.06, -0.36],
        forearmL: [-1.5, 0, -0.12],
        legR: [-0.24, 0.05, 0.13],
        shinR: [0.38, 0, 0],
        legL: [-0.06, -0.05, -0.13],
        shinL: [0.3, 0, 0],
      },
      offset: { y: -0.02 },
    },
  ],
  [1.22, undefined],
]);

export const CLIPS: Record<ShowdownMove, MoveClip> = {
  jab: JAB,
  hook: HOOK,
  uppercut: UPPERCUT,
  kick: KICK,
  spin_kick: SPIN_KICK,
  body_slam: BODY_SLAM,
  roundhouse: ROUNDHOUSE,
  backflip_kick: BACKFLIP_KICK,
  flying_knee: FLYING_KNEE,
  spinning_backfist: SPINNING_BACKFIST,
  dropkick: DROPKICK,
  superman_punch: SUPERMAN_PUNCH,
  suplex: SUPLEX,
};

/** Sichtbare Treffer-Reaktionen (Dauer in Sekunden). */
export const REACTION_DURATION: Record<ShowdownReaction, number> = {
  stagger: 0.5,
  knockback: 0.78,
  knockdown: 0.35,
};

export const GETUP_DURATION = 0.9;
export const TIE_DURATION = 1.05;
/** Sichtbare Dauer von Provokation (Taunt) und Rückwärts-Ausweichrolle. */
export const TAUNT_DURATION = 0.95;
export const BACKFLIP_DODGE_DURATION = 0.68;

/** Runde 7: reiner Rückwärts-Salto als Ausweichmanöver. */
function backflipDodgePose(t: number, phase = 0): RigPose {
  const u = clamp01(t / BACKFLIP_DODGE_DURATION);
  const arc = Math.sin(Math.PI * u);
  const p = baseGuardPose();
  // Ganzkörper-Salto rückwärts um die Hüfte (2π → optisch wieder aufrecht)
  p.rot.pelvis = [-Math.PI * 2 * (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2), 0, 0];
  p.rot.torso = [0.28, 0.12, 0];
  p.rot.head = [0.12, -0.08, 0];
  p.rot.armR = [-1.25 - arc * 0.55, 0.1, 0.55 + arc * 0.35];
  p.rot.forearmR = [-1.75, 0, 0.12];
  p.rot.armL = [-1.25 - arc * 0.55, -0.1, -0.55 - arc * 0.35];
  p.rot.forearmL = [-1.75, 0, -0.12];
  p.rot.legR = [-1.15 - arc * 0.35, 0.05, 0.14];
  p.rot.shinR = [1.55, 0, 0];
  p.rot.legL = [-1.0 - arc * 0.3, -0.05, -0.14];
  p.rot.shinL = [1.45, 0, 0];
  p.offset.y = arc * 0.62;
  p.offset.z = -arc * 0.12;
  p.offset.x = Math.sin(phase) * 0;
  return p;
}

/** Runde 7: Provokation – Doppel-Bizeps-Flex, dann Fingerzeig zum Gegner. */
function tauntPose(t: number, phase = 0): RigPose {
  const env =
    t < 0.12
      ? easeOut(clamp01(t / 0.12))
      : t > TAUNT_DURATION - 0.18
        ? 1 - easeInOut(clamp01((t - (TAUNT_DURATION - 0.18)) / 0.18))
        : 1;
  const point =
    smoothstep(clamp01((t - 0.34) / 0.14)) * (1 - smoothstep(clamp01((t - 0.68) / 0.14)));
  const beat = Math.sin(t * 18 + phase) * 0.5 + 0.5;
  const p = baseGuardPose();
  p.offset.y = env * (0.02 + beat * 0.035);
  p.rot.pelvis = [0, Math.sin(t * 6 + phase) * 0.06 * env, 0];
  p.rot.torso = [-0.28 * env, -0.18 * env + Math.sin(t * 9) * 0.06 * env, 0];
  p.rot.head = [-0.3 * env, 0.22 * env, 0];
  // Ausgestreckte Arme hoch (doppelter Bizeps-Flex), danach energischer Fingerzeig
  p.rot.armR = [
    lerp(p.rot.armR[0], lerp(-2.62 - beat * 0.16, -1.58, point), env),
    0.12 * env,
    lerp(p.rot.armR[2], lerp(0.58, 0.06, point), env),
  ];
  p.rot.forearmR = [lerp(p.rot.forearmR[0], lerp(-0.42 - beat * 0.22, -0.06, point), env), 0, 0];
  p.rot.armL = [
    lerp(p.rot.armL[0], lerp(-2.62 - beat * 0.16, -0.78, point), env),
    -0.12 * env,
    lerp(p.rot.armL[2], lerp(-0.58, -0.62, point), env),
  ];
  p.rot.forearmL = [lerp(p.rot.forearmL[0], lerp(-0.42 - beat * 0.22, -1.35, point), env), 0, 0];
  p.rot.legR = [p.rot.legR[0] + Math.sin(t * 13) * 0.04 * env, 0.05, 0.13];
  p.rot.shinR = [0.3 + Math.sin(t * 13) * 0.06 * env, 0, 0];
  return p;
}

/** Normalisiert volle Umdrehungen für den Übergang Clip → Lokomotion. */
function wrapPoseForBlend(p: RigPose): RigPose {
  const out = clonePose(p);
  const wrap = (a: number): number => {
    let x = a % (Math.PI * 2);
    if (x > Math.PI) x -= Math.PI * 2;
    if (x < -Math.PI) x += Math.PI * 2;
    return x;
  };
  out.offset.yaw = wrap(out.offset.yaw);
  out.rot.pelvis[0] = wrap(out.rot.pelvis[0]);
  return out;
}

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

/* ------------------------------------------------------------------ */
/* Lauf-/Stand-Animation mit Fuß-IK (kein Gleiten)                     */
/* ------------------------------------------------------------------ */

export interface GaitView {
  /** Schrittphase in Zyklen, aus zurückgelegter Strecke gespeist */
  phase: number;
  /** tatsächliche Boden-Geschwindigkeit (m/s) */
  speed: number;
  /** 0 = Gehen, 1 = Laufen */
  runBlend: number;
  /** Bewegungsrichtung in lokalen Koordinaten (x rechts, z vorne) */
  dirX: number;
  dirZ: number;
  /** Phase für Dreh-Tippelschritte (aus gedrehtem Winkel) */
  turnPhase: number;
  /** 0..1: wie stark gerade auf der Stelle gedreht wird */
  turnAmt: number;
  /** Wipp-Phase (Radiant) für die Boxer-Stance */
  bounce: number;
  /** Modell-Skalierung (Welt pro Modell-Einheit) */
  scale: number;
  /** Hüftbreite (Hüftgelenk x in Modell-Einheiten, abhängig vom Build) */
  hipX: number;
}

export interface TumbleArc {
  start: number;
  dur: number;
  /** Scheitelhöhe in Weltmetern */
  height: number;
  /** Gesamtdrehung um die Körperachse (Vielfache von ±2π) */
  spin: number;
}

export interface PoseRuntime {
  action: AnimAction;
  /** individuelle Phase je Figur */
  phase: number;
  /** zusätzliche Sprunghöhe (Einlauf) in Weltmetern */
  yHop: number;
  gait: GaitView;
  /** rein optischer Schleuderbogen (z. B. Uppercut/Suplex-Treffer) */
  tumble?: TumbleArc | null;
}

const GAIT_MAX_SPEED = 4.2;
const REACTION_KNOCKBACK_DUR = 0.86;
const REACTION_STAGGER_DUR = 0.46;
const GUARD_TOTAL = 0.5;

const mix3 = (target: V3, source: V3, k: number): void => {
  const t = clamp01(k);
  target[0] = lerp(source[0], target[0], t);
  target[1] = lerp(source[1], target[1], t);
  target[2] = lerp(source[2], target[2], t);
};

/**
 * Boxer-Stance + Laufzyklus mit analytischer Bein-IK. Die Fußziele werden
 * lokal aus der aus Strecke gespeisten Schrittphase berechnet; die Wurzelhöhe
 * wird in den Zielen kompensiert, sodass die Sohlen in der Standphase exakt
 * auf dem Boden bleiben. Beim Laufen neigt sich der Oberkörper in
 * Bewegungsrichtung, die Arme schwingen gegengleich. Stillstand = leichtes
 * Wippen/Fußwechsel, Drehen auf der Stelle = kleine Tippelschritte.
 */
function locomotionPose(rt: PoseRuntime, _now: number, extraCrouch = 0): RigPose {
  const g = rt.gait;
  const params = gaitCycleParams(g.speed, g.scale, g.runBlend);
  const speedNorm = clamp01(g.speed / GAIT_MAX_SPEED);
  const moveBlend = smoothstep((g.speed - 0.05) / 0.42);
  const idleW = 1 - moveBlend;
  const beat = g.bounce + rt.phase * 1.9;
  const bob = Math.sin(beat);
  const sway = Math.sin(beat * 0.5 + 0.7);

  const p = baseGuardPose();
  const idleY = -0.05 + bob * 0.016;
  const gaitY = -0.105 - 0.012 * params.runBlend + Math.cos(Math.PI * 4 * g.phase) * 0.016;
  const offsetY = lerp(idleY, gaitY, moveBlend) - extraCrouch;
  p.offset.x = 0;
  p.offset.z = 0;
  p.offset.yaw = 0;
  p.offset.y = offsetY;

  let dx = g.dirX;
  let dz = g.dirZ;
  const dl = Math.hypot(dx, dz);
  if (dl < 0.001) {
    dx = 0;
    dz = 1;
  } else {
    dx /= dl;
    dz /= dl;
  }

  const stepCos = Math.cos(Math.PI * 2 * g.phase); // +1 = rechter Fuß vorn
  const gaitTwist = stepCos * moveBlend * (0.12 + 0.08 * params.runBlend);

  p.rot.pelvis = [0, 0, 0];
  p.rot.torso[0] = 0.07 + dz * 0.22 * speedNorm * moveBlend + bob * 0.025 * idleW;
  p.rot.torso[1] = -0.2 - gaitTwist + sway * 0.12 * idleW;
  p.rot.torso[2] = -dx * 0.15 * speedNorm * moveBlend + sway * 0.055 * idleW;
  p.rot.head[0] = -0.02 - (p.rot.torso[0] - 0.07) * 0.55 + bob * 0.02 * idleW;
  p.rot.head[1] = 0.18 + gaitTwist * 0.55 - sway * 0.08 * idleW;
  p.rot.head[2] = -p.rot.torso[2] * 0.5 - sway * 0.03 * idleW;

  const swingAmp = (0.24 + 0.32 * params.runBlend) * moveBlend * clamp01(g.speed / 1.0);
  p.rot.armR[0] = -0.98 + stepCos * swingAmp + bob * 0.05 * idleW;
  p.rot.armR[1] = 0.06;
  p.rot.armR[2] = 0.34 - sway * 0.05 * idleW - dx * 0.06 * moveBlend;
  p.rot.forearmR[0] = -1.52 + stepCos * swingAmp * 0.35 + bob * 0.035 * idleW;
  p.rot.forearmR[1] = 0;
  p.rot.forearmR[2] = 0.12;
  p.rot.armL[0] = -1.05 - stepCos * swingAmp - bob * 0.05 * idleW;
  p.rot.armL[1] = -0.06;
  p.rot.armL[2] = -0.38 - sway * 0.05 * idleW - dx * 0.06 * moveBlend;
  p.rot.forearmL[0] = -1.45 - stepCos * swingAmp * 0.35 - bob * 0.035 * idleW;
  p.rot.forearmL[1] = 0;
  p.rot.forearmL[2] = -0.12;

  const footR = gaitFootSample(g.phase, 'right', params);
  const footL = gaitFootSample(g.phase, 'left', params);
  const width = lerp(0.145, 0.118, params.runBlend);
  const perpX = dz;
  const perpZ = -dx;
  const grx = perpX * width + dx * footR.along;
  const grz = perpZ * width + dz * footR.along;
  const glx = -perpX * width + dx * footL.along;
  const glz = -perpZ * width + dz * footL.along;

  const idleRx = 0.145;
  const idleRz = 0.095;
  const idleLx = -0.15;
  const idleLz = -0.075;
  const frx = lerp(idleRx, grx, moveBlend);
  const frz = lerp(idleRz, grz, moveBlend);
  const flx = lerp(idleLx, glx, moveBlend);
  const flz = lerp(idleLz, glz, moveBlend);

  const tapR = Math.max(0, bob) * 0.022 * idleW;
  const tapL = Math.max(0, -bob) * 0.022 * idleW;
  let liftR = footR.lift * moveBlend + tapR;
  let liftL = footL.lift * moveBlend + tapL;
  let pitchR = footR.pitch * moveBlend + (tapR / 0.022) * 0.2;
  let pitchL = footL.pitch * moveBlend + (tapL / 0.022) * 0.2;

  const turnAmt = g.turnAmt * (1 - moveBlend * 0.65);
  if (turnAmt > 0.01) {
    const tw = Math.sin(Math.PI * 2 * g.turnPhase);
    const rStep = Math.max(0, tw) * 0.036 * turnAmt;
    const lStep = Math.max(0, -tw) * 0.036 * turnAmt;
    liftR += rStep;
    liftL += lStep;
    pitchR += (rStep / 0.036) * 0.22 * turnAmt;
    pitchL += (lStep / 0.036) * 0.22 * turnAmt;
  }

  const footY = RIG_DIMS.ankleY - offsetY;
  applyLegTargets(
    p,
    { x: flx, y: footY + liftL, z: flz, pitch: pitchL },
    { x: frx, y: footY + liftR, z: frz, pitch: pitchR },
    g.hipX,
  );
  return p;
}

function reactionEnvelope(reaction: ShowdownReaction, t: number): number {
  if (reaction === 'knockback') {
    return t < 0.07 ? easeOut(t / 0.07) : 1 - easeInOut(clamp01((t - 0.24) / 0.56));
  }
  return t < 0.055 ? easeOut(t / 0.055) : 1 - easeInOut(clamp01((t - 0.1) / 0.36));
}

function applyHitOverlay(p: RigPose, action: AnimAction, t: number, env: number, phase: number): void {
  const reaction = action.reaction ?? 'stagger';
  const move = action.move ?? 'jab';
  const heavy = reaction === 'knockback';
  const hook =
    move === 'hook' ||
    move === 'spin_kick' ||
    move === 'spinning_backfist' ||
    move === 'roundhouse';
  const upper = move === 'uppercut' || move === 'superman_punch' || move === 'flying_knee';
  const slam = move === 'body_slam' || move === 'suplex' || move === 'dropkick';
  const twist = hook
    ? move === 'spin_kick' || move === 'roundhouse'
      ? -0.78
      : move === 'spinning_backfist'
        ? 0.92
        : 0.72
    : 0.2;
  const dirV = move === 'spin_kick' || move === 'roundhouse' || move === 'spinning_backfist' ? -1 : 1;
  const wobble = Math.sin(t * 26 + phase) * (reaction === 'stagger' ? 0.1 : 0.05) * env;

  p.rot.torso[0] = lerp(
    p.rot.torso[0],
    heavy ? -0.62 : slam ? -0.55 : -0.38 - (upper ? 0.14 : 0),
    env,
  );
  p.rot.torso[1] = lerp(p.rot.torso[1], p.rot.torso[1] + twist * (heavy ? 0.45 : 0.8), env) + wobble;
  p.rot.torso[2] = lerp(p.rot.torso[2], p.rot.torso[2] + twist * 0.25 * dirV, env) + Math.sin(t * 17) * 0.07 * env;
  p.rot.head[0] = lerp(p.rot.head[0], upper ? -0.8 : -0.64, env) + Math.sin(t * 23 + 0.4) * 0.07 * env;
  p.rot.head[1] = lerp(p.rot.head[1], p.rot.head[1] + twist * 0.85, env) - wobble * 1.2;
  p.rot.head[2] = lerp(p.rot.head[2], (upper ? 0.24 : 0.1) * dirV, env) + Math.sin(t * 19) * 0.1 * env;

  const flail = heavy ? 1 : 0.62;
  mix3(p.rot.armR, [heavy ? -1.35 : -0.55, 0.1, 0.95], env * flail);
  mix3(p.rot.forearmR, [heavy ? -0.75 : -1.2, 0, 0.2], env);
  mix3(p.rot.armL, [heavy ? -1.5 : -0.7, -0.1, -1.0], env * flail);
  mix3(p.rot.forearmL, [heavy ? -0.65 : -1.15, 0, -0.2], env);
}

function applyGuardOverlay(p: RigPose, t: number, env: number): void {
  const tremble = Math.sin(t * 40) * 0.014;
  p.rot.torso[0] = lerp(p.rot.torso[0], 0.16, env);
  p.rot.torso[1] = lerp(p.rot.torso[1], -0.06, env);
  p.rot.head[0] = lerp(p.rot.head[0], 0.12, env);
  p.rot.head[1] = lerp(p.rot.head[1], 0.08, env);
  p.rot.armR[0] = lerp(p.rot.armR[0], -1.46 + tremble, env);
  p.rot.armR[2] = lerp(p.rot.armR[2], 0.04, env);
  p.rot.forearmR[0] = lerp(p.rot.forearmR[0], -2.15, env);
  p.rot.armL[0] = lerp(p.rot.armL[0], -1.46 - tremble, env);
  p.rot.armL[2] = lerp(p.rot.armL[2], -0.04, env);
  p.rot.forearmL[0] = lerp(p.rot.forearmL[0], -2.15, env);
}

function applyDodgeOverlay(p: RigPose, _t: number, env: number, sideX: number): void {
  const side = Math.max(-1, Math.min(1, sideX));
  p.rot.torso[0] = lerp(p.rot.torso[0], 0.32, env);
  p.rot.torso[2] = lerp(p.rot.torso[2], -side * 0.55, env);
  p.rot.head[0] = lerp(p.rot.head[0], -0.06, env);
  p.rot.head[2] = lerp(p.rot.head[2], side * 0.32, env);
  p.rot.armR[0] = lerp(p.rot.armR[0], -1.18, env * 0.85);
  p.rot.armR[2] = lerp(p.rot.armR[2], 0.16, env);
  p.rot.forearmR[0] = lerp(p.rot.forearmR[0], -1.95, env);
  p.rot.armL[0] = lerp(p.rot.armL[0], -1.22, env * 0.85);
  p.rot.armL[2] = lerp(p.rot.armL[2], -0.2, env);
  p.rot.forearmL[0] = lerp(p.rot.forearmL[0], -1.9, env);
}

function getupPoseIK(rt: PoseRuntime, elapsed: number, now: number): RigPose {
  const t = Math.max(0, elapsed);
  const rise = easeInOut(clamp01(t / GETUP_DURATION));
  const w = 1 - rise;
  const loco = locomotionPose(rt, now, w * 0.44);
  const p = clonePose(loco);
  p.rot.torso[0] = lerp(p.rot.torso[0], 1.22, w);
  p.rot.head[0] = lerp(p.rot.head[0], -0.5, w);
  p.rot.armR[0] = lerp(p.rot.armR[0], -0.38, w);
  p.rot.armR[2] = lerp(p.rot.armR[2], 0.68, w);
  p.rot.forearmR[0] = lerp(p.rot.forearmR[0], -1.5, w);
  p.rot.armL[0] = lerp(p.rot.armL[0], -0.56, w);
  p.rot.armL[2] = lerp(p.rot.armL[2], -0.66, w);
  p.rot.forearmL[0] = lerp(p.rot.forearmL[0], -1.58, w);
  p.rot.torso[1] += Math.sin(t * 7) * 0.12 * w;
  return p;
}

function guardEnvelope(t: number): number {
  const inA = easeOut(clamp01(t / 0.07));
  const outA = 1 - smoothstep(clamp01((t - (GUARD_TOTAL - 0.12)) / 0.12));
  return inA * outA;
}

function dodgeEnvelope(t: number): number {
  return t < 0.07 ? easeOut(t / 0.07) : 1 - easeInOut(clamp01((t - 0.16) / 0.3));
}

/* ------------------------------------------------------------------ */
/* Zentrale Abtastung                                                  */
/* ------------------------------------------------------------------ */

/**
 * Liefert die Pose für eine Animations-Aktion zum Zeitpunkt `now` oder `null`,
 * wenn die Figur (noch) nicht sichtbar ist (verzögerter Einlauf / am Boden).
 */
export function sampleFighterPose(rt: PoseRuntime, now: number): RigPose | null {
  const action = rt.action;
  const elapsed = now - action.start - (action.delay ?? 0);
  switch (action.type) {
    case 'hidden':
    case 'down':
      return null;
    case 'run':
      if (elapsed < 0) return null;
      return locomotionPose(rt, now, 0);
    case 'move': {
      const clip = CLIPS[action.move ?? 'jab'];
      const limit = MOVE_LUNGE_LIMIT[action.move ?? 'jab'];
      const clampLunge = (p: RigPose): RigPose => {
        if (p.offset.z > limit) p.offset.z = limit;
        return p;
      };
      if (elapsed < 0) return locomotionPose(rt, now, 0);
      const t = Math.max(0, Math.min(elapsed, clip.duration + 0.08));
      const clipPose = clampLunge(sampleKeys(clip.keys, t));
      const loco = locomotionPose(rt, now, 0);
      if (t < 0.07) return lerpPose(loco, clipPose, smoothstep(t / 0.07));
      const outStart = clip.duration - 0.1;
      if (t > outStart) {
        // Volle Umdrehungen (Spin/Frontflip) vor dem Rückblenden auf 0 wickeln,
        // damit die Figur am Clipende nicht rückwärts zurückschnurrt.
        return lerpPose(
          wrapPoseForBlend(clipPose),
          loco,
          smoothstep((t - outStart) / (clip.duration + 0.08 - outStart)),
        );
      }
      return clipPose;
    }
    case 'hit': {
      const reaction = action.reaction ?? 'stagger';
      const reactionDur = reaction === 'knockback' ? REACTION_KNOCKBACK_DUR : REACTION_STAGGER_DUR;
      const tb = rt.tumble ?? null;
      const tbElapsed = tb ? now - tb.start : -1;
      const tbActive = Boolean(tb && tbElapsed >= 0 && tbElapsed <= tb.dur);
      const dur = Math.max(reactionDur, tb ? tb.dur : 0);
      if (elapsed < 0) return locomotionPose(rt, now, 0);
      if (elapsed > dur) return locomotionPose(rt, now, 0);
      const baseEnv = reactionEnvelope(reaction, elapsed);
      const kickEnv = tbActive && tb ? Math.sin(Math.PI * clamp01(tbElapsed / tb.dur)) : 0;
      const env = Math.max(baseEnv, kickEnv * 0.78);
      const crouch = (reaction === 'knockback' ? 0.032 : 0.018) * baseEnv;
      const loco = locomotionPose(rt, now, crouch);
      applyHitOverlay(loco, action, elapsed, env, rt.phase);
      if (tbActive && tb) {
        const u = clamp01(tbElapsed / tb.dur);
        loco.offset.y += Math.sin(Math.PI * u) * (tb.height / Math.max(0.1, rt.gait.scale));
        loco.rot.pelvis[0] += tb.spin * u;
      }
      return loco;
    }
    case 'guard': {
      const t = Math.max(0, elapsed);
      const env = guardEnvelope(t);
      const loco = locomotionPose(rt, now, 0.06 * env);
      applyGuardOverlay(loco, t, env);
      return loco;
    }
    case 'dodge': {
      const t = Math.max(0, elapsed);
      if (action.variant === 'backflip') {
        if (t >= BACKFLIP_DODGE_DURATION) return locomotionPose(rt, now, 0);
        return backflipDodgePose(t, rt.phase);
      }
      const env = dodgeEnvelope(t);
      const loco = locomotionPose(rt, now, 0.075 * env);
      applyDodgeOverlay(loco, t, env, rt.gait.dirX);
      return loco;
    }
    case 'taunt': {
      if (elapsed < 0) return locomotionPose(rt, now, 0);
      if (elapsed >= TAUNT_DURATION) return locomotionPose(rt, now, 0);
      return tauntPose(elapsed, rt.phase);
    }
    case 'getup':
      return getupPoseIK(rt, Math.max(0, elapsed), now);
    case 'tie':
      return tiePose(Math.max(0, elapsed));
    case 'cheer':
      return cheerPose(Math.max(0, elapsed));
    case 'victory':
      return victoryPose(Math.max(0, elapsed), action.template ?? 'generic_dance', rt.phase);
    case 'triumph':
      return triumphPose(Math.max(0, elapsed), rt.phase);
    case 'idle':
    default:
      return locomotionPose(rt, now, 0);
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
  roundhouse: 'Roundhouse-Kick',
  backflip_kick: 'Backflip-Kick',
  flying_knee: 'Flying Knee',
  spinning_backfist: 'Spinning Backfist',
  dropkick: 'Dropkick',
  superman_punch: 'Superman Punch',
  suplex: 'Suplex',
};

export { easeOutBack, lerp };
