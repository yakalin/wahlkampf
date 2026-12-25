/**
 * Raum-spezifische Ambiente-Effekte (Runde 6): dezente Partikel, Wolken, Puls-Ringe
 * und Radar-Sweep – pro Themenraum ein eigenes Motiv, günstig gerendert (Points /
 * wenige Meshes, keine zusätzlichen Postprocessing-Pässe).
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PropVariant } from '../props';
import { WohnenAmbience } from './topics/wohnen';
import { GesundheitAmbience } from './topics/gesundheit';
import { EuropaAmbience } from './topics/europa';
import { inIntroScene, isQuizPhase, useRoomRuntime } from '../../room/immersion/runtime';

type Bounds = {
  x: [number, number];
  y: [number, number];
  z: [number, number];
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type ParticleMode = 'rise' | 'drift' | 'swirl';

let glowTexture: THREE.Texture | null = null;

/** weicher runder Punkt (prozedural, keine Asset-Datei) für Partikel */
function getGlowTexture(): THREE.Texture | null {
  if (glowTexture) return glowTexture;
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.88)');
  g.addColorStop(0.72, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  glowTexture = tex;
  return tex;
}

function DriftParticles({
  seed,
  count,
  bounds,
  colors,
  size,
  opacity,
  mode,
  energy,
}: {
  seed: number;
  count: number;
  bounds: Bounds;
  colors: string[];
  size: number;
  opacity: number;
  mode: ParticleMode;
  energy: number;
}) {
  const energyRef = useRef(energy);
  energyRef.current = energy;
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  const colorsRef = useRef(colors);
  colorsRef.current = colors;

  const data = useMemo(() => {
    const b = boundsRef.current;
    const palette = colorsRef.current.map((c) => new THREE.Color(c));
    const rand = mulberry32(seed);
    const positions = new Float32Array(count * 3);
    const colorArray = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const rate = new Float32Array(count);
    const span = (r: [number, number]) => Math.max(0.001, r[1] - r[0]);
    for (let i = 0; i < count; i++) {
      const x = b.x[0] + rand() * span(b.x);
      const y = b.y[0] + rand() * span(b.y);
      const z = b.z[0] + rand() * span(b.z);
      base[i * 3] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = z;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      phase[i] = rand() * Math.PI * 2;
      rate[i] = 0.5 + rand() * 0.8;
      const col = palette[Math.floor(rand() * palette.length)] ?? palette[0] ?? new THREE.Color('#ffffff');
      colorArray[i * 3] = col.r;
      colorArray[i * 3 + 1] = col.g;
      colorArray[i * 3 + 2] = col.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
    geometry.computeBoundingSphere();
    return { geometry, base, phase, rate, positions };
  }, [seed, count]);

  useFrame((state) => {
    const e = Math.max(0.2, energyRef.current);
    const t = state.clock.elapsedTime;
    const pos = data.geometry.attributes.position as THREE.BufferAttribute;
    const arr = data.positions;
    const { base, phase, rate } = data;
    const xSpan = Math.max(0.001, bounds.x[1] - bounds.x[0]);
    const ySpan = Math.max(0.001, bounds.y[1] - bounds.y[0]);
    const zSpan = Math.max(0.001, bounds.z[1] - bounds.z[0]);
    for (let i = 0; i < count; i++) {
      const p = phase[i] ?? 0;
      const r = rate[i] ?? 1;
      const bx = base[i * 3] ?? 0;
      const by = base[i * 3 + 1] ?? 0;
      const bz = base[i * 3 + 2] ?? 0;
      if (mode === 'rise') {
        const y = bounds.y[0] + (((by - bounds.y[0] + t * 0.38 * r * e) % ySpan) + ySpan) % ySpan;
        arr[i * 3] = bx + Math.sin(t * 0.55 * r + p) * 0.35;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = bz + Math.cos(t * 0.42 * r + p) * 0.3;
      } else if (mode === 'drift') {
        const x = bounds.x[0] + (((bx - bounds.x[0] + t * 0.24 * r * e) % xSpan) + xSpan) % xSpan;
        arr[i * 3] = x;
        arr[i * 3 + 1] = by + Math.sin(t * 0.5 * r + p) * 0.3;
        arr[i * 3 + 2] = bounds.z[0] + (((bz - bounds.z[0] + t * 0.12 * r * e) % zSpan) + zSpan) % zSpan;
      } else {
        const amp = 0.7 + 0.35 * Math.min(1.6, e);
        arr[i * 3] = bx + Math.sin(t * 0.32 * e * r + p) * amp;
        arr[i * 3 + 1] = by + Math.sin(t * 0.42 * e * r + p * 1.7) * (0.35 + 0.18 * e);
        arr[i * 3 + 2] = bz + Math.cos(t * 0.28 * e * r + p) * (amp * 0.7);
      }
    }
    pos.needsUpdate = true;
  });

  const glow = useMemo(() => getGlowTexture(), []);

  return (
    <points geometry={data.geometry} frustumCulled={false}>
      <pointsMaterial
        map={glow ?? undefined}
        size={size}
        vertexColors
        transparent
        opacity={opacity}
        alphaTest={0.02}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

/* ------------------------------------------------------------------ */
/* Klima: Pollen / schwebende Lichtpartikel                            */
/* ------------------------------------------------------------------ */

function KlimaAmbience() {
  const rt = useRoomRuntime();
  const energy = inIntroScene(rt, 2)
    ? 1.9
    : inIntroScene(rt, 3)
      ? 1.35
      : isQuizPhase(rt)
        ? 1.45
        : rt.phase === 'theses'
          ? 0.8
          : rt.phase === 'done'
            ? 1.7
            : 1;
  return (
    <DriftParticles
      seed={11}
      count={48}
      bounds={{ x: [-5.2, 5.2], y: [0.5, 6.0], z: [-38.4, -28.5] }}
      colors={['#8ff0bd', '#ffe066', '#fff7d6']}
      size={0.24}
      opacity={0.88}
      mode="swirl"
      energy={energy}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Wirtschaft: aufsteigende Gold-Sparkles                              */
/* ------------------------------------------------------------------ */

function WirtschaftAmbience() {
  const rt = useRoomRuntime();
  const energy = inIntroScene(rt, 4)
    ? 1.7
    : inIntroScene(rt, 2)
      ? 1.35
      : inIntroScene(rt, 3)
        ? 1.3
        : isQuizPhase(rt)
          ? 1.4
          : rt.phase === 'done'
            ? 1.8
            : 0.95;
  return (
    <DriftParticles
      seed={23}
      count={44}
      bounds={{ x: [-5.2, 5.2], y: [0.3, 5.9], z: [-38.2, -29] }}
      colors={['#ffd43b', '#fff1b8', '#f59e0b']}
      size={0.22}
      opacity={0.9}
      mode="rise"
      energy={energy}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Migration: Wolkenzüge + Reise-Partikel                              */
/* ------------------------------------------------------------------ */

function MigrationDarkClouds() {
  const rt = useRoomRuntime();
  const energy = inIntroScene(rt, 3)
    ? 1.6
    : isQuizPhase(rt)
      ? 1.3
      : rt.phase === 'done'
        ? 1.7
        : 1;
  const speedRef = useRef(energy);
  speedRef.current = energy;

  const clouds = useMemo(() => {
    const rand = mulberry32(41);
    return Array.from({ length: 5 }, (_, i) => ({
      x: -5 + rand() * 10,
      y: 6.5 + rand() * 0.9,
      z: -36.5 + rand() * 7,
      scale: 0.7 + rand() * 0.5,
      speed: 0.16 + rand() * 0.16,
      phase: i * 1.3,
    }));
  }, []);
  const refs = useRef<Array<THREE.Group | null>>([]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const e = speedRef.current;
    clouds.forEach((c, i) => {
      const g = refs.current[i];
      if (!g) return;
      const span = 11.5;
      const x = (((c.x + 5.75 + t * c.speed * e) % span) + span) % span - 5.75;
      g.position.set(x, c.y + Math.sin(t * 0.4 + c.phase) * 0.12, c.z);
    });
  });

  return (
    <group>
      {clouds.map((c, i) => (
        <group
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          scale={c.scale}
        >
          {[
            [-0.6, 0, 0, 0.62],
            [0, 0.16, 0.05, 0.78],
            [0.68, -0.02, -0.04, 0.58],
            [0.18, -0.14, 0.18, 0.52],
          ].map(([x, y, z, r], j) => (
            <mesh key={j} position={[x ?? 0, y ?? 0, z ?? 0]}>
              <sphereGeometry args={[r ?? 0.6, 10, 8]} />
              <meshStandardMaterial color="#fff6e0" emissive="#fff6e0" emissiveIntensity={0.32} roughness={1} metalness={0} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function MigrationAmbience() {
  const rt = useRoomRuntime();
  const energy = inIntroScene(rt, 3)
    ? 1.55
    : isQuizPhase(rt)
      ? 1.25
      : rt.phase === 'done'
        ? 1.65
        : 1;
  return (
    <>
      <MigrationDarkClouds />
      <DriftParticles
        seed={37}
        count={34}
        bounds={{ x: [-5.2, 5.2], y: [0.5, 5.6], z: [-38.2, -29] }}
        colors={['#ddd6fe', '#fff6e0', '#a78bfa']}
        size={0.22}
        opacity={0.85}
        mode="drift"
        energy={energy}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Rente: Uhrticken-Puls + ruhige Partikel                             */
/* ------------------------------------------------------------------ */

function RenteAmbience() {
  const rt = useRoomRuntime();
  const tickRate = inIntroScene(rt, 2)
    ? 1.15
    : inIntroScene(rt, 3)
      ? 2.2
      : isQuizPhase(rt)
        ? 1.55
        : rt.phase === 'theses'
          ? 0.62
          : rt.phase === 'done'
            ? 2.4
            : 0.85;
  const rateRef = useRef(tickRate);
  rateRef.current = tickRate;
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const energy = 0.75 + tickRate * 0.45;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = (t * rateRef.current) % 1;
    const ring = ringRef.current;
    if (ring) {
      const s = 1 + pulse * 2.6;
      ring.scale.setScalar(s);
      ring.rotation.x = -Math.PI / 2;
    }
    if (ringMatRef.current) {
      ringMatRef.current.opacity = (1 - pulse) * 0.5;
    }
  });

  return (
    <>
      <group position={[-4.25, 0.085, -36.1]}>
        <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.62, 0.74, 40]} />
          <meshBasicMaterial
            ref={ringMatRef}
            color="#93c5fd"
            transparent
            opacity={0.4}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.98, 1.04, 40]} />
          <meshBasicMaterial color="#f5c542" transparent opacity={0.28} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <DriftParticles
        seed={53}
        count={28}
        bounds={{ x: [-5.2, 5.2], y: [0.5, 5.8], z: [-38.2, -29] }}
        colors={['#93c5fd', '#bfdbfe', '#ffe6bd']}
        size={0.2}
        opacity={0.82}
        mode="swirl"
        energy={energy}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Digitales: aufsteigende Datenpartikel                               */
/* ------------------------------------------------------------------ */

function DigitalesAmbience() {
  const rt = useRoomRuntime();
  const energy = inIntroScene(rt, 2)
    ? 1.85
    : inIntroScene(rt, 3)
      ? 1.4
      : isQuizPhase(rt)
        ? 1.5
        : rt.phase === 'theses'
          ? 0.95
          : rt.phase === 'done'
            ? 2
            : 1.1;
  return (
    <DriftParticles
      seed={71}
      count={48}
      bounds={{ x: [-5.2, 5.2], y: [0.4, 6.0], z: [-38.2, -29] }}
      colors={['#22d3ee', '#a5f3fc', '#ff5ca8']}
      size={0.22}
      opacity={0.88}
      mode="rise"
      energy={energy}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Sicherheit: Radar-Sweep am Boden + kühle Partikel                   */
/* ------------------------------------------------------------------ */

function SicherheitRadar() {
  const rt = useRoomRuntime();
  const speed = inIntroScene(rt, 2) || inIntroScene(rt, 3)
    ? 0.95
    : isQuizPhase(rt)
      ? 1.15
      : rt.phase === 'theses'
        ? 0.5
        : rt.phase === 'done'
          ? 1.4
          : 0.55;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const groupRef = useRef<THREE.Group>(null);
  const blipRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    if (groupRef.current) groupRef.current.rotation.y += dt * speedRef.current * 0.7;
    const t = state.clock.elapsedTime;
    blipRefs.current.forEach((blip, i) => {
      if (!blip) return;
      const mat = blip.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.9));
    });
  });

  return (
    <group position={[0, 0.082, -33.3]}>
      {/* fester Radarrahmen */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.74, 2.8, 56]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.38} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.36, 1.4, 48]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.2} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.5, 0.03]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
        <planeGeometry args={[5.5, 0.03]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* rotierender Sweep */}
      <group ref={groupRef}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[2.76, 28, 0, Math.PI / 5]} />
          <meshBasicMaterial
            color="#60a5fa"
            transparent
            opacity={0.17}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
          <planeGeometry args={[2.76, 0.045]} />
          <meshBasicMaterial color="#93c5fd" transparent opacity={0.55} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* Radar-Blip-Signale */}
      {[
        [1.45, -0.55],
        [-1.1, 1.15],
        [0.45, 1.65],
      ].map(([x, z], i) => (
        <mesh
          key={i}
          position={[x ?? 0, 0.004, z ?? 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          ref={(el) => {
            blipRefs.current[i] = el;
          }}
        >
          <circleGeometry args={[0.09, 14]} />
          <meshBasicMaterial color="#fef08a" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function SicherheitAmbience() {
  const rt = useRoomRuntime();
  const energy = isQuizPhase(rt) ? 1.5 : inIntroScene(rt, 2) || inIntroScene(rt, 3) ? 1.35 : 1;
  return (
    <>
      <SicherheitRadar />
      <DriftParticles
        seed={89}
        count={28}
        bounds={{ x: [-5.2, 5.2], y: [0.5, 5.8], z: [-38.2, -29] }}
        colors={['#93c5fd', '#e2e8f0', '#60a5fa']}
        size={0.2}
        opacity={0.8}
        mode="swirl"
        energy={energy}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */

export function RoomAmbience({ variant }: { variant: PropVariant }) {
  switch (variant) {
    case 'klima':
      return <KlimaAmbience />;
    case 'wirtschaft':
      return <WirtschaftAmbience />;
    case 'migration':
      return <MigrationAmbience />;
    case 'rente':
      return <RenteAmbience />;
    case 'digitales':
      return <DigitalesAmbience />;
    case 'sicherheit':
      return <SicherheitAmbience />;
    case 'wohnen':
      return <WohnenAmbience />;
    case 'gesundheit':
      return <GesundheitAmbience />;
    case 'europa':
      return <EuropaAmbience />;
    default:
      return null;
  }
}
