/**
 * rent_cap_smash – Satire-Requisite: ein gigantischer Topfdeckel („MIETENDECKEL“)
 * kracht auf ein Modell-Hochhaus mit Mietpreis-Schildern. Schilder purzeln herunter,
 * TikTok-artige Herzen steigen auf, dazu der Views-Zähler im Overlay. Rein visuell.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from '../assets';
import { hashString, seededRandom } from '../resolve';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from '../stage';
import { RENT_CAP_SLAM_AT } from '../victoryCues';
import { makeSoftBlobTexture, makeTextPlate } from './helpers';

const BUILDING = { x: 1.78, z: -0.12 };
const BUILDING_TOP = 1.98;
const LID_REST_Y = BUILDING_TOP + 0.08;
const LID_HOVER_Y = 3.02;
const TAG_COUNT = 5;
const HEART_COUNT = 14;

const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);
const easeOutCubic = (u: number): number => 1 - Math.pow(1 - u, 3);
const easeInQuad = (u: number): number => u * u;
const easeOutBack = (u: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};

const TAG_TEXTS = ['MIETE ↑', '12,50', 'MIETE ↑', '15,00', 'MIETE ↑'] as const;
const TAG_OFFSETS: Array<[number, number]> = [
  [-0.27, 1.62],
  [0.16, 1.38],
  [-0.08, 1.0],
  [0.27, 0.74],
  [-0.24, 0.48],
];
const HEART_COLORS = ['#ff5d8f', '#ff8fab', '#ffffff', '#7fd4ff', '#ff4f7a'];

export const RentCapSmash = memo(function RentCapSmash({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const frameRef = useRef<THREE.Group>(null);
  const buildingRef = useRef<THREE.Group>(null);
  const lidRef = useRef<THREE.Group>(null);
  const tagRefs = useRef<Array<THREE.Mesh | null>>([]);
  const heartRefs = useRef<Array<THREE.Group | null>>([]);
  const dustRingRef = useRef<THREE.Mesh>(null);
  const dustCloudRef = useRef<THREE.Mesh>(null);
  const firedRef = useRef<Record<string, boolean>>({});

  const tagTexs = useMemo(
    () =>
      TAG_TEXTS.map((text, i) =>
        makeTextPlate(text, {
          width: 256,
          height: 108,
          background: '#fff3d1',
          border: '#c94a3d',
          color: i % 2 === 0 ? '#b3261e' : '#1d3557',
          fontSize: 50,
          radius: 14,
        }),
      ),
    [],
  );
  const lidLabelTex = useMemo(
    () =>
      makeTextPlate('MIETENDECKEL', {
        width: 1024,
        height: 224,
        background: '#b3261e',
        border: '#f7e6b0',
        color: '#fff7ec',
        fontSize: 124,
        radius: 28,
      }),
    [],
  );
  const dustTex = useMemo(() => makeSoftBlobTexture('214, 202, 176', 0.9), []);
  useEffect(
    () => () => {
      tagTexs.forEach((t) => t.dispose());
      lidLabelTex.dispose();
      dustTex.dispose();
    },
    [tagTexs, lidLabelTex, dustTex],
  );

  const heartSeeds = useMemo(() => {
    const rnd = seededRandom(hashString(`mietendeckel:${world.seed}`));
    return Array.from({ length: HEART_COUNT }, (_, i) => ({
      phase: i / HEART_COUNT + rnd() * 0.06,
      x: BUILDING.x + (rnd() - 0.35) * 2.1,
      z: 0.25 + (rnd() - 0.5) * 1.0,
      sway: 0.1 + rnd() * 0.18,
      freq: 1.2 + rnd() * 1.5,
      scale: 0.75 + rnd() * 0.55,
      color: HEART_COLORS[i % HEART_COLORS.length] ?? '#ff5d8f',
    }));
  }, [world.seed]);

  const tagFallSeeds = useMemo(() => {
    const rnd = seededRandom(hashString(`tags:${world.seed}`));
    return Array.from({ length: TAG_COUNT }, (_, i) => ({
      vx: (i % 2 === 0 ? -1 : 1) * (0.55 + rnd() * 0.55),
      vy: 0.55 + rnd() * 0.55,
      vz: 0.35 + rnd() * 0.55,
      spinX: (rnd() - 0.5) * 9,
      spinZ: (rnd() - 0.5) * 11,
      landY: 0.12 + rnd() * 0.04,
    }));
  }, []);

  useFrame(() => {
    const v = world.victory;
    const frame = frameRef.current;
    if (!frame) return;
    if (!v || v.template !== 'rent_cap_smash') {
      frame.visible = false;
      return;
    }
    frame.visible = true;
    const t = world.time - v.startSec;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;

    // Modell-Hochhaus ploppt zu Beginn aus dem Boden
    const building = buildingRef.current;
    let buildingY = 0;
    if (building) {
      const rise = clamp01((t - 0.08) / 0.56);
      buildingY = rise >= 1 ? 0 : -2.35 * (1 - easeOutBack(rise));
      building.visible = rise > 0.01;
      building.position.set(BUILDING.x, buildingY, BUILDING.z);
      let squash = 0;
      if (t >= RENT_CAP_SLAM_AT) {
        const d = t - RENT_CAP_SLAM_AT;
        squash = Math.exp(-d * 5.5) * Math.cos(d * 19) * 0.14;
      }
      building.scale.set(1 + squash * 0.45, 1 - squash, 1 + squash * 0.45);
    }

    // Riesiger Topfdeckel
    const lid = lidRef.current;
    if (lid) {
      const appear = clamp01((t - 0.05) / 0.6);
      if (appear <= 0) {
        lid.visible = false;
      } else {
        lid.visible = true;
        let y = LID_HOVER_Y;
        let rotX = 0.03;
        let rotZ = 0;
        let x = BUILDING.x;
        if (t < 0.72) {
          y = 5.6 + (LID_HOVER_Y - 5.6) * easeOutCubic(t / 0.72);
          rotZ = Math.sin(t * 5) * 0.06;
        } else if (t < 1.36) {
          y = LID_HOVER_Y + Math.sin((t - 0.72) * 4.2) * 0.05;
          rotZ = Math.sin(t * 3.1) * 0.03;
          rotX = 0.03 + Math.sin(t * 2.4) * 0.015;
        } else if (t < 1.62) {
          // Ausholen: Deckel hebt sich zitternd
          const u = (t - 1.36) / 0.26;
          y = LID_HOVER_Y + easeOutCubic(u) * 0.34;
          x = BUILDING.x + Math.sin(t * 52) * 0.035;
          rotZ = Math.sin(t * 46) * 0.025;
        } else if (t < RENT_CAP_SLAM_AT) {
          const u = (t - 1.62) / (RENT_CAP_SLAM_AT - 1.62);
          y = LID_HOVER_Y + 0.34 + (LID_REST_Y - (LID_HOVER_Y + 0.34)) * easeInQuad(u);
          rotZ = Math.sin(t * 60) * 0.02;
        } else {
          const d = t - RENT_CAP_SLAM_AT;
          if (!firedRef.current[`${v.startSec}`]) {
            firedRef.current[`${v.startSec}`] = true;
            world.camera.shake = Math.max(world.camera.shake, 0.55);
          }
          y = LID_REST_Y + Math.exp(-d * 7) * Math.abs(Math.sin(d * 17)) * 0.07;
          rotZ = Math.sin(d * 18) * 0.03 * Math.exp(-d * 4);
          rotX = 0.03;
        }
        lid.position.set(x, y, BUILDING.z);
        lid.rotation.set(rotX, Math.sin(t * 1.6) * 0.025, rotZ);
      }
    }

    // Mietpreis-Schilder: hängen am Haus, purzeln beim Einschlag herunter
    for (let i = 0; i < TAG_COUNT; i++) {
      const tag = tagRefs.current[i];
      if (!tag) continue;
      const off = TAG_OFFSETS[i] ?? [0, 1];
      const fp = tagFallSeeds[i]!;
      const rise = clamp01((t - 0.1) / 0.56);
      if (rise <= 0.01) {
        tag.visible = false;
        continue;
      }
      if (t < RENT_CAP_SLAM_AT) {
        tag.visible = true;
        const dangle = Math.sin(t * 2.8 + i * 1.3) * 0.08;
        tag.position.set(
          BUILDING.x + off[0] + (1 - easeOutBack(rise)) * 0,
          buildingY + off[1],
          BUILDING.z + 0.405,
        );
        tag.rotation.set(0, Math.sin(t * 1.7 + i) * 0.14, dangle);
        tag.scale.setScalar(1);
      } else {
        tag.visible = true;
        const d = t - RENT_CAP_SLAM_AT;
        const startY = off[1];
        const x0 = BUILDING.x + off[0];
        const z0 = BUILDING.z + 0.405;
        const y = startY + fp.vy * d - 5.4 * d * d;
        const landed = y <= fp.landY;
        const landT = landed ? Math.max(0, (fp.vy + Math.sqrt(Math.max(0, fp.vy * fp.vy + 4 * 5.4 * (startY - fp.landY)))) / (2 * 5.4)) : d;
        const dt = landed ? landT : d;
        tag.position.set(
          x0 + fp.vx * dt,
          landed ? fp.landY : y,
          z0 + fp.vz * dt,
        );
        if (landed) {
          tag.rotation.set(-Math.PI / 2 + 0.08, Math.sin(i) * 0.6, fp.spinZ * 0.12);
        } else {
          tag.rotation.set(fp.spinX * d, Math.sin(d * 5 + i) * 0.5, fp.spinZ * d);
        }
      }
    }

    // Staub-/Druckwelle am Boden beim Einschlag
    const sd = t - RENT_CAP_SLAM_AT;
    if (dustRingRef.current) {
      const ring = dustRingRef.current;
      if (sd < 0 || sd > 0.9) ring.visible = false;
      else {
        ring.visible = true;
        ring.position.set(BUILDING.x, 0.035, BUILDING.z);
        const u = sd / 0.9;
        ring.scale.setScalar(1 + u * 2.6);
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - u) * 0.7;
      }
    }
    if (dustCloudRef.current) {
      const cloud = dustCloudRef.current;
      if (sd < 0 || sd > 0.75) cloud.visible = false;
      else {
        cloud.visible = true;
        const u = sd / 0.75;
        cloud.position.set(BUILDING.x - 0.6 - u * 0.5, 0.55 + u * 0.35, BUILDING.z + 0.25);
        cloud.scale.set(1.3 + u * 1.5, 1.0 + u * 1.2, 1);
        const mat = cloud.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - u) * 0.7;
      }
    }

    // TikTok-artige Herzen steigen auf
    for (let i = 0; i < HEART_COUNT; i++) {
      const h = heartRefs.current[i];
      if (!h) continue;
      if (t < 1.86) {
        h.visible = false;
        continue;
      }
      h.visible = true;
      const s = heartSeeds[i]!;
      const life = (((t - 1.86) * 0.34 + s.phase) % 1 + 1) % 1;
      const y = 2.08 + life * 1.7;
      const x = s.x + Math.sin(t * s.freq + i) * s.sway;
      const z = s.z + Math.cos(t * s.freq * 0.7 + i * 1.3) * 0.12;
      h.position.set(x, y, z);
      const pop = Math.min(1, life * 6) * Math.min(1, (1 - life) * 3.2);
      h.scale.setScalar(Math.max(0.001, s.scale * pop * 1.05));
      h.rotation.y = Math.sin(t * 1.6 + i) * 0.45;
      h.rotation.z = Math.sin(t * 2.2 + i) * 0.16;
      const mesh = h.children[0] as THREE.Mesh | undefined;
      const basic = mesh?.material as THREE.MeshBasicMaterial | undefined;
      if (basic) basic.color.set(s.color);
    }
  });

  return (
    <group ref={frameRef} visible={false}>
      {/* Modell-Hochhaus */}
      <group ref={buildingRef} position={[BUILDING.x, 0, BUILDING.z]} visible={false}>
        <mesh geometry={geoms.box} position={[0, 0.99, 0]} scale={[0.86, 1.98, 0.72]}>
          <meshStandardMaterial color="#dccdb8" roughness={0.72} />
        </mesh>
        {/* Sockel */}
        <mesh geometry={geoms.box} position={[0, 0.09, 0]} scale={[0.98, 0.18, 0.84]}>
          <meshStandardMaterial color="#7a6f62" roughness={0.7} />
        </mesh>
        {/* Dachkante */}
        <mesh geometry={geoms.box} position={[0, 1.96, 0]} scale={[0.94, 0.1, 0.8]}>
          <meshStandardMaterial color="#b8a88f" roughness={0.65} />
        </mesh>
        {/* Fensterfront */}
        {Array.from({ length: 5 }, (_, row) =>
          Array.from({ length: 3 }, (_, col) => {
            const lit = (row + col) % 3 === 0;
            return (
              <mesh
                key={`${row}-${col}`}
                geometry={geoms.box}
                position={[(col - 1) * 0.24, 0.42 + row * 0.33, 0.365]}
                scale={[0.15, 0.2, 0.025]}
              >
                <meshStandardMaterial
                  color={lit ? '#ffe28a' : '#384a66'}
                  emissive={lit ? '#ffd166' : '#12203a'}
                  emissiveIntensity={lit ? 0.45 : 0.15}
                  roughness={0.25}
                  metalness={0.2}
                />
              </mesh>
            );
          }),
        )}
        {/* Hauseingang */}
        <mesh geometry={geoms.box} position={[0, 0.27, 0.37]} scale={[0.24, 0.34, 0.03]}>
          <meshStandardMaterial color="#4b3524" roughness={0.6} />
        </mesh>
        {/* kleines Schild „MODELLBAU“ */}
        <mesh position={[0, 2.12, 0.36]} scale={[1, 1, 1]}>
          <planeGeometry args={[0.6, 0.15]} />
          <meshBasicMaterial color="#c94a3d" toneMapped={false} />
        </mesh>
      </group>

      {/* Mietpreis-Schilder */}
      {TAG_TEXTS.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            tagRefs.current[i] = el;
          }}
          visible={false}
        >
          <planeGeometry args={[0.56, 0.235]} />
          <meshBasicMaterial map={tagTexs[i]} transparent side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      {/* Riesiger Mietendeckel (Topfdeckel) */}
      <group ref={lidRef} visible={false} position={[BUILDING.x, LID_HOVER_Y, BUILDING.z]}>
        <mesh geometry={geoms.cylinder} scale={[1.38, 0.085, 1.38]}>
          <meshStandardMaterial color="#cfd8e4" roughness={0.3} metalness={0.55} />
        </mesh>
        <mesh geometry={geoms.torus} position={[0, 0.055, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.38, 1.38, 0.4]}>
          <meshStandardMaterial color="#8c9cb0" roughness={0.35} metalness={0.55} />
        </mesh>
        {/* Deckelknauf */}
        <mesh geometry={geoms.cylinder} position={[0, 0.19, 0]} scale={[0.11, 0.18, 0.11]}>
          <meshStandardMaterial color="#6d7a8c" roughness={0.4} metalness={0.45} />
        </mesh>
        <mesh geometry={geoms.sphere} position={[0, 0.3, 0]} scale={[0.22, 0.12, 0.22]}>
          <meshStandardMaterial color="#2b3547" roughness={0.35} metalness={0.35} />
        </mesh>
        {/* Beschriftung am Deckelrand */}
        <mesh position={[0, 0.0, 1.39]}>
          <planeGeometry args={[1.95, 0.42]} />
          <meshBasicMaterial map={lidLabelTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      </group>

      {/* Staub-/Druckwelle */}
      <mesh ref={dustRingRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.55, 0.78, 36]} />
        <meshBasicMaterial color="#e2d6ba" transparent opacity={0.6} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={dustCloudRef} visible={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={dustTex} transparent opacity={0.6} depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Herzen */}
      {heartSeeds.map((s, i) => (
        <group
          key={i}
          ref={(el) => {
            heartRefs.current[i] = el;
          }}
          visible={false}
        >
          <mesh geometry={geoms.sphereLow} scale={[0.105, 0.105, 0.052]}>
            <meshBasicMaterial color={s.color} transparent opacity={0.95} depthWrite={false} />
          </mesh>
          <mesh geometry={geoms.sphereLow} position={[0.105, 0.01, 0]} scale={[0.105, 0.105, 0.052]}>
            <meshBasicMaterial color={s.color} transparent opacity={0.95} depthWrite={false} />
          </mesh>
          <mesh geometry={geoms.cone} position={[0.052, -0.115, 0]} rotation={[0, 0, Math.PI]} scale={[0.135, 0.18, 0.042]}>
            <meshBasicMaterial color={s.color} transparent opacity={0.95} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
});
