import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from './assets';
import { hashString, seededRandom } from './resolve';
import type { ShowdownWorld } from './stage';

const BALLOT_COUNT = 84;
const CONFETTI_COUNT = 150;

interface BallotSeed {
  x: number;
  z: number;
  speed: number;
  phase: number;
  sway: number;
  swayFreq: number;
  fall: number;
  rest: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  yaw: number;
  scale: number;
}

interface ConfettiSeed {
  x: number;
  z: number;
  speed: number;
  phase: number;
  sway: number;
  swayFreq: number;
  spin: number;
  scale: number;
  tilt: number;
}

const BALLOT_COLORS = ['#f7f4e8', '#f2e9d0', '#ffffff', '#e8eefc', '#ffe9a8'];
const CONFETTI_COLORS = ['#f5c542', '#ffffff', '#5cc8ff', '#ff9d6b', '#9ce8c0', '#d6b8ff'];

function prepareBallots(seed: number): BallotSeed[] {
  const rnd = seededRandom(seed);
  const out: BallotSeed[] = [];
  for (let i = 0; i < BALLOT_COUNT; i++) {
    const fall = 2.3 + rnd() * 1.9;
    out.push({
      x: (rnd() - 0.5) * 8.6,
      z: (rnd() - 0.5) * 8.0,
      speed: 0.75 + rnd() * 0.55,
      phase: rnd() * 10,
      sway: 0.15 + rnd() * 0.45,
      swayFreq: 1.2 + rnd() * 2.2,
      fall,
      rest: 1.0 + rnd() * 1.4,
      spinX: (rnd() - 0.5) * 6,
      spinY: (rnd() - 0.5) * 6,
      spinZ: (rnd() - 0.5) * 5,
      yaw: rnd() * Math.PI * 2,
      scale: 0.75 + rnd() * 0.5,
    });
  }
  return out;
}

function prepareConfetti(seed: number): ConfettiSeed[] {
  const rnd = seededRandom(seed);
  const out: ConfettiSeed[] = [];
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    out.push({
      x: (rnd() - 0.5) * 10,
      z: -3.5 + rnd() * 8.5,
      speed: 1.1 + rnd() * 1.1,
      phase: rnd() * 12,
      sway: 0.3 + rnd() * 0.7,
      swayFreq: 1.5 + rnd() * 3,
      spin: (rnd() - 0.5) * 10,
      scale: 0.55 + rnd() * 0.65,
      tilt: rnd() * Math.PI * 2,
    });
  }
  return out;
}

const dummy = new THREE.Object3D();

export const BallotRain = memo(function BallotRain({
  world,
  seed,
}: {
  world: ShowdownWorld;
  seed: number;
}) {
  const geoms = useStageGeometries();
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const ballots = useMemo(() => prepareBallots(seed), [seed]);
  const color = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ballots.forEach((_, i) => {
      const hex = BALLOT_COLORS[i % BALLOT_COLORS.length] ?? '#ffffff';
      mesh.setColorAt(i, color.set(hex));
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [ballots, color]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const start = world.ballotRainStart;
    if (start < 0) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const elapsed = Math.max(0, world.time - start);
    for (let i = 0; i < ballots.length; i++) {
      const b = ballots[i]!;
      const period = b.fall + b.rest;
      const local = (elapsed * b.speed + b.phase) % period;
      const x = b.x + Math.sin(elapsed * b.swayFreq + b.phase) * b.sway;
      const z = b.z + Math.cos(elapsed * b.swayFreq * 0.7 + b.phase) * b.sway * 0.6;
      if (local < b.fall) {
        const u = local / b.fall;
        const y = 9.2 * (1 - u) + 0.12;
        dummy.position.set(x, y, z);
        dummy.rotation.set(
          elapsed * b.spinX + b.phase,
          elapsed * b.spinY + b.yaw,
          elapsed * b.spinZ,
        );
        dummy.scale.set(0.17 * b.scale, 0.23 * b.scale, 1);
      } else {
        const u = Math.min(1, (local - b.fall) / 0.25);
        const landedX = b.x + Math.sin((b.fall / b.speed) * b.swayFreq + b.phase) * b.sway;
        const landedZ = b.z + Math.cos((b.fall / b.speed) * b.swayFreq * 0.7 + b.phase) * b.sway * 0.6;
        dummy.position.set(lerpNum(x, landedX, u), 0.035, lerpNum(z, landedZ, u));
        dummy.rotation.set(-Math.PI / 2, 0, b.yaw);
        dummy.scale.set(0.17 * b.scale, 0.23 * b.scale, 1);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[geoms.plane, undefined, BALLOT_COUNT]} frustumCulled={false}>
      <meshStandardMaterial color="#ffffff" roughness={0.75} metalness={0.0} side={THREE.DoubleSide} />
    </instancedMesh>
  );
});

export const Confetti = memo(function Confetti({
  world,
  seed,
}: {
  world: ShowdownWorld;
  seed: number;
}) {
  const geoms = useStageGeometries();
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const pieces = useMemo(() => prepareConfetti(seed), [seed]);
  const color = useMemo(() => new THREE.Color(), []);
  const mesh = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.45,
        metalness: 0.15,
        side: THREE.DoubleSide,
        emissive: '#ffffff',
        emissiveIntensity: 0.12,
      }),
    [],
  );
  useEffect(() => () => mesh.dispose(), [mesh]);

  useLayoutEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pieces.forEach((_, i) => {
      const hex = CONFETTI_COLORS[i % CONFETTI_COLORS.length] ?? '#f5c542';
      inst.setColorAt(i, color.set(hex));
    });
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [pieces, color]);

  useFrame(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const start = world.confettiStart;
    if (start < 0) {
      inst.visible = false;
      return;
    }
    inst.visible = true;
    const elapsed = Math.max(0, world.time - start);
    for (let i = 0; i < pieces.length; i++) {
      const c = pieces[i]!;
      const cycle = 4.6 / c.speed;
      const local = (elapsed + c.phase) % cycle;
      const u = local / cycle;
      const y = 9.4 * (1 - u) + 0.12;
      const x = c.x + Math.sin(elapsed * c.swayFreq + c.phase) * c.sway;
      const z = c.z + Math.cos(elapsed * c.swayFreq * 0.8 + c.phase * 1.3) * c.sway * 0.7;
      dummy.position.set(x, y, z);
      dummy.rotation.set(
        elapsed * c.spin + c.tilt,
        elapsed * c.spin * 0.7 + c.phase,
        elapsed * c.spin * 0.4,
      );
      dummy.scale.set(0.085 * c.scale, 0.16 * c.scale, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[geoms.plane, undefined, CONFETTI_COUNT]} frustumCulled={false}>
      <primitive object={mesh} attach="material" />
    </instancedMesh>
  );
});

const PAPER_SLOTS = 6;
const PAPER_PIECES = 32;

interface PaperPieceSeed {
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  phase: number;
  scale: number;
  colorIdx: number;
}

const PAPER_PALETTE = ['#ffd224', '#ffffff', '#ff9d6b', '#5cc8ff', '#ffe9a8', '#f4ecd9'];

function preparePaperPieces(slot: number): PaperPieceSeed[] {
  const rnd = seededRandom(hashString(`paper-burst:${slot}`));
  const out: PaperPieceSeed[] = [];
  for (let i = 0; i < PAPER_PIECES; i++) {
    const a = rnd() * Math.PI * 2;
    const speed = 1.6 + rnd() * 4.4;
    out.push({
      vx: Math.cos(a) * speed,
      vy: 2.1 + rnd() * 4.2,
      vz: Math.sin(a) * speed,
      spinX: (rnd() - 0.5) * 16,
      spinY: (rnd() - 0.5) * 12,
      spinZ: (rnd() - 0.5) * 16,
      phase: rnd() * Math.PI * 2,
      scale: 0.055 + rnd() * 0.085,
      colorIdx: Math.floor(rnd() * PAPER_PALETTE.length),
    });
  }
  return out;
}

/** Papier-/Konfetti-Explosion bei großen Treffern und K.O.s (rein visuell). */
export const PaperBurstFx = memo(function PaperBurstFx({
  world,
}: {
  world: ShowdownWorld;
}) {
  const geoms = useStageGeometries();
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const colorRef = useRef(new THREE.Color());
  const lastKeys = useRef<string[]>(Array(PAPER_SLOTS).fill(''));
  const slots = useMemo(
    () => Array.from({ length: PAPER_SLOTS }, (_, i) => preparePaperPieces(i)),
    [],
  );

  useFrame(() => {
    const bursts = world.paperBursts.slice(-PAPER_SLOTS);
    for (let s = 0; s < PAPER_SLOTS; s++) {
      const mesh = meshRefs.current[s];
      if (!mesh) continue;
      const burst = bursts[s];
      if (!burst) {
        mesh.visible = false;
        continue;
      }
      const age = world.time - burst.start;
      if (age < 0 || age > 1.5) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const key = `${burst.start}:${burst.seed}:${burst.color}`;
      if (lastKeys.current[s] !== key) {
        lastKeys.current[s] = key;
        for (let i = 0; i < PAPER_PIECES; i++) {
          const p = slots[s]![i]!;
          const hex =
            i % 4 === 0
              ? burst.color
              : (PAPER_PALETTE[p.colorIdx] ?? '#ffd224');
          mesh.setColorAt(i, colorRef.current.set(hex));
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      const speedK = burst.big ? 1.05 : 0.78;
      const fade = age > 1.1 ? Math.max(0, 1 - (age - 1.1) / 0.4) : 1;
      const pieces = slots[s]!;
      for (let i = 0; i < PAPER_PIECES; i++) {
        const p = pieces[i]!;
        const vx = p.vx * speedK;
        const vy = p.vy * speedK;
        const vz = p.vz * speedK;
        const yRaw = burst.y + vy * age - 7.6 * age * age;
        const y = Math.max(0.035, yRaw);
        const grounded = yRaw <= 0.035;
        dummy.position.set(
          burst.x + vx * age,
          y,
          burst.z + vz * age,
        );
        dummy.rotation.set(
          grounded ? Math.PI / 2 : age * p.spinX + p.phase,
          grounded ? 0 : age * p.spinY + p.phase,
          grounded ? p.phase : age * p.spinZ,
        );
        const sc = p.scale * (0.85 + (burst.big ? 0.35 : 0)) * fade;
        dummy.scale.set(sc, sc * (grounded ? 1 : 1.35), 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {Array.from({ length: PAPER_SLOTS }, (_, s) => (
        <instancedMesh
          key={s}
          ref={(el) => {
            meshRefs.current[s] = el;
          }}
          args={[geoms.plane, undefined, PAPER_PIECES]}
          frustumCulled={false}
          visible={false}
        >
          <meshStandardMaterial
            color="#ffffff"
            roughness={0.55}
            metalness={0.05}
            side={THREE.DoubleSide}
            emissive="#ffffff"
            emissiveIntensity={0.18}
          />
        </instancedMesh>
      ))}
    </group>
  );
});

const DUST_SLOTS = 6;
const DUST_PUFFS = 16;
const DUST_LIFE = 1.25;

interface DustPuff {
  angle: number;
  speed: number;
  up: number;
  size: number;
  delay: number;
}

function prepareDust(slot: number): DustPuff[] {
  const rnd = seededRandom(hashString(`dust-burst:${slot}`));
  const out: DustPuff[] = [];
  for (let i = 0; i < DUST_PUFFS; i++) {
    out.push({
      angle: (i / DUST_PUFFS) * Math.PI * 2 + (rnd() - 0.5) * 0.55,
      speed: 0.55 + rnd() * 0.9,
      up: 0.25 + rnd() * 1.1,
      size: 0.08 + rnd() * 0.13,
      delay: rnd() * 2.2,
    });
  }
  return out;
}

/** Aufwirbelnde Staubwolke bei Ragdoll-/Tumble-Aufprall (rein visuell). */
export const DustFx = memo(function DustFx({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const slots = useMemo(
    () => Array.from({ length: DUST_SLOTS }, (_, i) => prepareDust(i)),
    [],
  );

  useFrame(() => {
    const bursts = world.dustBursts.slice(-DUST_SLOTS);
    for (let s = 0; s < DUST_SLOTS; s++) {
      const mesh = meshRefs.current[s];
      if (!mesh) continue;
      const burst = bursts[s];
      if (!burst) {
        mesh.visible = false;
        continue;
      }
      const age = world.time - burst.start;
      if (age < 0 || age > DUST_LIFE) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.36 * (1 - age / DUST_LIFE)) * Math.min(1, age / 0.06 + 0.25);
      const power = Math.max(0.55, Math.min(1.6, burst.power));
      const phase = ((burst.seed % 628) / 100) * 1.0;
      const pieces = slots[s]!;
      for (let i = 0; i < DUST_PUFFS; i++) {
        const p = pieces[i]!;
        const t = Math.max(0, age - p.delay * 0.025);
        const spread = (0.12 + t * (0.85 + p.speed * 0.9)) * (0.55 + 0.5 * power);
        const a = p.angle + phase;
        const x = burst.x + Math.cos(a) * spread;
        const z = burst.z + Math.sin(a) * spread;
        const y = 0.07 + (p.up * 0.32 + t * (0.35 + p.up * 0.5)) * (0.7 + 0.35 * power);
        const sc =
          p.size *
          (0.3 + Math.min(1, t * 4.5) * 1.55) *
          (0.55 + 0.45 * power) *
          Math.max(0.15, 1 - (t / DUST_LIFE) * 0.5);
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, a, 0);
        dummy.scale.set(sc * 1.15, sc * 0.82, sc * 1.15);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {Array.from({ length: DUST_SLOTS }, (_, s) => (
        <instancedMesh
          key={s}
          ref={(el) => {
            meshRefs.current[s] = el;
          }}
          args={[geoms.sphere, undefined, DUST_PUFFS]}
          frustumCulled={false}
          visible={false}
        >
          <meshBasicMaterial color="#e6d5b6" transparent opacity={0.34} depthWrite={false} />
        </instancedMesh>
      ))}
    </group>
  );
});

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
