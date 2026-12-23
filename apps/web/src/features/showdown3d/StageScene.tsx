import { Suspense, useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, Physics, RigidBody } from '@react-three/rapier';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { StageAssetsProvider } from './assets';
import { FighterRig } from './Caricature';
import { Ragdoll } from './Ragdoll';
import { PlenaryHall } from './PlenaryHall';
import { BallotRain, Confetti } from './Particles';
import type { StageQuality } from './resolve';
import type { ShowdownWorld } from './stage';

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

function CameraRig({ world }: { world: ShowdownWorld }) {
  const camera = useThree((s) => s.camera);
  const posRef = useRef(new THREE.Vector3(0, 4.2, 11.4));
  const lookRef = useRef(new THREE.Vector3(0, 1.2, 0));
  const desiredPos = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const t = world.time;
    const cam = world.camera;
    if (cam.mode === 'attack') {
      const f = cam.focus;
      desiredPos.current.set(f.x * 0.8, 2.6, Math.max(5.1, f.z + 5.6));
      desiredLook.current.set(f.x, 1.25, f.z);
    } else if (cam.mode === 'orbit') {
      const c = cam.orbitCenter;
      const angle = (t - cam.orbitStart) * 0.55 + 0.6;
      const radius = 5.7;
      desiredPos.current.set(
        c.x + Math.sin(angle) * radius,
        2.65 + Math.sin(angle * 1.6) * 0.35,
        c.z + Math.cos(angle) * radius,
      );
      desiredLook.current.set(c.x, 1.38, c.z);
    } else {
      desiredPos.current.set(
        Math.sin(t * 0.13) * 0.5,
        3.95 + Math.sin(t * 0.21) * 0.15,
        10.8 + Math.sin(t * 0.17) * 0.25,
      );
      desiredLook.current.set(0, 1.35, 0);
    }

    const k = 1 - Math.exp(-delta * (cam.mode === 'attack' ? 6.5 : 3.4));
    posRef.current.lerp(desiredPos.current, k);
    lookRef.current.lerp(desiredLook.current, k);

    const amp = cam.shake;
    const sx = Math.sin(t * 91.7 + 1.3) * amp * 0.32;
    const sy = Math.cos(t * 107.3) * amp * 0.24;
    const sz = Math.sin(t * 83.1 + 0.4) * amp * 0.2;
    camera.position.set(posRef.current.x + sx, posRef.current.y + sy, posRef.current.z + sz);
    camera.lookAt(lookRef.current.x + sx * 0.6, lookRef.current.y + sy * 0.6, lookRef.current.z);
  });
  return null;
}

function RingPhysics() {
  return (
    <>
      {/* Ringboden */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[4.5, 0.25, 4.5]} position={[0, -0.25, 0]} restitution={0.22} friction={0.9} />
        {/* Außenboden als Auffangnetz */}
        <CuboidCollider args={[16, 0.3, 16]} position={[0, -0.98, 0]} restitution={0.2} friction={0.9} />
        {/* Seile als unsichtbare Wände */}
        <CuboidCollider args={[0.1, 1.25, 4.65]} position={[4.62, 1.25, 0]} restitution={0.45} friction={0.35} />
        <CuboidCollider args={[0.1, 1.25, 4.65]} position={[-4.62, 1.25, 0]} restitution={0.45} friction={0.35} />
        <CuboidCollider args={[4.65, 1.25, 0.1]} position={[0, 1.25, 4.62]} restitution={0.45} friction={0.35} />
        <CuboidCollider args={[4.65, 1.25, 0.1]} position={[0, 1.25, -4.62]} restitution={0.45} friction={0.35} />
      </RigidBody>
    </>
  );
}

function StageWorld({ world, quality, seed }: { world: ShowdownWorld; quality: StageQuality; seed: number }) {
  const [ragdollVersion, setRagdollVersion] = useState(world.getRagdollVersion());
  useEffect(
    () => world.subscribeRagdolls(() => setRagdollVersion(world.getRagdollVersion())),
    [world],
  );
  // Wert wird nur als Neu-Render-Trigger genutzt
  void ragdollVersion;

  const fighters = Array.from(world.fighters.values());
  return (
    <>
      <WorldUpdater world={world} />
      <CameraRig world={world} />
      <PlenaryHall quality={quality} />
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
          <Bloom intensity={0.7} luminanceThreshold={0.62} luminanceSmoothing={0.2} mipmapBlur />
          <Vignette eskil={false} offset={0.22} darkness={0.55} />
        </EffectComposer>
      )}
    </StageAssetsProvider>
  );
}
