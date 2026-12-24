/**
 * heat_pump_rain – Satire-Requisite: Wärmepumpen „regnen“ vom Himmel und plumpsen
 * (ohne Verletzung, reiner Slapstick) auf den Boden bzw. auf Mini-Gegner. Habeck
 * erklärt daneben mit Philosophen-Geste. Rein visuell.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from '../assets';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from '../stage';
import { HEAT_PUMP_LANDINGS } from '../victoryCues';
import { makeSoftBlobTexture } from './helpers';

const UNITS: Array<{ x: number; z: number; yaw: number; onMini: boolean; spin: number }> = [
  { x: -2.62, z: -0.2, yaw: 0.18, onMini: false, spin: 1 },
  { x: -1.45, z: 0.35, yaw: -0.14, onMini: true, spin: -1 },
  { x: 1.45, z: 0.42, yaw: 0.1, onMini: false, spin: 1 },
  { x: 2.42, z: -0.22, yaw: -0.18, onMini: true, spin: -1 },
  { x: -2.15, z: 0.72, yaw: 0.28, onMini: false, spin: 1 },
];

const MINI_REST_SCALE = 0.55;
const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);

export const HeatPumpRain = memo(function HeatPumpRain({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const frameRef = useRef<THREE.Group>(null);
  const unitRefs = useRef<Array<THREE.Group | null>>([]);
  const fanRefs = useRef<Array<THREE.Group | null>>([]);
  const miniRefs = useRef<Array<THREE.Group | null>>([]);
  const heatRefs = useRef<Array<THREE.Mesh | null>>([]);
  const fanAngle = useRef(0);

  const heatTex = useMemo(() => makeSoftBlobTexture('255, 255, 255', 0.75), []);
  useEffect(() => () => heatTex.dispose(), [heatTex]);

  const miniColors = useMemo(() => {
    const losers = Array.from(world.fighters.values()).filter(
      (rt) => !world.victory?.winnerIds.includes(rt.data.partyId),
    );
    const fallback = ['#3f5fa8', '#c94a3d', '#4b8a5b', '#7a6fa8'];
    return [losers[1]?.data.color ?? losers[0]?.data.color ?? fallback[0]!, losers[2]?.data.color ?? losers[0]?.data.color ?? fallback[1]!];
  }, [world]);

  const miniSeeds = useMemo(() => {
    return UNITS.filter((u) => u.onMini).map((u, i) => ({
      x: u.x,
      z: u.z,
      landAt: HEAT_PUMP_LANDINGS[i === 0 ? 1 : 3] ?? 1.45,
      color: miniColors[i % Math.max(1, miniColors.length)] ?? '#4b6fa8',
      wobble: i + 1,
    }));
  }, [miniColors]);

  const driftSeeds = useMemo(
    () => UNITS.map((_, i) => ({ dx: (i % 2 === 0 ? 1 : -1) * (0.08 + i * 0.02) })),
    [],
  );

  useFrame(() => {
    const v = world.victory;
    const frame = frameRef.current;
    if (!frame) return;
    if (!v || v.template !== 'heat_pump_rain') {
      frame.visible = false;
      return;
    }
    frame.visible = true;
    const t = world.time - v.startSec;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;

    // Mini-Gegner werden von den Pumpen geplättet (Slapstick, keine Verletzung)
    for (let i = 0; i < miniSeeds.length; i++) {
      const mini = miniRefs.current[i];
      if (!mini) continue;
      const s = miniSeeds[i]!;
      const active = t >= s.landAt - 0.6;
      mini.visible = active;
      if (!active) continue;
      let sy = 1;
      if (t >= s.landAt) {
        const d = t - s.landAt;
        const wob = Math.exp(-d * 5) * Math.cos(d * 16) * 0.12;
        sy = MINI_REST_SCALE + Math.exp(-d * 6) * (1 - MINI_REST_SCALE) + wob;
      }
      const pre = clamp01((t - (s.landAt - 0.6)) / 0.18);
      mini.scale.set(1 + (1 - sy) * 0.22, sy * pre, 1 + (1 - sy) * 0.22);
      // Arme wedeln hilflos
      const arm = Math.sin(t * 14 + s.wobble) * 0.35;
      for (const child of mini.children) {
        if (child.userData.arm) child.rotation.z = child.userData.arm * (0.6 + arm);
      }
    }

    // Wärmepumpen fallen und bleiben liegen
    fanAngle.current += 0.055;
    for (let i = 0; i < UNITS.length; i++) {
      const unit = unitRefs.current[i];
      if (!unit) continue;
      const cfg = UNITS[i]!;
      const landAt = HEAT_PUMP_LANDINGS[i] ?? 1.0;
      const startAt = landAt - 0.62;
      if (t < startAt) {
        unit.visible = false;
        continue;
      }
      unit.visible = true;
      const restY = cfg.onMini ? 0.65 : 0.235;
      let y = restY;
      let rotZ = 0;
      let rotY = cfg.yaw;
      if (t < landAt) {
        const u = clamp01((t - startAt) / 0.62);
        y = 5.4 - (5.4 - restY) * u * u;
        rotZ = Math.sin(u * Math.PI * 2.5) * 0.12 * (1 - u * 0.5);
        rotY = cfg.yaw + u * 0.35 * (cfg.spin > 0 ? 1 : -1);
      } else {
        const d = t - landAt;
        const bounce = Math.exp(-d * 6) * Math.abs(Math.sin(d * 15)) * 0.22;
        y = restY + bounce;
        rotZ = Math.sin(d * 13) * 0.045 * Math.exp(-d * 4);
      }
      const scalePop = t < landAt ? 1 : 1 + Math.exp(-(t - landAt) * 8) * 0.08;
      unit.position.set(cfg.x + (t < landAt ? driftSeeds[i]!.dx * (1 - (t - startAt) / 0.62) : 0), y, cfg.z);
      unit.rotation.set(0, rotY, rotZ);
      unit.scale.set(scalePop, 2 - scalePop, scalePop);

      const fan = fanRefs.current[i];
      if (fan) fan.rotation.z = fanAngle.current * (cfg.spin > 0 ? 1 : -1) * (t > landAt ? 3.2 : 1.6);
      const heat = heatRefs.current[i];
      if (heat) {
        const d = t - landAt;
        heat.visible = d > 0.1;
        if (heat.visible) {
          const cycle = ((d * 0.85 + i * 0.3) % 1 + 1) % 1;
          heat.position.set(cfg.x - 0.12, y + 0.34 + cycle * 0.55, cfg.z + 0.05);
          heat.scale.set(0.34 + cycle * 0.35, 0.5 + cycle * 0.45, 1);
          heat.rotation.z = Math.sin(t * 3 + i) * 0.25;
          const mat = heat.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.sin(cycle * Math.PI) * 0.32;
        }
      }
    }
  });

  return (
    <group ref={frameRef} visible={false}>
      {/* Mini-Gegner unter den Pumpen */}
      {miniSeeds.map((s, i) => (
        <group
          key={i}
          ref={(el) => {
            miniRefs.current[i] = el;
          }}
          position={[s.x, 0.01, s.z + 0.02]}
          visible={false}
        >
          <mesh geometry={geoms.torso} position={[0, 0.26, 0]} scale={[0.47, 0.7, 0.47]}>
            <meshStandardMaterial color={s.color} roughness={0.6} />
          </mesh>
          <mesh geometry={geoms.sphere} position={[0, 0.6, 0]} scale={[0.145, 0.15, 0.145]}>
            <meshStandardMaterial color="#f1c7a5" roughness={0.65} />
          </mesh>
          {/* verdutzte Augen */}
          {[-0.055, 0.055].map((x) => (
            <mesh key={x} geometry={geoms.sphere} position={[x, 0.64, 0.13]} scale={[0.026, 0.034, 0.02]}>
              <meshStandardMaterial color="#1a1f2e" roughness={0.4} />
            </mesh>
          ))}
          {/* hilflos wedelnde Arme */}
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              geometry={geoms.box}
              position={[side * 0.26, 0.36, 0.02]}
              rotation={[0, 0, side * 0.9]}
              scale={[0.055, 0.3, 0.055]}
              userData={{ arm: side }}
            >
              <meshStandardMaterial color={s.color} roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Wärmepumpen */}
      {UNITS.map((cfg, i) => (
        <group
          key={i}
          ref={(el) => {
            unitRefs.current[i] = el;
          }}
          position={[cfg.x, cfg.onMini ? 0.65 : 0.235, cfg.z]}
          visible={false}
        >
          {/* Gehäuse */}
          <mesh geometry={geoms.box} scale={[0.76, 0.44, 0.34]}>
            <meshStandardMaterial color="#e4e9ef" roughness={0.45} metalness={0.25} />
          </mesh>
          {/* dunkler Rahmen / Lüfterblende */}
          <mesh geometry={geoms.box} position={[0, 0, 0.171]} scale={[0.62, 0.34, 0.02]}>
            <meshStandardMaterial color="#2b3547" roughness={0.4} metalness={0.35} />
          </mesh>
          {/* Lüfterrad */}
          <group
            ref={(el) => {
              fanRefs.current[i] = el;
            }}
            position={[0, 0, 0.186]}
          >
            <mesh geometry={geoms.cylinder} rotation={[Math.PI / 2, 0, 0]} scale={[0.075, 0.02, 0.075]}>
              <meshStandardMaterial color="#cfd8e3" roughness={0.35} metalness={0.4} />
            </mesh>
            {[0, 1, 2, 3].map((b) => (
              <mesh
                key={b}
                geometry={geoms.box}
                position={[Math.cos((b / 4) * Math.PI * 2) * 0.09, Math.sin((b / 4) * Math.PI * 2) * 0.09, -0.004]}
                rotation={[0, 0, (b / 4) * Math.PI * 2 + 0.45]}
                scale={[0.14, 0.055, 0.012]}
              >
                <meshStandardMaterial color="#8fa2b8" roughness={0.35} metalness={0.45} />
              </mesh>
            ))}
          </group>
          {/* Schutzgitter-Ring */}
          <mesh geometry={geoms.torus} position={[0, 0, 0.2]} scale={[0.17, 0.17, 0.035]}>
            <meshStandardMaterial color="#b9c6d5" roughness={0.35} metalness={0.5} />
          </mesh>
          {/* Anschlüsse / Rohre */}
          <mesh geometry={geoms.box} position={[0.3, 0.24, 0]} scale={[0.12, 0.13, 0.2]}>
            <meshStandardMaterial color="#5b687a" roughness={0.45} metalness={0.45} />
          </mesh>
          <mesh geometry={geoms.cylinder} position={[0.36, 0.1, -0.02]} scale={[0.035, 0.34, 0.035]}>
            <meshStandardMaterial color="#b0794a" roughness={0.4} metalness={0.5} />
          </mesh>
          {/* grüne Status-LED */}
          <mesh geometry={geoms.sphere} position={[-0.3, 0.17, 0.175]} scale={[0.03, 0.03, 0.02]}>
            <meshBasicMaterial color="#4be08a" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* aufsteigende Warmluft */}
      {UNITS.map((_, i) => (
        <mesh
          key={`heat-${i}`}
          ref={(el) => {
            heatRefs.current[i] = el;
          }}
          visible={false}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={heatTex}
            transparent
            opacity={0.25}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
});
