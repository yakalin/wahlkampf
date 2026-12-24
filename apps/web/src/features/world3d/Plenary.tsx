import { memo } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import { PlenaryHall } from '../plenary3d/PlenaryHall';
import {
  PLENARY_BOARD_POSITION,
  PLENARY_BOARD_ROTATION_Y,
  PLENARY_BOARD_SIZE,
  PLENARY_GROUP_ORIGIN,
  PLENARY_ROTATION_Y,
  PLENARY_RING_POSITION,
} from './plenaryLayout';
import { PLENARY_CORRIDOR_END_X, PLENARY_CORRIDOR_START_X, PLENARY_CORRIDOR_Z } from './layout';
import { FONT_FRAUNCES, FONT_INTER } from './Sky';
import { useWorld } from './store';
import { DoorLeaf } from './Hall';

const CORRIDOR_INNER_HALF = 2.15;
const CORRIDOR_WALL_CENTER = CORRIDOR_INNER_HALF + 0.15;
const CORRIDOR_OUTER_HALF = CORRIDOR_WALL_CENTER + 0.15;

function PlenaryCorridor() {
  const start = PLENARY_CORRIDOR_START_X;
  const end = PLENARY_CORRIDOR_END_X;
  const len = end - start;
  const midX = (start + end) / 2;
  const z = PLENARY_CORRIDOR_Z;
  return (
    <group>
      <mesh position={[midX, -0.08, z]}>
        <boxGeometry args={[len, 0.16, CORRIDOR_OUTER_HALF * 2]} />
        <meshStandardMaterial color="#1a2030" roughness={0.8} metalness={0.12} />
      </mesh>
      <mesh position={[midX, 6.3, z]}>
        <boxGeometry args={[len, 0.2, CORRIDOR_OUTER_HALF * 2]} />
        <meshStandardMaterial color="#101624" roughness={0.9} />
      </mesh>
      {[-CORRIDOR_WALL_CENTER, CORRIDOR_WALL_CENTER].map((dz) => (
        <mesh key={dz} position={[midX, 3.1, z + dz]}>
          <boxGeometry args={[len, 6.3, 0.3]} />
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
        <mesh key={side} position={[midX, 0.045, z + side * (CORRIDOR_INNER_HALF - 0.1)]}>
          <boxGeometry args={[len - 0.2, 0.07, 0.08]} />
          <meshBasicMaterial color="#f5c542" transparent opacity={0.45} />
        </mesh>
      ))}
    </group>
  );
}

/** Große Anzeigetafel an der Seitenwand des gemeinsamen Plenarsaals (Auswertung). */
function PlenaryBoard() {
  const width = 7.05;
  const height = 3.05;
  const bars = [
    { x: -width * 0.32, h: height * 0.26 },
    { x: -width * 0.19, h: height * 0.42 },
    { x: -width * 0.06, h: height * 0.6 },
    { x: width * 0.08, h: height * 0.48 },
    { x: width * 0.22, h: height * 0.7 },
    { x: width * 0.34, h: height * 0.36 },
  ];
  return (
    <group position={PLENARY_BOARD_POSITION} rotation={[0, PLENARY_BOARD_ROTATION_Y, 0]}>
      {/* Leinwand direkt vor der Tafel der Halle */}
      <mesh position={[0, 0, 0.045]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          color="#0a1730"
          emissive="#1f4f9e"
          emissiveIntensity={0.5}
          roughness={0.3}
          metalness={0.1}
        />
      </mesh>
      {[
        [0, height / 2 - 0.07, width, 0.035],
        [0, -height / 2 + 0.07, width, 0.035],
        [-width / 2 + 0.07, 0, 0.035, height],
        [width / 2 - 0.07, 0, 0.035, height],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x ?? 0, y ?? 0, 0.06]}>
          <boxGeometry args={[w ?? 0.05, h ?? 0.05, 0.02]} />
          <meshBasicMaterial color="#f5c542" transparent opacity={0.55} />
        </mesh>
      ))}
      <Text
        position={[0, height * 0.27, 0.075]}
        font={FONT_FRAUNCES}
        fontSize={0.36}
        letterSpacing={0.14}
        anchorX="center"
        anchorY="middle"
        color="#ffe4a8"
      >
        WAHLKAMPF · AUSWERTUNG
      </Text>
      <Text
        position={[0, height * 0.14, 0.075]}
        font={FONT_INTER}
        fontSize={0.145}
        letterSpacing={0.12}
        anchorX="center"
        anchorY="middle"
        color="#9fc4f4"
      >
        ÜBEREINSTIMMUNG MIT DEN PARTEIEN
      </Text>
      {bars.map((b, i) => (
        <mesh key={i} position={[b.x, -height * 0.34 + b.h / 2, 0.07]}>
          <planeGeometry args={[width * 0.062, b.h]} />
          <meshBasicMaterial
            color={i === 4 ? '#f5c542' : '#6fa8ff'}
            transparent
            opacity={i === 4 ? 0.85 : 0.55}
            toneMapped={false}
          />
        </mesh>
      ))}
      <mesh position={[0, -height * 0.34, 0.072]}>
        <planeGeometry args={[width * 0.82, 0.03]} />
        <meshBasicMaterial color="#9fc4f4" transparent opacity={0.55} />
      </mesh>
      <Text
        position={[0, -height * 0.44, 0.075]}
        font={FONT_INTER}
        fontSize={0.115}
        letterSpacing={0.13}
        anchorX="center"
        anchorY="middle"
        color="#7f9bc4"
      >
        HUMORVOLLE VISUALISIERUNG · KEINE WAHLEMPFEHLUNG
      </Text>
    </group>
  );
}

const ENTRANCE_CLEAR_WIDTH = 4.2;
const ENTRANCE_CLEAR_HEIGHT = 5.75;
const ENTRANCE_COLUMN = 0.4;
const ENTRANCE_BEAM = 0.45;
const ENTRANCE_OUTER_TOP = ENTRANCE_CLEAR_HEIGHT + ENTRANCE_BEAM;
const ENTRANCE_DEPTH = 0.5;

/** Animierte Seitentür + Lichtschwelle am Korridorende (Einzug in den freien Eingangsgang). */
function PlenaryEntrance({ open }: { open: boolean }) {
  const width = ENTRANCE_CLEAR_WIDTH;
  const height = ENTRANCE_CLEAR_HEIGHT;
  const outerTop = ENTRANCE_OUTER_TOP;
  const x = PLENARY_CORRIDOR_END_X;
  const z = PLENARY_CORRIDOR_Z;
  const colX = width / 2 + ENTRANCE_COLUMN / 2;
  const gold = (
    <meshStandardMaterial
      color="#e8c16a"
      emissive="#f5c542"
      emissiveIntensity={0.4}
      metalness={0.55}
      roughness={0.35}
    />
  );
  return (
    <group position={[x, 0, z]} rotation={[0, -Math.PI / 2, 0]}>
      {/* Dunkle Lichtschwelle direkt hinter der Wand: verdeckt die Hallenwand (nur von innen
          sichtbar, damit die offene Tür aus dem Korridor freie Sicht in den Saal lässt). */}
      <mesh position={[0, height / 2, -0.1]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial color="#1a2030" toneMapped />
      </mesh>
      <mesh position={[0, height / 2 - 0.15, -0.085]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[width * 0.72, height * 0.84]} />
        <meshBasicMaterial
          color="#ffe2ae"
          transparent
          opacity={0.3}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped
        />
      </mesh>
      {/* Goldener Portalmantel: Ständer + Sturz exakt in der Wandöffnung */}
      {[-colX, colX].map((lx) => (
        <mesh key={lx} position={[lx, outerTop / 2, 0]}>
          <boxGeometry args={[ENTRANCE_COLUMN, outerTop, ENTRANCE_DEPTH]} />
          {gold}
        </mesh>
      ))}
      <mesh position={[0, height + ENTRANCE_BEAM / 2, 0]}>
        <boxGeometry args={[width, ENTRANCE_BEAM, ENTRANCE_DEPTH]} />
        {gold}
      </mesh>
      {/* Zwei Türflügel (öffnen sich nach innen in den freien Gang, bevor die Kamera hindurchfährt) */}
      <DoorLeaf open={open} color="#f5c542" x={-width / 2} side={-1} width={width / 2} height={height - 0.02} />
      <DoorLeaf open={open} color="#f5c542" x={width / 2} side={1} width={width / 2} height={height - 0.02} />
    </group>
  );
}

/** Plenarsaal der Tour: gemeinsamer Saal (ring=false) + Korridor + Anzeigetafel. */
export const Plenary = memo(function Plenary() {
  const quality = useWorld((s) => s.quality);
  const entranceOpen = useWorld((s) => s.openDoors.includes('plenary'));
  const coloring = useWorld((s) => s.plenaryColoring);
  return (
    <>
      <PlenaryCorridor />
      <PlenaryEntrance open={entranceOpen} />
      <group position={PLENARY_GROUP_ORIGIN} rotation={[0, PLENARY_ROTATION_Y, 0]}>
        <PlenaryHall quality={quality} ring={false} seatColoring={coloring} />
      </group>
      <PlenaryBoard />
      <group position={PLENARY_RING_POSITION} name="plenary-ring-anchor" />
    </>
  );
});
