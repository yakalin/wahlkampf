import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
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
import { CaricatureHead } from './caricatureHead';
import { RIG_DIMS, fighterMetrics } from './rig';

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
    const spinK = cfg.style === 'ko_launch' ? 1.85 : cfg.style === 'knockdown' ? 1.55 : 0.9;
    const ang = (k: number): [number, number, number] => {
      if (cfg.style === 'ko_crumple') {
        // Sackt in sich zusammen: relativ wenig Drall, kippt seitlich weg.
        return [(rnd() - 0.5) * 1.2, (rnd() - 0.5) * 1.2, k * 1.4 + (rnd() - 0.5) * 1.0];
      }
      return [
        (rnd() - 0.5) * 6 * k * spinK,
        (rnd() - 0.5) * 4 * k * spinK,
        (rnd() - 0.5) * 6 * k * spinK,
      ];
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

/** Ungefähre Kollisionsradien der Ragdoll-Teile in Modell-Einheiten. */
const RAGDOLL_BODY_RADIUS: Record<keyof BodyRefs, number> = {
  pelvis: 0.19,
  torso: 0.24,
  head: RIG_DIMS.headRadius,
  upperArmR: 0.12,
  upperArmL: 0.12,
  forearmR: 0.12,
  forearmL: 0.12,
  thighR: 0.11,
  thighL: 0.11,
  shinR: 0.12,
  shinL: 0.12,
};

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
  const asleepRef = useRef(false);
  const pilotRef = useRef<Group>(null);
  const impactRef = useRef(false);
  const bounceCountRef = useRef(0);

  useFrame((_, delta) => {
    const body = refs.pelvis.current;
    const age = world.time - config.startedAt;
    if (body) {
      const t = body.translation();
      const lv = body.linvel();
      const q = body.rotation();
      // Körper-Vorwärtsachse (+Z) projiziert auf den Boden → yaw für sauberes Aufstehen
      const fx = 2 * (q.x * q.z + q.w * q.y);
      const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
      const yaw = Math.hypot(fx, fz) > 0.35 ? Math.atan2(fx, fz) : undefined;
      world.reportRagdollPelvis(data.partyId, t.x, t.y, t.z, yaw);
      // Erster harter Aufprall (nach kurzem Flug): Staubwolke, Shake, dumpfer Sound
      if (
        !impactRef.current &&
        age > 0.08 &&
        t.y < 0.56 * s &&
        (lv.y < -0.35 || age > 0.8)
      ) {
        impactRef.current = true;
        const speed = Math.hypot(lv.x, lv.y, lv.z);
        const power =
          config.style === 'ko_crumple'
            ? 0.9
            : Math.max(0.85, Math.min(1.7, 0.9 + speed * 0.1));
        world.reportRagdollImpact(t.x, t.z, power);
      } else if (impactRef.current && bounceCountRef.current < 2 && age > 0.2) {
        const speed = Math.hypot(lv.x, lv.y, lv.z);
        if (lv.y > 0.9 && speed > 1.2) {
          bounceCountRef.current++;
          world.reportRagdollImpact(t.x, t.z, 0.7);
        }
      }
    }

    // Sicherheitsnetz: Ragdoll bleibt immer im Ring und nicht im Boden
    const maxR = 4.12;
    const minY = 0.07 * s;
    for (const ref of Object.values(refs)) {
      const b = ref.current;
      if (!b) continue;
      const p = b.translation();
      const outside = Math.abs(p.x) > maxR || Math.abs(p.z) > maxR;
      const tooLow = p.y < minY;
      if (!outside && !tooLow) continue;
      const lv = b.linvel();
      const nx = Math.max(-maxR, Math.min(maxR, p.x));
      const nz = Math.max(-maxR, Math.min(maxR, p.z));
      const ny = Math.max(minY, p.y);
      let vx = lv.x;
      let vy = lv.y;
      let vz = lv.z;
      if (Math.abs(p.x) > maxR) vx = p.x > 0 && vx > 0 ? -vx * 0.45 : vx;
      if (Math.abs(p.z) > maxR) vz = p.z > 0 && vz > 0 ? -vz * 0.45 : vz;
      if (p.y < minY && vy < 0) vy = -vy * 0.25;
      b.setTranslation({ x: nx, y: ny, z: nz }, true);
      b.setLinvel({ x: vx, y: vy, z: vz }, true);
      asleepRef.current = false;
    }

    // Sanfter Schub (z. B. beim Sieger-Ehren: wegräumen aus der Siegerbühne)
    const push = world.takeRagdollPush(data.partyId, config.token);
    if (push) {
      asleepRef.current = false;
      for (const ref of Object.values(refs)) {
        const b = ref.current;
        if (!b) continue;
        const lv = b.linvel();
        b.setLinvel({ x: lv.x + push.x, y: lv.y + push.y, z: lv.z + push.z }, true);
        b.wakeUp();
      }
    }

    // K.O.-Ragdolls ruhig ablegen: bremsen und einschlafen lassen, damit sie
    // am Ende nicht zittern oder weiterrollen.
    const settling = world.victory !== null || (config.getUpAt === null && age > 2.2);
    if (settling && !asleepRef.current) {
      const damp = Math.exp(-Math.max(0, Math.min(delta, 0.05)) * 4.2);
      let maxLin = 0;
      let maxAng = 0;
      const bodies: RapierRigidBody[] = [];
      for (const ref of Object.values(refs)) {
        const b = ref.current;
        if (!b) continue;
        bodies.push(b);
        const lv = b.linvel();
        const av = b.angvel();
        // Senkrechtes Zappeln unterdrücken, horizontales Rollen sanft auslaufen lassen
        const lx = lv.x * damp;
        const lz = lv.z * damp;
        const ly = lv.y * damp * 0.8;
        const ax = av.x * damp;
        const ay = av.y * damp;
        const az = av.z * damp;
        const lin = Math.hypot(lx, ly, lz);
        const ang = Math.hypot(ax, ay, az);
        maxLin = Math.max(maxLin, lin);
        maxAng = Math.max(maxAng, ang);
        if (lin < 0.06 && ang < 0.12) {
          b.setLinvel({ x: 0, y: 0, z: 0 }, false);
          b.setAngvel({ x: 0, y: 0, z: 0 }, false);
        } else {
          b.setLinvel({ x: lx, y: ly, z: lz }, false);
          b.setAngvel({ x: ax, y: ay, z: az }, false);
        }
      }
      if (bodies.length > 0 && maxLin < 0.06 && maxAng < 0.12) {
        asleepRef.current = true;
        for (const b of bodies) b.sleep();
      }
    }

    // Liegende Ragdolls sanft von stehenden Figuren (inkl. Einlauf/Sieger)
    // wegschieben, statt durch sie hindurchzurutschen.
    const dt = Math.max(0, Math.min(delta, 0.05));
    if (dt > 0) {
      const barriers: Array<{ x: number; z: number; r: number }> = [];
      for (const f of world.fighters.values()) {
        if (f === runtime || f.ragdoll || f.ko) continue;
        if (f.action.type === 'hidden' || f.action.type === 'down') continue;
        barriers.push({
          x: f.pos.x,
          z: f.pos.z,
          r: fighterMetrics(f.data.appearance).radius,
        });
      }
      if (barriers.length > 0) {
        for (const key of Object.keys(refs) as Array<keyof BodyRefs>) {
          const body = refs[key].current;
          if (!body) continue;
          const t = body.translation();
          const bodyR = RAGDOLL_BODY_RADIUS[key] * s;
          for (const bar of barriers) {
            const dx = t.x - bar.x;
            const dz = t.z - bar.z;
            const d = Math.hypot(dx, dz);
            const minD = bar.r + bodyR;
            if (d >= minD) continue;
            const ang =
              d > 0.0001
                ? Math.atan2(dz, dx)
                : (data.partyId.length * 1.7 + runtime.index) % (Math.PI * 2);
            const ux = Math.cos(ang);
            const uz = Math.sin(ang);
            const overlap = minD - d;
            const desired = Math.min(2.4, overlap * 12 + 0.25);
            const lv = body.linvel();
            const vo = lv.x * ux + lv.z * uz;
            if (vo < desired) {
              const k = 1 - Math.exp(-dt * 16);
              const dv = (desired - vo) * k;
              body.setLinvel({ x: lv.x + ux * dv, y: lv.y, z: lv.z + uz * dv }, true);
              asleepRef.current = false;
            }
          }
        }
      }
    }
  });

  const rigidProps = {
    type: 'dynamic' as const,
    colliders: false as const,
    linearDamping: 0.25,
    angularDamping: 0.5,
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

      {/* Kopf – identische Bausteine wie die stehende Karikatur (Kopf/Haare/Gesicht) */}
      <RigidBody ref={refs.head} position={h.position} rotation={h.rotation} {...rigidProps} {...motion.head}>
        <BallCollider args={[0.26 * s]} restitution={0.35} friction={0.7} />
        <group scale={s} position={[0, (0.02 - RIG_DIMS.headCenterY) * s, 0]}>
          <CaricatureHead
            app={data.appearance}
            logo={logo}
            mats={mats}
            geoms={geoms}
            cast={cast}
            pilotRef={pilotRef}
          />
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
