import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { FONT_FRAUNCES, FONT_INTER } from './Sky';

export type PropVariant =
  | 'klima'
  | 'wirtschaft'
  | 'migration'
  | 'rente'
  | 'digitales'
  | 'sicherheit'
  | 'generic';

export function propVariantForTopic(topicId: string): PropVariant {
  const id = topicId.toLowerCase();
  if (/(klima|climate|energie|energy|umwelt)/.test(id)) return 'klima';
  if (/(wirtschaft|econom|finanz|steuer|finance)/.test(id)) return 'wirtschaft';
  if (/(migration|flucht|zuwander|integration)/.test(id)) return 'migration';
  if (/(rente|sozial|pension|gesundheit|health)/.test(id)) return 'rente';
  if (/(digital|bildung|education|techno)/.test(id)) return 'digitales';
  if (/(sicherheit|security|verteidigung|defence|defense|milit)/.test(id)) return 'sicherheit';
  return 'generic';
}

function WindTurbine({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const rotorRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (rotorRef.current) rotorRef.current.rotation.z += Math.min(0.25, delta) * 1.35;
  });
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.65, 0]}>
        <cylinderGeometry args={[0.08, 0.17, 3.3, 10]} />
        <meshStandardMaterial color="#e6edf4" roughness={0.55} metalness={0.15} />
      </mesh>
      <mesh position={[0, 3.3, 0.05]}>
        <boxGeometry args={[0.28, 0.22, 0.55]} />
        <meshStandardMaterial color="#cfd8e3" roughness={0.5} metalness={0.2} />
      </mesh>
      <group ref={rotorRef} position={[0, 3.3, 0.36]}>
        <mesh>
          <sphereGeometry args={[0.16, 10, 8]} />
          <meshStandardMaterial color="#f5f8fb" roughness={0.4} />
        </mesh>
        {[0, 1, 2].map((i) => {
          const a = (i * Math.PI * 2) / 3 + 0.35;
          return (
            <group key={i} rotation={[0, 0, a]}>
              <mesh position={[0, 0.8, 0]}>
                <boxGeometry args={[0.13, 1.55, 0.035]} />
                <meshStandardMaterial color="#f3f7fb" roughness={0.4} />
              </mesh>
            </group>
          );
        })}
      </group>
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.55, 16]} />
        <meshStandardMaterial color="#1d2433" roughness={0.8} />
      </mesh>
    </group>
  );
}

function KlimaProps() {
  return (
    <group>
      <WindTurbine position={[-4.35, 0, -35.2]} />
      <WindTurbine position={[4.45, 0, -36.3]} scale={0.78} />
      {/* Solarpanel */}
      <group position={[4.35, 0, -32.6]}>
        <mesh position={[-0.5, 0.45, 0]}>
          <boxGeometry args={[0.07, 0.9, 0.07]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0.5, 0.45, 0]}>
          <boxGeometry args={[0.07, 0.9, 0.07]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
        </mesh>
        <group position={[0, 1.05, 0]} rotation={[-0.72, 0.25, 0]}>
          <mesh>
            <boxGeometry args={[1.75, 0.07, 1.15]} />
            <meshStandardMaterial color="#14365f" emissive="#1e5aa8" emissiveIntensity={0.35} metalness={0.4} roughness={0.3} />
          </mesh>
          {[-0.28, 0, 0.28].map((z) => (
            <mesh key={z} position={[0, 0.045, z]}>
              <boxGeometry args={[1.65, 0.012, 0.025]} />
              <meshBasicMaterial color="#7cc4ff" transparent opacity={0.6} />
            </mesh>
          ))}
          {[-0.55, 0, 0.55].map((x) => (
            <mesh key={x} position={[x, 0.046, 0]}>
              <boxGeometry args={[0.025, 0.012, 1.05]} />
              <meshBasicMaterial color="#7cc4ff" transparent opacity={0.5} />
            </mesh>
          ))}
        </group>
      </group>
      {/* Strommast */}
      <group position={[-4.6, 0, -32.3]}>
        {[-0.42, 0.42].map((x, i) => (
          <mesh key={x} position={[x, 1.35, 0]} rotation={[0, 0, i === 0 ? -0.14 : 0.14]}>
            <boxGeometry args={[0.07, 2.9, 0.07]} />
            <meshStandardMaterial color="#6b7280" metalness={0.55} roughness={0.45} />
          </mesh>
        ))}
        {[0.65, 1.35, 2.05, 2.65].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <boxGeometry args={[0.36 + (y / 2.65) * 1.25, 0.055, 0.055]} />
            <meshStandardMaterial color="#6b7280" metalness={0.55} roughness={0.45} />
          </mesh>
        ))}
        {[-0.7, 0, 0.7].map((x) => (
          <mesh key={x} position={[x, 2.78, 0]}>
            <boxGeometry args={[0.09, 0.3, 0.09]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial color="#3ddc97" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function WirtschaftProps() {
  const stacks = [
    { x: 0.85, count: 6, color: '#f5c542' },
    { x: 1.55, count: 4, color: '#eab308' },
    { x: 1.2, count: 3, color: '#fbbf24' },
  ];
  return (
    <group>
      <group position={[3.1, 0, -35.2]}>
        {stacks.map((s, si) => (
          <group key={si} position={[s.x, 0, si === 2 ? 0.55 : 0]}>
            {Array.from({ length: s.count }, (_, i) => (
              <mesh key={i} position={[0, 0.09 + i * 0.16, 0]} rotation={[0, i * 0.3, 0]}>
                <cylinderGeometry args={[0.36, 0.36, 0.13, 20]} />
                <meshStandardMaterial
                  color={s.color}
                  metalness={0.7}
                  roughness={0.28}
                  emissive="#a16207"
                  emissiveIntensity={0.18}
                />
              </mesh>
            ))}
          </group>
        ))}
        {/* Schräg lehnende Münze */}
        <mesh position={[0.25, 0.42, 0.25]} rotation={[0.2, 0.4, 0.9]}>
          <cylinderGeometry args={[0.34, 0.34, 0.11, 20]} />
          <meshStandardMaterial color="#facc15" metalness={0.7} roughness={0.3} emissive="#a16207" emissiveIntensity={0.18} />
        </mesh>
      </group>
      {/* Balkendiagramm-Skulptur */}
      <group position={[-4.5, 0, -35.2]}>
        <mesh position={[0, 0.09, 0]}>
          <boxGeometry args={[2.5, 0.18, 1.25]} />
          <meshStandardMaterial color="#2b2416" roughness={0.6} metalness={0.2} />
        </mesh>
        {[0.7, 1.1, 0.55, 1.65, 2.05].map((h, i) => (
          <mesh key={i} position={[-0.92 + i * 0.46, 0.18 + h / 2, 0]}>
            <boxGeometry args={[0.34, h, 0.6]} />
            <meshStandardMaterial
              color={i % 2 === 0 ? '#f59e0b' : '#b45309'}
              emissive="#f59e0b"
              emissiveIntensity={0.22}
              roughness={0.42}
              metalness={0.25}
            />
          </mesh>
        ))}
      </group>
      <Text
        position={[4.55, 3.7, -37.6]}
        font={FONT_FRAUNCES}
        fontSize={2.1}
        anchorX="center"
        anchorY="middle"
        color="#f5c542"
        fillOpacity={0.9}
      >
        €
      </Text>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function MigrationProps() {
  return (
    <group>
      {/* Weltkugel */}
      <group position={[-4.25, 0, -36.2]}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.72, 0.84, 0.32, 20]} />
          <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[0.11, 0.16, 1.25, 12]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
        </mesh>
        <group position={[0, 2.15, 0]} rotation={[0, 0, 0.32]}>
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
          <mesh rotation={[Math.PI / 2.6, 0.3, 0]}>
            <torusGeometry args={[1.28, 0.035, 6, 44]} />
            <meshStandardMaterial color="#c4b5fd" metalness={0.6} roughness={0.35} emissive="#8b5cf6" emissiveIntensity={0.4} />
          </mesh>
        </group>
      </group>
      {/* Koffer */}
      <group position={[4.35, 0, -35.4]}>
        <mesh position={[0, 0.48, 0]}>
          <boxGeometry args={[1.6, 0.94, 0.62]} />
          <meshStandardMaterial color="#5b21b6" roughness={0.55} metalness={0.12} />
        </mesh>
        <mesh position={[-0.35, 0.48, 0.32]}>
          <boxGeometry args={[0.09, 0.96, 0.04]} />
          <meshStandardMaterial color="#c4b5fd" roughness={0.5} />
        </mesh>
        <mesh position={[0.35, 0.48, 0.32]}>
          <boxGeometry args={[0.09, 0.96, 0.04]} />
          <meshStandardMaterial color="#c4b5fd" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.97, 0]}>
          <torusGeometry args={[0.24, 0.05, 8, 16, Math.PI]} />
          <meshStandardMaterial color="#a78bfa" roughness={0.4} metalness={0.2} />
        </mesh>
        <group position={[0.08, 1.32, 0.02]} rotation={[0, 0.28, 0]}>
          <mesh>
            <boxGeometry args={[1.25, 0.72, 0.52]} />
            <meshStandardMaterial color="#7c3aed" roughness={0.5} metalness={0.14} />
          </mesh>
          <mesh position={[0, 0.38, 0]}>
            <torusGeometry args={[0.2, 0.045, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#c4b5fd" roughness={0.4} />
          </mesh>
        </group>
      </group>
      {/* Wegweiser */}
      <group position={[-4.55, 0, -32.5]}>
        <mesh position={[0, 1.55, 0]}>
          <cylinderGeometry args={[0.07, 0.09, 3.1, 10]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.45} />
        </mesh>
        <group position={[0.32, 2.6, 0]}>
          <mesh>
            <boxGeometry args={[1.35, 0.36, 0.08]} />
            <meshStandardMaterial color="#c4b5fd" roughness={0.5} />
          </mesh>
          <mesh position={[0.76, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.25, 0.32, 4]} />
            <meshStandardMaterial color="#c4b5fd" roughness={0.5} />
          </mesh>
        </group>
        <group position={[-0.28, 2.12, 0]}>
          <mesh>
            <boxGeometry args={[1.2, 0.32, 0.08]} />
            <meshStandardMaterial color="#8b5cf6" roughness={0.5} />
          </mesh>
          <mesh position={[-0.68, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.22, 0.3, 4]} />
            <meshStandardMaterial color="#8b5cf6" roughness={0.5} />
          </mesh>
        </group>
      </group>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial color="#8b5cf6" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function RenteProps() {
  return (
    <group>
      {/* Große Uhr */}
      <group position={[-4.25, 2.95, -36.1]}>
        <mesh position={[0, -1.5, 0]}>
          <cylinderGeometry args={[0.42, 0.52, 0.3, 18]} />
          <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.25} />
        </mesh>
        <mesh position={[0, -0.85, 0]}>
          <cylinderGeometry args={[0.12, 0.16, 1.0, 12]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh>
          <torusGeometry args={[1.03, 0.14, 10, 40]} />
          <meshStandardMaterial color="#e2c275" metalness={0.65} roughness={0.32} emissive="#b8860b" emissiveIntensity={0.25} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.96, 0.96, 0.14, 36]} />
          <meshStandardMaterial color="#0d1628" roughness={0.45} metalness={0.2} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]}>
            <mesh position={[0, 0.74, 0.09]}>
              <boxGeometry args={[0.07, 0.24, 0.05]} />
              <meshBasicMaterial color="#f5c542" />
            </mesh>
          </mesh>
        ))}
        <mesh position={[0.28, 0.3, 0.11]} rotation={[0, 0, -0.9]}>
          <boxGeometry args={[0.08, 0.72, 0.05]} />
          <meshStandardMaterial color="#f3f5fa" emissive="#cbd5e1" emissiveIntensity={0.35} />
        </mesh>
        <mesh position={[0.14, 0.24, 0.13]} rotation={[0, 0, -0.5]}>
          <boxGeometry args={[0.07, 0.52, 0.05]} />
          <meshStandardMaterial color="#f3f5fa" emissive="#cbd5e1" emissiveIntensity={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.15]}>
          <sphereGeometry args={[0.09, 10, 8]} />
          <meshStandardMaterial color="#f5c542" emissive="#f5c542" emissiveIntensity={0.7} metalness={0.5} roughness={0.3} />
        </mesh>
      </group>
      {/* Generationen-Treppe */}
      <group position={[3.15, 0, -35.5]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[i * 0.62, 0.11 * (i + 1), 0]}>
            <boxGeometry args={[0.64, 0.22 * (i + 1), 1.15]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#1e3a8a' : '#2563eb'} roughness={0.55} metalness={0.15} />
          </mesh>
        ))}
        {[
          { i: 0, h: 0.5, color: '#93c5fd' },
          { i: 1, h: 0.68, color: '#60a5fa' },
          { i: 2, h: 0.9, color: '#f5c542' },
        ].map((f, idx) => {
          const baseY = 0.22 * (f.i + 1);
          const x = f.i * 0.62;
          return (
            <group key={idx} position={[x, baseY, 0]}>
              <mesh position={[0.15, f.h * 0.5, 0.05]}>
                <cylinderGeometry args={[0.13, 0.2, f.h, 10]} />
                <meshStandardMaterial color={f.color} roughness={0.5} emissive={f.color} emissiveIntensity={0.18} />
              </mesh>
              <mesh position={[0.15, f.h + 0.16, 0.05]}>
                <sphereGeometry args={[0.17, 12, 10]} />
                <meshStandardMaterial color="#f1e3c8" roughness={0.55} />
              </mesh>
            </group>
          );
        })}
      </group>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial color="#3b82f6" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function DigitalesProps() {
  const ledRows = useMemo(() => Array.from({ length: 8 }, (_, r) => r), []);
  return (
    <group>
      {/* Server-Racks */}
      <group position={[-4.45, 0, -35.7]}>
        {[-0.66, 0.66].map((x, ri) => (
          <group key={ri} position={[x, 1.3, 0]}>
            <mesh>
              <boxGeometry args={[1.16, 2.6, 0.8]} />
              <meshStandardMaterial color="#0b1222" roughness={0.4} metalness={0.45} />
            </mesh>
            <mesh position={[0, 1.31, 0]}>
              <boxGeometry args={[1.2, 0.08, 0.84]} />
              <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
            </mesh>
            {ledRows.map((r) => (
              <group key={r} position={[0, -1.05 + r * 0.29, 0.42]}>
                <mesh>
                  <boxGeometry args={[0.95, 0.17, 0.05]} />
                  <meshStandardMaterial color="#111c30" roughness={0.5} metalness={0.3} />
                </mesh>
                <mesh position={[-0.32, 0, 0.035]}>
                  <boxGeometry args={[0.09, 0.05, 0.03]} />
                  <meshBasicMaterial color={r % 3 === 0 ? '#34d399' : '#22d3ee'} />
                </mesh>
                <mesh position={[-0.17, 0, 0.035]}>
                  <boxGeometry args={[0.09, 0.05, 0.03]} />
                  <meshBasicMaterial color={r % 2 === 0 ? '#38bdf8' : '#a5f3fc'} />
                </mesh>
                <mesh position={[0.26, 0, 0.035]}>
                  <boxGeometry args={[0.28, 0.025, 0.03]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={0.65} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
      {/* Bildschirme */}
      <group position={[4.15, 0, -35.6]}>
        {[
          { x: -0.62, y: 1.75, rot: 0.22, w: 1.55, h: 0.95 },
          { x: 0.48, y: 1.45, rot: -0.28, w: 1.35, h: 1.15 },
        ].map((m, i) => (
          <group key={i} position={[m.x, m.y, 0]} rotation={[0, m.rot, 0]}>
            <mesh>
              <boxGeometry args={[m.w + 0.12, m.h + 0.12, 0.1]} />
              <meshStandardMaterial color="#0b1222" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[0, 0, 0.06]}>
              <planeGeometry args={[m.w, m.h]} />
              <meshStandardMaterial color="#0e2a47" emissive="#22d3ee" emissiveIntensity={0.55} roughness={0.25} />
            </mesh>
            {[-0.28, -0.1, 0.08, 0.24].map((y, li) => (
              <mesh key={li} position={[-0.12, y * m.h, 0.07]}>
                <boxGeometry args={[m.w * (li % 2 === 0 ? 0.62 : 0.42), 0.035, 0.01]} />
                <meshBasicMaterial color={li % 2 === 0 ? '#a5f3fc' : '#38bdf8'} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.14, 0.24, 0.9, 12]} />
          <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
        </mesh>
      </group>
      {/* Leuchtende Datenlinie */}
      <mesh position={[4.4, 0.08, -33.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.12, 5.6]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial color="#06b6d4" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function SicherheitProps() {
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
    <group>
      {/* Schild */}
      <group position={[-4.3, 3.3, -37.0]}>
        <mesh position={[0, -2.2, 0]}>
          <cylinderGeometry args={[0.45, 0.58, 2.2, 16]} />
          <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.3} />
        </mesh>
        <mesh geometry={shieldGeo}>
          <meshStandardMaterial color="#1e3a5f" emissive="#3b82f6" emissiveIntensity={0.22} metalness={0.55} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.06, 0.12]}>
          <torusGeometry args={[0.3, 0.06, 8, 24]} />
          <meshStandardMaterial color="#e2c275" metalness={0.65} roughness={0.3} emissive="#b8860b" emissiveIntensity={0.3} />
        </mesh>
        <mesh position={[0, 0.06, 0.13]}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial color="#e2c275" metalness={0.6} roughness={0.3} />
        </mesh>
      </group>
      {/* Helm-Silhouetten */}
      {[
        { x: 3.95, y: 1.45, s: 1 },
        { x: 4.85, y: 1.2, s: 0.86 },
      ].map((h, i) => (
        <group key={i} position={[h.x, 0, -35.6]} scale={h.s}>
          <mesh position={[0, h.y / 2, 0]}>
            <boxGeometry args={[0.85, h.y, 0.85]} />
            <meshStandardMaterial color="#182132" roughness={0.55} metalness={0.3} />
          </mesh>
          <mesh position={[0, h.y + 0.38, 0]}>
            <sphereGeometry args={[0.44, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#64748b" metalness={0.55} roughness={0.4} />
          </mesh>
          <mesh position={[0, h.y + 0.36, 0.2]}>
            <boxGeometry args={[0.7, 0.2, 0.34]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.3} />
          </mesh>
        </group>
      ))}
      {/* Funkturm */}
      <group position={[4.5, 0, -32.8]}>
        <mesh position={[0, 2.1, 0]}>
          <coneGeometry args={[0.42, 4.0, 4, 1, true]} />
          <meshStandardMaterial color="#94a3b8" wireframe />
        </mesh>
        {[0.8, 1.6, 2.4, 3.2].map((y, i) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.4 - i * 0.075, 0.025, 6, 4]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
          </mesh>
        ))}
        <mesh position={[0, 4.25, 0]}>
          <sphereGeometry args={[0.13, 10, 8]} />
          <meshStandardMaterial color="#f87171" emissive="#ef4444" emissiveIntensity={1.8} />
        </mesh>
      </group>
      <mesh position={[0, 0.07, -38.9]}>
        <boxGeometry args={[10.8, 0.12, 0.08]} />
        <meshBasicMaterial color="#60a5fa" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function GenericProps({ color, letter }: { color: string; letter: string }) {
  return (
    <group>
      <group position={[-4.3, 0, -35.8]}>
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.75, 0.9, 0.6, 20]} />
          <meshStandardMaterial color="#1c2434" roughness={0.55} metalness={0.25} />
        </mesh>
        <mesh position={[0, 2.2, 0]}>
          <torusGeometry args={[0.9, 0.09, 10, 36]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} metalness={0.4} roughness={0.35} />
        </mesh>
        <Text
          position={[0, 2.2, 0]}
          font={FONT_FRAUNCES}
          fontSize={1.15}
          anchorX="center"
          anchorY="middle"
          color={color}
        >
          {letter}
        </Text>
      </group>
      <group position={[4.3, 0, -35.8]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 0.5 + i * 0.55, -i * 0.2]} rotation={[0, 0.35 + i * 0.25, 0]}>
            <boxGeometry args={[1.4, 0.16, 0.9]} />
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
    default:
      return <GenericProps color={color} letter={letter} />;
  }
}
