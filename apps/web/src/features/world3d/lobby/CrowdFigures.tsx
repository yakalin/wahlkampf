/**
 * Instanzierte Figuren der Lobby (auf dem Vorplatz).
 *
 * Zwei Sätze (verbunden / nicht verbunden) teilen sich die Geometrien; innerhalb eines
 * Satzes werden alle Figuren über InstancedMesh gezeichnet (wenige Draw-Calls auch bei
 * 40 Personen). Die Kleidung ist neutral, das Aussehen kommt deterministisch aus der ID.
 * Animation (useFrame): Aufploppen, Wippen, Winken, Umschauen, Entfernen.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { WorldQuality } from '../store';
import { ENTRANCE_CAMERA } from '../layout';
import { computeIdle, computePop } from './anim';
import { GROUND_Y, SLOTS } from './layout';
import type { MemberRuntime } from './types';

const CAM_X = ENTRANCE_CAMERA.position[0];
const CAM_Z = ENTRANCE_CAMERA.position[2];
const ARM_BASE_LEN = 0.332;
const CAPACITY = SLOTS.length;

interface FigureGeometries {
  torso: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  hairCap: THREE.BufferGeometry;
  hairBun: THREE.BufferGeometry;
  hairLong: THREE.BufferGeometry;
  arm: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
  shoe: THREE.BufferGeometry;
  eye: THREE.BufferGeometry;
}

function makeGeometries(high: boolean): FigureGeometries {
  return {
    torso: new THREE.CapsuleGeometry(0.135, 0.16, high ? 4 : 2, high ? 10 : 6),
    head: new THREE.SphereGeometry(0.135, high ? 12 : 7, high ? 10 : 6),
    hairCap: new THREE.SphereGeometry(0.146, high ? 12 : 7, high ? 8 : 5, 0, Math.PI * 2, 0, 1.32),
    hairBun: new THREE.SphereGeometry(0.064, high ? 8 : 5, high ? 6 : 4),
    hairLong: new THREE.CapsuleGeometry(0.086, 0.17, high ? 3 : 2, high ? 8 : 5),
    arm: new THREE.CapsuleGeometry(0.047, 0.238, 2, high ? 7 : 5),
    leg: new THREE.CapsuleGeometry(0.06, 0.23, 2, high ? 7 : 5),
    shoe: new THREE.BoxGeometry(0.13, 0.062, 0.2),
    eye: new THREE.SphereGeometry(0.024, high ? 7 : 5, high ? 5 : 4),
  };
}

interface FigureSetProps {
  membersRef: { current: Map<string, MemberRuntime> };
  dim: boolean;
  quality: WorldQuality;
  reducedMotion: boolean;
}

function FigureSet({ membersRef, dim, quality, reducedMotion }: FigureSetProps) {
  const high = quality === 'high';
  const geoms = useMemo(() => makeGeometries(high), [high]);
  useEffect(
    () => () => {
      Object.values(geoms).forEach((g) => g.dispose());
    },
    [geoms],
  );

  const torsoRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const hairCapRef = useRef<THREE.InstancedMesh>(null);
  const hairBunRef = useRef<THREE.InstancedMesh>(null);
  const hairLongRef = useRef<THREE.InstancedMesh>(null);
  const armLRef = useRef<THREE.InstancedMesh>(null);
  const armRRef = useRef<THREE.InstancedMesh>(null);
  const legLRef = useRef<THREE.InstancedMesh>(null);
  const legRRef = useRef<THREE.InstancedMesh>(null);
  const shoeLRef = useRef<THREE.InstancedMesh>(null);
  const shoeRRef = useRef<THREE.InstancedMesh>(null);
  const eyeRef = useRef<THREE.InstancedMesh>(null);

  const scratch = useMemo(
    () => ({
      root: new THREE.Matrix4(),
      local: new THREE.Matrix4(),
      m: new THREE.Matrix4(),
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      scale: new THREE.Vector3(1, 1, 1),
      dir: new THREE.Vector3(),
      mid: new THREE.Vector3(),
      limbQ: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
      limbScale: new THREE.Vector3(1, 1, 1),
      limb: new THREE.Matrix4(),
    }),
    [],
  );

  // Instanzfarbe-Puffer mit voller Kapazität anlegen (setColorAt nutzt `count` als Größe),
  // aber noch nichts zeichnen (count = 0), bis der erste useFrame die Matrizen schreibt.
  useLayoutEffect(() => {
    const white = new THREE.Color(1, 1, 1);
    const colorMeshes = [
      torsoRef.current,
      headRef.current,
      hairCapRef.current,
      hairBunRef.current,
      hairLongRef.current,
      armLRef.current,
      armRRef.current,
      legLRef.current,
      legRRef.current,
    ];
    for (const mesh of colorMeshes) {
      if (!mesh) continue;
      mesh.count = CAPACITY;
      mesh.setColorAt(0, white);
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    }
    const plainMeshes = [shoeLRef.current, shoeRRef.current, eyeRef.current];
    for (const mesh of plainMeshes) {
      if (!mesh) continue;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
  }, []);

  useFrame(() => {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const torso = torsoRef.current;
    const head = headRef.current;
    const hairCap = hairCapRef.current;
    const hairBun = hairBunRef.current;
    const hairLong = hairLongRef.current;
    const armL = armLRef.current;
    const armR = armRRef.current;
    const legL = legLRef.current;
    const legR = legRRef.current;
    const shoeL = shoeLRef.current;
    const shoeR = shoeRRef.current;
    const eye = eyeRef.current;
    if (
      !torso ||
      !head ||
      !hairCap ||
      !hairBun ||
      !hairLong ||
      !armL ||
      !armR ||
      !legL ||
      !legR ||
      !shoeL ||
      !shoeR ||
      !eye
    ) {
      return;
    }
    const meshes = { torso, head, hairCap, hairBun, hairLong, armL, armR, legL, legR, shoeL, shoeR, eye };

    const setStatic = (
      mesh: THREE.InstancedMesh,
      idx: number,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      rx = 0,
    ) => {
      scratch.euler.set(rx, 0, 0);
      scratch.quat.setFromEuler(scratch.euler);
      scratch.pos.set(x, y, z);
      scratch.scale.set(sx, sy, sz);
      scratch.local.compose(scratch.pos, scratch.quat, scratch.scale);
      scratch.m.multiplyMatrices(scratch.root, scratch.local);
      mesh.setMatrixAt(idx, scratch.m);
    };

    const setLimb = (
      mesh: THREE.InstancedMesh,
      idx: number,
      fx: number,
      fy: number,
      fz: number,
      tx: number,
      ty: number,
      tz: number,
    ) => {
      scratch.dir.set(tx - fx, ty - fy, tz - fz);
      const len = scratch.dir.length() || 1;
      scratch.dir.multiplyScalar(1 / len);
      scratch.mid.set((fx + tx) / 2, (fy + ty) / 2, (fz + tz) / 2);
      scratch.limbQ.setFromUnitVectors(scratch.up, scratch.dir);
      scratch.limbScale.set(1, len / ARM_BASE_LEN, 1);
      scratch.limb.compose(scratch.mid, scratch.limbQ, scratch.limbScale);
      scratch.m.multiplyMatrices(scratch.root, scratch.limb);
      mesh.setMatrixAt(idx, scratch.m);
    };

    let count = 0;

    for (const member of membersRef.current.values()) {
      if (member.connected === dim) continue;
      const pop = computePop(member, now, reducedMotion);
      if (!pop.alive || pop.popScale <= 0.002) continue;
      const slot = SLOTS[member.slot];
      if (!slot) continue;
      const a = member.appearance;
      const idle = computeIdle(member, now, reducedMotion);
      const i = count++;

      const yaw = Math.atan2(CAM_X - slot.x, CAM_Z - slot.z) + idle.lookYaw;
      const ws = idle.waveSide === 0 ? 1 : -1; // +1 = rechter Arm (x+)
      const roll = idle.swayRoll + idle.waveEnv * -ws * 0.035;

      scratch.euler.set(0, yaw, roll);
      scratch.quat.setFromEuler(scratch.euler);
      scratch.pos.set(slot.x, GROUND_Y + pop.hopWorld + idle.bobWorld, slot.z);
      const h = member.worldHeight * pop.popScale;
      scratch.scale.set(h, h, h);
      scratch.root.compose(scratch.pos, scratch.quat, scratch.scale);

      const w = a.widthFactor;
      const skin = dim ? a.skinDim : a.skin;
      const hair = dim ? a.hairDim : a.hair;
      const body = dim ? a.bodyDim : a.body;
      const trousers = dim ? a.trousersDim : a.trousers;

      // Torso
      setStatic(meshes.torso, i, 0, 0.55, 0, 1.12 * w, 1, 0.8);
      meshes.torso.setColorAt(i, body);

      // Kopf + Haare
      setStatic(meshes.head, i, 0, 0.845, 0, 1, 1, 1);
      meshes.head.setColorAt(i, skin);

      const bald = a.hairStyle === 3;
      if (bald) {
        setStatic(meshes.hairCap, i, 0, 0.85, 0, 0.0001, 0.0001, 0.0001, -0.18);
      } else {
        setStatic(meshes.hairCap, i, 0, 0.85, 0, 1, 1, 1, -0.18);
      }
      meshes.hairCap.setColorAt(i, hair);

      if (a.hairStyle === 1) {
        setStatic(meshes.hairBun, i, 0, 0.95, -0.07, 1, 1, 1);
      } else {
        setStatic(meshes.hairBun, i, 0, 0.95, -0.07, 0.0001, 0.0001, 0.0001);
      }
      meshes.hairBun.setColorAt(i, hair);

      if (a.hairStyle === 2) {
        setStatic(meshes.hairLong, i, 0, 0.77, -0.105, 1, 1, 0.8);
      } else {
        setStatic(meshes.hairLong, i, 0, 0.77, -0.105, 0.0001, 0.0001, 0.0001);
      }
      meshes.hairLong.setColorAt(i, hair);

      // Augen (ein InstancedMesh, 2 pro Figur)
      const eyeBase = i * 2;
      setStatic(meshes.eye, eyeBase, -0.048, 0.862, 0.126, 1, 1.15, 0.55);
      setStatic(meshes.eye, eyeBase + 1, 0.048, 0.862, 0.126, 1, 1.15, 0.55);

      // Beine + Schuhe
      setStatic(meshes.legL, i, -0.072 * w, 0.2, 0, 1, 1, 1);
      setStatic(meshes.legR, i, 0.072 * w, 0.2, 0, 1, 1, 1);
      meshes.legL.setColorAt(i, trousers);
      meshes.legR.setColorAt(i, trousers);
      setStatic(meshes.shoeL, i, -0.072 * w, 0.032, 0.034, 1, 1, 1);
      setStatic(meshes.shoeR, i, 0.072 * w, 0.032, 0.034, 1, 1, 1);

      // Arme: linke/rechte Schulter → Hand (Winken hebt einen Arm)
      const leftShoulderX = -0.145 * w;
      const rightShoulderX = 0.145 * w;
      const armSwing = reducedMotion ? 0 : Math.sin(now * a.speed * 1.3 + a.phase * 3) * 0.018;
      let lx = leftShoulderX * 1.32;
      let ly = 0.42 + armSwing;
      let lz = 0.03;
      let rx = rightShoulderX * 1.32;
      let ry = 0.42 - armSwing;
      let rz = 0.03;
      if (idle.waveEnv > 0) {
        const swing = Math.sin(idle.wavePhase) * 0.085;
        const wx = ws * (0.32 * w + swing);
        const wy = 0.985 + Math.abs(Math.sin(idle.wavePhase * 0.5)) * 0.025;
        const wz = 0.055;
        if (ws > 0) {
          rx += (wx - rx) * idle.waveEnv;
          ry += (wy - ry) * idle.waveEnv;
          rz += (wz - rz) * idle.waveEnv;
        } else {
          lx += (wx - lx) * idle.waveEnv;
          ly += (wy - ly) * idle.waveEnv;
          lz += (wz - lz) * idle.waveEnv;
        }
      }
      setLimb(meshes.armL, i, leftShoulderX, 0.69, 0, lx, ly, lz);
      setLimb(meshes.armR, i, rightShoulderX, 0.69, 0, rx, ry, rz);
      meshes.armL.setColorAt(i, body);
      meshes.armR.setColorAt(i, body);
    }

    const all = [
      meshes.torso,
      meshes.head,
      meshes.hairCap,
      meshes.hairBun,
      meshes.hairLong,
      meshes.armL,
      meshes.armR,
      meshes.legL,
      meshes.legR,
      meshes.shoeL,
      meshes.shoeR,
    ];
    for (const mesh of all) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    meshes.eye.count = count * 2;
    meshes.eye.instanceMatrix.needsUpdate = true;
  });

  const opacity = dim ? 0.52 : 1;
  const transparent = dim;
  const bodyMat = (
    <meshStandardMaterial
      color="#ffffff"
      roughness={0.82}
      metalness={0.02}
      transparent={transparent}
      opacity={opacity}
    />
  );

  return (
    <group>
      <instancedMesh
        ref={torsoRef}
        args={[geoms.torso, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        {bodyMat}
      </instancedMesh>
      <instancedMesh
        ref={headRef}
        args={[geoms.head, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.78}
          metalness={0.01}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
      <instancedMesh
        ref={hairCapRef}
        args={[geoms.hairCap, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.9}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
      <instancedMesh
        ref={hairBunRef}
        args={[geoms.hairBun, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.9}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
      <instancedMesh
        ref={hairLongRef}
        args={[geoms.hairLong, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.9}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
      <instancedMesh
        ref={armLRef}
        args={[geoms.arm, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        {bodyMat}
      </instancedMesh>
      <instancedMesh
        ref={armRRef}
        args={[geoms.arm, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        {bodyMat}
      </instancedMesh>
      <instancedMesh
        ref={legLRef}
        args={[geoms.leg, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.86}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
      <instancedMesh
        ref={legRRef}
        args={[geoms.leg, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.86}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
      <instancedMesh
        ref={shoeLRef}
        args={[geoms.shoe, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color={dim ? '#9c958a' : '#2b241f'}
          roughness={0.68}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
      <instancedMesh
        ref={shoeRRef}
        args={[geoms.shoe, undefined, CAPACITY]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color={dim ? '#9c958a' : '#2b241f'}
          roughness={0.68}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
      <instancedMesh
        ref={eyeRef}
        args={[geoms.eye, undefined, CAPACITY * 2]}
        count={0}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color={dim ? '#8d877e' : '#2a1d16'}
          roughness={0.45}
          transparent={transparent}
          opacity={opacity}
        />
      </instancedMesh>
    </group>
  );
}

export function CrowdFigures({
  membersRef,
  quality,
  reducedMotion,
}: {
  membersRef: { current: Map<string, MemberRuntime> };
  quality: WorldQuality;
  reducedMotion: boolean;
}) {
  return (
    <group>
      <FigureSet membersRef={membersRef} dim={false} quality={quality} reducedMotion={reducedMotion} />
      <FigureSet membersRef={membersRef} dim quality={quality} reducedMotion={reducedMotion} />
    </group>
  );
}

export default CrowdFigures;
