import { Suspense, memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CapsuleCollider,
  CuboidCollider,
  CylinderCollider,
  Physics,
  RigidBody,
  useRapier,
  type RapierRigidBody,
} from '@react-three/rapier';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { StageAssetsProvider, useStageGeometries } from './assets';
import { FighterRig } from './Caricature';
import { Ragdoll } from './Ragdoll';
import { PlenaryHall } from '../plenary3d/PlenaryHall';
import { BallotRain, Confetti, DustFx, PaperBurstFx } from './Particles';
import { ImpactFx, VictoryStage } from './VictoryStage';
import type { StageQuality } from './resolve';
import {
  RING_POST_HEIGHT,
  RING_POST_POSITIONS,
  RING_POST_RADIUS,
  RING_ROPE_HALF,
  RING_ROPE_RADIUS,
  standingColliderDims,
} from './rig';
import {
  KO_CAMERA_SAFE_RADIUS,
  VICTORY_ORBIT_SPEED,
  VICTORY_ORBIT_START,
  koCameraDistance,
  koCameraFovDeg,
  koCameraHeight,
  type FighterRuntime,
  type ShowdownWorld,
} from './stage';

interface StageSceneProps {
  world: ShowdownWorld;
  quality: StageQuality;
  seed: number;
}

function WorldUpdater({ world }: { world: ShowdownWorld }) {
  const { step } = useRapier();
  useFrame((_, delta) => {
    const before = world.time;
    world.advance(delta);
    // Physik synchron zur Spieluhr steppen (Slowmo ×0.34, Tempo ×2). Im
    // Hitstop bleiben Figuren/Kamera stehen, die Ragdoll startet aber sofort,
    // damit kein eingefrorenes Standbild entsteht.
    let remaining = world.time - before;
    if (remaining <= 1e-6 && delta > 0.0001) {
      remaining = Math.min(delta, 0.05) * world.lastRate;
    }
    let guard = 0;
    while (remaining > 1e-4 && guard < 12) {
      const s = Math.min(remaining, 1 / 60);
      step(s);
      remaining -= s;
      guard++;
    }
  });
  return null;
}

const wrapPi = (a: number): number => {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
};

/** Trifft das Segment a→b einen Kreis (2D, XZ)? */
function segmentHitsCircle(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  r: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 > 1e-6 ? ((cx - ax) * dx + (cz - az) * dz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = ax + dx * t;
  const pz = az + dz * t;
  return Math.hypot(px - cx, pz - cz) < r;
}

/* ------------------------------------------------------------------ */
/* Kamera: weiche, dynamische Kamerafahrt (Totale ↔ Nahaufnahme/Orbit)  */
/* ------------------------------------------------------------------ */

function CameraRig({ world }: { world: ShowdownWorld }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const posRef = useRef(new THREE.Vector3(0, 4.15, 11.25));
  const lookRef = useRef(new THREE.Vector3(0, 1.35, 0));
  const desiredPos = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());
  const lastCutToken = useRef(world.camera.cutToken);
  const koAngleRef = useRef(0);
  const koActiveRef = useRef(false);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __wkShowdownCamera?: THREE.PerspectiveCamera };
    w.__wkShowdownCamera = camera;
    return () => {
      if (w.__wkShowdownCamera === camera) delete w.__wkShowdownCamera;
    };
  }, [camera]);

  useFrame((state, delta) => {
    const t = world.time;
    const v = world.victory;
    const aspect = state.size.width / Math.max(1, state.size.height);
    world.viewAspect = aspect;
    // Hochformat (Handy): Kamera weiter zurück, damit die Action im Bild bleibt.
    const portrait = aspect < 1 ? Math.min(2.15, 1 / Math.max(0.42, aspect)) : 1;
    let snap = false;
    if (v) {
      const elapsed = t - v.startSec;
      const angle = elapsed * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
      const radius = (world.triumphStarted ? 5.25 : 6.15) * portrait;
      const py = (world.triumphStarted ? 2.55 : 2.45) + (portrait - 1) * 0.9;
      desiredPos.current.set(
        v.center.x + Math.sin(angle) * radius,
        py + Math.sin(angle * 1.3) * 0.2,
        v.center.z + Math.cos(angle) * radius,
      );
      desiredLook.current.set(
        v.center.x,
        world.triumphStarted ? 1.32 : 1.28,
        v.center.z,
      );
    } else {
      const cam = world.camera;
      const w = Math.min(1.2, Math.max(0, cam.focusStrength));
      const f = cam.focus;
      const ws = cam.wideSide ?? 1;
      const wideX = ws * (1.05 + Math.sin(t * 0.11) * 0.42);
      const wideY = 4.05 + Math.sin(t * 0.19) * 0.24;
      const wideZ = 10.15 + Math.sin(t * 0.15) * 0.32;
      const shot = cam.shotKind;
      const isKo = shot === 'ko';
      if (isKo) {
        // K.O.-Kamera: weiter, leicht erhöht, seitlich zur Angriffsachse.
        // Fokus = Mitte aus Angreifer, Opfer und vorausberechneter Landezone;
        // Winkel/Abstand kommen aus der K.O.-Regie in stage.ts.
        const dx = Math.sin(cam.koAzimuth);
        const dz = Math.cos(cam.koAzimuth);
        const D = koCameraDistance(aspect);
        const H = koCameraHeight(aspect);
        let cx = f.x + dx * D;
        let cz = f.z + dz * D;
        const rr = Math.hypot(cx, cz);
        if (rr > KO_CAMERA_SAFE_RADIUS && rr > 1e-4) {
          const k = KO_CAMERA_SAFE_RADIUS / rr;
          cx *= k;
          cz *= k;
        }
        desiredPos.current.set(cx, H, cz);
        // Blick leicht über das Ziel: Figuren sitzen etwas tiefer im Bild,
        // damit obere HUD-/Banner-Einblendungen die Aktion nicht verdecken.
        const rightX = dz;
        const rightZ = -dx;
        desiredLook.current.set(
          f.x - rightX * 0.14,
          cam.targetY + 0.18,
          f.z - rightZ * 0.14,
        );
        if (cam.cutToken !== lastCutToken.current) {
          lastCutToken.current = cam.cutToken;
          snap = true;
        }
      } else {
      const isKd = shot === 'knockdown';
      const koOrbit = isKd;
      const low = cam.lowAngle;
      const followRt = cam.followId ? world.fighters.get(cam.followId) : undefined;
      const followPelvis = koOrbit && followRt?.ragdoll ? followRt.ragdollPelvis : null;
      const targetX = followPelvis ? followPelvis[0] : f.x;
      const targetZ = followPelvis ? followPelvis[2] : f.z;
      const targetY = followPelvis
        ? Math.max(0.78, Math.min(2.6, followPelvis[1] + 0.35))
        : cam.targetY;
      let closeX: number;
      let closeZ: number;
      let closeY: number;
      if (koOrbit) {
        // Knockdown: Echtzeit-Orbit INNERHALB des Rings (keine Seile vor
        // der Linse), mit Mindestabstand zum Ziel und freier Sichtlinie.
        const minDist = 2.35;
        const baseAng = cam.side * 0.55 + cam.orbitAngle;
        const fx = targetX;
        const fz = targetZ;
        const blockers: Array<{ x: number; z: number; r: number; topY: number }> = [];
        for (const rt of world.fighters.values()) {
          if (rt.ragdoll || rt.ko || rt.action.type === 'hidden' || rt.action.type === 'down') {
            continue;
          }
          const dims = standingColliderDims(rt.data.appearance);
          blockers.push({
            x: rt.pos.x,
            z: rt.pos.z,
            r: dims.radius + 0.5,
            topY: dims.topY,
          });
        }
        const feasibleAt = (theta: number, radius: number): boolean => {
          const cx = Math.sin(theta) * radius;
          const cz = Math.cos(theta) * radius;
          if (Math.hypot(cx - fx, cz - fz) < minDist) return false;
          for (const b of blockers) {
            // Nicht direkt vor/hinter einer stehenden Figur kleben und keine
            // Figur durch die Sichtlinie zum Ziel schneiden.
            if (Math.hypot(cx - b.x, cz - b.z) < b.r + 0.65) return false;
            if (segmentHitsCircle(cx, cz, fx, fz, b.x, b.z, b.r)) return false;
          }
          return true;
        };
        const prevTheta = koActiveRef.current ? koAngleRef.current : baseAng;
        let theta = baseAng;
        let camRadius = 3.88;
        let found = false;
        for (const radius of [3.88, 3.25, 2.7]) {
          if (feasibleAt(baseAng, radius)) {
            theta = baseAng;
            camRadius = radius;
            found = true;
            break;
          }
          let bestScore = Infinity;
          let bestTheta = baseAng;
          for (let k = 1; k <= 26; k++) {
            for (const sign of [1, -1]) {
              const cand = baseAng + sign * k * 0.12;
              if (!feasibleAt(cand, radius)) continue;
              const score =
                Math.abs(wrapPi(cand - baseAng)) +
                0.3 * Math.abs(wrapPi(cand - prevTheta));
              if (score < bestScore) {
                bestScore = score;
                bestTheta = cand;
              }
            }
          }
          if (bestScore < Infinity) {
            theta = bestTheta;
            camRadius = radius;
            found = true;
            break;
          }
        }
        if (!found) camRadius = 3.88;
        koAngleRef.current = theta;
        koActiveRef.current = true;
        closeX = Math.sin(theta) * camRadius;
        closeZ = Math.cos(theta) * camRadius;
        closeY = 2.05;
        for (const b of blockers) {
          const d = Math.hypot(b.x - closeX, b.z - closeZ);
          if (d < b.r + 0.75) closeY = Math.max(closeY, b.topY + 0.22);
        }
      } else {
        koActiveRef.current = false;
        const closeBase = low ? 5.25 : 5.55;
        const closeDist = closeBase * portrait;
        closeY = (low ? 1.75 : 2.85) + (portrait - 1) * 0.85;
        const ang = cam.side * 0.28;
        closeX = f.x * 0.92 + Math.sin(ang) * closeDist;
        closeZ = f.z * 0.92 + Math.cos(ang) * closeDist;
      }
      const lookCloseX = koOrbit ? targetX : f.x * 0.92;
      const lookCloseZ = koOrbit ? targetZ : f.z * 0.92;
      const wMix = koOrbit ? Math.min(1, w) : w;
      const wideXp = wideX + (portrait - 1) * 0.5 * ws;
      const desiredX = wideXp + (closeX - wideXp) * wMix;
      const desiredY = wideY + (portrait - 1) * 0.5 + (closeY - (wideY + (portrait - 1) * 0.5)) * wMix;
      const desiredZ = wideZ * portrait + (closeZ - wideZ * portrait) * wMix;
      desiredPos.current.set(desiredX, desiredY, desiredZ);
      const lookCloseY = koOrbit ? targetY : low ? 1.36 : 1.2;
      desiredLook.current.set(
        lookCloseX * wMix,
        1.32 + (lookCloseY - 1.32) * wMix,
        lookCloseZ * wMix,
      );
      // Weitwinkel-/Aktionskamera knapp außerhalb der Seile halten (nicht
      // beim Knockdown-Orbit, der bewusst im Ring bleibt).
      const rad = Math.hypot(desiredPos.current.x, desiredPos.current.z);
      if (!koOrbit && rad < 5.0 && rad > 1e-4) {
        const k = 5.0 / rad;
        desiredPos.current.x *= k;
        desiredPos.current.z *= k;
      }
      if (cam.cutToken !== lastCutToken.current) {
        lastCutToken.current = cam.cutToken;
        snap = true;
      }
      }
    }

    if (snap) {
      posRef.current.copy(desiredPos.current);
      lookRef.current.copy(desiredLook.current);
    } else {
      const shot = world.camera.shotKind;
      const shotKick = !v && shot === 'ko' ? 4.2 : !v && shot === 'knockdown' ? 5.6 : 3.3;
      const k = 1 - Math.exp(-delta * (v ? 2.1 : shotKick));
      posRef.current.lerp(desiredPos.current, k);
      lookRef.current.lerp(desiredLook.current, k);
    }

    const amp = world.camera.shake;
    const clockT = state.clock.elapsedTime;
    const sx = Math.sin(clockT * 61.3 + 1.3) * amp * 0.25;
    const sy = Math.cos(clockT * 71.9) * amp * 0.19;
    const sz = Math.sin(clockT * 53.7 + 0.4) * amp * 0.15;
    const roll = Math.sin(clockT * 47.3) * amp * 0.016;
    camera.position.set(
      posRef.current.x + sx,
      Math.max(0.9, posRef.current.y + sy),
      posRef.current.z + sz,
    );
    camera.lookAt(
      lookRef.current.x + sx * 0.35,
      lookRef.current.y + sy * 0.35,
      lookRef.current.z,
    );
    camera.rotateZ(roll);

    const strength = Math.min(1.2, Math.max(0, world.camera.focusStrength));
    const koFov = koCameraFovDeg(aspect);
    const targetFov = v
      ? world.triumphStarted
        ? 40
        : 42
      : world.camera.shotKind === 'ko'
        ? koFov - world.camera.punch * 1.0
        : Math.max(32, Math.min(46, 42 - strength * 3.4 - world.camera.punch * 2.6));
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, delta * (snap ? 14 : 3.2));
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Eigener Boxring (Matte, Seile, Pfosten) + Collider                  */
/* ------------------------------------------------------------------ */

function makeRingMatTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 30, size / 2, size / 2, size * 0.72);
    g.addColorStop(0, '#1d3474');
    g.addColorStop(0.6, '#152858');
    g.addColorStop(1, '#0d1b3e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(120,170,255,0.07)';
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 34) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.strokeStyle = 'rgba(245,197,66,0.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(34, 34, size - 68, size - 68);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = 'rgba(245,197,66,0.8)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(92,200,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245,197,66,0.32)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 60);
      ctx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108);
      ctx.stroke();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const RingVisual = memo(function RingVisual({ quality }: { quality: StageQuality }) {
  const geoms = useStageGeometries();
  const high = quality === 'high';
  const matTex = useMemo(() => makeRingMatTexture(), []);
  useEffect(() => () => matTex.dispose(), [matTex]);
  const ropeHeights = [0.45, 0.86, 1.27];
  const ropeColors = ['#eef3ff', '#5cc8ff', '#f5c542'];
  const corners: Array<[number, number]> = [
    [-4.45, -4.45],
    [4.45, -4.45],
    [4.45, 4.45],
    [-4.45, 4.45],
  ];
  return (
    <group>
      {/* Ringplattform */}
      <mesh position={[0, -0.335, 0]} receiveShadow={high}>
        <boxGeometry args={[9, 0.66, 9]} />
        <meshStandardMaterial color="#101a3a" roughness={0.5} metalness={0.25} />
      </mesh>
      <mesh position={[0, -0.305, 0]}>
        <boxGeometry args={[9.04, 0.05, 9.04]} />
        <meshStandardMaterial color="#f5c542" roughness={0.35} metalness={0.55} emissive="#f5c542" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={high}>
        <planeGeometry args={[8.62, 8.62]} />
        <meshStandardMaterial map={matTex} roughness={0.72} metalness={0.05} />
      </mesh>
      {/* Eckpfosten */}
      {corners.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.78, 0]} castShadow={high}>
            <cylinderGeometry args={[0.11, 0.14, 1.56, 14]} />
            <meshStandardMaterial color="#1b2748" roughness={0.42} metalness={0.35} />
          </mesh>
          <mesh position={[0, 1.58, 0]}>
            <sphereGeometry args={[0.15, 16, 12]} />
            <meshStandardMaterial color="#f5c542" roughness={0.28} metalness={0.7} emissive="#f5c542" emissiveIntensity={0.35} />
          </mesh>
          <mesh position={[0, 0.63, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.08, 14]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#e3000f' : '#2f5fd0'} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {/* Seile */}
      {ropeHeights.map((h, ri) =>
        [-4.45, 4.45].map((z) => (
          <mesh
            key={`rx-${ri}-${z}`}
            geometry={geoms.cylinderRope}
            position={[0, h, z]}
            scale={[0.034, 8.9, 0.034]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <meshStandardMaterial
              color={ropeColors[ri] ?? '#ffffff'}
              roughness={0.45}
              metalness={0.1}
              emissive={ropeColors[ri] ?? '#ffffff'}
              emissiveIntensity={0.12}
            />
          </mesh>
        )),
      )}
      {ropeHeights.map((h, ri) =>
        [-4.45, 4.45].map((x) => (
          <mesh
            key={`rz-${ri}-${x}`}
            geometry={geoms.cylinderRope}
            position={[x, h, 0]}
            scale={[0.034, 8.9, 0.034]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <meshStandardMaterial
              color={ropeColors[ri] ?? '#ffffff'}
              roughness={0.45}
              metalness={0.1}
              emissive={ropeColors[ri] ?? '#ffffff'}
              emissiveIntensity={0.12}
            />
          </mesh>
        )),
      )}
    </group>
  );
});

function RingPhysics() {
  // Sichtbare Seile liegen bei ±4.45 (Mitte) mit Radius ~0.034; die Kollisions-
  // flächen sitzen an der sichtbaren Innenkante (4.416). Die hohen Wände
  // halten Flüge zusätzlich im Ring (Auffangnetz, damit nichts in den Saal fliegt).
  const ropeInner = RING_ROPE_HALF - RING_ROPE_RADIUS - 0.01;
  const wallCenter = ropeInner + 0.05;
  const wallHalf = 0.05;
  const wallSpan = RING_ROPE_HALF + 0.12;
  return (
    <RigidBody type="fixed" colliders={false}>
      {/* Ringboden */}
      <CuboidCollider args={[4.5, 0.25, 4.5]} position={[0, -0.25, 0]} restitution={0.22} friction={0.9} />
      {/* Außenboden als Auffangnetz (unter der Ringkante/Schürze) */}
      <CuboidCollider args={[16, 0.3, 16]} position={[0, -0.98, 0]} restitution={0.2} friction={0.9} />
      {/* Seile als unsichtbare Wände (leicht federnd) */}
      <CuboidCollider args={[wallHalf, 2.2, wallSpan]} position={[wallCenter, 2.2, 0]} restitution={0.55} friction={0.35} />
      <CuboidCollider args={[wallHalf, 2.2, wallSpan]} position={[-wallCenter, 2.2, 0]} restitution={0.55} friction={0.35} />
      <CuboidCollider args={[wallSpan, 2.2, wallHalf]} position={[0, 2.2, wallCenter]} restitution={0.55} friction={0.35} />
      <CuboidCollider args={[wallSpan, 2.2, wallHalf]} position={[0, 2.2, -wallCenter]} restitution={0.55} friction={0.35} />
      {/* Eckpfosten (sichtbare Geometrie: Zylinder + Kugel oben) */}
      {RING_POST_POSITIONS.map(([x, z], i) => (
        <CylinderCollider
          key={`post-${i}`}
          args={[RING_POST_HEIGHT / 2, RING_POST_RADIUS]}
          position={[x, RING_POST_HEIGHT / 2, z]}
          restitution={0.4}
          friction={0.6}
        />
      ))}
    </RigidBody>
  );
}

/**
 * Kinematischer Kapsel-Collider je stehender Figur. Ragdolls prallen daran ab,
 * statt durch stehende Figuren zu fliegen. Bei Ragdoll/K.O./versteckt/am Boden
 * wird der Collider deaktiviert (der eigene Ragdoll übernimmt die Physik).
 */
function FighterBodyCollider({ runtime }: { runtime: FighterRuntime }) {
  const ref = useRef<RapierRigidBody | null>(null);
  const dims = useMemo(() => standingColliderDims(runtime.data.appearance), [runtime]);
  useFrame(() => {
    const body = ref.current;
    if (!body) return;
    const rt = runtime;
    body.setNextKinematicTranslation({
      x: rt.pos.x,
      y: dims.centerY + rt.yHop,
      z: rt.pos.z,
    });
  });
  return (
    <RigidBody
      ref={ref}
      type="kinematicPosition"
      colliders={false}
      position={[runtime.pos.x, dims.centerY, runtime.pos.z]}
    >
      <CapsuleCollider
        args={[dims.halfHeight, dims.radius]}
        restitution={0.18}
        friction={0.75}
      />
    </RigidBody>
  );
}

function StandingColliders({ world }: { world: ShowdownWorld }) {
  const fighters = Array.from(world.fighters.values()).filter(
    (rt) => !rt.ragdoll && !rt.ko && rt.action.type !== 'hidden' && rt.action.type !== 'down',
  );
  return (
    <>
      {fighters.map((rt) => (
        <FighterBodyCollider key={`col-${rt.data.partyId}`} runtime={rt} />
      ))}
    </>
  );
}

function StageWorld({ world, quality, seed }: { world: ShowdownWorld; quality: StageQuality; seed: number }) {
  const [ragdollVersion, setRagdollVersion] = useState(world.getRagdollVersion());
  useEffect(
    () => world.subscribeRagdolls(() => setRagdollVersion(world.getRagdollVersion())),
    [world],
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __wkShowdownWorld?: ShowdownWorld };
    w.__wkShowdownWorld = world;
    return () => {
      if (w.__wkShowdownWorld === world) delete w.__wkShowdownWorld;
    };
  }, [world]);
  void ragdollVersion;

  const fighters = Array.from(world.fighters.values());
  return (
    <>
      <StandingColliders world={world} />
      <WorldUpdater world={world} />
      <PlenaryHall quality={quality} ring={false} />
      <RingVisual quality={quality} />
      <RingPhysics />
      {fighters.map((rt) => (
        <FighterRig key={rt.data.partyId} runtime={rt} world={world} quality={quality} />
      ))}
      {fighters.map((rt) =>
        rt.ragdoll ? (
          <Ragdoll
            key={`${rt.data.partyId}-${rt.ragdoll.token}`}
            runtime={rt}
            config={rt.ragdoll}
            world={world}
            quality={quality}
          />
        ) : null,
      )}
      {/* Kamera nach Physik + Ragdoll-Report: folgt der echten aktuellen Pose */}
      <CameraRig world={world} />
      <VictoryStage world={world} />
      <ImpactFx world={world} />
      <PaperBurstFx world={world} />
      <DustFx world={world} />
      <BallotRain world={world} seed={seed} />
      <Confetti world={world} seed={seed + 17} />
    </>
  );
}

export function StageScene({ world, quality, seed }: StageSceneProps) {
  return (
    <StageAssetsProvider>
      <Suspense fallback={null}>
        <Physics gravity={[0, -16, 0]} paused timeStep="vary">
          <StageWorld world={world} quality={quality} seed={seed} />
        </Physics>
      </Suspense>
      {quality === 'high' && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.72} luminanceThreshold={0.62} luminanceSmoothing={0.2} mipmapBlur />
          <Vignette eskil={false} offset={0.22} darkness={0.55} />
        </EffectComposer>
      )}
    </StageAssetsProvider>
  );
}
