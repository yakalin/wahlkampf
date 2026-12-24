/**
 * pirate_patch – Satire-Requisite: Piraten-Scholz (Anspielung auf das Augenklappen-Foto
 * nach dem Jogging-Unfall 2023). Scholz setzt sich Augenklappe und Dreispitz auf
 * (beides folgt exakt der Kopf-Transformation des Rigs), dazu Piratenflagge,
 * Schatzkiste, Möwe und am Ende zwei trockene „WUMMS!“-Puffs. Rein visuell.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from '../assets';
import { hashString, seededRandom, MODEL_SCALE } from '../resolve';
import {
  VICTORY_ORBIT_SPEED,
  VICTORY_ORBIT_START,
  type FighterRuntime,
  type ShowdownWorld,
} from '../stage';
import { RIG_DIMS, baseGuardPose, clamp01, type RigPose } from '../rig';
import { victoryPose } from '../victoryPoses';
import {
  PIRATE_HAT_AT,
  PIRATE_HAT_LAND,
  PIRATE_PATCH_AT,
  PIRATE_POPS,
} from '../victoryCues';
import { makeCanvasTexture, makeSoftBlobTexture, roundedRect, useStageAspect } from './helpers';

const COIN_COUNT = 7;

const LANDSCAPE = {
  chestX: 1.58,
  chestZ: 0.34,
  chestScale: 1,
  flagX: -1.62,
  flagZ: -0.55,
  flagScale: 1,
  gullR: 2.0,
  gullY: 2.24,
  gullScale: 0.95,
  popX: 2.0,
  popY: 1.66,
  popScale: 0.92,
};
const PORTRAIT = {
  chestX: 0.56,
  chestZ: -0.2,
  chestScale: 0.66,
  flagX: -0.78,
  flagZ: -0.5,
  flagScale: 0.66,
  gullR: 0.74,
  gullY: 2.16,
  gullScale: 0.62,
  popX: 0.98,
  popY: 1.72,
  popScale: 0.82,
};

const easeOutBack = (u: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};
const easeOutCubic = (u: number): number => 1 - Math.pow(1 - u, 3);
const easeInQuad = (u: number): number => u * u;

/** Victory-Pose des Siegers (inkl. Triumph-Fallback, damit die Requisiten am Kopf bleiben). */
function currentHeadPose(world: ShowdownWorld, rt: FighterRuntime, t: number): RigPose {
  const elapsed = Math.max(0, world.time - rt.action.start);
  if (rt.action.type === 'triumph') {
    // identisch zu triumphPose() in moves.ts (dort nicht exportiert)
    const p = baseGuardPose();
    const phase = rt.phase;
    const bob = Math.abs(Math.sin(elapsed * 2.6 + phase * 0.2));
    const pump = Math.sin(elapsed * 5.2 + phase);
    p.offset.y = bob * 0.06;
    p.offset.x = Math.sin(elapsed * 1.1 + phase) * 0.03;
    p.rot.pelvis = [0, 0, 0];
    p.rot.torso = [-0.14, Math.sin(elapsed * 1.4) * 0.18, 0];
    p.rot.head = [-0.18, -Math.sin(elapsed * 1.4) * 0.12, 0];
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
  return victoryPose(Math.max(0, t), rt.action.template ?? 'pirate_patch', rt.phase);
}

function makeWummsTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 256, (ctx) => {
    ctx.clearRect(0, 0, 512, 256);
    ctx.save();
    ctx.translate(256, 128);
    ctx.rotate(-0.06);
    ctx.font = '900 122px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 22;
    ctx.strokeStyle = '#5b4a32';
    ctx.strokeText('WUMMS!', 0, 0);
    ctx.fillStyle = '#e4d2a8';
    ctx.fillText('WUMMS!', 0, 0);
    ctx.restore();
  });
}

function makeFlagTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(384, 256, (ctx) => {
    ctx.clearRect(0, 0, 384, 256);
    ctx.fillStyle = '#1a2238';
    ctx.fillRect(0, 0, 384, 256);
    // goldener Rand
    ctx.strokeStyle = '#d9b25f';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, 364, 236);
    // Anker (harmloses Seefahrer-Symbol, kein Totenkopf)
    ctx.strokeStyle = '#fff4dc';
    ctx.fillStyle = '#fff4dc';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(192, 62, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(192, 92);
    ctx.lineTo(192, 204);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(146, 126);
    ctx.lineTo(238, 126);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(192, 162, 74, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
    // Flunken-Spitzen
    ctx.beginPath();
    ctx.moveTo(126, 162);
    ctx.lineTo(104, 142);
    ctx.lineTo(138, 138);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(258, 162);
    ctx.lineTo(280, 142);
    ctx.lineTo(246, 138);
    ctx.closePath();
    ctx.fill();
  });
}

function makeTricornGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.58, 0.02);
  s.quadraticCurveTo(-0.55, 0.16, -0.4, 0.19);
  s.quadraticCurveTo(-0.24, 0.21, -0.18, 0.1);
  s.quadraticCurveTo(-0.08, 0.15, 0, 0.25);
  s.quadraticCurveTo(0.08, 0.15, 0.18, 0.1);
  s.quadraticCurveTo(0.24, 0.21, 0.4, 0.19);
  s.quadraticCurveTo(0.55, 0.16, 0.58, 0.02);
  s.quadraticCurveTo(0.44, 0.045, 0.28, 0.03);
  s.quadraticCurveTo(0.12, 0, 0, -0.02);
  s.quadraticCurveTo(-0.12, 0, -0.28, 0.03);
  s.quadraticCurveTo(-0.44, 0.045, -0.58, 0.02);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.11, bevelEnabled: false, steps: 1 });
  geo.translate(0, 0, -0.055);
  geo.computeVertexNormals();
  return geo;
}

export const PirateScholz = memo(function PirateScholz({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const aspect = useStageAspect();
  const portrait = aspect < 0.85;
  const L = portrait ? PORTRAIT : LANDSCAPE;

  const frameRef = useRef<THREE.Group>(null);
  const headRigRef = useRef<THREE.Group>(null);
  const patchRigRef = useRef<THREE.Group>(null);
  const hatRef = useRef<THREE.Group>(null);
  const flagRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Group>(null);
  const chestLidRef = useRef<THREE.Group>(null);
  const coinRefs = useRef<Array<THREE.Mesh | null>>([]);
  const birdRef = useRef<THREE.Group>(null);
  const wingARef = useRef<THREE.Group>(null);
  const wingBRef = useRef<THREE.Group>(null);
  const popGroupsRef = useRef<Array<THREE.Group | null>>([]);
  const popDustRefs = useRef<Array<THREE.Mesh | null>>([]);
  const popTextRefs = useRef<Array<THREE.Mesh | null>>([]);
  const firedRef = useRef<Record<string, boolean>>({});

  const wummsTex = useMemo(() => makeWummsTexture(), []);
  const flagTex = useMemo(() => makeFlagTexture(), []);
  const dustTex = useMemo(() => makeSoftBlobTexture('224, 208, 170', 0.9), []);
  const glowTex = useMemo(() => makeSoftBlobTexture('255, 214, 110', 0.85), []);
  const tricornGeo = useMemo(() => makeTricornGeometry(), []);
  const strapGeo = useMemo(() => new THREE.TorusGeometry(1, 0.075, 6, 28), []);
  const goldBandGeo = useMemo(() => new THREE.TorusGeometry(0.278, 0.022, 6, 24), []);
  useEffect(
    () => () => {
      wummsTex.dispose();
      flagTex.dispose();
      dustTex.dispose();
      glowTex.dispose();
      tricornGeo.dispose();
      strapGeo.dispose();
      goldBandGeo.dispose();
    },
    [wummsTex, flagTex, dustTex, glowTex, tricornGeo, strapGeo, goldBandGeo],
  );

  const coinSeeds = useMemo(() => {
    const rnd = seededRandom(hashString(`pirate-coins:${world.seed}`));
    return Array.from({ length: COIN_COUNT }, (_, i) => ({
      vx: (rnd() - 0.5) * 0.75,
      vz: (rnd() - 0.5) * 0.35,
      vy: 0.9 + rnd() * 0.55,
      spin: 6 + rnd() * 6,
      delay: i * 0.05,
    }));
  }, [world.seed]);

  // Temporäre Objekte für die Kopf-Transformation
  const tmp = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      scale: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      euler: new THREE.Euler(),
      rootM: new THREE.Matrix4(),
      localM: new THREE.Matrix4(),
      rotM: new THREE.Matrix4(),
      m: new THREE.Matrix4(),
    }),
    [],
  );

  useFrame((_, delta) => {
    const v = world.victory;
    const frame = frameRef.current;
    const headRig = headRigRef.current;
    if (!frame || !headRig) return;
    if (!v || v.template !== 'pirate_patch') {
      frame.visible = false;
      headRig.visible = false;
      if (birdRef.current) birdRef.current.visible = false;
      firedRef.current = {};
      return;
    }
    frame.visible = true;
    const t = world.time - v.startSec;
    const orbit = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = orbit;

    /* ---------- Kopf-Requisiten exakt am Rig ausrichten ---------- */
    const rt = world.fighters.get(v.winnerIds[0] ?? '');
    if (rt) {
      const pose = currentHeadPose(world, rt, t);
      const s = (rt.data.appearance.height || 1) * MODEL_SCALE;
      const cos = Math.cos(rt.yaw);
      const sin = Math.sin(rt.yaw);
      const lx = pose.offset.x * s;
      const lz = pose.offset.z * s;
      tmp.pos.set(
        rt.pos.x + lx * cos + lz * sin,
        pose.offset.y * s + rt.yHop,
        rt.pos.z - lx * sin + lz * cos,
      );
      tmp.euler.set(0, rt.yaw + pose.offset.yaw, 0);
      tmp.quat.setFromEuler(tmp.euler);
      tmp.scale.set(s, s, s);
      tmp.rootM.compose(tmp.pos, tmp.quat, tmp.scale);

      // T(0, pelvisY) * R(pelvis)
      tmp.localM.makeRotationFromEuler(tmp.euler.set(pose.rot.pelvis[0], pose.rot.pelvis[1], pose.rot.pelvis[2]));
      tmp.localM.setPosition(0, RIG_DIMS.pelvisY, 0);
      tmp.m.copy(tmp.rootM).multiply(tmp.localM);
      // * R(torso)
      tmp.rotM.makeRotationFromEuler(tmp.euler.set(pose.rot.torso[0], pose.rot.torso[1], pose.rot.torso[2]));
      tmp.m.multiply(tmp.rotM);
      // * T(0, headPivotY) * R(head)
      tmp.localM.makeRotationFromEuler(tmp.euler.set(pose.rot.head[0], pose.rot.head[1], pose.rot.head[2]));
      tmp.localM.setPosition(0, RIG_DIMS.headPivotY, 0);
      tmp.m.multiply(tmp.localM);
      tmp.m.decompose(tmp.pos, tmp.quat, tmp.scale);
      headRig.position.copy(tmp.pos);
      headRig.quaternion.copy(tmp.quat);
      headRig.scale.copy(tmp.scale);
      headRig.visible = t >= PIRATE_PATCH_AT - 0.05;
    } else {
      headRig.visible = false;
    }

    // Augenklappe wächst/schnappt aufs Auge (rechtes Auge)
    if (patchRigRef.current) {
      const u = clamp01((t - (PIRATE_PATCH_AT - 0.1)) / 0.22);
      const sc = u <= 0 ? 0.001 : Math.max(0.001, easeOutBack(u));
      patchRigRef.current.scale.setScalar(sc);
      patchRigRef.current.visible = t >= PIRATE_PATCH_AT - 0.1;
    }
    // Dreispitz fällt auf den Kopf und wippt kurz nach
    if (hatRef.current) {
      const visible = t >= PIRATE_HAT_AT;
      hatRef.current.visible = visible;
      if (visible) {
        const fallU = clamp01((t - PIRATE_HAT_AT) / (PIRATE_HAT_LAND - PIRATE_HAT_AT));
        const drop = (1 - easeInQuad(fallU)) * 0.55;
        let bounce = 0;
        let tilt = -0.08;
        let rock = 0;
        if (t >= PIRATE_HAT_LAND) {
          const d = t - PIRATE_HAT_LAND;
          bounce = Math.exp(-d * 7.5) * Math.abs(Math.sin(d * 16)) * 0.055;
          tilt = -0.08 - Math.exp(-d * 6) * Math.sin(d * 18) * 0.14;
          rock = Math.exp(-d * 5) * Math.sin(d * 15) * 0.08;
        }
        hatRef.current.position.set(0, 0.325 + drop + bounce, -0.015);
        hatRef.current.rotation.set(tilt, rock * 0.6, rock);
        const sc = 0.86 + (t >= PIRATE_HAT_LAND ? 0 : 0.1);
        hatRef.current.scale.setScalar(sc);
      }
    }

    /* ---------- Requisiten im Kamerarahmen ---------- */
    if (chestRef.current) {
      const pop = clamp01((t - 0.1) / 0.4);
      chestRef.current.visible = pop > 0.01;
      chestRef.current.position.set(L.chestX, 0, L.chestZ);
      chestRef.current.scale.setScalar(L.chestScale * Math.max(0.001, easeOutBack(pop)));
    }
    if (chestLidRef.current) {
      const open = clamp01((t - 1.9) / 0.38);
      chestLidRef.current.rotation.x = -1.08 * easeOutCubic(open);
    }
    for (let i = 0; i < COIN_COUNT; i++) {
      const coin = coinRefs.current[i];
      if (!coin) continue;
      const s = coinSeeds[i]!;
      const age = t - 2.02 - s.delay;
      if (age < 0 || age > 1.1) {
        coin.visible = false;
        continue;
      }
      coin.visible = true;
      coin.position.set(
        L.chestX + (i % 2 === 0 ? -0.12 : 0.12) * L.chestScale + s.vx * age,
        0.32 * L.chestScale + s.vy * age - 2.1 * age * age,
        L.chestZ + s.vz * age,
      );
      coin.rotation.set(age * s.spin, age * s.spin * 1.3, age * s.spin * 0.7);
      coin.scale.setScalar(L.chestScale * Math.min(1, age * 8) * Math.min(1, (1.1 - age) * 5));
    }
    if (flagRef.current) {
      const grow = clamp01((t - 0.12) / 0.42);
      flagRef.current.visible = grow > 0.01;
      flagRef.current.rotation.y = Math.sin(t * 2.8) * 0.28;
      flagRef.current.rotation.z = Math.sin(t * 3.4 + 0.7) * 0.06;
      flagRef.current.scale.setScalar(L.flagScale * (0.4 + 0.6 * easeOutBack(grow)));
    }

    // Möwe kreist über der Szene
    if (birdRef.current) {
      birdRef.current.visible = true;
      const a = -0.65 + t * 0.62;
      const x = Math.cos(a) * L.gullR;
      const y = L.gullY + Math.sin(t * 1.9) * 0.11 + Math.sin(a * 2) * 0.08;
      const z = -0.2 + Math.sin(a * 0.7) * 0.28;
      const dx = -Math.sin(a);
      birdRef.current.position.set(x, y, z);
      birdRef.current.scale.setScalar(L.gullScale);
      birdRef.current.rotation.set(0, dx >= 0 ? 0 : Math.PI, 0.12 * Math.sin(t * 1.9 + 1));
      const flap = Math.sin(t * 9.2) * 0.7 + 0.15;
      if (wingARef.current) wingARef.current.rotation.x = -flap;
      if (wingBRef.current) wingBRef.current.rotation.x = flap;
    }

    // Zwei trockene WUMMS-Puffs
    for (let i = 0; i < PIRATE_POPS.length; i++) {
      const group = popGroupsRef.current[i];
      const pop = PIRATE_POPS[i] ?? 4.05;
      const age = t - pop;
      if (age >= 0 && age < 0.03 && !firedRef.current[`${v.startSec}:${i}`]) {
        firedRef.current[`${v.startSec}:${i}`] = true;
        world.camera.shake = Math.max(world.camera.shake, 0.16);
      }
      if (!group) continue;
      if (age < 0 || age > 0.7) {
        group.visible = false;
        continue;
      }
      group.visible = true;
      const u = age / 0.7;
      const side = i === 0 ? -1 : 1;
      group.position.set(side * L.popX, L.popY + (i === 0 ? 0 : 0.16), 0.22);
      const popScale = age < 0.16 ? easeOutBack(age / 0.16) : 1;
      group.scale.set(L.popScale * popScale, L.popScale * popScale, 1);
      const text = popTextRefs.current[i];
      if (text) {
        const mat = text.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, 1 - Math.max(0, u - 0.6) / 0.4);
      }
      const dust = popDustRefs.current[i];
      if (dust) {
        dust.scale.set(1.5 + u * 1.4, 1.2 + u * 1.05, 1);
        dust.rotation.z = u * 0.8 * side;
        const mat = dust.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - u) * 0.85;
      }
    }
    void delta;
  });

  return (
    <group>
      {/* Kopf-Requisiten in Weltkoordinaten, folgen der Kopf-Matrix des Rigs */}
      <group ref={headRigRef} visible={false}>
        {/* Augenklappe + Gurt */}
        <group ref={patchRigRef} visible={false}>
          <mesh geometry={geoms.sphereLow} position={[0.105, 0.153, 0.324]} scale={[0.105, 0.12, 0.03]}>
            <meshStandardMaterial color="#11131a" roughness={0.62} metalness={0.08} />
          </mesh>
          <mesh position={[0.105, 0.153, 0.352]} scale={[0.062, 0.075, 0.008]}>
            <sphereGeometry args={[1, 12, 8]} />
            <meshStandardMaterial color="#1c2029" roughness={0.5} metalness={0.1} />
          </mesh>
          <group position={[0, 0.191, 0]} rotation={[0, 0, -0.35]}>
            <mesh geometry={strapGeo} rotation={[Math.PI / 2, 0, 0]} scale={[0.318, 0.302, 0.26]}>
              <meshStandardMaterial color="#11131a" roughness={0.7} />
            </mesh>
          </group>
        </group>

        {/* Dreispitz (Piratenhut, ohne Totenkopf) */}
        <group ref={hatRef} position={[0, 0.325, -0.015]} visible={false}>
          {/* Krempe */}
          <mesh geometry={geoms.cylinder} position={[0, 0, 0]} scale={[0.52, 0.05, 0.44]}>
            <meshStandardMaterial color="#1b1a24" roughness={0.72} />
          </mesh>
          {/* Krone */}
          <mesh geometry={geoms.cylinder} position={[0, 0.14, -0.01]} scale={[0.27, 0.26, 0.24]}>
            <meshStandardMaterial color="#24222e" roughness={0.68} />
          </mesh>
          {/* goldener Hutband */}
          <mesh geometry={goldBandGeo} position={[0, 0.035, -0.01]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.88, 1]}>
            <meshStandardMaterial color="#d9b25f" roughness={0.35} metalness={0.55} />
          </mesh>
          {/* hochgeschlagene Krempe vorn + hinten */}
          <mesh geometry={tricornGeo} position={[0, 0.02, 0.2]}>
            <meshStandardMaterial color="#1b1a24" roughness={0.72} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={tricornGeo} position={[0, 0.02, -0.2]} rotation={[0, Math.PI, 0]}>
            <meshStandardMaterial color="#1b1a24" roughness={0.72} side={THREE.DoubleSide} />
          </mesh>
          {/* kleiner goldener Zierknopf vorn */}
          <mesh geometry={geoms.sphereLow} position={[0, 0.12, 0.262]} scale={[0.04, 0.05, 0.018]}>
            <meshStandardMaterial color="#d9b25f" roughness={0.35} metalness={0.55} />
          </mesh>
        </group>
      </group>

      {/* Rahmen-relative Requisiten */}
      <group ref={frameRef} visible={false}>
        {/* Schatzkiste */}
        <group ref={chestRef} visible={false} position={[LANDSCAPE.chestX, 0, LANDSCAPE.chestZ]}>
          {/* Glutschein */}
          <mesh position={[0, 0.35, 0]}>
            <planeGeometry args={[1.1, 0.75]} />
            <meshBasicMaterial map={glowTex} transparent opacity={0.32} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          {/* Kiste */}
          <mesh geometry={geoms.box} position={[0, 0.14, 0]} scale={[0.54, 0.28, 0.34]}>
            <meshStandardMaterial color="#7a4d2a" roughness={0.62} metalness={0.05} />
          </mesh>
          {[-0.19, 0.19].map((x) => (
            <mesh key={x} geometry={geoms.box} position={[x, 0.14, 0.176]} scale={[0.045, 0.3, 0.02]}>
              <meshStandardMaterial color="#d9b25f" roughness={0.35} metalness={0.55} />
            </mesh>
          ))}
          {/* Goldmünzen in der Kiste */}
          <mesh geometry={geoms.cylinder} position={[-0.1, 0.29, 0.02]} rotation={[0.2, 0, 0]} scale={[0.09, 0.02, 0.09]}>
            <meshStandardMaterial color="#f5c542" roughness={0.3} metalness={0.7} emissive="#a87a14" emissiveIntensity={0.25} />
          </mesh>
          <mesh geometry={geoms.cylinder} position={[0.12, 0.3, -0.02]} rotation={[-0.1, 0, 0.1]} scale={[0.085, 0.02, 0.085]}>
            <meshStandardMaterial color="#f5c542" roughness={0.3} metalness={0.7} emissive="#a87a14" emissiveIntensity={0.25} />
          </mesh>
          <mesh geometry={geoms.cylinder} position={[0.0, 0.315, 0.07]} rotation={[0.1, 0, 0]} scale={[0.075, 0.018, 0.075]}>
            <meshStandardMaterial color="#ffe07a" roughness={0.28} metalness={0.65} emissive="#a87a14" emissiveIntensity={0.3} />
          </mesh>
          {/* Deckel */}
          <group ref={chestLidRef} position={[0, 0.28, -0.17]}>
            <mesh geometry={geoms.box} position={[0, 0.045, 0.17]} scale={[0.57, 0.09, 0.37]}>
              <meshStandardMaterial color="#8a5a33" roughness={0.58} metalness={0.05} />
            </mesh>
            {[-0.19, 0.19].map((x) => (
              <mesh key={x} geometry={geoms.box} position={[x, 0.095, 0.17]} scale={[0.05, 0.022, 0.39]}>
                <meshStandardMaterial color="#d9b25f" roughness={0.35} metalness={0.55} />
              </mesh>
            ))}
            <mesh geometry={geoms.box} position={[0, 0.04, 0.355]} scale={[0.09, 0.11, 0.03]}>
              <meshStandardMaterial color="#f5c542" roughness={0.35} metalness={0.6} />
            </mesh>
          </group>
          {/* aufsteigende Goldmünzen */}
          {Array.from({ length: COIN_COUNT }, (_, i) => (
            <mesh
              key={i}
              ref={(el) => {
                coinRefs.current[i] = el;
              }}
              visible={false}
            >
              <cylinderGeometry args={[0.075, 0.075, 0.018, 16]} />
              <meshStandardMaterial color="#ffd166" roughness={0.3} metalness={0.65} emissive="#a87a14" emissiveIntensity={0.35} />
            </mesh>
          ))}
        </group>

        {/* Piratenflagge */}
        <group position={[L.flagX, 0, L.flagZ]}>
          <mesh geometry={geoms.cylinder} position={[0, 1.02, 0]} scale={[0.026, 2.04, 0.026]}>
            <meshStandardMaterial color="#6b4a2c" roughness={0.7} />
          </mesh>
          <mesh geometry={geoms.sphere} position={[0, 2.07, 0]} scale={[0.055, 0.055, 0.055]}>
            <meshStandardMaterial color="#d9b25f" roughness={0.35} metalness={0.55} />
          </mesh>
          <group ref={flagRef} position={[0.03, 1.8, 0]}>
            <mesh position={[0.36, 0, 0]}>
              <planeGeometry args={[0.72, 0.48]} />
              <meshBasicMaterial map={flagTex} side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
          </group>
        </group>

        {/* Möwe */}
        <group ref={birdRef} visible={false}>
          <mesh geometry={geoms.sphere} scale={[0.16, 0.062, 0.075]}>
            <meshStandardMaterial color="#f7f7f2" roughness={0.6} />
          </mesh>
          <mesh geometry={geoms.sphere} position={[0.145, 0.03, 0]} scale={[0.062, 0.058, 0.058]}>
            <meshStandardMaterial color="#ffffff" roughness={0.6} />
          </mesh>
          {/* Schnabel */}
          <mesh geometry={geoms.cone} position={[0.225, 0.024, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[0.018, 0.075, 0.018]}>
            <meshStandardMaterial color="#f29b2e" roughness={0.5} />
          </mesh>
          {/* Auge */}
          <mesh geometry={geoms.sphereLow} position={[0.17, 0.046, 0.045]} scale={[0.012, 0.012, 0.012]}>
            <meshBasicMaterial color="#1a1f2e" />
          </mesh>
          {/* Flügel */}
          <group ref={wingARef} position={[0.0, 0.025, 0.045]}>
            <mesh geometry={geoms.box} position={[-0.02, 0, 0.17]} scale={[0.17, 0.014, 0.34]}>
              <meshStandardMaterial color="#eef0f2" roughness={0.6} />
            </mesh>
            <mesh geometry={geoms.box} position={[-0.05, 0, 0.31]} scale={[0.1, 0.016, 0.1]}>
              <meshStandardMaterial color="#5b6777" roughness={0.6} />
            </mesh>
          </group>
          <group ref={wingBRef} position={[0.0, 0.025, -0.045]}>
            <mesh geometry={geoms.box} position={[-0.02, 0, -0.17]} scale={[0.17, 0.014, 0.34]}>
              <meshStandardMaterial color="#eef0f2" roughness={0.6} />
            </mesh>
            <mesh geometry={geoms.box} position={[-0.05, 0, -0.31]} scale={[0.1, 0.016, 0.1]}>
              <meshStandardMaterial color="#5b6777" roughness={0.6} />
            </mesh>
          </group>
        </group>

        {/* Zwei trockene WUMMS-Puffs */}
        {[0, 1].map((i) => (
          <group
            key={i}
            ref={(el) => {
              popGroupsRef.current[i] = el;
            }}
            visible={false}
          >
            <mesh
              ref={(el) => {
                popDustRefs.current[i] = el;
              }}
              position={[0, 0, -0.05]}
            >
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial map={dustTex} transparent opacity={0.8} depthWrite={false} toneMapped={false} />
            </mesh>
            <mesh
              ref={(el) => {
                popTextRefs.current[i] = el;
              }}
              position={[0, 0, 0.12]}
            >
              <planeGeometry args={[1.25, 0.625]} />
              <meshBasicMaterial map={wummsTex} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
});
