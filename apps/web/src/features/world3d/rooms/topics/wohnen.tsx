/**
 * Themenraum „Wohnen & Mieten“ (Runde 12): Requisiten, Ambiente und Kamera-Anker.
 *
 * Requisiten aus Code-Geometrie im Comic-Look (helle Flächen, dunkle Konturen,
 * kräftige Akzente):
 * - `mietshaus` links hinten: Mietshaus mit warm beleuchteten Fenstern und
 *   „Zu vermieten“-Schild.
 * - `kran` rechts hinten: Baukran mit schwingendem Ausleger und Last.
 * - `schluessel` links vorn: großer Schlüsselbund mit Schild auf einem Podest.
 *
 * Koordinaten lokal zum Raum (x rechts, y hoch, −z tief im Raum; Leinwand bei
 * z ≈ −38.9, Raumbreite ±6). Nichts steht vor der Leinwand; alle Requisiten
 * stehen seitlich und sind über `HotspotTarget` ans Intro gekoppelt.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { FONT_INTER } from '../../Sky';
import { inIntroScene, isQuizPhase, useRoomRuntime } from '../../../room/immersion/runtime';
import { HotspotTarget } from '../shared';
import type { RoomSpec } from '../viewpoints';

export const WOHNEN_SPEC: RoomSpec = {
  quiz: 'mietshaus',
  hotspots: {
    mietshaus: { point: [-4.45, 2.35, -36.4], distance: 8.0 },
    kran: { point: [4.15, 2.7, -35.6], distance: 8.4 },
    schluessel: { point: [-4.15, 1.45, -33.4], distance: 4.8 },
  },
};

const INK = '#2b1c2e';

/* ------------------------------------------------------------------ */
/* Mietshaus                                                           */
/* ------------------------------------------------------------------ */

function Mietshaus({ color }: { color: string }) {
  const rt = useRoomRuntime();
  const litMats = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const signRef = useRef<THREE.Group | null>(null);

  const glow = inIntroScene(rt, 2)
    ? 1.85
    : isQuizPhase(rt)
      ? 1.35
      : rt.phase === 'done'
        ? 1.25
        : rt.phase === 'theses'
          ? 0.7
          : 0.92;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const quiz = isQuizPhase(rt);
    litMats.current.forEach((mat, i) => {
      if (!mat) return;
      const wave = quiz
        ? 0.5 + 0.5 * Math.sin(t * 3.4 - i * 0.72)
        : 0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.63);
      mat.emissiveIntensity = glow * (0.5 + 0.8 * wave);
    });
    if (signRef.current) signRef.current.rotation.z = Math.sin(t * 0.8) * 0.045;
  });

  const windowCols = [-0.98, -0.33, 0.33, 0.98] as const;
  const upperRows = [2.0, 2.9, 3.8] as const;
  const groundCols = [-0.98, 0.98] as const;

  return (
    <group>
      {/* Sockel */}
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[3.02, 0.2, 1.82]} />
        <meshStandardMaterial color={INK} roughness={0.65} metalness={0.15} />
      </mesh>
      {/* Fassade */}
      <mesh position={[0, 2.3, 0]}>
        <boxGeometry args={[2.8, 4.2, 1.7]} />
        <meshStandardMaterial color="#ffe0c2" roughness={0.78} metalness={0.05} />
      </mesh>
      {/* Dunkle Kanten (Comic-Kontur) */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * 1.42, 2.3, 0.87]}>
            <boxGeometry args={[0.07, 4.24, 0.07]} />
            <meshStandardMaterial color={INK} roughness={0.55} metalness={0.1} />
          </mesh>
          <mesh position={[side * 1.42, 2.3, -0.87]}>
            <boxGeometry args={[0.07, 4.24, 0.07]} />
            <meshStandardMaterial color={INK} roughness={0.55} metalness={0.1} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 4.41, 0.88]}>
        <boxGeometry args={[3.0, 0.1, 0.08]} />
        <meshStandardMaterial color={INK} roughness={0.55} metalness={0.1} />
      </mesh>

      {/* Fenster: drei Obergeschosse + Erdgeschoss */}
      {upperRows.flatMap((y, ri) =>
        windowCols.map((x, ci) => {
          const idx = ri * 4 + ci;
          const lit = idx % 5 !== 1;
          return (
            <group key={`w-${ri}-${ci}`} position={[x, y, 0.88]}>
              <mesh>
                <boxGeometry args={[0.47, 0.63, 0.09]} />
                <meshStandardMaterial color={INK} roughness={0.5} metalness={0.12} />
              </mesh>
              <mesh position={[0, 0, 0.058]}>
                <boxGeometry args={[0.34, 0.49, 0.03]} />
                <meshStandardMaterial
                  ref={(m) => {
                    litMats.current[idx] = m;
                  }}
                  color={lit ? '#ffecab' : '#31435c'}
                  emissive={lit ? '#ffbf47' : '#14283d'}
                  emissiveIntensity={lit ? 1 : 0.18}
                  roughness={0.3}
                  metalness={0.05}
                />
              </mesh>
              <mesh position={[0, 0, 0.08]}>
                <boxGeometry args={[0.032, 0.49, 0.022]} />
                <meshStandardMaterial color={INK} roughness={0.5} />
              </mesh>
              <mesh position={[0, 0.02, 0.08]}>
                <boxGeometry args={[0.34, 0.032, 0.022]} />
                <meshStandardMaterial color={INK} roughness={0.5} />
              </mesh>
            </group>
          );
        }),
      )}
      {groundCols.map((x, i) => (
        <group key={`gw-${i}`} position={[x, 1.0, 0.88]}>
          <mesh>
            <boxGeometry args={[0.52, 0.78, 0.09]} />
            <meshStandardMaterial color={INK} roughness={0.5} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0, 0.058]}>
            <boxGeometry args={[0.39, 0.63, 0.03]} />
            <meshStandardMaterial
              ref={(m) => {
                litMats.current[12 + i] = m;
              }}
              color="#ffecab"
              emissive="#ffbf47"
              emissiveIntensity={1}
              roughness={0.3}
            />
          </mesh>
          <mesh position={[0, 0, 0.08]}>
            <boxGeometry args={[0.032, 0.63, 0.022]} />
            <meshStandardMaterial color={INK} roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Haustür + Vordach */}
      <group position={[0, 0.82, 0.9]}>
        <mesh>
          <boxGeometry args={[0.68, 1.28, 0.1]} />
          <meshStandardMaterial color={INK} roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.02, 0.06]}>
          <boxGeometry args={[0.52, 1.1, 0.04]} />
          <meshStandardMaterial color="#2e6f79" roughness={0.45} metalness={0.15} />
        </mesh>
        <mesh position={[0.16, -0.05, 0.09]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.05, 10]} />
          <meshStandardMaterial color="#f6c453" metalness={0.65} roughness={0.3} />
        </mesh>
      </group>
      <mesh position={[0, 1.52, 1.08]} rotation={[0.16, 0, 0]}>
        <boxGeometry args={[0.98, 0.08, 0.34]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.49, 1.08]} rotation={[0.16, 0, 0]}>
        <boxGeometry args={[1.0, 0.045, 0.36]} />
        <meshStandardMaterial color={INK} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.07, 1.05]}>
        <boxGeometry args={[0.85, 0.14, 0.34]} />
        <meshStandardMaterial color="#c7b8ad" roughness={0.8} />
      </mesh>

      {/* „Zu vermieten“-Schild vor der Fassade */}
      <group ref={signRef} position={[0.74, 0.62, 1.06]} rotation={[-0.12, 0, -0.04]}>
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[0.86, 0.36, 0.06]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.02]}>
          <boxGeometry args={[0.76, 0.27, 0.03]} />
          <meshStandardMaterial color="#fff6e0" roughness={0.6} />
        </mesh>
        <Text
          position={[0, 0.005, 0.045]}
          font={FONT_INTER}
          fontSize={0.105}
          anchorX="center"
          anchorY="middle"
          color={INK}
        >
          ZU VERMIETEN
        </Text>
        {([-0.28, 0.28] as const).map((x) => (
          <mesh key={x} position={[x, -0.3, -0.02]}>
            <boxGeometry args={[0.055, 0.32, 0.055]} />
            <meshStandardMaterial color={INK} roughness={0.55} />
          </mesh>
        ))}
      </group>

      {/* Blumenkästen */}
      {([-0.98, 0.98] as const).map((x) => (
        <group key={x} position={[x, 1.64, 0.98]}>
          <mesh>
            <boxGeometry args={[0.52, 0.14, 0.18]} />
            <meshStandardMaterial color="#2e8f88" roughness={0.6} />
          </mesh>
          {[-0.16, 0, 0.16].map((fx, i) => (
            <mesh key={i} position={[fx, 0.11, 0.02]}>
              <sphereGeometry args={[0.075, 10, 8]} />
              <meshStandardMaterial color={i === 1 ? '#ff8fab' : '#58c27d'} roughness={0.65} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Schrägdach mit dunkler Kante und Schornstein */}
      <mesh position={[0, 4.87, 0.48]} rotation={[Math.PI / 4, 0, 0]}>
        <boxGeometry args={[3.22, 0.13, 1.42]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      <mesh position={[0, 4.87, -0.48]} rotation={[-Math.PI / 4, 0, 0]}>
        <boxGeometry args={[3.22, 0.13, 1.42]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      <mesh position={[0, 5.4, 0]}>
        <boxGeometry args={[3.28, 0.12, 0.16]} />
        <meshStandardMaterial color={INK} roughness={0.5} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <mesh key={side} position={[0, 4.46, side * 0.97]}>
          <boxGeometry args={[3.24, 0.09, 0.09]} />
          <meshStandardMaterial color={INK} roughness={0.5} />
        </mesh>
      ))}
      <group position={[0.82, 5.33, -0.18]}>
        <mesh>
          <boxGeometry args={[0.3, 0.62, 0.3]} />
          <meshStandardMaterial color="#c98b72" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.34, 0]}>
          <boxGeometry args={[0.38, 0.09, 0.38]} />
          <meshStandardMaterial color={INK} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Baukran                                                             */
/* ------------------------------------------------------------------ */

type Vec3 = [number, number, number];

function Strut({
  from,
  to,
  thickness = 0.045,
  color = INK,
}: {
  from: Vec3;
  to: Vec3;
  thickness?: number;
  color?: string;
}) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    return { position: mid.toArray() as Vec3, quaternion: q, length: len };
  }, [from, to]);

  return (
    <mesh position={position} quaternion={quaternion}>
      <boxGeometry args={[thickness, length, thickness]} />
      <meshStandardMaterial color={color} roughness={0.5} metalness={0.2} />
    </mesh>
  );
}

function Baukran({ color }: { color: string }) {
  const rt = useRoomRuntime();
  const jibRef = useRef<THREE.Group | null>(null);
  const hookRef = useRef<THREE.Group | null>(null);
  const beaconRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const craneSpeed = useRef(0.22);

  const speedTarget = inIntroScene(rt, 3)
    ? 0.62
    : isQuizPhase(rt)
      ? 0.38
      : rt.phase === 'done'
        ? 0.46
        : 0.22;

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    craneSpeed.current = THREE.MathUtils.damp(craneSpeed.current, speedTarget, 2.2, dt);
    const sway = Math.sin(t * craneSpeed.current) * 0.34;
    if (jibRef.current) jibRef.current.rotation.y = sway;
    if (hookRef.current) {
      hookRef.current.rotation.z = Math.sin(t * craneSpeed.current * 2.4 + 0.7) * 0.09;
    }
    if (beaconRef.current) {
      beaconRef.current.emissiveIntensity =
        0.7 + 1.9 * (0.5 + 0.5 * Math.sin(t * (speedTarget > 0.4 ? 14 : 8)));
    }
  });

  const mastH = 4.45;
  const legOffset = 0.25;
  const levels = [0.95, 1.75, 2.55, 3.35, 4.1] as const;

  return (
    <group>
      {/* Betonsockel + Absperrung */}
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[1.55, 0.2, 1.25]} />
        <meshStandardMaterial color="#6f7785" roughness={0.8} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.23, 0]}>
        <boxGeometry args={[0.78, 0.12, 0.78]} />
        <meshStandardMaterial color={INK} roughness={0.6} metalness={0.15} />
      </mesh>
      {/* Rot-weiße Absperrbögen am Fuß */}
      {([-0.45, 0.45] as const).map((x, i) => (
        <group key={x} position={[x, 0.5, 0.78]}>
          <mesh>
            <boxGeometry args={[0.62, 0.16, 0.07]} />
            <meshStandardMaterial color={i === 0 ? '#f5b23c' : '#fff6e0'} roughness={0.55} />
          </mesh>
          {([-0.22, 0.22] as const).map((lx) => (
            <mesh key={lx} position={[lx, -0.28, 0]}>
              <boxGeometry args={[0.06, 0.46, 0.06]} />
              <meshStandardMaterial color={INK} roughness={0.55} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Kleine Materialstapel */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-0.55 + i * 0.06, 0.3 + i * 0.11, -0.35]} rotation={[0, 0.16 * i, 0]}>
          <boxGeometry args={[0.34, 0.1, 0.22]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#d98b5f' : '#eab676'} roughness={0.72} />
        </mesh>
      ))}

      {/* Gittermast */}
      {([-1, 1] as const).flatMap((sx) =>
        ([-1, 1] as const).map((sz) => (
          <mesh key={`leg-${sx}-${sz}`} position={[sx * legOffset, 0.26 + mastH / 2, sz * legOffset]}>
            <boxGeometry args={[0.075, mastH, 0.075]} />
            <meshStandardMaterial color="#f5b23c" roughness={0.45} metalness={0.25} />
          </mesh>
        )),
      )}
      {levels.flatMap((y) => [
        <mesh key={`f-${y}`} position={[0, y, legOffset]}>
          <boxGeometry args={[legOffset * 2, 0.055, 0.055]} />
          <meshStandardMaterial color={INK} roughness={0.5} metalness={0.15} />
        </mesh>,
        <mesh key={`b-${y}`} position={[0, y, -legOffset]}>
          <boxGeometry args={[legOffset * 2, 0.055, 0.055]} />
          <meshStandardMaterial color={INK} roughness={0.5} metalness={0.15} />
        </mesh>,
        <mesh key={`l-${y}`} position={[-legOffset, y, 0]}>
          <boxGeometry args={[0.055, 0.055, legOffset * 2]} />
          <meshStandardMaterial color={INK} roughness={0.5} metalness={0.15} />
        </mesh>,
        <mesh key={`r-${y}`} position={[legOffset, y, 0]}>
          <boxGeometry args={[0.055, 0.055, legOffset * 2]} />
          <meshStandardMaterial color={INK} roughness={0.5} metalness={0.15} />
        </mesh>,
      ])}
      {levels.slice(0, 4).flatMap((y, i) => {
        const next = levels[i + 1] ?? y + 0.8;
        return [
          <Strut key={`d1-${i}`} from={[-legOffset, y, legOffset]} to={[legOffset, next, legOffset]} />,
          <Strut key={`d2-${i}`} from={[legOffset, y, legOffset]} to={[-legOffset, next, legOffset]} />,
        ];
      })}
      {/* Drehkranz + Führerhaus */}
      <mesh position={[0, 4.55, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.22, 16]} />
        <meshStandardMaterial color={INK} roughness={0.55} metalness={0.25} />
      </mesh>
      <group position={[0.02, 4.86, 0.18]}>
        <mesh>
          <boxGeometry args={[0.78, 0.56, 0.72]} />
          <meshStandardMaterial color="#2c3a4d" roughness={0.5} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.02, 0.37]}>
          <boxGeometry args={[0.5, 0.26, 0.03]} />
          <meshStandardMaterial
            color="#a9dcf5"
            emissive={color}
            emissiveIntensity={0.45}
            roughness={0.25}
            metalness={0.1}
          />
        </mesh>
        <mesh position={[0, -0.24, 0.37]}>
          <boxGeometry args={[0.58, 0.06, 0.04]} />
          <meshStandardMaterial color="#f5b23c" roughness={0.5} />
        </mesh>
      </group>

      {/* Ausleger (schwenkt gedämpft um den Mast) */}
      <group ref={jibRef} position={[0, 5.02, 0]}>
        {/* Spitze über dem Drehpunkt */}
        <mesh position={[0, 0.42, 0]}>
          <boxGeometry args={[0.22, 0.9, 0.22]} />
          <meshStandardMaterial color="#f5b23c" roughness={0.45} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.3, 0]}>
          <boxGeometry args={[0.3, 0.08, 0.3]} />
          <meshStandardMaterial color={INK} roughness={0.5} />
        </mesh>
        {/* Hauptausleger */}
        <mesh position={[-0.35, 0, 0]}>
          <boxGeometry args={[3.3, 0.2, 0.24]} />
          <meshStandardMaterial color="#f5b23c" roughness={0.45} metalness={0.25} />
        </mesh>
        <mesh position={[-0.35, -0.13, 0]}>
          <boxGeometry args={[3.24, 0.06, 0.28]} />
          <meshStandardMaterial color={INK} roughness={0.5} />
        </mesh>
        {[-1.72, -1.12, -0.52, 0.08, 0.68].map((x) => (
          <mesh key={x} position={[x, 0.04, 0]}>
            <boxGeometry args={[0.055, 0.3, 0.28]} />
            <meshStandardMaterial color={INK} roughness={0.5} metalness={0.15} />
          </mesh>
        ))}
        <Strut from={[0, 0.84, 0]} to={[-1.85, 0.05, 0]} thickness={0.035} color={INK} />
        <Strut from={[0, 0.84, 0]} to={[1.2, 0.05, 0]} thickness={0.035} color={INK} />
        {/* Gegengewicht */}
        <mesh position={[1.02, -0.2, 0]}>
          <boxGeometry args={[0.56, 0.44, 0.52]} />
          <meshStandardMaterial color="#596579" roughness={0.65} metalness={0.15} />
        </mesh>
        <mesh position={[1.02, -0.1, 0]}>
          <boxGeometry args={[0.58, 0.08, 0.54]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
        {/* Warnleuchte an der Spitze */}
        <mesh position={[0, 0.96, 0]}>
          <sphereGeometry args={[0.11, 12, 10]} />
          <meshStandardMaterial
            ref={beaconRef}
            color="#ff7b7b"
            emissive="#ff3b3b"
            emissiveIntensity={1.2}
            roughness={0.35}
          />
        </mesh>
        {/* Laufkatze + Seil + schwingende Last */}
        <group position={[-1.32, -0.18, 0]}>
          <mesh>
            <boxGeometry args={[0.34, 0.16, 0.36]} />
            <meshStandardMaterial color="#394457" roughness={0.5} metalness={0.2} />
          </mesh>
        </group>
        <group ref={hookRef} position={[-1.32, -0.12, 0]}>
          <mesh position={[0, -0.68, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 1.36, 8]} />
            <meshStandardMaterial color={INK} roughness={0.5} />
          </mesh>
          <mesh position={[0, -1.38, 0]}>
            <torusGeometry args={[0.13, 0.035, 8, 18, Math.PI * 1.5]} />
            <meshStandardMaterial color="#f5b23c" metalness={0.55} roughness={0.35} />
          </mesh>
          {/* Schwebende Fertigbauteile */}
          <group position={[0, -1.74, 0]}>
            <mesh>
              <boxGeometry args={[0.82, 0.16, 0.3]} />
              <meshStandardMaterial color={color} roughness={0.5} />
            </mesh>
            <mesh position={[0, -0.13, 0]}>
              <boxGeometry args={[0.86, 0.07, 0.34]} />
              <meshStandardMaterial color={INK} roughness={0.5} />
            </mesh>
            <mesh position={[-0.22, 0.14, 0]}>
              <boxGeometry args={[0.06, 0.2, 0.06]} />
              <meshStandardMaterial color={INK} roughness={0.5} />
            </mesh>
            <mesh position={[0.22, 0.14, 0]}>
              <boxGeometry args={[0.06, 0.2, 0.06]} />
              <meshStandardMaterial color={INK} roughness={0.5} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Schlüsselbund mit „Zu vermieten“-Schild                             */
/* ------------------------------------------------------------------ */

function Schluessel({ color }: { color: string }) {
  const rt = useRoomRuntime();
  const ringRef = useRef<THREE.Group | null>(null);
  const glintRef = useRef<THREE.Mesh | null>(null);
  const glintMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const active = inIntroScene(rt, 4) || isQuizPhase(rt) || rt.activeHotspot === 'schluessel';

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const speed = active ? 2.4 : 0.85;
    if (ringRef.current) {
      ringRef.current.rotation.z = Math.sin(t * speed) * (active ? 0.1 : 0.04);
      ringRef.current.rotation.y = Math.sin(t * speed * 0.7 + 0.6) * (active ? 0.2 : 0.1);
    }
    if (glintRef.current && glintMatRef.current) {
      const cycle = (t * (active ? 0.6 : 0.24)) % 1;
      const angle = Math.PI * 0.15 + cycle * Math.PI * 0.7;
      glintRef.current.position.x = Math.cos(angle) * 0.43;
      glintRef.current.position.y = Math.sin(angle) * 0.43;
      glintMatRef.current.opacity = Math.sin(cycle * Math.PI) * (active ? 0.9 : 0.38);
    }
  });

  return (
    <group>
      {/* Podest */}
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[1.5, 0.2, 1.1]} />
        <meshStandardMaterial color={INK} roughness={0.6} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.21, 0.56]}>
        <boxGeometry args={[1.38, 0.05, 0.06]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      {/* Säule */}
      <mesh position={[0, 0.82, 0]}>
        <boxGeometry args={[0.5, 1.24, 0.42]} />
        <meshStandardMaterial color="#ffe0c2" roughness={0.7} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <mesh key={side} position={[side * 0.265, 0.82, 0.09]}>
          <boxGeometry args={[0.055, 1.24, 0.26]} />
          <meshStandardMaterial color={INK} roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0, 1.48, 0]}>
        <boxGeometry args={[0.62, 0.12, 0.52]} />
        <meshStandardMaterial color={INK} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.56, 0]}>
        <boxGeometry args={[0.5, 0.06, 0.42]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      {/* Rückwand als Schlüsselbrett */}
      <mesh position={[0, 1.98, -0.2]}>
        <boxGeometry args={[1.0, 1.05, 0.1]} />
        <meshStandardMaterial color={INK} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.98, -0.14]}>
        <boxGeometry args={[0.88, 0.94, 0.04]} />
        <meshStandardMaterial color="#2e6f79" roughness={0.55} />
      </mesh>
      {/* Haken */}
      <mesh position={[0, 2.34, -0.06]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.035, 0.035, 0.36, 8]} />
        <meshStandardMaterial color="#f6c453" metalness={0.65} roughness={0.3} />
      </mesh>

      {/* Schwingender Schlüsselring mit zwei Schlüsseln */}
      <group ref={ringRef} position={[0, 1.95, 0.02]}>
        <mesh position={[0, 0, -0.03]}>
          <torusGeometry args={[0.44, 0.075, 10, 36]} />
          <meshStandardMaterial color={INK} roughness={0.55} />
        </mesh>
        <mesh>
          <torusGeometry args={[0.4, 0.055, 10, 36]} />
          <meshStandardMaterial
            color="#f6c453"
            metalness={0.68}
            roughness={0.28}
            emissive="#a9690a"
            emissiveIntensity={0.18}
          />
        </mesh>
        {/* Glanzpunkt wandert über den Ring */}
        <mesh ref={glintRef} position={[0.34, 0.22, 0.055]}>
          <sphereGeometry args={[0.075, 10, 8]} />
          <meshBasicMaterial
            ref={glintMatRef}
            color="#fff8dc"
            transparent
            opacity={0.6}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        {/* Schlüssel 1 (Messing) */}
        <group position={[-0.1, -0.2, 0.04]} rotation={[0, 0, -0.3]}>
          <mesh position={[0, -0.38, 0]}>
            <boxGeometry args={[0.09, 0.66, 0.055]} />
            <meshStandardMaterial color="#e7edf5" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <torusGeometry args={[0.13, 0.035, 8, 22]} />
            <meshStandardMaterial color="#e7edf5" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[0.1, -0.62, 0]}>
            <boxGeometry args={[0.13, 0.07, 0.06]} />
            <meshStandardMaterial color="#e7edf5" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[0.14, -0.48, 0]}>
            <boxGeometry args={[0.08, 0.06, 0.06]} />
            <meshStandardMaterial color="#e7edf5" metalness={0.65} roughness={0.3} />
          </mesh>
        </group>
        {/* Schlüssel 2 (Gold) */}
        <group position={[0.13, -0.2, 0.06]} rotation={[0, 0, 0.36]}>
          <mesh position={[0, -0.36, 0]}>
            <boxGeometry args={[0.09, 0.62, 0.055]} />
            <meshStandardMaterial color="#f6c453" metalness={0.68} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <torusGeometry args={[0.12, 0.034, 8, 22]} />
            <meshStandardMaterial color="#f6c453" metalness={0.68} roughness={0.3} />
          </mesh>
          <mesh position={[0.1, -0.58, 0]}>
            <boxGeometry args={[0.12, 0.065, 0.06]} />
            <meshStandardMaterial color="#f6c453" metalness={0.68} roughness={0.3} />
          </mesh>
          <mesh position={[0.14, -0.45, 0]}>
            <boxGeometry args={[0.075, 0.055, 0.06]} />
            <meshStandardMaterial color="#f6c453" metalness={0.68} roughness={0.3} />
          </mesh>
        </group>
      </group>

      {/* „Zu vermieten“-Schild hängt vor dem Sockel */}
      <group position={[0, 1.1, 0.46]} rotation={[-0.06, 0, 0.02]}>
        {([-0.27, 0.27] as const).map((x) => (
          <mesh key={x} position={[x, 0.27, 0]}>
            <boxGeometry args={[0.025, 0.26, 0.025]} />
            <meshStandardMaterial color={INK} roughness={0.5} />
          </mesh>
        ))}
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[0.94, 0.38, 0.06]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.025]}>
          <boxGeometry args={[0.82, 0.28, 0.03]} />
          <meshStandardMaterial color="#fff6e0" roughness={0.6} />
        </mesh>
        <Text
          position={[0, 0.005, 0.05]}
          font={FONT_INTER}
          fontSize={0.115}
          anchorX="center"
          anchorY="middle"
          color={INK}
        >
          ZU VERMIETEN
        </Text>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Ambiente: warme Staub-/Fensterlicht-Partikel + sanfter Bodenlicht-Schein */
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

let moteTexture: THREE.Texture | null = null;

function getMoteTexture(): THREE.Texture | null {
  if (moteTexture) return moteTexture;
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.72, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  moteTexture = tex;
  return tex;
}

function WarmMotes({ energy }: { energy: number }) {
  const energyRef = useRef(energy);
  energyRef.current = energy;
  const count = 40;

  const data = useMemo(() => {
    const rand = mulberry32(67);
    const palette = ['#ffd27d', '#ff9fb2', '#fff1c9'].map((c) => new THREE.Color(c));
    const positions = new Float32Array(count * 3);
    const colorArray = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const rate = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const bx = -5.2 + rand() * 10.4;
      const by = 0.4 + rand() * 5.4;
      const bz = -38.2 + rand() * 9.2;
      base[i * 3] = bx;
      base[i * 3 + 1] = by;
      base[i * 3 + 2] = bz;
      positions[i * 3] = bx;
      positions[i * 3 + 1] = by;
      positions[i * 3 + 2] = bz;
      phase[i] = rand() * Math.PI * 2;
      rate[i] = 0.55 + rand() * 0.75;
      const col = palette[Math.floor(rand() * palette.length)] ?? palette[0]!;
      colorArray[i * 3] = col.r;
      colorArray[i * 3 + 1] = col.g;
      colorArray[i * 3 + 2] = col.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
    geometry.computeBoundingSphere();
    return { geometry, base, phase, rate, positions };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const e = Math.max(0.3, energyRef.current);
    const pos = data.geometry.attributes.position as THREE.BufferAttribute;
    const arr = data.positions;
    for (let i = 0; i < count; i++) {
      const bx = data.base[i * 3] ?? 0;
      const by = data.base[i * 3 + 1] ?? 0;
      const bz = data.base[i * 3 + 2] ?? 0;
      const p = data.phase[i] ?? 0;
      const r = data.rate[i] ?? 1;
      arr[i * 3] = bx + Math.sin(t * 0.28 * e * r + p) * 0.42;
      arr[i * 3 + 1] = by + Math.sin(t * 0.4 * e * r + p * 1.4) * 0.28;
      arr[i * 3 + 2] = bz + Math.cos(t * 0.24 * e * r + p * 0.8) * 0.36;
    }
    pos.needsUpdate = true;
  });

  const glow = useMemo(() => getMoteTexture(), []);

  return (
    <points geometry={data.geometry} frustumCulled={false}>
      <pointsMaterial
        map={glow ?? undefined}
        size={0.21}
        vertexColors
        transparent
        opacity={0.85}
        alphaTest={0.02}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

export function WohnenAmbience() {
  const rt = useRoomRuntime();
  const energy = inIntroScene(rt, 2) || inIntroScene(rt, 4)
    ? 1.7
    : isQuizPhase(rt)
      ? 1.5
      : rt.phase === 'done'
        ? 1.85
        : rt.phase === 'theses'
          ? 0.85
          : 1.05;
  const floorGlowRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame((state) => {
    if (!floorGlowRef.current) return;
    const bright = inIntroScene(rt, 2) || isQuizPhase(rt);
    floorGlowRef.current.opacity =
      (bright ? 0.26 : 0.15) + Math.sin(state.clock.elapsedTime * 1.4) * 0.04;
  });

  return (
    <>
      <WarmMotes energy={energy} />
      <mesh position={[-3.7, 0.225, -34.9]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.9, 2.2]} />
        <meshBasicMaterial
          ref={floorGlowRef}
          color="#ffd27d"
          transparent
          opacity={0.18}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </>
  );
}

export function WohnenProps({ color }: { color: string }) {
  return (
    <group>
      <HotspotTarget propKey="mietshaus" position={[-4.45, 0, -36.4]} marker={[0.5, 5.45, 0]}>
        <Mietshaus color={color} />
      </HotspotTarget>
      <HotspotTarget propKey="kran" position={[4.15, 0, -35.6]} marker={[-0.9, 5.7, 0]}>
        <Baukran color={color} />
      </HotspotTarget>
      <HotspotTarget propKey="schluessel" position={[-4.15, 0, -33.4]} marker={[0, 2.72, 0]}>
        <Schluessel color={color} />
      </HotspotTarget>
      {/* Bodenleiste in Themenfarbe */}
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial color={color} transparent opacity={0.55} />
      </mesh>
    </group>
  );
}
