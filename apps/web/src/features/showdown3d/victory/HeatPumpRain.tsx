/**
 * heat_pump_rain – Satire-Requisite: Wärmepumpen „regnen“ vom Himmel und plumpsen
 * (ohne Verletzung, reiner Slapstick) neben am Boden liegende Figuren bzw. auf den
 * Ringboden. Habeck erklärt daneben mit Philosophen-Geste. Rein visuell – keine
 * Mini-Gegner, echte Ragdoll-Positionen werden nur lesend genutzt.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from '../assets';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from '../stage';
import { HEAT_PUMP_LANDINGS } from '../victoryCues';
import { makeSoftBlobTexture, useStageAspect } from './helpers';

const UNITS: Array<{ x: number; z: number; yaw: number; spin: number; target: boolean }> = [
  { x: -2.2, z: 0.1, yaw: 0.18, spin: 1, target: false },
  { x: -1.45, z: 0.35, yaw: -0.14, spin: -1, target: true },
  { x: 1.35, z: 0.78, yaw: 0.1, spin: 1, target: false },
  { x: 2.42, z: -0.22, yaw: -0.18, spin: -1, target: true },
  { x: -1.2, z: 0.78, yaw: 0.28, spin: 1, target: false },
];

const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);
const clampN = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export const HeatPumpRain = memo(function HeatPumpRain({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const aspect = useStageAspect();
  const portrait = aspect < 0.85;
  const frameRef = useRef<THREE.Group>(null);
  const unitRefs = useRef<Array<THREE.Group | null>>([]);
  const fanRefs = useRef<Array<THREE.Group | null>>([]);
  const heatRefs = useRef<Array<THREE.Mesh | null>>([]);
  const puffRefs = useRef<Array<THREE.Mesh | null>>([]);
  const fanAngle = useRef(0);
  const targetIds = useRef<Array<string | null>>([null, null, null, null, null]);
  const targetsReady = useRef(false);

  const heatTex = useMemo(() => makeSoftBlobTexture('255, 255, 255', 0.75), []);
  const dustTex = useMemo(() => makeSoftBlobTexture('226, 216, 196', 0.9), []);
  useEffect(
    () => () => {
      heatTex.dispose();
      dustTex.dispose();
    },
    [heatTex, dustTex],
  );

  const driftSeeds = useMemo(
    () => UNITS.map((_, i) => ({ dx: (i % 2 === 0 ? 1 : -1) * (0.08 + i * 0.02) })),
    [],
  );

  useFrame((_, delta) => {
    const v = world.victory;
    const frame = frameRef.current;
    if (!frame) return;
    if (!v || v.template !== 'heat_pump_rain') {
      frame.visible = false;
      targetsReady.current = false;
      targetIds.current = [null, null, null, null, null];
      return;
    }
    frame.visible = true;
    const t = world.time - v.startSec;
    const orbit = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = orbit;

    const uScale = portrait ? 0.6 : 1;
    const posScale = portrait ? 0.62 : 1;

    // Echte, am Boden liegende Figuren als Referenz für zwei Pumpen wählen
    if (!targetsReady.current) {
      const losers = Array.from(world.fighters.values()).filter(
        (rt) => !v.winnerIds.includes(rt.data.partyId) && (rt.ragdoll || rt.ko),
      );
      if (losers.length > 0 || t > 0.25) {
        const sorted = [...losers].sort((a, b) => {
          const da = Math.hypot(a.pos.x - v.center.x, a.pos.z - v.center.z);
          const db = Math.hypot(b.pos.x - v.center.x, b.pos.z - v.center.z);
          return db - da;
        });
        let next = 0;
        for (let i = 0; i < UNITS.length; i++) {
          if (!UNITS[i]?.target) continue;
          const rt = sorted[next];
          targetIds.current[i] = rt ? rt.data.partyId : null;
          if (rt) next++;
        }
        targetsReady.current = true;
      }
    }

    const toFrameLocal = (wx: number, wz: number): { x: number; z: number } => {
      const dx = wx - v.center.x;
      const dz = wz - v.center.z;
      return {
        x: dx * Math.cos(orbit) - dz * Math.sin(orbit),
        z: dx * Math.sin(orbit) + dz * Math.cos(orbit),
      };
    };

    const targetBase = (i: number): { x: number; z: number } => {
      const cfg = UNITS[i]!;
      const fallback = { x: cfg.x * posScale, z: cfg.z * (portrait ? 0.55 : 1) };
      const id = cfg.target ? targetIds.current[i] : null;
      if (!id) return fallback;
      const rt = world.fighters.get(id);
      if (!rt || (!rt.ragdoll && !rt.ko)) return fallback;
      const px = rt.ragdoll ? rt.ragdollPelvis[0] : rt.pos.x;
      const pz = rt.ragdoll ? rt.ragdollPelvis[2] : rt.pos.z;
      // neben der liegenden Figur, auf der vom Sieger abgewandten Seite
      const side = px >= v.center.x ? 1 : -1;
      const local = toFrameLocal(px + side * 0.68, pz + 0.06);
      const maxX = portrait ? 1.85 : 3.12;
      let lx = clampN(local.x, -maxX, maxX);
      const lz = clampN(local.z, -1.25, 1.05);
      if (Math.abs(lx) < 0.95) lx = (lx >= 0 ? 1 : -1) * 0.98;
      return { x: lx, z: lz };
    };

    fanAngle.current += delta * 3.3;

    for (let i = 0; i < UNITS.length; i++) {
      const unit = unitRefs.current[i];
      if (!unit) continue;
      const cfg = UNITS[i]!;
      const landAt = HEAT_PUMP_LANDINGS[i] ?? 1.0;
      const startAt = landAt - 0.62;
      const base = targetBase(i);
      if (t < startAt) {
        unit.visible = false;
      } else {
        unit.visible = true;
        const restY = 0.235 * uScale;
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
          const bounce = Math.exp(-d * 6) * Math.abs(Math.sin(d * 15)) * 0.22 * uScale;
          y = restY + bounce;
          rotZ = Math.sin(d * 13) * 0.045 * Math.exp(-d * 4);
        }
        const scalePop = t < landAt ? 1 : 1 + Math.exp(-(t - landAt) * 8) * 0.08;
        const drift = t < landAt ? driftSeeds[i]!.dx * (1 - (t - startAt) / 0.62) : 0;
        unit.position.set(base.x + drift, y, base.z);
        unit.rotation.set(0, rotY, rotZ);
        unit.scale.set(uScale * scalePop, uScale * (2 - scalePop), uScale * scalePop);

        const fan = fanRefs.current[i];
        if (fan) fan.rotation.z = fanAngle.current * (cfg.spin > 0 ? 1 : -1) * (t > landAt ? 3.2 : 1.6);
        const heat = heatRefs.current[i];
        if (heat) {
          const d = t - landAt;
          heat.visible = d > 0.1;
          if (heat.visible) {
            const cycle = ((d * 0.85 + i * 0.3) % 1 + 1) % 1;
            heat.position.set(base.x - 0.12 * uScale, y + 0.34 * uScale + cycle * 0.55, base.z + 0.05);
            heat.scale.set((0.34 + cycle * 0.35) * uScale, (0.5 + cycle * 0.45) * uScale, 1);
            heat.rotation.z = Math.sin(t * 3 + i) * 0.25;
            const mat = heat.material as THREE.MeshBasicMaterial;
            mat.opacity = Math.sin(cycle * Math.PI) * 0.32;
          }
        }
        const puff = puffRefs.current[i];
        if (puff) {
          const d = t - landAt;
          if (d < 0 || d > 0.5) puff.visible = false;
          else {
            puff.visible = true;
            const u = d / 0.5;
            puff.position.set(base.x, 0.09, base.z);
            puff.scale.setScalar(uScale * (0.7 + u * 1.0));
            const mat = puff.material as THREE.MeshBasicMaterial;
            mat.opacity = (1 - u) * 0.7;
          }
        }
      }
    }
  });

  return (
    <group ref={frameRef} visible={false}>
      {/* Wärmepumpen */}
      {UNITS.map((cfg, i) => (
        <group
          key={i}
          ref={(el) => {
            unitRefs.current[i] = el;
          }}
          position={[cfg.x, 0.235, cfg.z]}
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

      {/* kleine Staubwolken beim Aufprall */}
      {UNITS.map((_, i) => (
        <mesh
          key={`puff-${i}`}
          ref={(el) => {
            puffRefs.current[i] = el;
          }}
          visible={false}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={dustTex} transparent opacity={0.6} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
});
