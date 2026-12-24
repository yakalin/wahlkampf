/**
 * deportation_flight – Satire-Requisite: „REMIGRATION AIR“.
 * Ein Fantasie-Charterflieger (keine echte Airline, kein Logo) fliegt dröhnend ein,
 * öffnet die Kabinentür mit Gangway, schlürft die Gegner-Figürchen slapstickhaft hinein
 * und hebt wieder ab. Rein visuell – Ausgang/Platzierung kommen aus dem Script.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from '../assets';
import { clampToRing, hashString, seededRandom } from '../resolve';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from '../stage';
import { makeCanvasTexture, makeTextPlate, roundedRect } from './helpers';

const PARK = { x: -1.28, y: 2.0, z: 0.18 };
const PLANE_YAW = 0.4;
const PLANE_SCALE = 0.7;
const DOOR_TARGET = { x: -0.92, y: 1.78, z: 0.42 };

const BOARD_START = 1.72;
const BOARD_STAGGER = 0.34;
const BOARD_DURATION = 0.62;

const easeOutCubic = (u: number): number => 1 - Math.pow(1 - u, 3);
const smooth = (u: number): number => u * u * (3 - 2 * u);
const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);

interface PassengerSeed {
  x: number;
  z: number;
  color: string;
  spin: number;
  lift: number;
  offsetZ: number;
}

export const DeportationFlight = memo(function DeportationFlight({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const frameRef = useRef<THREE.Group>(null);
  const planeRef = useRef<THREE.Group>(null);
  const doorRef = useRef<THREE.Group>(null);
  const stairsRef = useRef<THREE.Group>(null);
  const turbineARef = useRef<THREE.Group>(null);
  const turbineBRef = useRef<THREE.Group>(null);
  const boardingRingsRef = useRef<Array<THREE.Mesh | null>>([]);
  const passengersRef = useRef<Array<THREE.Group | null>>([]);
  const fuseMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const labelTex = useMemo(
    () =>
      makeCanvasTexture(1024, 200, (ctx) => {
        ctx.clearRect(0, 0, 1024, 200);
        // Trennlinie / Zierstreifen
        ctx.fillStyle = '#d9483b';
        ctx.fillRect(36, 150, 952, 18);
        ctx.fillStyle = '#1d3557';
        ctx.font = '900 94px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('REMIGRATION AIR', 512, 86);
      }),
    [],
  );
  const tailTex = useMemo(
    () =>
      makeTextPlate('RA', {
        width: 256,
        height: 256,
        color: '#fff7ec',
        fontSize: 150,
        radius: 0,
      }),
    [],
  );
  const stairTex = useMemo(
    () => makeTextPlate('EINSTEIGEN', { width: 384, height: 96, color: '#f7f3e3', fontSize: 42, radius: 0 }),
    [],
  );
  useEffect(
    () => () => {
      labelTex.dispose();
      tailTex.dispose();
      stairTex.dispose();
    },
    [labelTex, tailTex, stairTex],
  );

  const passengers = useMemo<PassengerSeed[]>(() => {
    const rnd = seededRandom(hashString(`deport:${world.seed}`));
    const colors = Array.from(world.fighters.values())
      .filter((rt) => !world.victory?.winnerIds.includes(rt.data.partyId))
      .map((rt) => (rt.data.color === '#000000' ? '#5b6b82' : rt.data.color));
    const fallback = ['#5b6b82', '#c94a3d', '#4b8a5b', '#7a6fa8'];
    const spots: Array<[number, number]> = [
      [0.45, 1.2],
      [1.35, 0.85],
      [2.15, 1.15],
      [1.7, 0.35],
    ];
    return spots.map(([x, z], i) => ({
      x,
      z,
      color: colors[i % Math.max(1, colors.length)] ?? fallback[i % fallback.length]!,
      spin: 7 + rnd() * 5,
      lift: 1.15 + rnd() * 0.55,
      offsetZ: (rnd() - 0.5) * 0.25,
    }));
  }, [world]);

  // Gegner-Startpositionen sicher im Ring halten
  const passengerStarts = useMemo(
    () =>
      passengers.map((p) => {
        const c = clampToRing(p.x, p.z, 0.6);
        return { ...p, x: c.x, z: c.z };
      }),
    [passengers],
  );

  useFrame((_, delta) => {
    const v = world.victory;
    const frame = frameRef.current;
    if (!frame) return;
    if (!v || v.template !== 'deportation_flight') {
      frame.visible = false;
      return;
    }
    frame.visible = true;
    const t = world.time - v.startSec;
    const orbit = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = orbit;

    const plane = planeRef.current;
    if (!plane) return;
    let px = PARK.x;
    let py = PARK.y;
    let pz = PARK.z;
    let tilt = 0;
    let yaw = PLANE_YAW;
    if (t < 0.95) {
      const e = easeOutCubic(clamp01(t / 0.95));
      px = -7.4 + (PARK.x + 7.4) * e;
      py = 4.4 + (PARK.y - 4.4) * e + Math.sin(t * 24) * 0.03 * (1 - e);
      pz = -1.6 + (PARK.z + 1.6) * e;
      tilt = 0.26 * (1 - e) - 0.03;
      yaw = PLANE_YAW - 0.32 * (1 - e);
      plane.visible = true;
    } else if (t < 3.62) {
      py = PARK.y + Math.sin((t - 0.95) * 3.2) * 0.04;
      tilt = Math.sin(t * 2.1) * 0.018;
      plane.visible = true;
    } else if (t < 5.45) {
      const u = clamp01((t - 3.62) / 1.55);
      const e = smooth(u);
      px = PARK.x + (5.6 - PARK.x) * e;
      py = PARK.y + (4.5 - PARK.y) * e + Math.sin(u * Math.PI) * 0.3;
      pz = PARK.z + (-2.4 - PARK.z) * e;
      tilt = -0.02 + 0.34 * e;
      yaw = PLANE_YAW - 0.5 * e;
      plane.visible = true;
    } else {
      plane.visible = false;
    }
    plane.position.set(px, py, pz);
    plane.rotation.set(0, yaw, tilt);

    // Tür + Gangway
    const open = clamp01((t - 1.02) / 0.28) * (1 - clamp01((t - 3.42) / 0.24));
    if (doorRef.current) doorRef.current.rotation.x = -1.95 * open;
    if (stairsRef.current) {
      const s = Math.max(0.001, smooth(open));
      stairsRef.current.visible = open > 0.01;
      stairsRef.current.scale.set(1.05, s * 2.5, s * 1.08);
    }
    const spin = delta * 26;
    if (turbineARef.current) turbineARef.current.rotation.x += spin;
    if (turbineBRef.current) turbineBRef.current.rotation.x -= spin;

    // Einsteige-Windwirbel an der Gangway
    const boarding = clamp01((t - 1.45) / 0.25) * (1 - clamp01((t - 3.3) / 0.3));
    for (let i = 0; i < 3; i++) {
      const ring = boardingRingsRef.current[i];
      if (!ring) continue;
      ring.visible = boarding > 0.02;
      if (!ring.visible) continue;
      ring.position.set(DOOR_TARGET.x + 0.12, DOOR_TARGET.y + 0.05, DOOR_TARGET.z + 0.06);
      ring.rotation.z = t * (4.2 + i * 1.1) + i * 2.1;
      ring.rotation.x = 0.35 + i * 0.12;
      ring.scale.setScalar(0.75 + i * 0.22 + Math.sin(t * 8 + i) * 0.06);
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.opacity = boarding * (0.5 - i * 0.12);
    }

    // Passagiere werden in den Flieger geweht
    for (let i = 0; i < passengerStarts.length; i++) {
      const g = passengersRef.current[i];
      if (!g) continue;
      const seed = passengerStarts[i]!;
      const start = BOARD_START + i * BOARD_STAGGER;
      const u = (t - start) / BOARD_DURATION;
      if (u < 0) {
        // wartet noch am Boden (leichtes Wippen)
        g.visible = true;
        g.position.set(seed.x, 0.5 + Math.abs(Math.sin(t * 5 + i)) * 0.05, seed.z);
        g.rotation.set(0, Math.sin(t * 2 + i) * 0.15, 0);
        g.scale.setScalar(1.55);
        continue;
      }
      if (u >= 1) {
        g.visible = false;
        continue;
      }
      const e = smooth(clamp01(u));
      g.visible = true;
      const arc = Math.sin(Math.PI * e);
      const x = seed.x + (DOOR_TARGET.x - seed.x) * e + Math.sin(e * Math.PI * 2) * 0.18;
      const z = seed.z + (DOOR_TARGET.z + seed.offsetZ - seed.z) * e;
      const y = 0.55 + (DOOR_TARGET.y - 0.55) * e + seed.lift * arc;
      const sc = 1.55 - 1.15 * e;
      g.position.set(x, y, z);
      g.rotation.set(e * seed.spin * 2.2, e * seed.spin, e * seed.spin * 1.4);
      g.scale.setScalar(sc);
    }
  });

  return (
    <group ref={frameRef} visible={false}>
      {/* Flugzeug */}
      <group ref={planeRef} scale={PLANE_SCALE}>
        {/* Rumpf */}
        <mesh geometry={geoms.cylinder} rotation={[0, 0, Math.PI / 2]} scale={[0.28, 1.48, 0.28]}>
          <meshStandardMaterial ref={fuseMatRef} color="#f2f5f9" roughness={0.38} metalness={0.25} />
        </mesh>
        {/* Rumpfbauch (blau) */}
        <mesh geometry={geoms.cylinder} rotation={[0, 0, Math.PI / 2]} position={[0, -0.17, 0]} scale={[0.17, 1.36, 0.17]}>
          <meshStandardMaterial color="#274b86" roughness={0.45} metalness={0.2} />
        </mesh>
        {/* Nase */}
        <mesh geometry={geoms.sphere} position={[1.44, 0, 0]} scale={[0.36, 0.275, 0.275]}>
          <meshStandardMaterial color="#eef2f7" roughness={0.35} metalness={0.25} />
        </mesh>
        {/* Cockpitfenster */}
        <mesh geometry={geoms.box} position={[1.58, 0.07, 0.105]} rotation={[0, 0.0, -0.2]} scale={[0.2, 0.1, 0.2]}>
          <meshStandardMaterial color="#1b2a44" roughness={0.12} metalness={0.45} emissive="#3d6fb8" emissiveIntensity={0.25} />
        </mesh>
        {/* Heckkegel */}
        <mesh geometry={geoms.cone} position={[-1.56, 0.02, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.24, 0.5, 0.24]}>
          <meshStandardMaterial color="#eef2f7" roughness={0.4} metalness={0.2} />
        </mesh>
        {/* Seitenbeschriftung */}
        <mesh position={[0.04, 0.09, 0.283]}>
          <planeGeometry args={[2.15, 0.42]} />
          <meshBasicMaterial map={labelTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        {/* Tragflächen */}
        <mesh geometry={geoms.box} position={[0.02, -0.04, 0]} scale={[0.68, 0.065, 2.15]}>
          <meshStandardMaterial color="#dfe7f1" roughness={0.42} metalness={0.25} />
        </mesh>
        <mesh geometry={geoms.box} position={[0.02, -0.04, 1.06]} scale={[0.7, 0.075, 0.12]}>
          <meshStandardMaterial color="#2f5b9e" roughness={0.45} metalness={0.15} />
        </mesh>
        <mesh geometry={geoms.box} position={[0.02, -0.04, -1.06]} scale={[0.7, 0.075, 0.12]}>
          <meshStandardMaterial color="#2f5b9e" roughness={0.45} metalness={0.15} />
        </mesh>
        {/* Triebwerke unter den Flügeln */}
        {[0.62, -0.62].map((z, i) => (
          <group key={z} position={[0.05, -0.22, z]}>
            <mesh geometry={geoms.cylinder} rotation={[0, 0, Math.PI / 2]} scale={[0.15, 0.36, 0.15]}>
              <meshStandardMaterial color="#c9d3e1" roughness={0.35} metalness={0.45} />
            </mesh>
            <mesh geometry={geoms.cylinder} position={[0.37, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.125, 0.05, 0.125]}>
              <meshStandardMaterial color="#22314d" roughness={0.3} metalness={0.4} />
            </mesh>
            <group ref={i === 0 ? turbineARef : turbineBRef} position={[0.42, 0, 0]}>
              <mesh geometry={geoms.box} scale={[0.025, 0.22, 0.045]}>
                <meshStandardMaterial color="#8fa4bd" roughness={0.35} metalness={0.5} />
              </mesh>
              <mesh geometry={geoms.box} rotation={[Math.PI / 2, 0, 0]} scale={[0.025, 0.22, 0.045]}>
                <meshStandardMaterial color="#8fa4bd" roughness={0.35} metalness={0.5} />
              </mesh>
            </group>
          </group>
        ))}
        {/* Höhenleitwerk */}
        <mesh geometry={geoms.box} position={[-1.36, 0.1, 0]} rotation={[0, 0, 0.18]} scale={[0.5, 0.055, 1.05]}>
          <meshStandardMaterial color="#e7edf5" roughness={0.42} metalness={0.25} />
        </mesh>
        {/* Seitenleitwerk */}
        <mesh geometry={geoms.box} position={[-1.38, 0.48, 0]} rotation={[0, 0, 0.24]} scale={[0.5, 0.78, 0.075]}>
          <meshStandardMaterial color="#d9483b" roughness={0.42} metalness={0.18} />
        </mesh>
        <mesh position={[-1.37, 0.5, 0.045]} rotation={[0, 0, 0.24]}>
          <planeGeometry args={[0.34, 0.34]} />
          <meshBasicMaterial map={tailTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[-1.37, 0.5, -0.045]} rotation={[0, Math.PI, -0.24]}>
          <planeGeometry args={[0.34, 0.34]} />
          <meshBasicMaterial map={tailTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        {/* Fahrwerk */}
        {[
          [1.05, 0.2],
          [-0.25, 0.7],
          [-0.25, -0.7],
        ].map(([x, z], i) => (
          <group key={i} position={[x ?? 0, -0.42, z ?? 0]}>
            <mesh geometry={geoms.box} position={[0, -0.1, 0]} scale={[0.05, 0.5, 0.05]}>
              <meshStandardMaterial color="#5c6779" roughness={0.5} metalness={0.4} />
            </mesh>
            <mesh geometry={geoms.cylinder} position={[0, -0.42, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.09, 0.055, 0.09]}>
              <meshStandardMaterial color="#1b2230" roughness={0.75} />
            </mesh>
          </group>
        ))}

        {/* Kabinentür (öffnet nach oben) */}
        <group ref={doorRef} position={[0.42, 0.14, 0.285]}>
          <mesh geometry={geoms.box} position={[0, -0.21, 0.015]} scale={[0.34, 0.42, 0.045]}>
            <meshStandardMaterial color="#d7e0ec" roughness={0.4} metalness={0.3} />
          </mesh>
        </group>
        {/* Türöffnung mit warmem Licht */}
        <mesh position={[0.42, 0.0, 0.286]}>
          <planeGeometry args={[0.3, 0.36]} />
          <meshBasicMaterial color="#ffd98a" toneMapped={false} transparent opacity={0.9} />
        </mesh>

        {/* Gangway / Treppe (aufklappbar) */}
        <group ref={stairsRef} position={[0.42, -0.06, 0.3]} scale={[1, 0.001, 0.001]}>
          {Array.from({ length: 9 }, (_, i) => (
            <group key={i}>
              <mesh
                geometry={geoms.box}
                position={[i === 8 ? -0.1 : 0, -0.08 - i * 0.12, 0.14 + i * 0.16]}
                scale={[0.34, 0.05, 0.19]}
              >
                <meshStandardMaterial color={i % 2 === 0 ? '#cfd8e4' : '#b9c5d4'} roughness={0.5} metalness={0.35} />
              </mesh>
            </group>
          ))}
          {/* Seitliche Holmstreben */}
          {[-0.19, 0.19].map((x) => (
            <mesh
              key={x}
              geometry={geoms.box}
              position={[x, -0.55, 0.57]}
              rotation={[0.72, 0, 0]}
              scale={[0.045, 1.65, 0.05]}
            >
              <meshStandardMaterial color="#8e9db2" roughness={0.45} metalness={0.45} />
            </mesh>
          ))}
          <mesh position={[0, -0.06, 1.02]} rotation={[-0.72, 0, 0]}>
            <planeGeometry args={[0.9, 0.22]} />
            <meshBasicMaterial map={stairTex} transparent side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      </group>

      {/* Einsteige-Windwirbel */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(el) => {
            boardingRingsRef.current[i] = el;
          }}
          visible={false}
          position={[DOOR_TARGET.x, DOOR_TARGET.y, DOOR_TARGET.z]}
        >
          <torusGeometry args={[0.42, 0.016, 6, 30, Math.PI * 1.55]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.4}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}

      {/* Eingewehte Gegner-Figürchen (Parteifarben) */}
      {passengerStarts.map((p, i) => (
        <group
          key={i}
          ref={(el) => {
            passengersRef.current[i] = el;
          }}
          visible={false}
        >
          <mesh geometry={geoms.torso} scale={[0.55, 0.85, 0.55]}>
            <meshStandardMaterial color={p.color} roughness={0.5} />
          </mesh>
          <mesh geometry={geoms.sphere} position={[0, 0.34, 0]} scale={[0.115, 0.115, 0.115]}>
            <meshStandardMaterial color="#f1c7a5" roughness={0.6} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh
              key={s}
              geometry={geoms.box}
              position={[s * 0.19, 0.03, 0]}
              rotation={[0, 0, s * 0.9]}
              scale={[0.05, 0.24, 0.05]}
            >
              <meshStandardMaterial color={p.color} roughness={0.5} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
});
