import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { FONT_FRAUNCES } from './Sky';
import { inIntroScene, isQuizPhase, useRoomRuntime } from '../room/immersion/runtime';
import { HotspotTarget } from './rooms/shared';
import { WohnenProps } from './rooms/topics/wohnen';
import { GesundheitProps } from './rooms/topics/gesundheit';
import { EuropaProps } from './rooms/topics/europa';

export type PropVariant =
  | 'klima'
  | 'wirtschaft'
  | 'migration'
  | 'rente'
  | 'digitales'
  | 'sicherheit'
  | 'wohnen'
  | 'gesundheit'
  | 'europa'
  | 'generic';

export function propVariantForTopic(topicId: string): PropVariant {
  const id = topicId.toLowerCase();
  // Runde 12: neue Räume zuerst – „gesundheit“ landete sonst bei den Renten-Requisiten.
  if (/(wohnen|wohnung|miete|housing|bauen)/.test(id)) return 'wohnen';
  if (/(gesundheit|health|pflege|kranken)/.test(id)) return 'gesundheit';
  if (/(europa|europe|aussen|außen|foreign)/.test(id)) return 'europa';
  if (/(klima|climate|energie|energy|umwelt)/.test(id)) return 'klima';
  if (/(wirtschaft|econom|finanz|steuer|finance)/.test(id)) return 'wirtschaft';
  if (/(migration|flucht|zuwander|integration)/.test(id)) return 'migration';
  if (/(rente|sozial|pension)/.test(id)) return 'rente';
  if (/(digital|bildung|education|techno)/.test(id)) return 'digitales';
  if (/(sicherheit|security|verteidigung|defence|defense|milit)/.test(id)) return 'sicherheit';
  return 'generic';
}

type Vec3 = [number, number, number];

/** Dünner Balken zwischen zwei Punkten (für Gitter- und Stahlkonstruktionen). */
function Beam({
  from,
  to,
  thickness = 0.055,
  color = '#8b98ad',
  metalness = 0.45,
  roughness = 0.42,
}: {
  from: Vec3;
  to: Vec3;
  thickness?: number;
  color?: string;
  metalness?: number;
  roughness?: number;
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
      <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Klima & Energie                                                     */
/* ------------------------------------------------------------------ */

function WindTurbine({
  position,
  scale = 1,
  speedRef,
}: {
  position: Vec3;
  scale?: number;
  /** Rotorgeschwindigkeit in rad/s (wird von der Raum-Inszenierung gesteuert) */
  speedRef?: { current: number };
}) {
  const rotorRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (rotorRef.current) rotorRef.current.rotation.z += Math.min(0.25, delta) * (speedRef?.current ?? 1.35);
  });
  return (
    <group position={position} scale={scale}>
      {/* Fundament */}
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.6, 20]} />
        <meshStandardMaterial color="#1d2433" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.22, 0.27, 0.2, 14]} />
        <meshStandardMaterial color="#cfd8e3" roughness={0.55} metalness={0.15} />
      </mesh>
      {/* Turm */}
      <mesh position={[0, 1.72, 0]}>
        <cylinderGeometry args={[0.08, 0.17, 3.24, 12]} />
        <meshStandardMaterial color="#e6edf4" roughness={0.55} metalness={0.15} />
      </mesh>
      {/* Gondel */}
      <mesh position={[0, 3.34, 0.06]}>
        <boxGeometry args={[0.28, 0.22, 0.58]} />
        <meshStandardMaterial color="#cfd8e3" roughness={0.5} metalness={0.2} />
      </mesh>
      {/* Rotor */}
      <group ref={rotorRef} position={[0, 3.34, 0.4]}>
        <mesh>
          <sphereGeometry args={[0.16, 12, 10]} />
          <meshStandardMaterial color="#f5f8fb" roughness={0.4} />
        </mesh>
        {[0, 1, 2].map((i) => {
          const a = (i * Math.PI * 2) / 3 + 0.35;
          return (
            <group key={i} rotation={[0, 0, a]}>
              <mesh position={[0, 0.82, 0]}>
                <boxGeometry args={[0.12, 1.58, 0.035]} />
                <meshStandardMaterial color="#f3f7fb" roughness={0.4} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

function Strommast({ position, beacon = 1 }: { position: Vec3; beacon?: number }) {
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const beaconSpeedRef = useRef(beacon);
  beaconSpeedRef.current = beacon;
  useFrame((state) => {
    if (beaconMatRef.current) {
      const t = state.clock.elapsedTime;
      beaconMatRef.current.emissiveIntensity =
        1.15 + 0.85 * (0.5 + 0.5 * Math.sin(t * 2.2 * beaconSpeedRef.current));
    }
  });
  const H = 3.35;
  const bx = 0.46;
  const bz = 0.4;
  const tx = 0.11;
  const tz = 0.11;
  const halfX = (y: number) => bx - (bx - tx) * (y / H);
  const halfZ = (y: number) => bz - (bz - tz) * (y / H);
  const ringHeights = [1.15, 2.35];
  const ringBeams = useMemo(() => {
    const beams: { key: string; from: Vec3; to: Vec3 }[] = [];
    for (const y of ringHeights) {
      const wx = halfX(y);
      const wz = halfZ(y);
      beams.push(
        { key: `r-${y}-f`, from: [-wx, y, wz], to: [wx, y, wz] },
        { key: `r-${y}-b`, from: [-wx, y, -wz], to: [wx, y, -wz] },
        { key: `r-${y}-l`, from: [-wx, y, -wz], to: [-wx, y, wz] },
        { key: `r-${y}-r`, from: [wx, y, -wz], to: [wx, y, wz] },
      );
    }
    // Diagonale Verstrebungen auf der Vorderseite
    for (let i = 0; i < ringHeights.length - 1; i++) {
      const y1 = ringHeights[i] ?? 0;
      const y2 = ringHeights[i + 1] ?? H;
      const w1 = halfX(y1);
      const w2 = halfX(y2);
      const z1 = halfZ(y1);
      const z2 = halfZ(y2);
      beams.push(
        { key: `d-${i}-a`, from: [-w1, y1, z1], to: [w2, y2, z2] },
        { key: `d-${i}-b`, from: [w1, y1, z1], to: [-w2, y2, z2] },
      );
    }
    return beams;
    // halfX/halfZ sind reine Funktionen der Konstanten oben.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const insulators: { position: Vec3; height: number }[] = [
    { position: [-1.02, 2.18, 0], height: 0.26 },
    { position: [1.02, 2.18, 0], height: 0.26 },
    { position: [-0.8, 2.63, 0], height: 0.23 },
    { position: [0.8, 2.63, 0], height: 0.23 },
  ];
  return (
    <group position={position}>
      {/* Betonsockel */}
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[1.1, 0.16, 1.0]} />
        <meshStandardMaterial color="#374151" roughness={0.85} metalness={0.1} />
      </mesh>
      {/* Vier schräge Stahlbeine */}
      {([-1, 1] as const).flatMap((sx) =>
        ([-1, 1] as const).map((sz) => (
          <Beam
            key={`leg-${sx}-${sz}`}
            from={[sx * bx, 0.14, sz * bz]}
            to={[sx * tx, H, sz * tz]}
            thickness={0.065}
          />
        )),
      )}
      {ringBeams.map((b) => (
        <Beam key={b.key} from={b.from} to={b.to} thickness={0.045} />
      ))}
      {/* Querträger */}
      <mesh position={[0, 2.31, 0]}>
        <boxGeometry args={[2.24, 0.085, 0.085]} />
        <meshStandardMaterial color="#8b98ad" metalness={0.45} roughness={0.42} />
      </mesh>
      <mesh position={[0, 2.76, 0]}>
        <boxGeometry args={[1.72, 0.075, 0.075]} />
        <meshStandardMaterial color="#8b98ad" metalness={0.45} roughness={0.42} />
      </mesh>
      {/* Isolatoren */}
      {insulators.map((ins, i) => (
        <mesh key={i} position={ins.position}>
          <cylinderGeometry args={[0.055, 0.055, ins.height, 10]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.35} metalness={0.15} />
        </mesh>
      ))}
      {/* Mastspitze + rotes Warnlicht */}
      <mesh position={[0, 3.45, 0]}>
        <cylinderGeometry args={[0.045, 0.065, 0.24, 8]} />
        <meshStandardMaterial color="#8b98ad" metalness={0.45} roughness={0.42} />
      </mesh>
      <mesh position={[0, 3.64, 0]}>
        <sphereGeometry args={[0.1, 12, 10]} />
        <meshStandardMaterial
          ref={beaconMatRef}
          color="#f87171"
          emissive="#ef4444"
          emissiveIntensity={1.6}
          roughness={0.35}
        />
      </mesh>
    </group>
  );
}

function SolarPanel({ position, glow = 0.35 }: { position: Vec3; glow?: number }) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const glowRef = useRef(glow);
  glowRef.current = glow;
  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.emissiveIntensity = THREE.MathUtils.damp(
        matRef.current.emissiveIntensity,
        glowRef.current,
        3.2,
        Math.min(0.25, delta),
      );
    }
  });
  return (
    <group position={position}>
      {/* Ständer */}
      {([-0.62, 0.62] as const).map((x) => (
        <mesh key={x} position={[x, 0.49, 0]}>
          <boxGeometry args={[0.08, 0.98, 0.08]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 1.01, 0]}>
        <boxGeometry args={[1.5, 0.06, 0.1]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.07, 0.44]}>
        <boxGeometry args={[0.08, 0.14, 0.08]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Schräg gestelltes Modul */}
      <group position={[0, 1.08, 0]} rotation={[-0.62, 0.22, 0]}>
        <mesh>
          <boxGeometry args={[1.75, 0.07, 1.15]} />
          <meshStandardMaterial
            ref={matRef}
            color="#14365f"
            emissive="#1e5aa8"
            emissiveIntensity={0.35}
            metalness={0.4}
            roughness={0.3}
          />
        </mesh>
        {[-0.28, 0, 0.28].map((z) => (
          <mesh key={`z-${z}`} position={[0, 0.041, z]}>
            <boxGeometry args={[1.65, 0.012, 0.025]} />
            <meshBasicMaterial color="#7cc4ff" transparent opacity={0.6} />
          </mesh>
        ))}
        {[-0.55, 0, 0.55].map((x) => (
          <mesh key={`x-${x}`} position={[x, 0.041, 0]}>
            <boxGeometry args={[0.025, 0.012, 1.05]} />
            <meshBasicMaterial color="#7cc4ff" transparent opacity={0.5} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function KlimaProps() {
  const rt = useRoomRuntime();
  const windSpeed = useRef(1.35);
  const windTarget = inIntroScene(rt, 2)
    ? 4.2
    : inIntroScene(rt, 3)
      ? 2.1
      : inIntroScene(rt, 4)
        ? 3.0
        : inIntroScene(rt, 1)
          ? 1.75
          : isQuizPhase(rt)
            ? 2.7
            : rt.phase === 'theses'
              ? 1.0
              : rt.phase === 'weight'
                ? 1.2
                : rt.phase === 'done'
                  ? 2.4
                  : 1.35;
  const stripRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stripOpacity = useRef(0.55);
  const stripTarget = inIntroScene(rt, 2) || inIntroScene(rt, 4) || isQuizPhase(rt) ? 0.92 : 0.55;

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    windSpeed.current = THREE.MathUtils.damp(windSpeed.current, windTarget, 2.2, dt);
    stripOpacity.current = THREE.MathUtils.damp(stripOpacity.current, stripTarget, 4, dt);
    if (stripRef.current) {
      stripRef.current.opacity = stripOpacity.current + Math.sin(state.clock.elapsedTime * 2.4) * 0.08;
    }
  });

  const solarGlow = inIntroScene(rt, 3)
    ? 1.55
    : inIntroScene(rt, 2)
      ? 0.95
      : isQuizPhase(rt)
        ? 0.9
        : rt.phase === 'theses'
          ? 0.5
          : rt.phase === 'done'
            ? 1.3
            : 0.45;
  const beaconSpeed = inIntroScene(rt, 4) ? 2.6 : inIntroScene(rt, 2) ? 1.4 : isQuizPhase(rt) ? 2.0 : 1;

  return (
    <group>
      <HotspotTarget propKey="wind" position={[-4.35, 0, -35.2]} marker={[0.8, 4.25, 0]}>
        <WindTurbine position={[0, 0, 0]} speedRef={windSpeed} />
      </HotspotTarget>
      <WindTurbine position={[4.45, 0, -36.3]} scale={0.78} speedRef={windSpeed} />
      <HotspotTarget propKey="solar" position={[4.35, 0, -32.6]} marker={[-0.7, 2.45, 0]}>
        <SolarPanel position={[0, 0, 0]} glow={solarGlow} />
      </HotspotTarget>
      <HotspotTarget propKey="grid" position={[-4.6, 0, -32.3]} marker={[0.7, 4.15, 0]}>
        <Strommast position={[0, 0, 0]} beacon={beaconSpeed} />
      </HotspotTarget>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial ref={stripRef} color="#3ddc97" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Wirtschaft & Steuern                                                */
/* ------------------------------------------------------------------ */

const COIN_HEIGHT = 0.13;

function CoinStack({ position, count }: { position: Vec3; count: number }) {
  return (
    <group position={position}>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} position={[0, COIN_HEIGHT / 2 + i * COIN_HEIGHT, 0]} rotation={[0, i * 0.42, 0]}>
          <cylinderGeometry args={[0.35, 0.35, COIN_HEIGHT, 22]} />
          <meshStandardMaterial
            color={i === count - 1 ? '#fbbf24' : '#eab308'}
            metalness={0.55}
            roughness={0.32}
            emissive="#a16207"
            emissiveIntensity={0.12}
          />
        </mesh>
      ))}
      {/* leicht abgesetzte obere Prägung */}
      <mesh position={[0, count * COIN_HEIGHT + 0.002, 0]}>
        <cylinderGeometry args={[0.27, 0.27, 0.008, 22]} />
        <meshStandardMaterial color="#fde68a" metalness={0.55} roughness={0.3} emissive="#b8860b" emissiveIntensity={0.12} />
      </mesh>
    </group>
  );
}

function EuroCoinSculpture({
  position,
  coinRef,
}: {
  position: Vec3;
  coinRef?: { current: THREE.Group | null };
}) {
  return (
    <group position={position}>
      {/* Sockel */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.48, 0.58, 0.24, 24]} />
        <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.72, 0]}>
        <cylinderGeometry args={[0.11, 0.15, 0.96, 14]} />
        <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Münze */}
      <group ref={coinRef} position={[0, 1.86, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.64, 0.64, 0.14, 36]} />
          <meshStandardMaterial
            color="#eab308"
            metalness={0.6}
            roughness={0.28}
            emissive="#a16207"
            emissiveIntensity={0.18}
          />
        </mesh>
        <mesh>
          <torusGeometry args={[0.65, 0.075, 10, 44]} />
          <meshStandardMaterial
            color="#f5c542"
            metalness={0.6}
            roughness={0.3}
            emissive="#b8860b"
            emissiveIntensity={0.22}
          />
        </mesh>
        <mesh position={[0, 0, 0.075]}>
          <torusGeometry args={[0.53, 0.022, 8, 40]} />
          <meshStandardMaterial color="#b8860b" metalness={0.55} roughness={0.35} />
        </mesh>
        <Text
          position={[0, 0.01, 0.095]}
          font={FONT_FRAUNCES}
          fontSize={0.78}
          anchorX="center"
          anchorY="middle"
          color="#4a3205"
        >
          €
        </Text>
      </group>
    </group>
  );
}

const BAR_HEIGHTS = [0.7, 1.1, 0.55, 1.65, 2.05];

function WirtschaftProps() {
  const rt = useRoomRuntime();
  const barRefs = useRef<Array<THREE.Mesh | null>>([]);
  const barMats = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const barLevel = useRef<number[]>([0.8, 0.8, 0.8, 0.8, 0.8]);
  const barSceneTime = useRef(0);
  const sceneKey = `${rt.phase}:${rt.sceneIndex}`;
  const prevSceneKey = useRef(sceneKey);
  const coinRefs = useRef<Array<THREE.Group | null>>([]);
  const euroCoinRef = useRef<THREE.Group | null>(null);
  const stripRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stripOpacity = useRef(0.55);

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    if (prevSceneKey.current !== sceneKey) {
      prevSceneKey.current = sceneKey;
      barSceneTime.current = 0;
    }
    barSceneTime.current += dt;

    const chartActive = inIntroScene(rt, 2);
    BAR_HEIGHTS.forEach((h, i) => {
      const mesh = barRefs.current[i];
      if (!mesh) return;
      let target: number;
      if (chartActive) {
        const local = Math.max(0, Math.min(1, (barSceneTime.current - i * 0.12) / 0.55));
        const eased = 1 - Math.pow(1 - local, 3);
        const overshoot = 1 + Math.sin(local * Math.PI) * 0.08;
        target = 0.18 + 0.82 * eased * overshoot;
      } else {
        target =
          inIntroScene(rt, 3)
            ? 0.9
            : rt.phase === 'theses'
              ? 0.66
              : rt.phase === 'done'
                ? 1.05
                : 0.78;
      }
      const next = THREE.MathUtils.damp(barLevel.current[i] ?? 0.8, target, 5, dt);
      barLevel.current[i] = next;
      mesh.scale.y = next;
      mesh.position.y = 0.18 + (h * next) / 2;
      const mat = barMats.current[i];
      if (mat) {
        const glow = chartActive ? 0.65 : isQuizPhase(rt) ? 0.42 : inIntroScene(rt, 3) ? 0.34 : 0.2;
        mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, glow, 4, dt);
      }
    });

    const bounceAmp = inIntroScene(rt, 4)
      ? 0.11
      : isQuizPhase(rt)
        ? 0.05
        : inIntroScene(rt, 3)
          ? 0.065
          : 0.015;
    const bounceSpeed = inIntroScene(rt, 4) ? 8.5 : isQuizPhase(rt) ? 5 : 3.4;
    coinRefs.current.forEach((g, i) => {
      if (!g) return;
      g.position.y = Math.abs(Math.sin(t * bounceSpeed + i * 1.4)) * bounceAmp;
    });

    if (euroCoinRef.current) {
      const spin = inIntroScene(rt, 3) ? 1.7 : isQuizPhase(rt) ? 1.0 : rt.activeHotspot === 'euro' ? 2.0 : 0.35;
      euroCoinRef.current.rotation.y += dt * spin;
    }

    stripOpacity.current = THREE.MathUtils.damp(
      stripOpacity.current,
      inIntroScene(rt, 2) || inIntroScene(rt, 4) || isQuizPhase(rt) ? 0.9 : 0.55,
      4,
      dt,
    );
    if (stripRef.current) stripRef.current.opacity = stripOpacity.current + Math.sin(t * 2.4) * 0.08;
  });

  const coinStacks: Array<{ position: Vec3; count: number }> = [
    { position: [0.65, 0, 0], count: 6 },
    { position: [1.4, 0, 0.18], count: 4 },
    { position: [1.0, 0, 0.62], count: 3 },
  ];

  return (
    <group>
      {/* Münzstapel */}
      <HotspotTarget propKey="coins" position={[3.1, 0, -35.2]} marker={[0.9, 1.7, 0.25]}>
        {coinStacks.map((cfg, i) => (
          <group
            key={i}
            ref={(el) => {
              coinRefs.current[i] = el;
            }}
          >
            <CoinStack position={cfg.position} count={cfg.count} />
          </group>
        ))}
        {/* Eine flach liegende Münze */}
        <mesh position={[0.22, 0.045, 0.95]} rotation={[0, 0.4, 0]}>
          <cylinderGeometry args={[0.27, 0.27, 0.09, 22]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.55} roughness={0.32} emissive="#a16207" emissiveIntensity={0.12} />
        </mesh>
        {/* An einen Stapel gelehnte Münze */}
        <mesh position={[0.28, 0.34, 0.35]} rotation={[Math.PI / 2 - 0.22, 0.32, 0]}>
          <cylinderGeometry args={[0.34, 0.34, 0.1, 22]} />
          <meshStandardMaterial color="#facc15" metalness={0.55} roughness={0.32} emissive="#a16207" emissiveIntensity={0.12} />
        </mesh>
      </HotspotTarget>
      {/* Balkendiagramm-Skulptur */}
      <HotspotTarget propKey="chart" position={[-4.5, 0, -35.2]} marker={[0.7, 2.85, 0]}>
        <mesh position={[0, 0.09, 0]}>
          <boxGeometry args={[2.5, 0.18, 1.25]} />
          <meshStandardMaterial color="#2b2416" roughness={0.6} metalness={0.2} />
        </mesh>
        {BAR_HEIGHTS.map((h, i) => (
          <mesh
            key={i}
            ref={(el) => {
              barRefs.current[i] = el;
            }}
            position={[-0.92 + i * 0.46, 0.18 + h / 2, 0]}
          >
            <boxGeometry args={[0.34, h, 0.6]} />
            <meshStandardMaterial
              ref={(el) => {
                barMats.current[i] = el;
              }}
              color={i % 2 === 0 ? '#f59e0b' : '#b45309'}
              emissive="#f59e0b"
              emissiveIntensity={0.22}
              roughness={0.42}
              metalness={0.25}
            />
          </mesh>
        ))}
      </HotspotTarget>
      {/* Große Euro-Münze als Skulptur */}
      <HotspotTarget propKey="euro" position={[4.8, 0, -36.9]} marker={[-0.7, 3.05, 0]}>
        <EuroCoinSculpture position={[0, 0, 0]} coinRef={euroCoinRef} />
      </HotspotTarget>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial ref={stripRef} color="#f59e0b" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Migration                                                           */
/* ------------------------------------------------------------------ */

function ArrowBoard({
  direction,
  position,
  color,
  boardRef,
}: {
  direction: -1 | 1;
  position: Vec3;
  color: string;
  boardRef?: { current: THREE.Group | null };
}) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    const d = direction;
    const pts: [number, number][] = [
      [-0.14 * d, -0.19],
      [0.58 * d, -0.19],
      [0.92 * d, 0],
      [0.58 * d, 0.19],
      [-0.14 * d, 0.19],
    ];
    const [first, ...rest] = pts;
    if (first) shape.moveTo(first[0], first[1]);
    for (const [x, y] of rest) shape.lineTo(x, y);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.07,
      bevelEnabled: false,
      curveSegments: 4,
    });
    geo.translate(0, 0, -0.035);
    return geo;
  }, [direction]);

  return (
    <group ref={boardRef} position={position}>
      <mesh geometry={geometry}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.12} roughness={0.5} metalness={0.15} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Wegweiser({ position }: { position: Vec3 }) {
  const rt = useRoomRuntime();
  const boardARef = useRef<THREE.Group | null>(null);
  const boardBRef = useRef<THREE.Group | null>(null);
  const openRef = useRef(0.3);
  const swayRef = useRef(0.16);

  // Schilder klappen je nach Phase auf/zu und wiegen sich neutral (keine Richtungs-Wertung):
  // Intro-Szenen zu Asylzahlen (2/3) und Quiz: weit geöffnet; Einordnung (4): stärkeres Wiegen.
  const openTarget =
    inIntroScene(rt, 2) || inIntroScene(rt, 3)
      ? 1
      : isQuizPhase(rt)
        ? 0.82
        : inIntroScene(rt, 4)
          ? 0.6
          : rt.phase === 'done'
            ? 0.9
            : 0.3;
  const swayTarget =
    inIntroScene(rt, 4)
      ? 0.42
      : rt.activeHotspot === 'board'
        ? 0.48
        : isQuizPhase(rt)
          ? 0.26
          : 0.16;

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    openRef.current = THREE.MathUtils.damp(openRef.current, openTarget, 3, dt);
    swayRef.current = THREE.MathUtils.damp(swayRef.current, swayTarget, 3, dt);
    const folded = (1 - openRef.current) * 1.15;
    const sway = swayRef.current;
    if (boardARef.current) boardARef.current.rotation.y = folded + Math.sin(t * 1.4) * sway;
    if (boardBRef.current) boardBRef.current.rotation.y = -folded - Math.sin(t * 1.4 + 0.7) * sway;
  });

  return (
    <group position={position}>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.22, 0.28, 0.08, 16]} />
        <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, 1.55, 0]}>
        <cylinderGeometry args={[0.07, 0.095, 3.02, 12]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.45} />
      </mesh>
      <mesh position={[0, 3.1, 0]}>
        <sphereGeometry args={[0.11, 12, 10]} />
        <meshStandardMaterial color="#f0abfc" metalness={0.35} roughness={0.4} emissive="#c026d3" emissiveIntensity={0.2} />
      </mesh>
      <ArrowBoard direction={1} position={[0, 2.62, 0.09]} color="#f0abfc" boardRef={boardARef} />
      <ArrowBoard direction={-1} position={[0, 2.08, 0.09]} color="#c026d3" boardRef={boardBRef} />
    </group>
  );
}

function MigrationProps() {
  const rt = useRoomRuntime();
  const globeSpinRef = useRef<THREE.Group | null>(null);
  const globeSpeed = useRef(0.18);
  const suitcaseRef = useRef<THREE.Group | null>(null);
  const stripRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stripOpacity = useRef(0.55);

  const globeTarget = inIntroScene(rt, 3)
    ? 1.25
    : inIntroScene(rt, 2)
      ? 0.55
      : isQuizPhase(rt)
        ? 0.85
        : rt.phase === 'theses'
          ? 0.2
          : rt.phase === 'done'
            ? 1.6
            : 0.18;

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    globeSpeed.current = THREE.MathUtils.damp(globeSpeed.current, globeTarget, 2.5, dt);
    if (globeSpinRef.current) globeSpinRef.current.rotation.y += dt * globeSpeed.current;
    if (suitcaseRef.current) {
      const travel = inIntroScene(rt, 2) || isQuizPhase(rt) || rt.activeHotspot === 'suitcase';
      suitcaseRef.current.rotation.z = travel ? Math.sin(t * (isQuizPhase(rt) ? 5 : 3.2)) * 0.045 : 0;
      suitcaseRef.current.position.y = travel ? Math.abs(Math.sin(t * 3.6)) * 0.05 : 0;
    }
    stripOpacity.current = THREE.MathUtils.damp(
      stripOpacity.current,
      inIntroScene(rt, 3) || isQuizPhase(rt) ? 0.9 : 0.55,
      4,
      dt,
    );
    if (stripRef.current) stripRef.current.opacity = stripOpacity.current + Math.sin(t * 2.2) * 0.08;
  });

  return (
    <group>
      {/* Weltkugel */}
      <HotspotTarget propKey="globe" position={[-4.25, 0, -36.2]} marker={[0.6, 3.95, 0]}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.72, 0.84, 0.32, 22]} />
          <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.73, 0.03, 8, 32]} />
          <meshStandardMaterial color="#e879f9" roughness={0.4} metalness={0.35} emissive="#a21caf" emissiveIntensity={0.2} />
        </mesh>
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[0.11, 0.16, 1.25, 12]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
        </mesh>
        <group position={[0, 2.15, 0]} rotation={[0, 0, 0.32]}>
          <group ref={globeSpinRef}>
            <mesh>
              <sphereGeometry args={[1.08, 28, 20]} />
              <meshStandardMaterial color="#1d4ed8" roughness={0.35} metalness={0.15} emissive="#1e40af" emissiveIntensity={0.28} />
            </mesh>
            <mesh>
              <sphereGeometry args={[1.095, 16, 12]} />
              <meshBasicMaterial color="#93c5fd" wireframe transparent opacity={0.28} />
            </mesh>
            {/* Andeutung von Landmassen */}
            <mesh position={[0.45, 0.35, 0.85]} scale={[0.5, 0.38, 0.25]}>
              <sphereGeometry args={[0.6, 12, 10]} />
              <meshStandardMaterial color="#4ade80" emissive="#16a34a" emissiveIntensity={0.2} roughness={0.6} />
            </mesh>
            <mesh position={[-0.5, -0.15, 0.78]} scale={[0.42, 0.55, 0.22]}>
              <sphereGeometry args={[0.55, 12, 10]} />
              <meshStandardMaterial color="#4ade80" emissive="#16a34a" emissiveIntensity={0.2} roughness={0.6} />
            </mesh>
            <mesh position={[-0.2, 0.58, 0.74]} scale={[0.35, 0.26, 0.2]}>
              <sphereGeometry args={[0.45, 10, 8]} />
              <meshStandardMaterial color="#4ade80" emissive="#16a34a" emissiveIntensity={0.2} roughness={0.6} />
            </mesh>
            <mesh rotation={[Math.PI / 2.6, 0.3, 0]}>
              <torusGeometry args={[1.28, 0.035, 6, 44]} />
              <meshStandardMaterial color="#f0abfc" metalness={0.6} roughness={0.35} emissive="#c026d3" emissiveIntensity={0.4} />
            </mesh>
          </group>
        </group>
      </HotspotTarget>
      {/* Koffer */}
      <HotspotTarget propKey="suitcase" position={[4.35, 0, -35.4]} marker={[-0.5, 2.35, 0]}>
        <group ref={suitcaseRef}>
          <mesh position={[0, 0.47, 0]}>
            <boxGeometry args={[1.6, 0.94, 0.62]} />
            <meshStandardMaterial color="#86198f" roughness={0.55} metalness={0.12} />
          </mesh>
          {([-0.35, 0.35] as const).map((x) => (
            <mesh key={x} position={[x, 0.47, 0.32]}>
              <boxGeometry args={[0.09, 0.94, 0.04]} />
              <meshStandardMaterial color="#f0abfc" roughness={0.5} />
            </mesh>
          ))}
          {/* aufgesetzter kleiner Koffer */}
          <group position={[0.08, 1.29, 0.02]} rotation={[0, 0.28, 0]}>
            <mesh>
              <boxGeometry args={[1.25, 0.68, 0.52]} />
              <meshStandardMaterial color="#a21caf" roughness={0.5} metalness={0.14} />
            </mesh>
            <mesh position={[0, 0.34, 0]}>
              <torusGeometry args={[0.2, 0.045, 8, 16, Math.PI]} />
              <meshStandardMaterial color="#f0abfc" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0, 0.27]}>
              <boxGeometry args={[1.05, 0.07, 0.03]} />
              <meshStandardMaterial color="#e879f9" roughness={0.45} />
            </mesh>
          </group>
        </group>
      </HotspotTarget>
      {/* Wegweiser */}
      <HotspotTarget propKey="board" position={[-4.55, 0, -32.5]} marker={[0.55, 3.75, 0]}>
        <Wegweiser position={[0, 0, 0]} />
      </HotspotTarget>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial ref={stripRef} color="#c026d3" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Rente & Soziales                                                    */
/* ------------------------------------------------------------------ */

function BigClock({ position }: { position: Vec3 }) {
  // position ist der Bodenpunkt unter der Uhr; das Ziffernblatt sitzt auf y = 2.95.
  const rt = useRoomRuntime();
  const hourRef = useRef<THREE.Group | null>(null);
  const minuteRef = useRef<THREE.Group | null>(null);
  const rimMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const minuteAngle = useRef(0);
  const hourAngle = useRef(0);
  const speedRef = useRef(0.12);
  const speedTarget = inIntroScene(rt, 3)
    ? 2.2
    : inIntroScene(rt, 2)
      ? 0.55
      : inIntroScene(rt, 4)
        ? 0.12
        : isQuizPhase(rt)
          ? 0.95
          : rt.phase === 'theses'
            ? 0.08
            : rt.phase === 'done'
              ? 2.6
              : 0.12;

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    speedRef.current = THREE.MathUtils.damp(speedRef.current, speedTarget, 2.2, dt);
    minuteAngle.current += dt * speedRef.current;
    hourAngle.current += (dt * speedRef.current) / 12;
    if (hourRef.current) hourRef.current.rotation.z = 0.96 + hourAngle.current;
    if (minuteRef.current) minuteRef.current.rotation.z = -1.05 + minuteAngle.current;
    if (rimMatRef.current) {
      const target = 0.25 + 0.24 * (0.5 + 0.5 * Math.sin(t * (1.5 + speedRef.current * 1.4)));
      rimMatRef.current.emissiveIntensity = THREE.MathUtils.damp(
        rimMatRef.current.emissiveIntensity,
        target,
        4,
        dt,
      );
    }
  });

  return (
    <group position={position}>
      {/* Sockel */}
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.52, 0.68, 0.28, 22]} />
        <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.25} />
      </mesh>
      {/* Pfosten hinter dem Ziffernblatt */}
      <mesh position={[0, 1.14, -0.16]}>
        <cylinderGeometry args={[0.11, 0.16, 1.74, 14]} />
        <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.34, 0.42, 0.12, 20]} />
        <meshStandardMaterial color="#334155" metalness={0.45} roughness={0.4} />
      </mesh>
      {/* Uhr selbst */}
      <group position={[0, 2.95, 0]}>
        <mesh>
          <torusGeometry args={[1.03, 0.14, 10, 44]} />
          <meshStandardMaterial
            ref={rimMatRef}
            color="#e2c275"
            metalness={0.65}
            roughness={0.32}
            emissive="#b8860b"
            emissiveIntensity={0.25}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.02]}>
          <cylinderGeometry args={[0.96, 0.96, 0.14, 40]} />
          <meshStandardMaterial color="#0d1628" roughness={0.45} metalness={0.2} />
        </mesh>
        {/* Stundenmarken */}
        {Array.from({ length: 12 }, (_, i) => {
          const major = i % 3 === 0;
          return (
            <group key={i} rotation={[0, 0, (-i * Math.PI) / 6]}>
              <mesh position={[0, major ? 0.78 : 0.8, 0.075]}>
                <boxGeometry args={[major ? 0.075 : 0.035, major ? 0.22 : 0.11, 0.02]} />
                <meshBasicMaterial color={major ? '#f5c542' : '#cbd5e1'} />
              </mesh>
            </group>
          );
        })}
        {/* Zeiger (10:10) – laufen je nach Phase/Intro-Szene */}
        <group ref={hourRef} position={[0, 0, 0.095]} rotation={[0, 0, 0.96]}>
          <mesh position={[0, 0.17, 0]}>
            <boxGeometry args={[0.085, 0.46, 0.025]} />
            <meshStandardMaterial color="#f3f5fa" emissive="#cbd5e1" emissiveIntensity={0.35} />
          </mesh>
        </group>
        <group ref={minuteRef} position={[0, 0, 0.115]} rotation={[0, 0, -1.05]}>
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[0.055, 0.7, 0.025]} />
            <meshStandardMaterial color="#ffffff" emissive="#cbd5e1" emissiveIntensity={0.4} />
          </mesh>
        </group>
        <mesh position={[0, 0, 0.135]}>
          <sphereGeometry args={[0.09, 12, 10]} />
          <meshStandardMaterial color="#f5c542" emissive="#f5c542" emissiveIntensity={0.7} metalness={0.5} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

function GenerationStairs({ position }: { position: Vec3 }) {
  const rt = useRoomRuntime();
  const stepMats = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const figureRefs = useRef<Array<THREE.Group | null>>([]);
  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    const waveActive = inIntroScene(rt, 2) || inIntroScene(rt, 3) || isQuizPhase(rt);
    const speed = inIntroScene(rt, 3) ? 5.5 : isQuizPhase(rt) ? 4 : 2.2;
    stepMats.current.forEach((mat, i) => {
      if (!mat) return;
      const wave = 0.5 + 0.5 * Math.sin(t * speed - i * 0.9);
      const target = waveActive ? 0.12 + wave * 0.55 : 0.08;
      mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, target, 4, dt);
    });
    figureRefs.current.forEach((fig, i) => {
      if (!fig) return;
      const hop =
        inIntroScene(rt, 3) || isQuizPhase(rt)
          ? Math.abs(Math.sin(t * 3.2 + i * 0.7)) * 0.09
          : inIntroScene(rt, 4)
            ? (0.5 + 0.5 * Math.sin(t * 1.6 + i)) * 0.04
            : 0.015 * Math.sin(t * 1.2 + i);
      fig.position.y = hop;
    });
  });

  return (
    <group position={position}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[i * 0.66, 0.11 * (i + 1), 0]}>
          <boxGeometry args={[0.64, 0.22 * (i + 1), 1.15]} />
          <meshStandardMaterial
            ref={(el) => {
              stepMats.current[i] = el;
            }}
            color={i % 2 === 0 ? '#1e3a8a' : '#2563eb'}
            emissive={i % 2 === 0 ? '#3b82f6' : '#60a5fa'}
            emissiveIntensity={0.08}
            roughness={0.55}
            metalness={0.15}
          />
        </mesh>
      ))}
      {[
        { i: 0, h: 0.46, color: '#bfdbfe' },
        { i: 1, h: 0.62, color: '#93c5fd' },
        { i: 2, h: 0.78, color: '#60a5fa' },
        { i: 3, h: 0.96, color: '#f5c542' },
      ].map((f, idx) => {
        const baseY = 0.22 * (f.i + 1);
        const x = f.i * 0.66 + 0.15;
        return (
          <group key={idx} position={[x, baseY, 0.05]}>
            <group
              ref={(el) => {
                figureRefs.current[idx] = el;
              }}
            >
              <mesh position={[0, f.h * 0.5, 0]}>
                <cylinderGeometry args={[0.13, 0.2, f.h, 12]} />
                <meshStandardMaterial color={f.color} roughness={0.5} emissive={f.color} emissiveIntensity={0.18} />
              </mesh>
              <mesh position={[0, f.h + 0.16, 0]}>
                <sphereGeometry args={[0.17, 12, 10]} />
                <meshStandardMaterial color="#f1e3c8" roughness={0.55} />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
}

function PiggyBank({ position }: { position: Vec3 }) {
  const rt = useRoomRuntime();
  const groupRef = useRef<THREE.Group | null>(null);
  const coinRef = useRef<THREE.Mesh | null>(null);
  const active =
    inIntroScene(rt, 4) || rt.activeHotspot === 'piggy' || isQuizPhase(rt);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      groupRef.current.rotation.z = Math.sin(t * (active ? 4 : 1.3)) * (active ? 0.05 : 0.015);
    }
    if (coinRef.current) {
      const cycle = (t * (active ? 0.85 : 0.32)) % 1;
      coinRef.current.position.y = 1.32 - cycle * 0.5;
      coinRef.current.rotation.z = cycle * 2.4;
      coinRef.current.visible = active || cycle < 0.42;
    }
  });

  return (
    <group position={position}>
      <group ref={groupRef}>
        {/* Füße */}
        {([
          [-0.24, 0.16],
          [0.24, 0.16],
          [-0.24, -0.16],
          [0.24, -0.16],
        ] as const).map(([x, z], i) => (
          <mesh key={i} position={[x, 0.09, z]}>
            <cylinderGeometry args={[0.09, 0.1, 0.18, 10]} />
            <meshStandardMaterial color="#d98a9c" roughness={0.55} />
          </mesh>
        ))}
        {/* Körper */}
        <mesh position={[0, 0.55, 0]} scale={[1.15, 0.82, 0.9]}>
          <sphereGeometry args={[0.46, 22, 16]} />
          <meshStandardMaterial color="#f2a7b5" roughness={0.5} metalness={0.05} />
        </mesh>
        {/* Rüssel */}
        <mesh position={[0, 0.5, 0.47]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.17, 0.17, 0.16, 18]} />
          <meshStandardMaterial color="#f6bcc7" roughness={0.45} />
        </mesh>
        {([-0.06, 0.06] as const).map((x) => (
          <mesh key={x} position={[x, 0.5, 0.56]}>
            <sphereGeometry args={[0.028, 8, 6]} />
            <meshStandardMaterial color="#7a3b49" roughness={0.6} />
          </mesh>
        ))}
        {/* Ohren */}
        {([-1, 1] as const).map((side) => (
          <mesh key={side} position={[side * 0.25, 0.94, 0.06]} rotation={[0, 0, side * -0.35]}>
            <coneGeometry args={[0.12, 0.22, 10]} />
            <meshStandardMaterial color="#f2a7b5" roughness={0.5} />
          </mesh>
        ))}
        {/* Augen */}
        {([-1, 1] as const).map((side) => (
          <mesh key={side} position={[side * 0.19, 0.67, 0.4]}>
            <sphereGeometry args={[0.045, 10, 8]} />
            <meshStandardMaterial color="#1a140e" roughness={0.4} />
          </mesh>
        ))}
        {/* Einwurfschlitz */}
        <mesh position={[0, 0.94, 0.04]}>
          <boxGeometry args={[0.24, 0.03, 0.08]} />
          <meshStandardMaterial color="#5a2635" roughness={0.5} />
        </mesh>
        {/* Schwanz */}
        <mesh position={[-0.48, 0.58, -0.08]} rotation={[0, 0, 0.9]}>
          <torusGeometry args={[0.09, 0.024, 8, 16]} />
          <meshStandardMaterial color="#e18fa0" roughness={0.5} />
        </mesh>
      </group>
      {/* fallende Münze */}
      <mesh ref={coinRef} position={[0, 1.32, 0.04]} rotation={[0.1, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.03, 18]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.55} roughness={0.3} emissive="#a16207" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

function RenteProps() {
  const stripRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stripOpacity = useRef(0.55);
  const rt = useRoomRuntime();
  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    stripOpacity.current = THREE.MathUtils.damp(
      stripOpacity.current,
      inIntroScene(rt, 2) || inIntroScene(rt, 3) || isQuizPhase(rt) ? 0.9 : 0.55,
      4,
      dt,
    );
    if (stripRef.current) stripRef.current.opacity = stripOpacity.current + Math.sin(state.clock.elapsedTime * 2.1) * 0.08;
  });

  return (
    <group>
      <HotspotTarget propKey="clock" position={[-4.25, 0, -36.1]} marker={[0.65, 4.45, 0]}>
        <BigClock position={[0, 0, 0]} />
      </HotspotTarget>
      <HotspotTarget propKey="stairs" position={[3.15, 0, -35.5]} marker={[0.55, 2.05, 0]}>
        <GenerationStairs position={[0, 0, 0]} />
      </HotspotTarget>
      <HotspotTarget propKey="piggy" position={[-2.55, 0, -34.0]} marker={[0, 1.75, 0]}>
        <PiggyBank position={[0, 0, 0]} />
      </HotspotTarget>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial ref={stripRef} color="#3b82f6" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Digitalisierung & Bildung                                           */
/* ------------------------------------------------------------------ */

function ServerRacks({ position }: { position: Vec3 }) {
  const rt = useRoomRuntime();
  const ledMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const speedTarget = inIntroScene(rt, 2)
    ? 5.5
    : inIntroScene(rt, 3)
      ? 2.6
      : isQuizPhase(rt)
        ? 3.4
        : rt.phase === 'theses'
          ? 2.0
          : rt.phase === 'done'
            ? 5
            : 1.8;
  const speedRef = useRef(speedTarget);
  speedRef.current = speedTarget;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const sp = speedRef.current;
    ledMats.current.forEach((mat, i) => {
      if (!mat) return;
      const phase = i * 0.73;
      const chase = 0.5 + 0.5 * Math.sin(t * sp + phase + Math.sin(t * sp * 0.37 + i) * 1.2);
      mat.opacity = 0.3 + 0.7 * chase;
    });
  });

  return (
    <group position={position}>
      {([-0.66, 0.66] as const).map((x, ri) => (
        <group key={ri} position={[x, 0, 0]}>
          {/* Sockel */}
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[1.22, 0.12, 0.86]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.35} />
          </mesh>
          {/* Rack */}
          <mesh position={[0, 1.38, 0]}>
            <boxGeometry args={[1.16, 2.52, 0.8]} />
            <meshStandardMaterial color="#0b1222" roughness={0.4} metalness={0.45} />
          </mesh>
          {/* Dunstabzug / Krone */}
          <mesh position={[0, 2.69, 0]}>
            <boxGeometry args={[1.22, 0.1, 0.86]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
          </mesh>
          {Array.from({ length: 8 }, (_, r) => (
            <group key={r} position={[0, 0.32 + r * 0.29, 0.42]}>
              <mesh>
                <boxGeometry args={[0.95, 0.17, 0.05]} />
                <meshStandardMaterial color="#111c30" roughness={0.5} metalness={0.3} />
              </mesh>
              <mesh position={[-0.32, 0, 0.035]}>
                <boxGeometry args={[0.09, 0.05, 0.03]} />
                <meshBasicMaterial
                  ref={(el) => {
                    ledMats.current[ri * 16 + r * 2] = el;
                  }}
                  color={r % 3 === 0 ? '#34d399' : '#22d3ee'}
                  transparent
                  opacity={0.8}
                />
              </mesh>
              <mesh position={[-0.17, 0, 0.035]}>
                <boxGeometry args={[0.09, 0.05, 0.03]} />
                <meshBasicMaterial
                  ref={(el) => {
                    ledMats.current[ri * 16 + r * 2 + 1] = el;
                  }}
                  color={r % 2 === 0 ? '#38bdf8' : '#a5f3fc'}
                  transparent
                  opacity={0.8}
                />
              </mesh>
              <mesh position={[0.26, 0, 0.035]}>
                <boxGeometry args={[0.28, 0.025, 0.03]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.65} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {/* Kabelkanal oben zwischen den Racks */}
      <mesh position={[0, 2.78, -0.12]}>
        <boxGeometry args={[2.35, 0.08, 0.26]} />
        <meshStandardMaterial color="#1e293b" metalness={0.45} roughness={0.45} />
      </mesh>
    </group>
  );
}

function ComputerDesk({ position }: { position: Vec3 }) {
  const rt = useRoomRuntime();
  const topY = 0.82;
  const monitorX = -0.12;
  const monitorZ = -0.22;
  const monitorY = 1.55;
  const screenW = 1.46;
  const screenH = 0.82;
  const screenZ = monitorZ + 0.048;
  const chartMode = inIntroScene(rt, 3);

  const screenMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const codeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const cursorRef = useRef<THREE.Mesh | null>(null);
  const barsGroupRef = useRef<THREE.Group | null>(null);
  const barRefs = useRef<Array<THREE.Mesh | null>>([]);
  const barTime = useRef(0);
  const prevChart = useRef(chartMode);
  const screenGlow = useRef(0.55);

  const screenTarget = inIntroScene(rt, 2)
    ? 1.25
    : inIntroScene(rt, 3)
      ? 1.0
      : isQuizPhase(rt)
        ? 0.85
        : rt.phase === 'theses'
          ? 0.62
          : rt.phase === 'done'
            ? 1.2
            : 0.65;
  const screenTargetRef = useRef(screenTarget);
  screenTargetRef.current = screenTarget;

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    if (prevChart.current !== chartMode) {
      prevChart.current = chartMode;
      barTime.current = 0;
    }
    barTime.current += dt;

    screenGlow.current = THREE.MathUtils.damp(screenGlow.current, screenTargetRef.current, 3.5, dt);
    if (screenMatRef.current) {
      screenMatRef.current.emissiveIntensity = screenGlow.current + Math.sin(t * 2.6) * 0.05;
    }

    // Code-Zeilen tippen; im Diagramm-Modus (PISA-Szene) einklappen
    codeRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      const shoot = chartMode ? 0.02 : 1;
      mesh.scale.y = THREE.MathUtils.damp(mesh.scale.y, shoot, 6, dt);
      if (!chartMode) {
        const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * (isQuizPhase(rt) ? 3.2 : 2.1) + i * 0.9));
        mesh.scale.x = pulse;
      }
    });

    // Cursor blinken
    if (cursorRef.current) {
      const visible = !chartMode && Math.sin(t * (isQuizPhase(rt) ? 8 : 5.5)) > -0.2;
      cursorRef.current.scale.y = THREE.MathUtils.damp(cursorRef.current.scale.y, visible ? 1 : 0.01, 12, dt);
    }

    // Balkendiagramm auf dem Monitor
    if (barsGroupRef.current) {
      barsGroupRef.current.visible = chartMode || barTime.current < 0.4;
    }
    barRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      const h = [0.26, 0.54, 0.4, 0.66][i] ?? 0.4;
      let level = 0;
      if (chartMode) {
        const local = Math.max(0, Math.min(1, (barTime.current - i * 0.12) / 0.5));
        level = (1 - Math.pow(1 - local, 3)) * h;
      }
      mesh.scale.y = THREE.MathUtils.damp(mesh.scale.y, Math.max(0.001, level), 8, dt);
      mesh.position.y = 1.22 + mesh.scale.y / 2;
    });
  });

  const codeLines: { width: number; y: number; color: string }[] = [
    { width: 0.46, y: 1.78, color: '#67e8f9' },
    { width: 0.7, y: 1.67, color: '#a5f3fc' },
    { width: 0.58, y: 1.56, color: '#67e8f9' },
    { width: 0.78, y: 1.45, color: '#bae6fd' },
    { width: 0.38, y: 1.34, color: '#67e8f9' },
  ];
  const chartBars = [0.26, 0.54, 0.4, 0.66];

  return (
    <group position={position}>
      {/* Tischplatte */}
      <mesh position={[0, 0.78, 0]}>
        <boxGeometry args={[2.45, 0.08, 1.1]} />
        <meshStandardMaterial color="#1b2538" roughness={0.55} metalness={0.25} />
      </mesh>
      {/* Kante in Themenfarbe */}
      <mesh position={[0, 0.78, 0.552]}>
        <boxGeometry args={[2.3, 0.025, 0.012]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.55} />
      </mesh>
      {/* Beine */}
      {([-1.12, 1.12] as const).flatMap((x) =>
        ([-0.46, 0.46] as const).map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.37, z]}>
            <boxGeometry args={[0.07, 0.74, 0.07]} />
            <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.45} />
          </mesh>
        )),
      )}
      {/* Schubladenschrank unter der rechten Tischseite */}
      <group position={[0.86, 0, 0]}>
        <mesh position={[0, 0.36, 0]}>
          <boxGeometry args={[0.58, 0.72, 0.78]} />
          <meshStandardMaterial color="#162033" roughness={0.55} metalness={0.25} />
        </mesh>
        {[0.22, 0.52].map((y) => (
          <group key={y}>
            <mesh position={[0, y, 0.4]}>
              <boxGeometry args={[0.52, 0.25, 0.03]} />
              <meshStandardMaterial color="#243044" roughness={0.5} metalness={0.3} />
            </mesh>
            <mesh position={[0, y + 0.05, 0.425]}>
              <boxGeometry args={[0.2, 0.03, 0.03]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.35} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Monitor */}
      <mesh position={[monitorX, monitorY, monitorZ]}>
        <boxGeometry args={[screenW + 0.16, screenH + 0.16, 0.075]} />
        <meshStandardMaterial color="#0b1222" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Leuchtender Bildschirm (zeigt nach vorne, +z) */}
      <mesh position={[monitorX, monitorY, screenZ]}>
        <boxGeometry args={[screenW, screenH, 0.02]} />
        <meshStandardMaterial
          ref={screenMatRef}
          color="#082032"
          emissive="#0891b2"
          emissiveIntensity={0.55}
          roughness={0.25}
          metalness={0.1}
        />
      </mesh>
      {/* Code-Editor-Oberfläche */}
      <mesh position={[monitorX - 0.54, monitorY, screenZ + 0.012]}>
        <boxGeometry args={[0.24, screenH - 0.16, 0.006]} />
        <meshBasicMaterial color="#0e4f63" />
      </mesh>
      <mesh position={[monitorX, monitorY + 0.325, screenZ + 0.012]}>
        <boxGeometry args={[screenW - 0.16, 0.065, 0.006]} />
        <meshBasicMaterial color="#155e75" />
      </mesh>
      <mesh position={[monitorX + screenW / 2 - 0.16, monitorY + 0.325, screenZ + 0.018]}>
        <boxGeometry args={[0.045, 0.045, 0.006]} />
        <meshBasicMaterial color="#34d399" />
      </mesh>
      {codeLines.map((line, i) => (
        <mesh
          key={i}
          ref={(el) => {
            codeRefs.current[i] = el;
          }}
          position={[monitorX - 0.28 + line.width / 2, line.y, screenZ + 0.013]}
        >
          <boxGeometry args={[line.width, 0.045, 0.006]} />
          <meshBasicMaterial color={line.color} />
        </mesh>
      ))}
      {/* Blinkender Cursor */}
      <mesh
        ref={cursorRef}
        position={[monitorX + 0.38, 1.34, screenZ + 0.014]}
      >
        <boxGeometry args={[0.06, 0.055, 0.006]} />
        <meshBasicMaterial color="#f0fdfa" />
      </mesh>
      {/* Diagramm-Modus (z. B. PISA-Szene): wachsende Balken auf dem Bildschirm */}
      <group ref={barsGroupRef} visible={false}>
        {chartBars.map((h, i) => (
          <mesh
            key={i}
            ref={(el) => {
              barRefs.current[i] = el;
            }}
            position={[monitorX - 0.4 + i * 0.27, 1.22 + h / 2, screenZ + 0.015]}
            scale={[1, 0.001, 1]}
          >
            <boxGeometry args={[0.16, 1, 0.008]} />
            <meshBasicMaterial color={i % 2 === 0 ? '#67e8f9' : '#fbbf24'} />
          </mesh>
        ))}
      </group>
      {/* Monitorfuß */}
      <mesh position={[monitorX, topY + 0.02, monitorZ - 0.05]} scale={[1.55, 1, 0.9]}>
        <cylinderGeometry args={[0.18, 0.22, 0.036, 22]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[monitorX, topY + 0.17, monitorZ - 0.05]}>
        <boxGeometry args={[0.14, 0.3, 0.08]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Tastatur */}
      <group position={[-0.1, topY + 0.0175, 0.22]}>
        <mesh>
          <boxGeometry args={[1.08, 0.035, 0.32]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.023, 0]}>
          <boxGeometry args={[1.0, 0.012, 0.26]} />
          <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.2} />
        </mesh>
        {[-0.15, -0.05, 0.05, 0.15].map((z) => (
          <mesh key={z} position={[0, 0.033, z]}>
            <boxGeometry args={[0.93, 0.012, 0.055]} />
            <meshStandardMaterial color="#64748b" roughness={0.45} metalness={0.15} />
          </mesh>
        ))}
      </group>
      {/* Maus + Mauspad */}
      <mesh position={[0.66, topY + 0.004, 0.2]}>
        <boxGeometry args={[0.4, 0.008, 0.44]} />
        <meshStandardMaterial color="#0f2a3a" roughness={0.6} metalness={0.15} />
      </mesh>
      <mesh position={[0.66, topY + 0.05, 0.2]} scale={[0.075, 0.042, 0.115]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.25} />
      </mesh>
      <mesh position={[0.66, topY + 0.089, 0.17]}>
        <boxGeometry args={[0.016, 0.012, 0.05]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.4} roughness={0.35} />
      </mesh>
      {/* Kaffeetasse */}
      <HotspotTarget propKey="coffee" position={[-0.98, topY, -0.18]} marker={[0, 0.55, 0]}>
        <mesh position={[0, 0.055, 0]}>
          <cylinderGeometry args={[0.065, 0.055, 0.11, 16]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.45} metalness={0.1} />
        </mesh>
        <mesh position={[0.068, 0.055, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <torusGeometry args={[0.04, 0.011, 6, 14, Math.PI]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.45} metalness={0.1} />
        </mesh>
        <mesh position={[0, 0.112, 0]}>
          <cylinderGeometry args={[0.052, 0.052, 0.006, 16]} />
          <meshStandardMaterial color="#5b3a1f" roughness={0.35} metalness={0.05} />
        </mesh>
      </HotspotTarget>
    </group>
  );
}

function DigitalesProps() {
  const rt = useRoomRuntime();
  const packetRef = useRef<THREE.Mesh | null>(null);
  const lineMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stripRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stripOpacity = useRef(0.55);

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    if (packetRef.current) {
      const cycle = (t * (isQuizPhase(rt) ? 0.55 : 0.34)) % 1;
      packetRef.current.position.z = -34.6 + cycle * 4.0;
    }
    if (lineMatRef.current) lineMatRef.current.opacity = 0.42 + Math.sin(t * 3) * 0.14;
    stripOpacity.current = THREE.MathUtils.damp(
      stripOpacity.current,
      inIntroScene(rt, 2) || isQuizPhase(rt) ? 0.9 : 0.55,
      4,
      dt,
    );
    if (stripRef.current) stripRef.current.opacity = stripOpacity.current + Math.sin(t * 2.3) * 0.08;
  });

  return (
    <group>
      <HotspotTarget propKey="servers" position={[-4.45, 0, -35.7]} marker={[0.6, 3.35, 0]}>
        <ServerRacks position={[0, 0, 0]} />
      </HotspotTarget>
      <HotspotTarget propKey="monitor" position={[4.0, 0, -35.4]} marker={[-0.4, 2.3, -0.22]}>
        <ComputerDesk position={[0, 0, 0]} />
      </HotspotTarget>
      {/* Leuchtende Datenlinie auf dem Boden zum Tisch */}
      <mesh position={[4.35, 0.065, -32.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.1, 4.2]} />
        <meshBasicMaterial
          ref={lineMatRef}
          color="#22d3ee"
          transparent
          opacity={0.45}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* Wanderndes Datenpaket auf der Bodenlinie */}
      <mesh ref={packetRef} position={[4.35, 0.09, -34.6]}>
        <boxGeometry args={[0.16, 0.035, 0.34]} />
        <meshBasicMaterial color="#a5f3fc" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial ref={stripRef} color="#06b6d4" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Sicherheit & Verteidigung                                           */
/* ------------------------------------------------------------------ */

function ShieldMonument({ position }: { position: Vec3 }) {
  const rt = useRoomRuntime();
  const shieldGroupRef = useRef<THREE.Group | null>(null);
  const shieldMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const glintRef = useRef<THREE.Mesh | null>(null);
  const glintMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const active = inIntroScene(rt, 4) || rt.activeHotspot === 'shield';

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    if (shieldMatRef.current) {
      const target = active ? 0.72 + 0.26 * Math.sin(t * 4.2) : 0.22 + 0.06 * Math.sin(t * 1.4);
      shieldMatRef.current.emissiveIntensity = THREE.MathUtils.damp(
        shieldMatRef.current.emissiveIntensity,
        target,
        4,
        dt,
      );
    }
    if (shieldGroupRef.current) {
      shieldGroupRef.current.rotation.y = Math.sin(t * 0.7) * 0.12;
      shieldGroupRef.current.position.y = 3.3 + Math.sin(t * 1.25) * 0.03;
    }
    if (glintRef.current && glintMatRef.current) {
      const cycle = (t * (active ? 0.85 : 0.35)) % 1;
      glintRef.current.position.x = -0.95 + cycle * 1.9;
      glintMatRef.current.opacity = Math.sin(cycle * Math.PI) * (active ? 0.7 : 0.18);
    }
  });

  const shieldGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.78, 0.95);
    shape.lineTo(0.78, 0.95);
    shape.quadraticCurveTo(0.86, 0.15, 0, -0.95);
    shape.quadraticCurveTo(-0.86, 0.15, -0.78, 0.95);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false, curveSegments: 12 });
    geo.translate(0, 0, -0.09);
    return geo;
  }, []);

  return (
    <group position={position}>
      {/* Sockel */}
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.5, 0.62, 0.28, 20]} />
        <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.3, 0.38, 0.12, 18]} />
        <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.4} />
      </mesh>
      {/* Säule (hinter dem Schild) */}
      <mesh position={[0, 1.33, -0.1]}>
        <cylinderGeometry args={[0.13, 0.24, 2.06, 16]} />
        <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[0, 2.2, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.17, 0.035, 8, 20]} />
        <meshStandardMaterial color="#e2c275" metalness={0.65} roughness={0.3} emissive="#b8860b" emissiveIntensity={0.3} />
      </mesh>
      {/* Schild */}
      <group ref={shieldGroupRef} position={[0, 3.3, 0]}>
        <mesh geometry={shieldGeo}>
          <meshStandardMaterial
            ref={shieldMatRef}
            color="#1e3a5f"
            emissive="#3b82f6"
            emissiveIntensity={0.22}
            metalness={0.55}
            roughness={0.32}
          />
        </mesh>
        <mesh position={[0, 0.06, 0.12]}>
          <torusGeometry args={[0.3, 0.06, 8, 24]} />
          <meshStandardMaterial color="#e2c275" metalness={0.65} roughness={0.3} emissive="#b8860b" emissiveIntensity={0.3} />
        </mesh>
        <mesh position={[0, 0.06, 0.13]}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial color="#e2c275" metalness={0.6} roughness={0.3} />
        </mesh>
        {/* Glanzstreifen, der über das Schild wandert */}
        <mesh ref={glintRef} position={[-0.95, 0.05, 0.115]} rotation={[0, 0, -0.5]}>
          <planeGeometry args={[0.14, 1.45]} />
          <meshBasicMaterial
            ref={glintMatRef}
            color="#fff6e0"
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}

function HelmDisplay({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  const rt = useRoomRuntime();
  const baseH = 1.25;
  const domeCenterY = baseH + 0.15;
  const groupRef = useRef<THREE.Group | null>(null);
  const visorMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const active = inIntroScene(rt, 4) || rt.activeHotspot === 'helm';

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(t * 0.6 + position[0]) * 0.1;
    }
    if (visorMatRef.current) {
      const target = active
        ? 1.35 + 0.45 * Math.sin(t * 3.4)
        : isQuizPhase(rt)
          ? 0.85 + 0.35 * Math.sin(t * 2.2)
          : 0.45;
      visorMatRef.current.emissiveIntensity = THREE.MathUtils.damp(
        visorMatRef.current.emissiveIntensity,
        target,
        4,
        dt,
      );
    }
  });

  return (
    <group ref={groupRef} position={position} scale={scale}>
      {/* Sockel */}
      <mesh position={[0, baseH / 2, 0]}>
        <boxGeometry args={[0.85, baseH, 0.85]} />
        <meshStandardMaterial color="#182132" roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[0, baseH, 0]}>
        <boxGeometry args={[0.94, 0.06, 0.94]} />
        <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[0.96, 0.12, 0.96]} />
        <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.25} />
      </mesh>
      {/* kleines Messingschild */}
      <mesh position={[0, baseH * 0.62, 0.432]}>
        <boxGeometry args={[0.34, 0.12, 0.02]} />
        <meshStandardMaterial color="#e2c275" metalness={0.55} roughness={0.35} emissive="#b8860b" emissiveIntensity={0.15} />
      </mesh>
      {/* Hals / Halterung */}
      <mesh position={[0, baseH + 0.09, 0]}>
        <cylinderGeometry args={[0.27, 0.31, 0.18, 18]} />
        <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.45} />
      </mesh>
      {/* Helmdom */}
      <mesh position={[0, domeCenterY, 0]}>
        <sphereGeometry args={[0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#64748b" metalness={0.55} roughness={0.4} />
      </mesh>
      {/* Helmrand */}
      <mesh position={[0, domeCenterY, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.42, 0.035, 8, 28]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.42} />
      </mesh>
      {/* Visier */}
      <mesh position={[0, domeCenterY + 0.12, 0.34]}>
        <boxGeometry args={[0.58, 0.15, 0.18]} />
        <meshStandardMaterial color="#0b1220" roughness={0.35} metalness={0.45} />
      </mesh>
      <mesh position={[0, domeCenterY + 0.12, 0.438]}>
        <boxGeometry args={[0.5, 0.04, 0.016]} />
        <meshStandardMaterial
          ref={visorMatRef}
          color="#38bdf8"
          emissive="#38bdf8"
          emissiveIntensity={0.45}
          roughness={0.3}
        />
      </mesh>
      {/* Andeutung eines Kinnriemens */}
      <mesh position={[0, baseH + 0.02, 0.27]}>
        <boxGeometry args={[0.08, 0.16, 0.06]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.3} />
      </mesh>
    </group>
  );
}

function Funkturm({ position }: { position: Vec3 }) {
  const rt = useRoomRuntime();
  const waveRefs = useRef<Array<THREE.Mesh | null>>([]);
  const waveMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const beaconMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const waveSpeedTarget =
    inIntroScene(rt, 2) || inIntroScene(rt, 3)
      ? 0.85
      : isQuizPhase(rt)
        ? 0.72
        : rt.phase === 'theses'
          ? 0.36
          : rt.phase === 'done'
            ? 1.05
            : 0.45;
  const waveSpeedRef = useRef(waveSpeedTarget);
  waveSpeedRef.current = waveSpeedTarget;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const speed = waveSpeedRef.current;
    waveRefs.current.forEach((ring, i) => {
      const mat = waveMats.current[i];
      if (!ring || !mat) return;
      const p = (t * speed + i / 3) % 1;
      ring.scale.setScalar(0.22 + p * 2.4);
      mat.opacity = (1 - p) * 0.55;
    });
    if (beaconMatRef.current) {
      beaconMatRef.current.emissiveIntensity =
        1.15 + 0.85 * (0.5 + 0.5 * Math.sin(t * (2 + speed * 2.6)));
    }
  });

  const H = 3.35;
  const bx = 0.44;
  const bz = 0.4;
  const tx = 0.11;
  const tz = 0.11;
  const halfX = (y: number) => bx - (bx - tx) * (y / H);
  const halfZ = (y: number) => bz - (bz - tz) * (y / H);
  const ringHeights = [1.15, 2.35];

  const lattice = useMemo(() => {
    const parts: { key: string; from: Vec3; to: Vec3 }[] = [];
    for (const y of ringHeights) {
      const w = halfX(y);
      const d = halfZ(y);
      parts.push(
        { key: `r-${y}-f`, from: [-w, y, d], to: [w, y, d] },
        { key: `r-${y}-b`, from: [-w, y, -d], to: [w, y, -d] },
        { key: `r-${y}-l`, from: [-w, y, -d], to: [-w, y, d] },
        { key: `r-${y}-r`, from: [w, y, -d], to: [w, y, d] },
      );
    }
    for (let i = 0; i < ringHeights.length - 1; i++) {
      const y1 = ringHeights[i] ?? 0;
      const y2 = ringHeights[i + 1] ?? H;
      const w1 = halfX(y1);
      const w2 = halfX(y2);
      const d1 = halfZ(y1);
      const d2 = halfZ(y2);
      parts.push(
        { key: `d-${i}-a`, from: [-w1, y1, d1], to: [w2, y2, d2] },
        { key: `d-${i}-b`, from: [w1, y1, d1], to: [-w2, y2, d2] },
        { key: `d-${i}-s1`, from: [-w1, y1, d1], to: [-w2, y2, d2] },
        { key: `d-${i}-s2`, from: [w1, y1, d1], to: [w2, y2, d2] },
      );
    }
    return parts;
    // halfX/halfZ sind reine Funktionen der obigen Konstanten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <group position={position}>
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[1.05, 0.16, 0.96]} />
        <meshStandardMaterial color="#374151" roughness={0.85} metalness={0.1} />
      </mesh>
      {([-1, 1] as const).flatMap((sx) =>
        ([-1, 1] as const).map((sz) => (
          <Beam
            key={`leg-${sx}-${sz}`}
            from={[sx * bx, 0.14, sz * bz]}
            to={[sx * tx, H, sz * tz]}
            thickness={0.06}
          />
        )),
      )}
      {lattice.map((part) => (
        <Beam key={part.key} from={part.from} to={part.to} thickness={0.042} />
      ))}
      {/* Querträger */}
      <mesh position={[0, 2.31, 0]}>
        <boxGeometry args={[2.16, 0.08, 0.08]} />
        <meshStandardMaterial color="#8b98ad" metalness={0.45} roughness={0.42} />
      </mesh>
      <mesh position={[0, 2.76, 0]}>
        <boxGeometry args={[1.66, 0.07, 0.07]} />
        <meshStandardMaterial color="#8b98ad" metalness={0.45} roughness={0.42} />
      </mesh>
      {/* Isolatoren */}
      {[
        [-0.98, 2.18, 0],
        [0.98, 2.18, 0],
        [-0.75, 2.63, 0],
        [0.75, 2.63, 0],
      ].map(([x, y, z], i) => (
        <mesh key={i} position={[x ?? 0, y ?? 0, z ?? 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.26, 10]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.35} metalness={0.15} />
        </mesh>
      ))}
      {/* Spitze + Warnlicht */}
      <mesh position={[0, 3.45, 0]}>
        <cylinderGeometry args={[0.045, 0.065, 0.24, 8]} />
        <meshStandardMaterial color="#8b98ad" metalness={0.45} roughness={0.42} />
      </mesh>
      <mesh position={[0, 3.64, 0]}>
        <sphereGeometry args={[0.1, 12, 10]} />
        <meshStandardMaterial
          ref={beaconMatRef}
          color="#f87171"
          emissive="#ef4444"
          emissiveIntensity={1.6}
          roughness={0.35}
        />
      </mesh>
      {/* Sendewellen vom Turm */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(el) => {
            waveRefs.current[i] = el;
          }}
          position={[0, 3.55, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.86, 1, 40]} />
          <meshBasicMaterial
            ref={(el) => {
              waveMats.current[i] = el;
            }}
            color="#60a5fa"
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
}

function SicherheitProps() {
  const stripRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stripOpacity = useRef(0.55);
  const rt = useRoomRuntime();
  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    stripOpacity.current = THREE.MathUtils.damp(
      stripOpacity.current,
      inIntroScene(rt, 2) || isQuizPhase(rt) ? 0.9 : 0.55,
      4,
      dt,
    );
    if (stripRef.current) stripRef.current.opacity = stripOpacity.current + Math.sin(state.clock.elapsedTime * 2.2) * 0.08;
  });

  return (
    <group>
      <HotspotTarget propKey="shield" position={[-4.3, 0, -37.0]} marker={[0.65, 4.55, 0]}>
        <ShieldMonument position={[0, 0, 0]} />
      </HotspotTarget>
      <HotspotTarget propKey="helm" position={[3.95, 0, -35.6]} marker={[-0.4, 2.6, 0]}>
        <HelmDisplay position={[0, 0, 0]} />
      </HotspotTarget>
      <HotspotTarget propKey="helm" position={[4.9, 0, -35.35]} showMarker={false}>
        <HelmDisplay position={[0, 0, 0]} scale={0.86} />
      </HotspotTarget>
      <HotspotTarget propKey="tower" position={[4.45, 0, -32.7]} marker={[-0.5, 4.3, 0]}>
        <Funkturm position={[0, 0, 0]} />
      </HotspotTarget>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial ref={stripRef} color="#60a5fa" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Fallback für unbekannte Themen                                      */
/* ------------------------------------------------------------------ */

function GenericProps({ color, letter }: { color: string; letter: string }) {
  return (
    <group>
      <group position={[-4.3, 0, -35.8]}>
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.75, 0.9, 0.6, 20]} />
          <meshStandardMaterial color="#1c2434" roughness={0.55} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.92, 0]}>
          <cylinderGeometry args={[0.11, 0.15, 0.64, 12]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.6, 0]}>
          <torusGeometry args={[0.78, 0.085, 10, 36]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} metalness={0.4} roughness={0.35} />
        </mesh>
        <Text
          position={[0, 1.6, 0]}
          font={FONT_FRAUNCES}
          fontSize={1.02}
          anchorX="center"
          anchorY="middle"
          color={color}
        >
          {letter}
        </Text>
      </group>
      <group position={[4.3, 0, -35.8]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 0.09 + i * 0.2, 0]} rotation={[0, 0.35 + i * 0.25, 0]}>
            <boxGeometry args={[1.4, 0.18, 0.9]} />
            <meshStandardMaterial
              color="#1e293b"
              emissive={color}
              emissiveIntensity={0.16 + i * 0.08}
              roughness={0.45}
              metalness={0.3}
            />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial color={color} transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

export function ThemedProps({
  variant,
  color,
  letter,
}: {
  variant: PropVariant;
  color: string;
  letter: string;
}) {
  switch (variant) {
    case 'klima':
      return <KlimaProps />;
    case 'wirtschaft':
      return <WirtschaftProps />;
    case 'migration':
      return <MigrationProps />;
    case 'rente':
      return <RenteProps />;
    case 'digitales':
      return <DigitalesProps />;
    case 'sicherheit':
      return <SicherheitProps />;
    case 'wohnen':
      return <WohnenProps color={color} />;
    case 'gesundheit':
      return <GesundheitProps color={color} />;
    case 'europa':
      return <EuropaProps color={color} />;
    default:
      return <GenericProps color={color} letter={letter} />;
  }
}
