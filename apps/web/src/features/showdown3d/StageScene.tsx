import { Suspense, memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, Physics, RigidBody } from '@react-three/rapier';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { StageAssetsProvider, useStageGeometries } from './assets';
import { FighterRig } from './Caricature';
import { Ragdoll } from './Ragdoll';
import { PlenaryHall } from '../plenary3d/PlenaryHall';
import { BallotRain, Confetti } from './Particles';
import { ImpactFx, VictoryStage } from './VictoryStage';
import type { StageQuality } from './resolve';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from './stage';

interface StageSceneProps {
  world: ShowdownWorld;
  quality: StageQuality;
  seed: number;
}

function WorldUpdater({ world }: { world: ShowdownWorld }) {
  useFrame((_, delta) => {
    world.advance(delta);
  });
  return null;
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

  useFrame((_, delta) => {
    const t = world.time;
    const v = world.victory;
    if (v) {
      const elapsed = t - v.startSec;
      const angle = elapsed * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
      const radius = world.triumphStarted ? 5.25 : 6.15;
      const py = world.triumphStarted ? 2.55 : 2.45;
      desiredPos.current.set(
        v.center.x + Math.sin(angle) * radius,
        py + Math.sin(angle * 1.3) * 0.2,
        v.center.z + Math.cos(angle) * radius,
      );
      desiredLook.current.set(v.center.x, world.triumphStarted ? 1.32 : 1.28, v.center.z);
    } else {
      const strength = Math.min(1, Math.max(0, world.camera.focusStrength));
      const f = world.camera.focus;
      const wideX = Math.sin(t * 0.13) * 0.65;
      const wideY = 3.95 + Math.sin(t * 0.21) * 0.15;
      const wideZ = 10.45 + Math.sin(t * 0.17) * 0.22;
      const closeX = f.x * 0.72;
      const closeY = 2.45;
      const closeZ = f.z + 5.55;
      desiredPos.current.set(
        wideX + (closeX - wideX) * strength,
        wideY + (closeY - wideY) * strength,
        wideZ + (closeZ - wideZ) * strength,
      );
      const lookX = f.x * (0.25 + 0.6 * strength);
      const lookZ = f.z * (0.25 + 0.6 * strength);
      const lookY = 1.35 + (1.2 - 1.35) * strength;
      desiredLook.current.set(lookX, lookY, lookZ);
    }

    const k = 1 - Math.exp(-delta * (v ? 2.1 : 3.1));
    posRef.current.lerp(desiredPos.current, k);
    lookRef.current.lerp(desiredLook.current, k);

    const amp = world.camera.shake;
    const sx = Math.sin(t * 57.3 + 1.3) * amp * 0.2;
    const sy = Math.cos(t * 67.1) * amp * 0.15;
    const sz = Math.sin(t * 51.7 + 0.4) * amp * 0.12;
    camera.position.set(posRef.current.x + sx, Math.max(1.1, posRef.current.y + sy), posRef.current.z + sz);
    camera.lookAt(lookRef.current.x + sx * 0.4, lookRef.current.y + sy * 0.4, lookRef.current.z);
    const targetFov = v ? (world.triumphStarted ? 40 : 42) : 42 - Math.min(1, world.camera.focusStrength) * 3;
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, delta * 2.5);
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
  return (
    <RigidBody type="fixed" colliders={false}>
      {/* Ringboden */}
      <CuboidCollider args={[4.5, 0.25, 4.5]} position={[0, -0.25, 0]} restitution={0.22} friction={0.9} />
      {/* Außenboden als Auffangnetz */}
      <CuboidCollider args={[16, 0.3, 16]} position={[0, -0.98, 0]} restitution={0.2} friction={0.9} />
      {/* Seile als unsichtbare Wände */}
      <CuboidCollider args={[0.1, 2.2, 4.65]} position={[4.62, 2.2, 0]} restitution={0.45} friction={0.35} />
      <CuboidCollider args={[0.1, 2.2, 4.65]} position={[-4.62, 2.2, 0]} restitution={0.45} friction={0.35} />
      <CuboidCollider args={[4.65, 2.2, 0.1]} position={[0, 2.2, 4.62]} restitution={0.45} friction={0.35} />
      <CuboidCollider args={[4.65, 2.2, 0.1]} position={[0, 2.2, -4.62]} restitution={0.45} friction={0.35} />
    </RigidBody>
  );
}

function StageWorld({ world, quality, seed }: { world: ShowdownWorld; quality: StageQuality; seed: number }) {
  const [ragdollVersion, setRagdollVersion] = useState(world.getRagdollVersion());
  useEffect(
    () => world.subscribeRagdolls(() => setRagdollVersion(world.getRagdollVersion())),
    [world],
  );
  void ragdollVersion;

  const fighters = Array.from(world.fighters.values());
  return (
    <>
      <WorldUpdater world={world} />
      <CameraRig world={world} />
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
      <VictoryStage world={world} />
      <ImpactFx world={world} />
      <BallotRain world={world} seed={seed} />
      <Confetti world={world} seed={seed + 17} />
    </>
  );
}

export function StageScene({ world, quality, seed }: StageSceneProps) {
  return (
    <StageAssetsProvider>
      <Suspense fallback={null}>
        <Physics gravity={[0, -16, 0]}>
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
