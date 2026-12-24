/**
 * Kleines Comic-Konfetti beim Aufploppen der Lobby-Figuren (instanziert, ohne Zustand).
 * Läuft nur ~0,6 s je Person; bei vielen gleichzeitigen Beitritten begrenzt die Kapazität.
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp01, smoothStep } from './anim';
import { GROUND_Y, SLOTS } from './layout';
import type { MemberRuntime } from './types';

const CONFETTI_PER_MEMBER = 6;
const CAPACITY = SLOTS.length * CONFETTI_PER_MEMBER;
const CONFETTI_DURATION = 0.62;
const PALETTE = ['#ffd43b', '#56d8e8', '#ff5ca8', '#fff6e0', '#ff9a3d'].map(
  (c) => new THREE.Color(c),
);

function hash01(a: number, b: number): number {
  let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export function CrowdPops({
  membersRef,
  reducedMotion,
}: {
  membersRef: { current: Map<string, MemberRuntime> };
  reducedMotion: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        side: THREE.DoubleSide,
        toneMapped: false,
        depthWrite: false,
        transparent: true,
        opacity: 0.95,
      }),
    [],
  );
  const scratch = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      spin: new THREE.Quaternion(),
      scale: new THREE.Vector3(1, 1, 1),
      mat: new THREE.Matrix4(),
      zAxis: new THREE.Vector3(0, 0, 1),
    }),
    [],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (mesh) {
      mesh.count = CAPACITY;
      mesh.setColorAt(0, PALETTE[0] ?? new THREE.Color('#ffffff'));
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    }
  }, []);

  useLayoutEffect(
    () => () => {
      geom.dispose();
      mat.dispose();
    },
    [geom, mat],
  );

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (reducedMotion) {
      if (mesh.count !== 0) mesh.count = 0;
      return;
    }
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    let idx = 0;
    for (const member of membersRef.current.values()) {
      if (member.removeAt != null) continue;
      const st = now - member.spawnAt;
      if (st < 0 || st > CONFETTI_DURATION) continue;
      const slot = SLOTS[member.slot];
      if (!slot) continue;
      const H = member.worldHeight;
      const seed = member.appearance.seed;
      const u = clamp01(st / CONFETTI_DURATION);
      const fade = (1 - smoothStep(0.7, 1, u)) * smoothStep(0, 0.1, u);
      for (let k = 0; k < CONFETTI_PER_MEMBER && idx < CAPACITY; k++) {
        const r1 = hash01(seed, k * 13 + 1);
        const r2 = hash01(seed, k * 13 + 5);
        const r3 = hash01(seed, k * 13 + 9);
        const ang = r1 * Math.PI * 2;
        const sp = (0.35 + 0.55 * r2) * H;
        const vx = Math.cos(ang) * sp;
        const vz = Math.sin(ang) * sp * 0.75;
        const vy = (0.95 + 0.65 * r3) * H;
        const y = GROUND_Y + H * 0.72 + vy * st - 0.5 * 3.2 * H * st * st;
        if (y < GROUND_Y + 0.03) continue;
        const x = slot.x + vx * st;
        const z = slot.z + vz * st;
        const spinAngle = (r2 * 6 + st * 9) * (k % 2 === 0 ? 1 : -1);
        scratch.spin.setFromAxisAngle(scratch.zAxis, spinAngle);
        scratch.quat.copy(camera.quaternion).multiply(scratch.spin);
        scratch.pos.set(x, y, z);
        const base = H * 0.15 * fade;
        scratch.scale.set(base * (0.7 + 0.6 * r2), base * 2.4 * (0.6 + 0.5 * r3), 1);
        scratch.mat.compose(scratch.pos, scratch.quat, scratch.scale);
        mesh.setMatrixAt(idx, scratch.mat);
        const color = PALETTE[Math.floor(hash01(seed, k * 13 + 3) * PALETTE.length) % PALETTE.length];
        if (color) mesh.setColorAt(idx, color);
        idx++;
      }
    }
    mesh.count = idx;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geom, mat, CAPACITY]}
      count={0}
      frustumCulled={false}
      renderOrder={2}
    />
  );
}

export default CrowdPops;
