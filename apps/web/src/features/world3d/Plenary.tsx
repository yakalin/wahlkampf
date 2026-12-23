import { memo, useEffect, useMemo, useRef } from 'react';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import {
  PLENARY_CORRIDOR_END_X,
  PLENARY_CORRIDOR_START_X,
  PLENARY_CORRIDOR_Z,
} from './layout';
import {
  PLENARY_GROUP_ORIGIN,
  PLENARY_ROTATION_Y,
  PLENARY_RING_POSITION,
} from './plenaryLayout';
import { FONT_FRAUNCES, FONT_INTER, GlassDome } from './Sky';

const RING_LOCAL_Z = -22;
const SEAT_ROWS = [10.8, 13.3, 15.8, 18.2];
const SEAT_ARCS: Array<[number, number]> = [
  [112, 174],
  [186, 248],
];

function computeSeatMatrices(radiusOffset: number, y: number): THREE.Matrix4[] {
  const mats: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  for (const r of SEAT_ROWS) {
    for (const [a0, a1] of SEAT_ARCS) {
      const arcRad = ((a1 - a0) * Math.PI) / 180;
      const n = Math.max(2, Math.round((r * arcRad) / 0.96));
      for (let i = 0; i < n; i++) {
        const deg = a0 + ((a1 - a0) * i) / (n - 1);
        const th = (deg * Math.PI) / 180;
        const rr = r + radiusOffset;
        dummy.position.set(Math.sin(th) * rr, y, RING_LOCAL_Z + Math.cos(th) * rr);
        dummy.rotation.set(0, th, 0);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
    }
  }
  return mats;
}

function PlenaryCorridor() {
  const start = PLENARY_CORRIDOR_START_X;
  const end = PLENARY_CORRIDOR_END_X;
  const len = end - start;
  const midX = (start + end) / 2;
  const z = PLENARY_CORRIDOR_Z;
  return (
    <group>
      <mesh position={[midX, -0.08, z]}>
        <boxGeometry args={[len + 1, 0.16, 5.4]} />
        <meshStandardMaterial color="#1a2030" roughness={0.8} metalness={0.12} />
      </mesh>
      <mesh position={[midX, 6.3, z]}>
        <boxGeometry args={[len + 1, 0.2, 5.7]} />
        <meshStandardMaterial color="#101624" roughness={0.9} />
      </mesh>
      {[-2.72, 2.72].map((dz) => (
        <mesh key={dz} position={[midX, 3.1, z + dz]}>
          <boxGeometry args={[len + 1, 6.3, 0.3]} />
          <meshStandardMaterial color="#1c2437" roughness={0.85} />
        </mesh>
      ))}
      {[start + 2.6, start + 7.6, end - 7.6, end - 2.6].map((x) => (
        <mesh key={x} position={[x, 6.14, z]}>
          <boxGeometry args={[2.2, 0.06, 0.16]} />
          <meshBasicMaterial color="#ffd9a0" transparent opacity={0.75} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[midX, 0.06, z + side * 2.52]}>
          <boxGeometry args={[len, 0.07, 0.08]} />
          <meshBasicMaterial color="#f5c542" transparent opacity={0.45} />
        </mesh>
      ))}
    </group>
  );
}

function Seating() {
  const seatRef = useRef<THREE.InstancedMesh>(null);
  const backRef = useRef<THREE.InstancedMesh>(null);

  const seatMats = useMemo(() => computeSeatMatrices(0, 0.56), []);
  const backMats = useMemo(() => computeSeatMatrices(0.27, 0.9), []);

  useEffect(() => {
    const s = seatRef.current;
    if (s) {
      seatMats.forEach((m, i) => s.setMatrixAt(i, m));
      s.instanceMatrix.needsUpdate = true;
      s.computeBoundingSphere();
    }
    const b = backRef.current;
    if (b) {
      backMats.forEach((m, i) => b.setMatrixAt(i, m));
      b.instanceMatrix.needsUpdate = true;
      b.computeBoundingSphere();
    }
  }, [seatMats, backMats]);

  return (
    <>
      <instancedMesh ref={seatRef} args={[undefined, undefined, seatMats.length]}>
        <boxGeometry args={[0.62, 0.15, 0.56]} />
        <meshStandardMaterial color="#2f6fd6" roughness={0.55} metalness={0.12} emissive="#14418c" emissiveIntensity={0.45} />
      </instancedMesh>
      <instancedMesh ref={backRef} args={[undefined, undefined, backMats.length]}>
        <boxGeometry args={[0.64, 0.64, 0.14]} />
        <meshStandardMaterial color="#3b82e6" roughness={0.55} metalness={0.12} emissive="#14418c" emissiveIntensity={0.4} />
      </instancedMesh>
    </>
  );
}

/** Plenarsaal: Halbrund mit blauen Sitzreihen, Rednerpult, Anzeigetafel und Glaskuppel. */
export const Plenary = memo(function Plenary() {
  return (
    <>
      <PlenaryCorridor />
      <group position={PLENARY_GROUP_ORIGIN} rotation={[0, PLENARY_ROTATION_Y, 0]}>
        {/* Boden */}
        <mesh position={[0, -0.1, -22]}>
          <boxGeometry args={[45.6, 0.2, 44.6]} />
          <meshStandardMaterial color="#252f4a" roughness={0.72} metalness={0.16} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, RING_LOCAL_Z]}>
          <circleGeometry args={[8.1, 52]} />
          <meshStandardMaterial color="#2e3a5c" roughness={0.6} metalness={0.2} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, RING_LOCAL_Z]}>
          <ringGeometry args={[7.55, 7.72, 56]} />
          <meshBasicMaterial color="#f5c542" transparent opacity={0.62} toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, RING_LOCAL_Z]}>
          <ringGeometry args={[5.6, 5.66, 52]} />
          <meshBasicMaterial color="#7fb2ff" transparent opacity={0.4} toneMapped={false} />
        </mesh>

        {/* Wände */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 22.6, 6.25, -22]}>
            <boxGeometry args={[0.6, 12.5, 44.8]} />
            <meshStandardMaterial color="#22304f" roughness={0.85} />
          </mesh>
        ))}
        <mesh position={[0, 6.25, -44.5]}>
          <boxGeometry args={[45.8, 12.5, 0.6]} />
          <meshStandardMaterial color="#1b2a4a" roughness={0.86} />
        </mesh>
        {/* Eingangswand */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 12.85, 6.25, 0.08]}>
            <boxGeometry args={[19.3, 12.5, 0.6]} />
            <meshStandardMaterial color="#1f2c49" roughness={0.86} />
          </mesh>
        ))}
        <mesh position={[0, 9.45, 0.08]}>
          <boxGeometry args={[6.4, 6.1, 0.6]} />
          <meshStandardMaterial color="#1f2c49" roughness={0.86} />
        </mesh>
        {/* Goldrahmen am Einzug */}
        {[-3.25, 3.25].map((x) => (
          <mesh key={x} position={[x, 3.3, -0.16]}>
            <boxGeometry args={[0.34, 6.6, 0.85]} />
            <meshStandardMaterial color="#e8c16a" emissive="#f5c542" emissiveIntensity={0.45} metalness={0.55} roughness={0.35} />
          </mesh>
        ))}
        <mesh position={[0, 6.62, -0.16]}>
          <boxGeometry args={[6.9, 0.36, 0.85]} />
          <meshStandardMaterial color="#e8c16a" emissive="#f5c542" emissiveIntensity={0.45} metalness={0.55} roughness={0.35} />
        </mesh>

        {/* Wandpfeiler + Lichtbänder */}
        {[-1, 1].flatMap((side) =>
          [-4, -10, -16, -22, -28, -34, -40].map((z) => (
            <group key={`${side}-${z}`}>
              <mesh position={[side * 22.0, 5.7, z]}>
                <boxGeometry args={[0.38, 11.2, 0.72]} />
                <meshStandardMaterial color="#212b45" roughness={0.8} metalness={0.1} />
              </mesh>
              <mesh position={[side * 21.74, 5.5, z]}>
                <boxGeometry args={[0.06, 8.8, 0.13]} />
                <meshBasicMaterial color="#4f8fe8" transparent opacity={0.55} />
              </mesh>
            </group>
          )),
        )}

        {/* Decke mit Kuppelöffnung */}
        <mesh position={[0, 12.68, -4]}>
          <boxGeometry args={[45.6, 0.35, 8]} />
          <meshStandardMaterial color="#101729" roughness={0.9} />
        </mesh>
        <mesh position={[0, 12.68, -40]}>
          <boxGeometry args={[45.6, 0.35, 8]} />
          <meshStandardMaterial color="#101729" roughness={0.9} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 18.25, 12.68, -22]}>
            <boxGeometry args={[8.5, 0.35, 28]} />
            <meshStandardMaterial color="#101729" roughness={0.9} />
          </mesh>
        ))}

        {/* Glaskuppel */}
        <GlassDome
          position={[0, 12.55, -22]}
          radius={14.2}
          ribCount={12}
          ringFractions={[0.24, 0.5, 0.72, 0.88]}
          opacity={0.2}
          color="#9fd0ff"
          emissive="#2f5f9e"
          emissiveIntensity={0.5}
        />
        <mesh position={[0, 12.78, -22]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[14.2, 0.13, 8, 64]} />
          <meshStandardMaterial color="#d5e6ff" emissive="#4f8fe8" emissiveIntensity={0.5} metalness={0.5} roughness={0.35} />
        </mesh>

        {/* Lichtstrahlen aus der Kuppel */}
        <mesh position={[0, 6.3, -22]}>
          <cylinderGeometry args={[2.2, 6.4, 12.3, 30, 1, true]} />
          <meshBasicMaterial color="#bcd7ff" transparent opacity={0.055} depthWrite={false} side={2} blending={2} />
        </mesh>
        <mesh position={[0, 6.3, -22]}>
          <cylinderGeometry args={[1.0, 3.3, 12.3, 26, 1, true]} />
          <meshBasicMaterial color="#fff0cf" transparent opacity={0.055} depthWrite={false} side={2} blending={2} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 3.6, 6.3, -22]} rotation={[0, 0, side * 0.2]}>
            <cylinderGeometry args={[0.5, 2.0, 12.3, 18, 1, true]} />
            <meshBasicMaterial color="#9fc6ff" transparent opacity={0.04} depthWrite={false} side={2} blending={2} />
          </mesh>
        ))}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, RING_LOCAL_Z]}>
          <circleGeometry args={[7.3, 44]} />
          <meshBasicMaterial color="#bcd7ff" transparent opacity={0.055} depthWrite={false} blending={2} />
        </mesh>

        {/* Halbrund-Sitzreihen */}
        <Seating />

        {/* Rednerpult */}
        <group position={[0, 0, -30.7]}>
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[2.7, 0.24, 1.6]} />
            <meshStandardMaterial color="#1a2238" roughness={0.6} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.86, 0.05]}>
            <boxGeometry args={[2.05, 1.25, 0.82]} />
            <meshStandardMaterial color="#243252" roughness={0.5} metalness={0.28} />
          </mesh>
          <mesh position={[0, 1.54, 0.12]} rotation={[0.22, 0, 0]}>
            <boxGeometry args={[2.4, 0.15, 1.0]} />
            <meshStandardMaterial color="#33436b" roughness={0.45} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.86, 0.48]}>
            <boxGeometry args={[1.9, 0.9, 0.05]} />
            <meshStandardMaterial color="#1b2540" roughness={0.5} metalness={0.25} />
          </mesh>
          <mesh position={[0, 1.03, 0.52]}>
            <torusGeometry args={[0.27, 0.045, 8, 28]} />
            <meshStandardMaterial color="#e2c275" emissive="#f5c542" emissiveIntensity={0.4} metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[0.42, 1.92, 0.1]}>
            <cylinderGeometry args={[0.025, 0.035, 0.55, 8]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0.42, 2.22, 0.16]}>
            <sphereGeometry args={[0.06, 10, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.3} />
          </mesh>
        </group>

        {/* Große Anzeigetafel an der Stirnwand */}
        <mesh position={[0, 7.1, -44.02]}>
          <boxGeometry args={[17.8, 9.7, 0.36]} />
          <meshStandardMaterial color="#050912" roughness={0.4} metalness={0.4} />
        </mesh>
        <mesh position={[0, 7.1, -43.82]}>
          <planeGeometry args={[16.9, 8.8]} />
          <meshStandardMaterial color="#10244a" emissive="#2f6fd6" emissiveIntensity={0.32} roughness={0.28} metalness={0.1} />
        </mesh>
        {[
          [0, 11.86, 7.6, 0.1],
          [0, 2.34, 7.6, 0.1],
          [-8.46, 7.1, 0.1, 8.8],
          [8.46, 7.1, 0.1, 8.8],
        ].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x ?? 0, y ?? 0, -43.76]}>
            <boxGeometry args={[w ?? 0.1, h ?? 0.1, 0.06]} />
            <meshBasicMaterial color="#7fb2ff" transparent opacity={0.7} />
          </mesh>
        ))}
        {[10.85, 10.45, 3.45].map((y, i) => (
          <mesh key={y} position={[i === 2 ? -3.0 : 0, y, -43.75]}>
            <boxGeometry args={[i === 2 ? 10.5 : 13.6, 0.05, 0.04]} />
            <meshBasicMaterial color="#8fc0ff" transparent opacity={i === 2 ? 0.3 : 0.4} />
          </mesh>
        ))}
        {[-5.2, 0, 5.2].map((x) => (
          <mesh key={x} position={[x, 6.9, -43.75]}>
            <boxGeometry args={[0.04, 6.6, 0.04]} />
            <meshBasicMaterial color="#8fc0ff" transparent opacity={0.16} />
          </mesh>
        ))}
        <Text
          position={[0, 12.35, -43.7]}
          font={FONT_FRAUNCES}
          fontSize={0.5}
          letterSpacing={0.15}
          anchorX="center"
          anchorY="middle"
          color="#a9c4f2"
        >
          PLENUM · AUSWERTUNG
        </Text>
        <Text
          position={[0, 1.72, -43.65]}
          font={FONT_INTER}
          fontSize={0.26}
          letterSpacing={0.2}
          anchorX="center"
          anchorY="middle"
          color="#6f8fc4"
        >
          HUMORVOLLE VISUALISIERUNG · KEINE WAHLEMPFEHLUNG
        </Text>

        {/* Licht */}
        <pointLight position={[0, 10.5, -22]} color="#d6e6ff" intensity={200} distance={58} decay={2} />
        <pointLight position={[0, 3.6, -22]} color="#ffd9a6" intensity={55} distance={24} decay={2} />
        <pointLight position={[0, 7.5, -39]} color="#6fa8ff" intensity={48} distance={28} decay={2} />
      </group>
      {/* Referenz für andere Module (Weltposition des Rings) */}
      <group position={PLENARY_RING_POSITION} name="plenary-ring-anchor" />
    </>
  );
});
