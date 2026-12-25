/**
 * Themenraum „Gesundheit & Pflege“ (Runde 12): Requisiten, Ambiente und Kamera-Anker.
 *
 * Drei Requisiten aus Code-Geometrie im Comic-Stil (Papier/Creme, Tinte, Pink als
 * Themenfarbe, grünes Plus statt rotem Kreuz):
 * - Krankenhausbett mit EKG-Monitor (Hotspot `bett`, Quiz-Requisite)
 * - Arztkoffer mit Stethoskop und grünem Plus (Hotspot `koffer`)
 * - Rollstuhl mit Herz-Kissen (Hotspot `rollstuhl`)
 *
 * Koordinaten lokal zum Raum (x rechts, y hoch, −z tief; Leinwand bei z ≈ −38.9,
 * Raumbreite ±6). Alle Requisiten stehen links/rechts der Leinwand, nichts davor.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HotspotTarget } from '../shared';
import type { RoomSpec } from '../viewpoints';
import { inIntroScene, isQuizPhase, useRoomRuntime } from '../../../room/immersion/runtime';

export const GESUNDHEIT_SPEC: RoomSpec = {
  quiz: 'bett',
  hotspots: {
    koffer: { point: [2.4, 0.9, -35.4], distance: 5.0, inset: 0.28 },
    rollstuhl: { point: [3.95, 1.1, -33.2], distance: 5.2, inset: 0.3 },
    bett: { point: [-4.65, 1.5, -35.7], distance: 6.8, inset: 0.26 },
  },
};

const INK = '#1e293b';
const CREAM = '#fff7ed';
const PINK_SOFT = '#fbcfe8';
const CYAN = '#67e8f9';
const GREEN = '#22c55e';

/* ------------------------------------------------------------------ */
/* Krankenhausbett mit EKG-Monitor                                     */
/* ------------------------------------------------------------------ */

function HospitalBed({ color }: { color: string }) {
  const rt = useRoomRuntime();
  const focus =
    inIntroScene(rt, 4) || isQuizPhase(rt) || rt.activeHotspot === 'bett';
  const focusRef = useRef(focus);
  focusRef.current = focus;

  const screenMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#083344',
        emissive: '#22d3ee',
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.1,
      }),
    [],
  );
  const lineMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#a7f3d0',
        transparent: true,
        opacity: 0.85,
      }),
    [],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const active = focusRef.current;
    screenMat.emissiveIntensity = active
      ? 0.95 + Math.sin(t * 6) * 0.22
      : 0.55 + Math.sin(t * 2.2) * 0.08;
    lineMat.opacity = active
      ? 0.7 + 0.3 * Math.sin(t * 7)
      : 0.62 + 0.2 * Math.sin(t * 2.6);
  });

  // EKG-Zickzacklinie auf dem Monitor (Bildschirmmitte = Ursprung)
  const ekg = useMemo(() => {
    const pts: [number, number][] = [
      [-0.23, 0],
      [-0.14, 0],
      [-0.09, 0.09],
      [-0.035, -0.11],
      [0.025, 0.14],
      [0.085, -0.05],
      [0.14, 0],
      [0.24, 0],
    ];
    const segs: { x: number; y: number; len: number; angle: number }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      segs.push({
        x: (a[0] + b[0]) / 2,
        y: (a[1] + b[1]) / 2,
        len: Math.hypot(dx, dy),
        angle: Math.atan2(dy, dx),
      });
    }
    return segs;
  }, []);

  return (
    <group>
      {/* Bettrahmen / Sockel */}
      <mesh position={[0, 0.68, 0]}>
        <boxGeometry args={[1.5, 0.14, 2.3]} />
        <meshStandardMaterial color={INK} roughness={0.55} metalness={0.25} />
      </mesh>
      {/* Matratze */}
      <mesh position={[0, 0.87, 0]}>
        <boxGeometry args={[1.4, 0.24, 2.18]} />
        <meshStandardMaterial color={CREAM} roughness={0.75} />
      </mesh>
      {/* Decke in Themenfarbe + heller Umschlag */}
      <mesh position={[0, 1.0, 0.42]}>
        <boxGeometry args={[1.42, 0.15, 1.22]} />
        <meshStandardMaterial color={color} roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.012, -0.18]}>
        <boxGeometry args={[1.43, 0.16, 0.24]} />
        <meshStandardMaterial color="#fff1f2" roughness={0.75} />
      </mesh>
      {/* Kissen */}
      <mesh position={[0, 1.08, -0.82]} scale={[0.64, 0.2, 0.36]}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshStandardMaterial color="#fffdf8" roughness={0.85} />
      </mesh>

      {/* Kopfteil */}
      <mesh position={[0, 1.31, -1.15]}>
        <boxGeometry args={[1.58, 1.2, 0.14]} />
        <meshStandardMaterial color={INK} roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={[0, 1.31, -1.07]}>
        <boxGeometry args={[1.36, 0.98, 0.06]} />
        <meshStandardMaterial color={CREAM} roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.58, -1.035]}>
        <boxGeometry args={[1.36, 0.16, 0.045]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      {/* Fußteil */}
      <mesh position={[0, 0.86, 1.15]}>
        <boxGeometry args={[1.58, 0.44, 0.12]} />
        <meshStandardMaterial color={INK} roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.86, 1.215]}>
        <boxGeometry args={[1.36, 0.28, 0.05]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>

      {/* Seitengitter */}
      {([-0.78, 0.78] as const).map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 1.09, 0.05]}>
            <boxGeometry args={[0.055, 0.055, 1.8]} />
            <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0.84, 0.05]}>
            <boxGeometry args={[0.05, 0.05, 1.8]} />
            <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.4} />
          </mesh>
          {([-0.8, 0.8] as const).map((z) => (
            <mesh key={z} position={[0, 0.92, z + 0.05]}>
              <boxGeometry args={[0.055, 0.52, 0.055]} />
              <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.4} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Beine + Rollen */}
      {([-0.62, 0.62] as const).flatMap((x) =>
        ([-0.86, 0.86] as const).map((z) => (
          <group key={`${x}-${z}`} position={[x, 0, z]}>
            <mesh position={[0, 0.43, 0]}>
              <boxGeometry args={[0.075, 0.44, 0.075]} />
              <meshStandardMaterial color={INK} roughness={0.5} metalness={0.3} />
            </mesh>
            <mesh position={[0, 0.13, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.13, 0.13, 0.07, 16]} />
              <meshStandardMaterial color="#334155" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.13, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.05, 0.05, 0.08, 12]} />
              <meshStandardMaterial color={color} roughness={0.5} />
            </mesh>
          </group>
        )),
      )}

      {/* EKG-Monitor auf Rollständer */}
      <group position={[0.95, 0, -0.3]}>
        <mesh position={[0, 0.055, 0]}>
          <cylinderGeometry args={[0.27, 0.3, 0.09, 20]} />
          <meshStandardMaterial color={INK} roughness={0.55} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.78, 0]}>
          <cylinderGeometry args={[0.035, 0.04, 1.44, 12]} />
          <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.45} />
        </mesh>
        {/* Gehäuse mit Tintenrahmen */}
        <mesh position={[0, 1.55, 0]}>
          <boxGeometry args={[0.74, 0.52, 0.17]} />
          <meshStandardMaterial color={INK} roughness={0.45} metalness={0.25} />
        </mesh>
        <mesh position={[0, 1.55, 0.075]}>
          <boxGeometry args={[0.64, 0.42, 0.08]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.55, 0.125]} material={screenMat}>
          <boxGeometry args={[0.56, 0.34, 0.02]} />
        </mesh>
        {ekg.map((s, i) => (
          <mesh
            key={i}
            position={[s.x, 1.55 + s.y, 0.142]}
            rotation={[0, 0, s.angle]}
            material={lineMat}
          >
            <boxGeometry args={[s.len + 0.015, 0.022, 0.012]} />
          </mesh>
        ))}
        {/* kleine Statusleuchte */}
        <mesh position={[0.27, 1.75, 0.13]}>
          <sphereGeometry args={[0.025, 10, 8]} />
          <meshBasicMaterial color={GREEN} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Arztkoffer mit Stethoskop und grünem Plus                           */
/* ------------------------------------------------------------------ */

function DoctorCase({ color }: { color: string }) {
  const rt = useRoomRuntime();
  const focus =
    inIntroScene(rt, 2) || isQuizPhase(rt) || rt.activeHotspot === 'koffer';
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const plusRef = useRef<THREE.Group>(null);
  const plusMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: GREEN,
        emissive: '#15803d',
        emissiveIntensity: 0.35,
        roughness: 0.4,
      }),
    [],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const active = focusRef.current;
    plusMat.emissiveIntensity = active
      ? 0.9 + Math.sin(t * 5.5) * 0.35
      : 0.35 + Math.sin(t * 2.1) * 0.1;
    if (plusRef.current) {
      const s = active ? 1.05 + Math.sin(t * 5.5) * 0.04 : 1;
      plusRef.current.scale.setScalar(s);
    }
  });

  const tubeCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.56, 1.02, 0.12),
        new THREE.Vector3(0.83, 0.92, 0.42),
        new THREE.Vector3(0.86, 0.54, 0.47),
        new THREE.Vector3(0.66, 0.4, 0.44),
      ]),
    [],
  );

  return (
    <group>
      {/* Tinten-Outline + Koffer */}
      <mesh position={[0, 0.58, -0.04]}>
        <boxGeometry args={[1.46, 1.0, 0.68]} />
        <meshStandardMaterial color={INK} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.58, 0]}>
        <boxGeometry args={[1.34, 0.88, 0.71]} />
        <meshStandardMaterial color={CREAM} roughness={0.55} metalness={0.05} />
      </mesh>
      {/* Lidkante */}
      <mesh position={[0, 0.94, 0]}>
        <boxGeometry args={[1.36, 0.08, 0.73]} />
        <meshStandardMaterial color={INK} roughness={0.5} />
      </mesh>
      {/* zwei Gurte in Themenfarbe */}
      {([-0.4, 0.4] as const).map((x) => (
        <group key={x}>
          <mesh position={[x, 0.58, 0]}>
            <boxGeometry args={[0.15, 0.86, 0.76]} />
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
          <mesh position={[x, 0.83, 0.385]}>
            <boxGeometry args={[0.17, 0.11, 0.045]} />
            <meshStandardMaterial color="#facc15" roughness={0.3} metalness={0.45} />
          </mesh>
        </group>
      ))}
      {/* Tragegriff */}
      <mesh position={[0, 1.0, 0]}>
        <torusGeometry args={[0.26, 0.055, 10, 22, Math.PI]} />
        <meshStandardMaterial color={INK} roughness={0.45} metalness={0.2} />
      </mesh>
      {/* grünes Plus auf weißem Button */}
      <mesh position={[0, 0.49, 0.365]}>
        <circleGeometry args={[0.27, 28]} />
        <meshBasicMaterial color={INK} />
      </mesh>
      <mesh position={[0, 0.49, 0.37]}>
        <circleGeometry args={[0.235, 28]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <group ref={plusRef} position={[0, 0.49, 0.385]}>
        <mesh material={plusMat}>
          <boxGeometry args={[0.32, 0.105, 0.03]} />
        </mesh>
        <mesh material={plusMat}>
          <boxGeometry args={[0.105, 0.32, 0.03]} />
        </mesh>
      </group>
      {/* Füßchen */}
      {([-0.5, 0.5] as const).flatMap((x) =>
        ([-0.26, 0.26] as const).map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.075, z]}>
            <boxGeometry args={[0.16, 0.15, 0.16]} />
            <meshStandardMaterial color={INK} roughness={0.6} />
          </mesh>
        )),
      )}
      {/* Stethoskop: Schlauch + Bruststück + Ohrstücke */}
      <mesh>
        <tubeGeometry args={[tubeCurve, 28, 0.034, 8, false]} />
        <meshStandardMaterial color={INK} roughness={0.5} />
      </mesh>
      <mesh position={[0.65, 0.39, 0.44]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.055, 22]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.55} />
      </mesh>
      <mesh position={[0.65, 0.39, 0.47]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.075, 0.075, 0.02, 18]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[0.5, 1.01, 0.1]}>
        <sphereGeometry args={[0.055, 12, 10]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[0.66, 1.03, 0.14]}>
        <sphereGeometry args={[0.055, 12, 10]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.5} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Rollstuhl mit Herz-Kissen                                           */
/* ------------------------------------------------------------------ */

function Wheelchair({ color }: { color: string }) {
  const rt = useRoomRuntime();
  const focus =
    inIntroScene(rt, 3) || isQuizPhase(rt) || rt.activeHotspot === 'rollstuhl';
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const heartRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (!heartRef.current) return;
    const active = focusRef.current;
    const pulse = active
      ? 1 + 0.1 * (0.5 + 0.5 * Math.sin(t * 6))
      : 1 + 0.035 * Math.sin(t * 2.2);
    heartRef.current.scale.setScalar(pulse);
  });

  const wheelAngles = useMemo(() => [0, Math.PI / 3, (2 * Math.PI) / 3], []);

  return (
    <group>
      {/* Räder (Achse lokal x) */}
      {([-0.64, 0.64] as const).map((x) => (
        <group key={x} position={[x, 0.52, -0.08]}>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.5, 0.07, 10, 30]} />
            <meshStandardMaterial color={INK} roughness={0.6} />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.41, 0.026, 8, 26]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.35} />
          </mesh>
          {wheelAngles.map((a) => (
            <mesh key={a} rotation={[a, 0, 0]}>
              <boxGeometry args={[0.028, 0.86, 0.03]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.45} metalness={0.3} />
            </mesh>
          ))}
          <mesh position={[x > 0 ? 0.04 : -0.04, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 0.09, 16]} />
            <meshStandardMaterial color={color} roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Sitzfläche */}
      <mesh position={[0, 0.67, 0]}>
        <boxGeometry args={[1.02, 0.09, 0.86]} />
        <meshStandardMaterial color={INK} roughness={0.55} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.755, 0.01]}>
        <boxGeometry args={[0.88, 0.11, 0.72]} />
        <meshStandardMaterial color={color} roughness={0.75} />
      </mesh>
      {/* Rückenlehne */}
      <mesh position={[0, 1.2, -0.4]}>
        <boxGeometry args={[1.0, 0.86, 0.1]} />
        <meshStandardMaterial color={INK} roughness={0.55} metalness={0.2} />
      </mesh>
      <mesh position={[0, 1.2, -0.33]}>
        <boxGeometry args={[0.84, 0.7, 0.08]} />
        <meshStandardMaterial color={color} roughness={0.75} />
      </mesh>
      {/* Schiebegriffe */}
      {([-0.42, 0.42] as const).map((x) => (
        <group key={x}>
          <mesh position={[x, 1.64, -0.5]}>
            <boxGeometry args={[0.055, 0.055, 0.34]} />
            <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.45} />
          </mesh>
          <mesh position={[x, 1.65, -0.68]}>
            <boxGeometry args={[0.13, 0.075, 0.12]} />
            <meshStandardMaterial color={INK} roughness={0.65} />
          </mesh>
        </group>
      ))}
      {/* Armlehnen */}
      {([-0.57, 0.57] as const).map((x) => (
        <group key={x}>
          <mesh position={[x, 1.03, 0.0]}>
            <boxGeometry args={[0.07, 0.06, 0.74]} />
            <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.45} />
          </mesh>
          <mesh position={[x, 1.1, 0.0]}>
            <boxGeometry args={[0.16, 0.07, 0.62]} />
            <meshStandardMaterial color={CREAM} roughness={0.7} />
          </mesh>
          <mesh position={[x, 0.85, 0.26]}>
            <boxGeometry args={[0.055, 0.32, 0.055]} />
            <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.4} />
          </mesh>
        </group>
      ))}
      {/* Rahmenstreben */}
      {([-0.6, 0.6] as const).flatMap((x) =>
        ([-0.27, 0.3] as const).map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.42, z]}>
            <boxGeometry args={[0.06, 0.52, 0.06]} />
            <meshStandardMaterial color={INK} roughness={0.5} metalness={0.3} />
          </mesh>
        )),
      )}
      {/* Fußstützen + Rollen vorn */}
      {([-0.36, 0.36] as const).map((x) => (
        <group key={x}>
          <mesh position={[x, 0.22, 0.62]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.15, 0.045, 8, 20]} />
            <meshStandardMaterial color={INK} roughness={0.6} />
          </mesh>
          <mesh position={[x, 0.4, 0.54]}>
            <boxGeometry args={[0.05, 0.42, 0.05]} />
            <meshStandardMaterial color="#64748b" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh position={[x, 0.28, 0.8]}>
            <boxGeometry args={[0.26, 0.045, 0.32]} />
            <meshStandardMaterial color={INK} roughness={0.6} />
          </mesh>
          <mesh position={[x, 0.28, 0.66]}>
            <boxGeometry args={[0.05, 0.05, 0.32]} />
            <meshStandardMaterial color="#64748b" roughness={0.45} metalness={0.4} />
          </mesh>
        </group>
      ))}
      {/* Herz-Kissen auf dem Sitz */}
      <group ref={heartRef} position={[0, 1.0, 0.18]}>
        <mesh position={[-0.09, 0.07, 0]}>
          <sphereGeometry args={[0.12, 14, 12]} />
          <meshStandardMaterial color="#fb7185" roughness={0.7} />
        </mesh>
        <mesh position={[0.09, 0.07, 0]}>
          <sphereGeometry args={[0.12, 14, 12]} />
          <meshStandardMaterial color="#fb7185" roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.04, 0]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.17, 0.26, 16]} />
          <meshStandardMaterial color="#fb7185" roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Ambiente: dezente Pulsringe + kühle schwebende Partikel             */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let glowTexture: THREE.Texture | null = null;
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
  g.addColorStop(0.72, 'rgba(255,255,255,0.26)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  glowTexture = tex;
  return tex;
}

function HealthParticles({ energy }: { energy: number }) {
  const count = 32;
  const energyRef = useRef(energy);
  energyRef.current = energy;
  const data = useMemo(() => {
    const rand = mulberry32(97);
    const palette = ['#f9a8d4', '#a5f3fc', '#ffffff'].map((c) => new THREE.Color(c));
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const baseX = new Float32Array(count);
    const baseY = new Float32Array(count);
    const baseZ = new Float32Array(count);
    const phase = new Float32Array(count);
    const rate = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = -5.2 + rand() * 10.4;
      const y = 0.5 + rand() * 5.3;
      const z = -38.2 + rand() * 9.2;
      baseX[i] = x;
      baseY[i] = y;
      baseZ[i] = z;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      phase[i] = rand() * Math.PI * 2;
      rate[i] = 0.5 + rand() * 0.8;
      const col = palette[Math.floor(rand() * palette.length)] ?? palette[0]!;
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeBoundingSphere();
    return { geometry, baseX, baseY, baseZ, phase, rate, positions };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const e = Math.max(0.4, energyRef.current);
    const pos = data.geometry.attributes.position as THREE.BufferAttribute;
    const arr = data.positions;
    for (let i = 0; i < count; i++) {
      const p = data.phase[i] ?? 0;
      const r = data.rate[i] ?? 1;
      const by = data.baseY[i] ?? 0;
      const y = 0.5 + (((by - 0.5 + t * 0.2 * r * e) % 5.3) + 5.3) % 5.3;
      arr[i * 3] = (data.baseX[i] ?? 0) + Math.sin(t * 0.5 * r + p) * 0.35;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = (data.baseZ[i] ?? 0) + Math.cos(t * 0.38 * r + p) * 0.28;
    }
    pos.needsUpdate = true;
  });

  const glow = useMemo(() => getGlowTexture(), []);
  return (
    <points geometry={data.geometry} frustumCulled={false}>
      <pointsMaterial
        map={glow ?? undefined}
        size={0.2}
        vertexColors
        transparent
        opacity={0.8}
        alphaTest={0.02}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

function HealthPulse() {
  const rt = useRoomRuntime();
  const rate = inIntroScene(rt, 2)
    ? 0.9
    : inIntroScene(rt, 3)
      ? 1.0
      : inIntroScene(rt, 4)
        ? 1.15
        : isQuizPhase(rt)
          ? 1.4
          : rt.phase === 'done'
            ? 1.6
            : 0.68;
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = (t * rateRef.current) % 1;
    if (ringRef.current) {
      ringRef.current.scale.setScalar(1 + pulse * 3.1);
      ringRef.current.rotation.x = -Math.PI / 2;
    }
    if (ringMatRef.current) ringMatRef.current.opacity = (1 - pulse) * 0.4;
  });

  return (
    <group position={[0, 0.085, -33.2]}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.58, 0.67, 36]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color="#f9a8d4"
          transparent
          opacity={0.35}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.94, 1.0, 36]} />
        <meshBasicMaterial
          color={CYAN}
          transparent
          opacity={0.22}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

export function GesundheitAmbience() {
  const rt = useRoomRuntime();
  const energy = inIntroScene(rt, 2)
    ? 1.4
    : inIntroScene(rt, 3)
      ? 1.55
      : inIntroScene(rt, 4)
        ? 1.75
        : isQuizPhase(rt)
          ? 1.5
          : rt.phase === 'theses'
            ? 0.85
            : rt.phase === 'done'
              ? 1.85
              : 0.95;
  return (
    <>
      <HealthPulse />
      <HealthParticles energy={energy} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Requisiten-Gruppe                                                   */
/* ------------------------------------------------------------------ */

export function GesundheitProps({ color }: { color: string }) {
  return (
    <group>
      <HotspotTarget propKey="bett" position={[-4.65, 0, -35.7]} marker={[0.85, 2.85, -0.2]}>
        <group scale={1.45}>
          <HospitalBed color={color} />
        </group>
      </HotspotTarget>
      <HotspotTarget propKey="koffer" position={[2.4, 0, -35.4]} marker={[-0.55, 2.0, 0]}>
        <group scale={1.4}>
          <DoctorCase color={color} />
        </group>
      </HotspotTarget>
      <HotspotTarget propKey="rollstuhl" position={[3.95, 0, -33.2]} marker={[0, 2.0, 0.1]}>
        <group rotation={[0, -Math.PI / 2, 0]} scale={1.15}>
          <Wheelchair color={color} />
        </group>
      </HotspotTarget>
    </group>
  );
}
