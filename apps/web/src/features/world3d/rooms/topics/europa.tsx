/**
 * Themenraum „Europa & Außenpolitik“ (Runde 12): Requisiten, Ambiente und Kamera-Anker.
 *
 * Drei Requisiten aus Code-Geometrie:
 * - `stars`  Sternenkreis-Monument mit zwölf goldenen Sternen (kein Hoheitszeichen)
 * - `well`   Brunnen mit Dach und Eimer als Zeichen für Entwicklungszusammenarbeit
 * - `table`  runder Verhandlungstisch mit Mikrofonen, Papieren und neutralen Fähnchen
 *
 * Koordinaten lokal zum Raum (x rechts, y hoch, −z tief im Raum; Leinwand bei z ≈ −38.9,
 * Raumbreite ±6). Requisiten links/rechts der Leinwand, nichts vor der Leinwand.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { inIntroScene, isQuizPhase, useRoomRuntime } from '../../../room/immersion/runtime';
import { HotspotTarget } from '../shared';
import type { RoomSpec } from '../viewpoints';

export const EUROPA_SPEC: RoomSpec = {
  quiz: 'stars',
  hotspots: {
    stars: { point: [-4.2, 3.15, -36.0], distance: 8.2, inset: 0.34 },
    well: { point: [-4.75, 1.15, -32.6], distance: 5.4 },
    table: { point: [4.25, 1.15, -36.0], distance: 5.7 },
  },
};

type Vec3 = [number, number, number];

/** Fünfzackiger Stern als Umriss (für ExtrudeGeometry). */
function makeStarShape(outer: number, inner: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/* ------------------------------------------------------------------ */
/* Sternenkreis-Monument                                               */
/* ------------------------------------------------------------------ */

function StarsMonument({ color, energy }: { color: string; energy: number }) {
  const energyRef = useRef(energy);
  energyRef.current = energy;
  const ringRef = useRef<THREE.Group | null>(null);

  const starGeo = useMemo(() => {
    const shape = makeStarShape(0.22, 0.095);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false, curveSegments: 2 });
    geo.translate(0, 0, -0.035);
    return geo;
  }, []);

  const goldMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffd43b',
        emissive: '#f59e0b',
        emissiveIntensity: 0.6,
        metalness: 0.55,
        roughness: 0.3,
      }),
    [],
  );
  const haloMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffd43b',
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    const e = energyRef.current;
    const glowTarget = 0.38 + e * 0.95 + Math.sin(t * 2.1) * 0.08 * e;
    goldMat.emissiveIntensity = THREE.MathUtils.damp(goldMat.emissiveIntensity, glowTarget, 4, dt);
    haloMat.opacity = THREE.MathUtils.damp(haloMat.opacity, 0.06 + e * 0.1, 4, dt) + Math.sin(t * 1.7) * 0.012;
    if (ringRef.current) {
      ringRef.current.position.y = 3.15 + Math.sin(t * (0.8 + e * 0.5)) * 0.035;
      ringRef.current.rotation.z = Math.sin(t * (0.45 + e * 0.35)) * 0.05;
    }
  });

  const stars: Vec3[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    stars.push([Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0.065]);
  }

  return (
    <group>
      {/* Sockel */}
      <mesh position={[0, 0.13, 0]}>
        <cylinderGeometry args={[0.98, 0.88, 0.26, 24]} />
        <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[0.74, 0.82, 0.2, 22]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.3} />
      </mesh>
      {/* Akzentring am Sockel in der Themenfarbe */}
      <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.87, 0.035, 8, 40]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} roughness={0.4} metalness={0.25} />
      </mesh>
      {/* Säule */}
      <mesh position={[0, 1.3, 0]}>
        <cylinderGeometry args={[0.13, 0.19, 1.78, 14]} />
        <meshStandardMaterial color="#334155" metalness={0.45} roughness={0.42} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.08, 16]} />
        <meshStandardMaterial color="#f5c542" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.9, 0]}>
        <cylinderGeometry args={[0.16, 0.2, 0.09, 16]} />
        <meshStandardMaterial color="#f5c542" metalness={0.5} roughness={0.35} />
      </mesh>
      {/* Sternenkreis */}
      <group ref={ringRef} position={[0, 3.15, 0]}>
        <mesh position={[0, 0, -0.09]} material={haloMat}>
          <circleGeometry args={[1.42, 40]} />
        </mesh>
        <mesh material={goldMat}>
          <torusGeometry args={[1.15, 0.075, 12, 64]} />
        </mesh>
        {stars.map((p, i) => (
          <mesh key={i} position={p} geometry={starGeo} material={goldMat} />
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Brunnen (Entwicklungszusammenarbeit)                                */
/* ------------------------------------------------------------------ */

function DevelopmentWell({ color, energy }: { color: string; energy: number }) {
  const energyRef = useRef(energy);
  energyRef.current = energy;
  const pulleyRef = useRef<THREE.Group | null>(null);
  const bucketRef = useRef<THREE.Group | null>(null);

  const waterMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#38bdf8',
        emissiveIntensity: 0.4,
        roughness: 0.25,
        metalness: 0.1,
      }),
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    const e = energyRef.current;
    if (pulleyRef.current) pulleyRef.current.rotation.z += dt * (0.35 + e * 1.2);
    if (bucketRef.current) {
      bucketRef.current.position.y = 0.92 + Math.sin(t * (0.8 + e * 1.05)) * 0.05;
    }
    const target = 0.25 + e * 0.6 + Math.sin(t * 2.1) * 0.06;
    waterMat.emissiveIntensity = THREE.MathUtils.damp(waterMat.emissiveIntensity, target, 3.5, dt);
  });

  return (
    <group>
      {/* Brunnenring */}
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[0.78, 0.84, 0.72, 24, 1, true]} />
        <meshStandardMaterial color="#64748b" roughness={0.82} metalness={0.08} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.74, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.78, 0.085, 10, 44]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.55} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.9, 0.95, 0.16, 24]} />
        <meshStandardMaterial color="#475569" roughness={0.75} metalness={0.12} />
      </mesh>
      {/* Wasser */}
      <mesh position={[0, 0.7, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
        <circleGeometry args={[0.75, 28]} />
      </mesh>
      {/* Pfosten + Querbalken */}
      {([-0.88, 0.88] as const).map((x) => (
        <mesh key={x} position={[x, 1.2, 0]}>
          <cylinderGeometry args={[0.075, 0.095, 2.0, 10]} />
          <meshStandardMaterial color="#8b5e3c" roughness={0.7} metalness={0.05} />
        </mesh>
      ))}
      <mesh position={[0, 2.2, 0]}>
        <boxGeometry args={[2.0, 0.12, 0.14]} />
        <meshStandardMaterial color="#7c4a2d" roughness={0.65} metalness={0.05} />
      </mesh>
      {/* Dach */}
      <group position={[-0.52, 2.56, 0]} rotation={[0, 0, 0.35]}>
        <mesh>
          <boxGeometry args={[1.2, 0.08, 1.25]} />
          <meshStandardMaterial color="#b45309" roughness={0.62} metalness={0.08} />
        </mesh>
      </group>
      <group position={[0.52, 2.56, 0]} rotation={[0, 0, -0.35]}>
        <mesh>
          <boxGeometry args={[1.2, 0.08, 1.25]} />
          <meshStandardMaterial color="#b45309" roughness={0.62} metalness={0.08} />
        </mesh>
      </group>
      <mesh position={[0, 2.79, 0]}>
        <boxGeometry args={[0.17, 0.12, 1.3]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} roughness={0.4} metalness={0.2} />
      </mesh>
      {/* Seilrolle */}
      <group ref={pulleyRef} position={[0, 2.12, 0.06]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.21, 0.21, 0.07, 20]} />
          <meshStandardMaterial color="#334155" metalness={0.45} roughness={0.42} />
        </mesh>
        {[0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4].map((a) => (
          <mesh key={a} rotation={[0, 0, a]}>
            <boxGeometry args={[0.045, 0.38, 0.085]} />
            <meshStandardMaterial color="#f5c542" metalness={0.45} roughness={0.38} />
          </mesh>
        ))}
      </group>
      {/* Seil + Eimer */}
      <mesh position={[0.21, 1.63, 0.08]}>
        <cylinderGeometry args={[0.014, 0.014, 1.02, 6]} />
        <meshStandardMaterial color="#e7d3a7" roughness={0.75} />
      </mesh>
      <group ref={bucketRef} position={[0.21, 0.92, 0.08]}>
        <mesh position={[0, 0.13, 0]}>
          <cylinderGeometry args={[0.16, 0.12, 0.26, 14]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.35} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.23, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.155, 0.018, 6, 18]} />
          <meshStandardMaterial color="#f5c542" metalness={0.45} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.27, 0]} rotation={[0, 0, 0]}>
          <torusGeometry args={[0.15, 0.014, 6, 14, Math.PI]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.4} />
        </mesh>
      </group>
      {/* Kleine Pflanze */}
      <group position={[0.98, 0, 0.5]}>
        <mesh position={[0, 0.13, 0]}>
          <cylinderGeometry args={[0.16, 0.11, 0.26, 12]} />
          <meshStandardMaterial color="#c2410c" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.27, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.13, 12]} />
          <meshStandardMaterial color="#3f2a1d" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <cylinderGeometry args={[0.015, 0.018, 0.3, 6]} />
          <meshStandardMaterial color="#22c55e" roughness={0.55} />
        </mesh>
        <mesh position={[0.07, 0.55, 0]} rotation={[0, 0, 0.55]} scale={[1.7, 0.55, 0.9]}>
          <sphereGeometry args={[0.085, 10, 8]} />
          <meshStandardMaterial color="#4ade80" roughness={0.5} />
        </mesh>
        <mesh position={[-0.07, 0.5, 0.02]} rotation={[0, 0, -0.55]} scale={[1.6, 0.5, 0.9]}>
          <sphereGeometry args={[0.08, 10, 8]} />
          <meshStandardMaterial color="#22c55e" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Verhandlungstisch                                                   */
/* ------------------------------------------------------------------ */

const CHAIR_COLORS = ['#38bdf8', '#fbbf24', '#f472b6', '#34d399', '#a78bfa', '#fb923c'];

function NegotiationTable({ color, energy }: { color: string; energy: number }) {
  const energyRef = useRef(energy);
  energyRef.current = energy;
  const holoRef = useRef<THREE.Group | null>(null);

  const emblemMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2,
      }),
    [color],
  );
  const holoMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    const e = energyRef.current;
    emblemMat.emissiveIntensity = THREE.MathUtils.damp(
      emblemMat.emissiveIntensity,
      0.25 + e * 0.85 + Math.sin(t * 2.3) * 0.06 * e,
      4,
      dt,
    );
    holoMat.opacity = THREE.MathUtils.damp(holoMat.opacity, 0.08 + e * 0.5, 3.5, dt);
    if (holoRef.current) {
      holoRef.current.rotation.z += dt * (0.25 + e * 1.15);
      holoRef.current.position.y = 1.8 + Math.sin(t * 1.5) * 0.035;
    }
  });

  const chairs = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI * 2) / 6 + Math.PI / 6;
    return {
      a,
      x: Math.cos(a) * 1.78,
      z: Math.sin(a) * 1.78,
      fabric: CHAIR_COLORS[i % CHAIR_COLORS.length] ?? '#38bdf8',
    };
  });
  const mics = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI * 2) / 6 + Math.PI / 6;
    const rot = -a - Math.PI / 2;
    return {
      a,
      rot,
      pos: [Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92] as Vec3,
      paper: [Math.cos(a) * 0.66, 0, Math.sin(a) * 0.66] as Vec3,
    };
  });

  return (
    <group>
      {/* Tischfuß und Tischplatte */}
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.62, 0.72, 0.14, 24]} />
        <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.56, 0]}>
        <cylinderGeometry args={[0.24, 0.32, 0.86, 16]} />
        <meshStandardMaterial color="#334155" metalness={0.45} roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.04, 0]}>
        <cylinderGeometry args={[1.28, 1.28, 0.14, 40]} />
        <meshStandardMaterial color="#1e3a5f" roughness={0.45} metalness={0.25} />
      </mesh>
      <mesh position={[0, 1.115, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.12, 0.03, 8, 48]} />
        <meshStandardMaterial color="#f5c542" metalness={0.5} roughness={0.32} emissive="#b8860b" emissiveIntensity={0.25} />
      </mesh>
      {/* Emblem in der Tischmitte */}
      <mesh position={[0, 1.12, 0]} material={emblemMat}>
        <cylinderGeometry args={[0.34, 0.34, 0.025, 28]} />
      </mesh>
      <mesh position={[0, 1.135, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.34, 0.035, 8, 32]} />
        <meshStandardMaterial color="#f5c542" metalness={0.55} roughness={0.32} />
      </mesh>
      {/* Neutrale Fähnchen (keine Staatsflaggen) */}
      {([
        { x: 0.72, z: -0.55, flag: '#22d3ee' },
        { x: -0.72, z: -0.55, flag: color },
      ] as const).map((f, i) => (
        <group key={i} position={[f.x, 1.11, f.z]}>
          <mesh position={[0, 0.33, 0]}>
            <cylinderGeometry args={[0.018, 0.022, 0.66, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0.16, 0.57, 0]}>
            <boxGeometry args={[0.32, 0.19, 0.025]} />
            <meshStandardMaterial color={f.flag} roughness={0.55} emissive={f.flag} emissiveIntensity={0.15} />
          </mesh>
          <mesh position={[0, 0.67, 0]}>
            <sphereGeometry args={[0.035, 8, 6]} />
            <meshStandardMaterial color="#f5c542" metalness={0.5} roughness={0.35} />
          </mesh>
        </group>
      ))}
      {/* Hologramm-Ring über dem Tisch */}
      <group ref={holoRef} position={[0, 1.8, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={holoMat}>
          <torusGeometry args={[0.44, 0.022, 8, 44]} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} material={holoMat}>
          <torusGeometry args={[0.3, 0.014, 6, 32]} />
        </mesh>
      </group>
      {/* Stühle */}
      {chairs.map((c, i) => (
        <group key={i} position={[c.x, 0, c.z]} rotation={[0, -c.a - Math.PI / 2, 0]}>
          {([-0.21, 0.21] as const).map((x) => (
            <mesh key={x} position={[x, 0.25, 0]}>
              <boxGeometry args={[0.06, 0.5, 0.44]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.3} />
            </mesh>
          ))}
          <mesh position={[0, 0.52, 0]}>
            <boxGeometry args={[0.48, 0.1, 0.46]} />
            <meshStandardMaterial color={c.fabric} roughness={0.6} metalness={0.05} />
          </mesh>
          <mesh position={[0, 0.86, -0.2]}>
            <boxGeometry args={[0.5, 0.58, 0.09]} />
            <meshStandardMaterial color={c.fabric} roughness={0.6} metalness={0.05} />
          </mesh>
        </group>
      ))}
      {/* Mikrofone und Papiere */}
      {mics.map((m, i) => (
        <group key={i}>
          <mesh position={[m.pos[0], 1.13, m.pos[2]]}>
            <cylinderGeometry args={[0.07, 0.07, 0.025, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.35} />
          </mesh>
          <mesh position={[m.pos[0], 1.28, m.pos[2]]}>
            <cylinderGeometry args={[0.016, 0.02, 0.29, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.45} />
          </mesh>
          <mesh position={[m.pos[0], 1.44, m.pos[2]]}>
            <sphereGeometry args={[0.055, 10, 8]} />
            <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.35} />
          </mesh>
          <mesh position={[m.paper[0], 1.125, m.paper[2]]} rotation={[0, m.rot, 0]}>
            <boxGeometry args={[0.34, 0.015, 0.24]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Requisiten + Raumstreifen                                           */
/* ------------------------------------------------------------------ */

export function EuropaProps({ color }: { color: string }) {
  const rt = useRoomRuntime();
  const stripRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stripOpacity = useRef(0.55);

  const starEnergy = inIntroScene(rt, 2)
    ? 1
    : isQuizPhase(rt)
      ? 0.85
      : rt.activeHotspot === 'stars'
        ? 1
        : rt.phase === 'done'
          ? 0.8
          : 0.3;
  const wellEnergy = inIntroScene(rt, 4)
    ? 1
    : isQuizPhase(rt)
      ? 0.75
      : rt.activeHotspot === 'well'
        ? 1
        : rt.phase === 'done'
          ? 0.85
          : 0.28;
  const tableEnergy = inIntroScene(rt, 6)
    ? 1
    : isQuizPhase(rt)
      ? 0.8
      : rt.activeHotspot === 'table'
        ? 1
        : rt.phase === 'theses' || rt.phase === 'weight'
          ? 0.7
          : rt.phase === 'done'
            ? 0.75
            : 0.35;

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const active = inIntroScene(rt, 2) || inIntroScene(rt, 4) || isQuizPhase(rt);
    stripOpacity.current = THREE.MathUtils.damp(stripOpacity.current, active ? 0.9 : 0.55, 4, dt);
    if (stripRef.current) stripRef.current.opacity = stripOpacity.current + Math.sin(state.clock.elapsedTime * 2.2) * 0.08;
  });

  return (
    <group>
      <HotspotTarget propKey="stars" position={[-4.2, 0, -36.0]} marker={[0.65, 4.65, 0]}>
        <StarsMonument color={color} energy={starEnergy} />
      </HotspotTarget>
      <HotspotTarget propKey="well" position={[-4.75, 0, -32.6]} marker={[0.65, 3.05, 0]}>
        <DevelopmentWell color={color} energy={wellEnergy} />
      </HotspotTarget>
      <HotspotTarget propKey="table" position={[4.25, 0, -36.0]} marker={[-0.5, 2.45, 0]}>
        <NegotiationTable color={color} energy={tableEnergy} />
      </HotspotTarget>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial ref={stripRef} color={color} transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Ambiente: schwebende Sterne                                         */
/* ------------------------------------------------------------------ */

let sparkTexture: THREE.Texture | null = null;

function getSparkTexture(): THREE.Texture | null {
  if (sparkTexture) return sparkTexture;
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const cx = size / 2;
  const glow = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cx, cx, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.98)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? size * 0.32 : size * 0.13;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cx - Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sparkTexture = tex;
  return tex;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function EuropaSparkles({ energy }: { energy: number }) {
  const energyRef = useRef(energy);
  energyRef.current = energy;
  const count = 38;

  const data = useMemo(() => {
    const rand = mulberry32(97);
    const palette = ['#ffd43b', '#fff3bf', '#7dd3fc', '#ff9ecb'].map((c) => new THREE.Color(c));
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const rate = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = -5.2 + rand() * 10.4;
      const y = 0.7 + rand() * 5.5;
      const z = -38.2 + rand() * 9.2;
      base[i * 3] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = z;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      phase[i] = rand() * Math.PI * 2;
      rate[i] = 0.5 + rand() * 0.8;
      const col = palette[Math.floor(rand() * palette.length)] ?? palette[0] ?? new THREE.Color('#ffd43b');
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeBoundingSphere();
    return { geometry, base, phase, rate, positions };
  }, []);

  useFrame((state) => {
    const e = Math.max(0.25, energyRef.current);
    const t = state.clock.elapsedTime * (0.35 + 0.28 * e);
    const pos = data.geometry.attributes.position as THREE.BufferAttribute;
    const arr = data.positions;
    const { base, phase, rate } = data;
    for (let i = 0; i < count; i++) {
      const p = phase[i] ?? 0;
      const r = rate[i] ?? 1;
      const bx = base[i * 3] ?? 0;
      const by = base[i * 3 + 1] ?? 0;
      const bz = base[i * 3 + 2] ?? 0;
      arr[i * 3] = bx + Math.sin(t * r + p) * 0.5;
      arr[i * 3 + 1] = by + Math.sin(t * 0.8 * r + p * 1.6) * 0.35;
      arr[i * 3 + 2] = bz + Math.cos(t * 0.6 * r + p) * 0.45;
    }
    pos.needsUpdate = true;
  });

  const tex = useMemo(() => getSparkTexture(), []);

  return (
    <points geometry={data.geometry} frustumCulled={false}>
      <pointsMaterial
        map={tex ?? undefined}
        size={0.28}
        vertexColors
        transparent
        opacity={0.88}
        alphaTest={0.02}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

export function EuropaAmbience() {
  const rt = useRoomRuntime();
  const energy =
    inIntroScene(rt, 2) || inIntroScene(rt, 3) || inIntroScene(rt, 4)
      ? 1.5
      : isQuizPhase(rt)
        ? 1.3
        : rt.phase === 'done'
          ? 1.75
          : rt.phase === 'theses' || rt.phase === 'weight'
            ? 0.85
            : 1;
  return <EuropaSparkles energy={energy} />;
}
