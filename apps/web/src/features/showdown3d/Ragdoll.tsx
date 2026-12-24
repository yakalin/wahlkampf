import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BallCollider,
  CapsuleCollider,
  RigidBody,
  useRevoluteJoint,
  useSphericalJoint,
  type RapierRigidBody,
} from '@react-three/rapier';
import type { FighterRuntime, RagdollConfig, ShowdownWorld } from './stage';
import { seededRandom } from './resolve';
import { useStageGeometries } from './assets';
import { createFighterMaterials, disposeFighterMaterials } from './materials';

interface RagdollProps {
  runtime: FighterRuntime;
  config: RagdollConfig;
  world: ShowdownWorld;
  quality: 'high' | 'low';
}

interface BodyRefs {
  pelvis: RefObject<RapierRigidBody | null>;
  torso: RefObject<RapierRigidBody | null>;
  head: RefObject<RapierRigidBody | null>;
  upperArmR: RefObject<RapierRigidBody | null>;
  upperArmL: RefObject<RapierRigidBody | null>;
  forearmR: RefObject<RapierRigidBody | null>;
  forearmL: RefObject<RapierRigidBody | null>;
  thighR: RefObject<RapierRigidBody | null>;
  thighL: RefObject<RapierRigidBody | null>;
  shinR: RefObject<RapierRigidBody | null>;
  shinL: RefObject<RapierRigidBody | null>;
}

/* Ruhepose des Ragdolls (lokal, vor Höhen-Skalierung) – passend zu den Gelenkankern. */
const C = {
  pelvis: [0, 0.68, 0] as const,
  torso: [0, 1.02, 0] as const,
  head: [0, 1.52, 0] as const,
  upperArmR: [0.33, 0.92, 0] as const,
  upperArmL: [-0.33, 0.92, 0] as const,
  forearmR: [0.33, 0.6, 0] as const,
  forearmL: [-0.33, 0.6, 0] as const,
  thighR: [0.14, 0.48, 0] as const,
  thighL: [-0.14, 0.48, 0] as const,
  shinR: [0.14, 0.18, 0] as const,
  shinL: [-0.14, 0.18, 0] as const,
};

type LocalPoint = readonly [number, number, number];

function worldPose(
  local: LocalPoint,
  cfg: RagdollConfig,
): { position: [number, number, number]; rotation: [number, number, number] } {
  const s = cfg.scale;
  const cos = Math.cos(cfg.yaw);
  const sin = Math.sin(cfg.yaw);
  const lx = local[0] * s;
  const lz = local[2] * s;
  return {
    position: [cfg.x + lx * cos + lz * sin, local[1] * s, cfg.z - lx * sin + lz * cos],
    rotation: [0, cfg.yaw, 0],
  };
}

function useRagdollMotion(cfg: RagdollConfig) {
  return useMemo(() => {
    const rnd = seededRandom(cfg.seed);
    const spread = cfg.style === 'ko_crumple' ? 0.7 : 1.1;
    const lin = (k: number): [number, number, number] => [
      cfg.vx * k + (rnd() - 0.5) * spread,
      cfg.vy * (0.55 + 0.45 * k) + (rnd() - 0.5) * 0.7,
      cfg.vz * k + (rnd() - 0.5) * spread,
    ];
    const ang = (k: number): [number, number, number] => {
      if (cfg.style === 'ko_crumple') {
        // Sackt in sich zusammen: relativ wenig Drall, kippt seitlich weg.
        return [(rnd() - 0.5) * 1.2, (rnd() - 0.5) * 1.2, k * 1.4 + (rnd() - 0.5) * 1.0];
      }
      return [(rnd() - 0.5) * 6 * k, (rnd() - 0.5) * 4 * k, (rnd() - 0.5) * 6 * k];
    };
    return {
      pelvis: { linearVelocity: lin(1), angularVelocity: ang(0.8) },
      torso: { linearVelocity: lin(1), angularVelocity: ang(1.2) },
      head: { linearVelocity: lin(1.05), angularVelocity: ang(1.8) },
      upperArmR: { linearVelocity: lin(1.1), angularVelocity: ang(1.4) },
      upperArmL: { linearVelocity: lin(0.95), angularVelocity: ang(1.4) },
      forearmR: { linearVelocity: lin(1.15), angularVelocity: ang(1.6) },
      forearmL: { linearVelocity: lin(1.0), angularVelocity: ang(1.6) },
      thighR: { linearVelocity: lin(0.95), angularVelocity: ang(1.3) },
      thighL: { linearVelocity: lin(1.05), angularVelocity: ang(1.3) },
      shinR: { linearVelocity: lin(0.9), angularVelocity: ang(1.5) },
      shinL: { linearVelocity: lin(0.95), angularVelocity: ang(1.5) },
    };
  }, [cfg]);
}

/** Gelenkverbindungen (Kugel-/Drehgelenke mit Winkelgrenzen). */
function RagdollJoints({ refs, s }: { refs: BodyRefs; s: number }) {
  const r = (ref: RefObject<RapierRigidBody | null>) => ref as RefObject<RapierRigidBody>;
  const axis: [number, number, number] = [1, 0, 0];
  // Becken ↔ Torso ↔ Kopf (Kugelgelenke)
  useSphericalJoint(r(refs.pelvis), r(refs.torso), [
    [0, 0.14 * s, 0],
    [0, -0.2 * s, 0],
  ]);
  useSphericalJoint(r(refs.torso), r(refs.head), [
    [0, 0.18 * s, 0],
    [0, -0.32 * s, 0],
  ]);
  // Schultern (Kugel) + Ellbogen (Drehgelenk mit Grenzen)
  useSphericalJoint(r(refs.torso), r(refs.upperArmR), [
    [0.24 * s, 0.1 * s, 0],
    [-0.09 * s, 0.2 * s, 0],
  ]);
  useSphericalJoint(r(refs.torso), r(refs.upperArmL), [
    [-0.24 * s, 0.1 * s, 0],
    [0.09 * s, 0.2 * s, 0],
  ]);
  useRevoluteJoint(
    r(refs.upperArmR),
    r(refs.forearmR),
    [
      [0, -0.16 * s, 0],
      [0, 0.16 * s, 0],
      axis,
      [-2.4, 0.25],
    ],
  );
  useRevoluteJoint(
    r(refs.upperArmL),
    r(refs.forearmL),
    [
      [0, -0.16 * s, 0],
      [0, 0.16 * s, 0],
      axis,
      [-2.4, 0.25],
    ],
  );
  // Hüften (Kugel) + Knie (Drehgelenk mit Grenzen)
  useSphericalJoint(r(refs.pelvis), r(refs.thighR), [
    [0.14 * s, 0, 0],
    [0, 0.2 * s, 0],
  ]);
  useSphericalJoint(r(refs.pelvis), r(refs.thighL), [
    [-0.14 * s, 0, 0],
    [0, 0.2 * s, 0],
  ]);
  useRevoluteJoint(
    r(refs.thighR),
    r(refs.shinR),
    [
      [0, -0.13 * s, 0],
      [0, 0.17 * s, 0],
      axis,
      [-0.15, 2.3],
    ],
  );
  useRevoluteJoint(
    r(refs.thighL),
    r(refs.shinL),
    [
      [0, -0.13 * s, 0],
      [0, 0.17 * s, 0],
      axis,
      [-0.15, 2.3],
    ],
  );
  return null;
}

export function Ragdoll({ runtime, config, world, quality }: RagdollProps) {
  const geoms = useStageGeometries();
  const data = runtime.data;
  const logo = data.logoOnly;
  const cast = quality === 'high';
  const s = config.scale;

  const mats = useMemo(() => createFighterMaterials(data), [data]);
  useEffect(() => () => disposeFighterMaterials(mats), [mats]);

  const refs: BodyRefs = {
    pelvis: useRef<RapierRigidBody | null>(null),
    torso: useRef<RapierRigidBody | null>(null),
    head: useRef<RapierRigidBody | null>(null),
    upperArmR: useRef<RapierRigidBody | null>(null),
    upperArmL: useRef<RapierRigidBody | null>(null),
    forearmR: useRef<RapierRigidBody | null>(null),
    forearmL: useRef<RapierRigidBody | null>(null),
    thighR: useRef<RapierRigidBody | null>(null),
    thighL: useRef<RapierRigidBody | null>(null),
    shinR: useRef<RapierRigidBody | null>(null),
    shinL: useRef<RapierRigidBody | null>(null),
  };
  const motion = useRagdollMotion(config);

  useFrame(() => {
    const body = refs.pelvis.current;
    if (body) {
      const t = body.translation();
      const q = body.rotation();
      // Körper-Vorwärtsachse (+Z) projiziert auf den Boden → yaw für sauberes Aufstehen
      const fx = 2 * (q.x * q.z + q.w * q.y);
      const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
      const yaw = Math.hypot(fx, fz) > 0.35 ? Math.atan2(fx, fz) : undefined;
      world.reportRagdollPelvis(data.partyId, t.x, t.y, t.z, yaw);
    }
  });

  const rigidProps = {
    type: 'dynamic' as const,
    colliders: false as const,
    linearDamping: 0.15,
    angularDamping: 0.35,
    canSleep: true,
    ccd: true,
  };

  const sleeveMat = logo ? mats.outfit : mats.outfit;
  const legMat = logo ? mats.outfit : mats.pants;
  const bareForearm = !logo && data.appearance.outfit === 'shirt';

  const p = worldPose(C.pelvis, config);
  const t = worldPose(C.torso, config);
  const h = worldPose(C.head, config);
  const uar = worldPose(C.upperArmR, config);
  const ual = worldPose(C.upperArmL, config);
  const far = worldPose(C.forearmR, config);
  const fal = worldPose(C.forearmL, config);
  const thr = worldPose(C.thighR, config);
  const thl = worldPose(C.thighL, config);
  const shr = worldPose(C.shinR, config);
  const shl = worldPose(C.shinL, config);

  const hairStyle = data.appearance.hair_style;
  const hasHair = logo || hairStyle !== 'bald';
  const longHair = hairStyle === 'bob' || hairStyle === 'long';
  const topHair = hairStyle === 'bun' || hairStyle === 'ponytail' || hairStyle === 'curly';

  return (
    <>
      {/* Becken */}
      <RigidBody ref={refs.pelvis} position={p.position} rotation={p.rotation} {...rigidProps} {...motion.pelvis}>
        <BallCollider args={[0.17 * s]} restitution={0.25} friction={0.8} />
        <group scale={s}>
          <mesh geometry={geoms.sphere} material={logo ? mats.outfit : mats.accent} scale={[0.215, 0.16, 0.18]} castShadow={cast} />
          <mesh geometry={geoms.box} material={mats.white} position={[0, 0.065, 0.005]} scale={[0.32, 0.045, 0.29]} />
        </group>
      </RigidBody>

      {/* Torso */}
      <RigidBody ref={refs.torso} position={t.position} rotation={t.rotation} {...rigidProps} {...motion.torso}>
        <CapsuleCollider args={[0.16 * s, 0.17 * s]} restitution={0.25} friction={0.8} />
        <group scale={s}>
          <mesh
            geometry={geoms.torso}
            material={logo ? mats.outfit : data.appearance.outfit === 'shirt' ? mats.shirt : mats.outfit}
            scale={[1, 1, 0.82]}
            castShadow={cast}
          />
          {!logo && (
            <mesh
              geometry={geoms.sphere}
              material={mats.shirt}
              position={[0, 0.09, 0.15]}
              scale={[0.085, 0.17, 0.06]}
            />
          )}
          {logo && (
            <mesh
              geometry={geoms.torus}
              material={mats.accent}
              position={[0, 0.02, 0.16]}
              scale={[0.09, 0.09, 0.06]}
            />
          )}
        </group>
      </RigidBody>

      {/* Kopf */}
      <RigidBody ref={refs.head} position={h.position} rotation={h.rotation} {...rigidProps} {...motion.head}>
        <BallCollider args={[0.26 * s]} restitution={0.35} friction={0.7} />
        <group scale={s}>
          <mesh
            geometry={geoms.sphere}
            material={mats.skin}
            position={[0, 0.02, 0]}
            scale={[0.3, 0.315, 0.285]}
            castShadow={cast}
          />
          {hasHair && (
            <mesh
              geometry={geoms.hairCap}
              material={mats.hair}
              position={[0, 0.03, -0.01]}
              scale={[0.31, 0.322, 0.297]}
              rotation={[-0.2, 0, 0]}
            />
          )}
          {longHair && (
            <mesh
              geometry={geoms.sphere}
              material={mats.hair}
              position={[0, -0.13, -0.15]}
              scale={[0.25, 0.3, 0.14]}
            />
          )}
          {topHair && (
            <mesh
              geometry={geoms.sphere}
              material={mats.hair}
              position={[0, 0.33, -0.04]}
              scale={[0.12, 0.12, 0.12]}
            />
          )}
          {logo ? (
            <mesh geometry={geoms.box} material={mats.visor} position={[0, 0.06, 0.225]} scale={[0.43, 0.17, 0.16]} />
          ) : (
            <>
              <mesh geometry={geoms.sphere} material={mats.eye} position={[-0.1, 0.05, 0.245]} scale={[0.055, 0.065, 0.045]} />
              <mesh geometry={geoms.sphere} material={mats.eye} position={[0.1, 0.05, 0.245]} scale={[0.055, 0.065, 0.045]} />
              <mesh geometry={geoms.sphere} material={mats.pupil} position={[-0.1, 0.05, 0.28]} scale={[0.026, 0.032, 0.022]} />
              <mesh geometry={geoms.sphere} material={mats.pupil} position={[0.1, 0.05, 0.28]} scale={[0.026, 0.032, 0.022]} />
              <mesh geometry={geoms.sphere} material={mats.skin} position={[0, -0.03, 0.29]} scale={[0.046, 0.052, 0.06]} />
              <mesh
                geometry={geoms.torusArc}
                material={mats.mouth}
                position={[0, -0.03, 0.27]}
                rotation={[0, 0, Math.PI]}
                scale={[0.066, 0.042, 0.05]}
              />
              {data.appearance.glasses !== 'none' && (
                <>
                  <mesh geometry={geoms.torus} material={mats.frame} position={[-0.105, 0.06, 0.28]} scale={[0.078, 0.078, 0.04]} />
                  <mesh geometry={geoms.torus} material={mats.frame} position={[0.105, 0.06, 0.28]} scale={[0.078, 0.078, 0.04]} />
                  <mesh geometry={geoms.box} material={mats.frame} position={[0, 0.065, 0.285]} scale={[0.06, 0.015, 0.02]} />
                </>
              )}
              {data.appearance.facial_hair === 'beard' && (
                <mesh geometry={geoms.sphere} material={mats.hair} position={[0, -0.16, 0.06]} scale={[0.26, 0.17, 0.24]} />
              )}
              {data.appearance.facial_hair === 'mustache' && (
                <mesh geometry={geoms.sphere} material={mats.hair} position={[0, -0.035, 0.285]} scale={[0.12, 0.028, 0.035]} />
              )}
            </>
          )}
        </group>
      </RigidBody>

      {/* Rechter Oberarm / Unterarm */}
      <RigidBody ref={refs.upperArmR} position={uar.position} rotation={uar.rotation} {...rigidProps} {...motion.upperArmR}>
        <CapsuleCollider args={[0.12 * s, 0.07 * s]} restitution={0.25} friction={0.75} />
        <group scale={s}>
          <mesh geometry={geoms.armUpper} material={sleeveMat} castShadow={cast} />
        </group>
      </RigidBody>
      <RigidBody ref={refs.forearmR} position={far.position} rotation={far.rotation} {...rigidProps} {...motion.forearmR}>
        <CapsuleCollider args={[0.12 * s, 0.065 * s]} restitution={0.25} friction={0.75} />
        <group scale={s}>
          <mesh geometry={geoms.armLower} material={bareForearm ? mats.skin : mats.outfit} castShadow={cast} />
          <mesh geometry={geoms.sphere} material={mats.glove} position={[0, -0.14, 0.015]} scale={[0.135, 0.145, 0.155]} castShadow={cast} />
          <mesh geometry={geoms.sphere} material={mats.glove} position={[-0.085, -0.13, 0.07]} scale={[0.062, 0.075, 0.075]} />
        </group>
      </RigidBody>

      {/* Linker Oberarm / Unterarm */}
      <RigidBody ref={refs.upperArmL} position={ual.position} rotation={ual.rotation} {...rigidProps} {...motion.upperArmL}>
        <CapsuleCollider args={[0.12 * s, 0.07 * s]} restitution={0.25} friction={0.75} />
        <group scale={s}>
          <mesh geometry={geoms.armUpper} material={sleeveMat} castShadow={cast} />
        </group>
      </RigidBody>
      <RigidBody ref={refs.forearmL} position={fal.position} rotation={fal.rotation} {...rigidProps} {...motion.forearmL}>
        <CapsuleCollider args={[0.12 * s, 0.065 * s]} restitution={0.25} friction={0.75} />
        <group scale={s}>
          <mesh geometry={geoms.armLower} material={bareForearm ? mats.skin : mats.outfit} castShadow={cast} />
          <mesh geometry={geoms.sphere} material={mats.glove} position={[0, -0.14, 0.015]} scale={[0.135, 0.145, 0.155]} castShadow={cast} />
          <mesh geometry={geoms.sphere} material={mats.glove} position={[0.085, -0.13, 0.07]} scale={[0.062, 0.075, 0.075]} />
        </group>
      </RigidBody>

      {/* Beine */}
      <RigidBody ref={refs.thighR} position={thr.position} rotation={thr.rotation} {...rigidProps} {...motion.thighR}>
        <CapsuleCollider args={[0.105 * s, 0.085 * s]} restitution={0.25} friction={0.8} />
        <group scale={s}>
          <mesh geometry={geoms.legThigh} material={legMat} castShadow={cast} />
        </group>
      </RigidBody>
      <RigidBody ref={refs.shinR} position={shr.position} rotation={shr.rotation} {...rigidProps} {...motion.shinR}>
        <CapsuleCollider args={[0.1 * s, 0.075 * s]} restitution={0.25} friction={0.8} />
        <group scale={s}>
          <mesh geometry={geoms.legShin} material={legMat} castShadow={cast} />
          <mesh geometry={geoms.box} material={mats.shoe} position={[0, -0.13, 0.065]} scale={[0.15, 0.1, 0.26]} />
        </group>
      </RigidBody>
      <RigidBody ref={refs.thighL} position={thl.position} rotation={thl.rotation} {...rigidProps} {...motion.thighL}>
        <CapsuleCollider args={[0.105 * s, 0.085 * s]} restitution={0.25} friction={0.8} />
        <group scale={s}>
          <mesh geometry={geoms.legThigh} material={legMat} castShadow={cast} />
        </group>
      </RigidBody>
      <RigidBody ref={refs.shinL} position={shl.position} rotation={shl.rotation} {...rigidProps} {...motion.shinL}>
        <CapsuleCollider args={[0.1 * s, 0.075 * s]} restitution={0.25} friction={0.8} />
        <group scale={s}>
          <mesh geometry={geoms.legShin} material={legMat} castShadow={cast} />
          <mesh geometry={geoms.box} material={mats.shoe} position={[0, -0.13, 0.065]} scale={[0.15, 0.1, 0.26]} />
        </group>
      </RigidBody>

      <RagdollJoints refs={refs} s={s} />
    </>
  );
}

export type { RagdollConfig };
