import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type { Topic } from '@wk/content-schema';
import {
  HALL_CENTER,
  HALL_DOOR_RADIUS,
  HALL_WALL_HEIGHT,
  HALL_WALL_RADIUS,
  PLENARY_PORTAL_ANGLE_DEG,
  PLENARY_PORTAL_HEIGHT,
  PLENARY_PORTAL_WIDTH,
  getDoorSlot,
  hallDoorAnglesDeg,
  plenaryPortalPosition,
} from './layout';
import { FONT_FRAUNCES, FONT_INTER } from './Sky';
import { useWorld } from './store';

const DOOR_WIDTH = 3.2;
const DOOR_HEIGHT = 4.9;
const RAIL_RADIUS = 16.4;

/* Plenarsaal-Portal in der gekrümmten Hallenwand: klare Öffnung = Türflügel,
 * Rahmen füllt die Wandöffnung bündig in voller Wandstärke (leicht vorstehend). */
const PORTAL_CLEAR_WIDTH = PLENARY_PORTAL_WIDTH;
const PORTAL_CLEAR_HEIGHT = PLENARY_PORTAL_HEIGHT;
const PORTAL_COLUMN = 0.46;
const PORTAL_BEAM = 0.46;
const PORTAL_DEPTH = 0.66;
const PORTAL_OUTER_HALF = PORTAL_CLEAR_WIDTH / 2 + PORTAL_COLUMN;
const PORTAL_OUTER_TOP = PORTAL_CLEAR_HEIGHT + PORTAL_BEAM;
/** Wandenden ragen minimal in die Rahmenschenkel (in deren Tiefe verdeckt) – keine Fugen. */
const PORTAL_WALL_OVERLAP = 0.06;
const PORTAL_LINTEL_OVERLAP = 0.05;

interface Opening {
  center: number;
  half: number;
  height: number;
  kind: 'door' | 'portal';
}

function buildOpenings(count: number): Opening[] {
  const doorHalf = (Math.atan(DOOR_WIDTH / 2 / HALL_DOOR_RADIUS) * 180) / Math.PI + 0.2;
  const portalHalf =
    (Math.atan((PORTAL_OUTER_HALF - PORTAL_WALL_OVERLAP) / HALL_WALL_RADIUS) * 180) / Math.PI +
    0.12;
  const doors: Opening[] = hallDoorAnglesDeg(count).map((center) => ({
    center,
    half: doorHalf,
    height: DOOR_HEIGHT + 0.1,
    kind: 'door' as const,
  }));
  const portal: Opening = {
    center: PLENARY_PORTAL_ANGLE_DEG,
    half: portalHalf,
    height: PORTAL_OUTER_TOP - PORTAL_LINTEL_OVERLAP,
    kind: 'portal',
  };
  return [...doors, portal].sort((a, b) => a.center - b.center);
}

interface Segment {
  from: number;
  to: number;
  y0: number;
  y1: number;
  key: string;
}

function buildWallSegments(openings: Opening[]): Segment[] {
  const segs: Segment[] = [];
  let cursor = -90;
  for (const op of openings) {
    const start = op.center - op.half;
    const end = op.center + op.half;
    if (start - cursor > 0.4) {
      segs.push({ from: cursor, to: start, y0: 0, y1: HALL_WALL_HEIGHT, key: `wall-${cursor.toFixed(1)}` });
    }
    segs.push({
      from: start,
      to: end,
      y0: op.height,
      y1: HALL_WALL_HEIGHT,
      key: `lintel-${op.center.toFixed(1)}`,
    });
    cursor = Math.max(cursor, end);
  }
  if (90 - cursor > 0.4) {
    segs.push({ from: cursor, to: 90, y0: 0, y1: HALL_WALL_HEIGHT, key: `wall-${cursor.toFixed(1)}-end` });
  }
  return segs;
}

function WallSegment({ seg, alt }: { seg: Segment; alt: boolean }) {
  const midDeg = (seg.from + seg.to) / 2;
  const mid = (midDeg * Math.PI) / 180;
  const span = ((seg.to - seg.from) * Math.PI) / 180;
  const width = RAIL_RADIUS * span * 1.03;
  const height = seg.y1 - seg.y0;
  return (
    <mesh
      position={[
        HALL_CENTER[0] + Math.sin(mid) * RAIL_RADIUS,
        seg.y0 + height / 2,
        HALL_CENTER[2] - Math.cos(mid) * RAIL_RADIUS,
      ]}
      rotation={[0, -mid, 0]}
      receiveShadow
    >
      <boxGeometry args={[width, height, 0.55]} />
      <meshStandardMaterial color={alt ? '#fff2d6' : '#ffe6bd'} roughness={0.88} metalness={0.02} />
    </mesh>
  );
}

export function DoorLeaf({
  open,
  color,
  x,
  side,
  width,
  height,
}: {
  open: boolean;
  color: string;
  /** Scharnier-x (lokal) */
  x: number;
  /** -1 = linkes Blatt (öffnet nach +Y), +1 = rechtes Blatt (öffnet nach -Y) */
  side: -1 | 1;
  width: number;
  height: number;
}) {
  const pivotRef = useRef<THREE.Group>(null);
  const progress = useRef(0);
  useFrame((_, rawDelta) => {
    const delta = Math.min(0.25, Math.max(0.001, rawDelta));
    const target = open ? 1 : 0;
    const k = 1 - Math.exp(-delta * 7.5);
    progress.current += (target - progress.current) * k;
    const g = pivotRef.current;
    if (g) {
      // sanftes Öffnen nach innen (Richtung Gang, lokales -z)
      const angle = progress.current * 1.48;
      g.rotation.y = side === -1 ? angle : -angle;
    }
  });
  return (
    <group ref={pivotRef} position={[x, 0, 0.035]}>
      <group position={[side === -1 ? width / 2 : -width / 2, height / 2, 0]}>
        <mesh>
          <boxGeometry args={[width, height, 0.1]} />
          <meshStandardMaterial
            color="#fff0d0"
            emissive={color}
            emissiveIntensity={0.32}
            metalness={0.35}
            roughness={0.4}
          />
        </mesh>
        {/* Glaseinsatz / Lichtschlitz */}
        <mesh position={[0, 0.35, 0.056]}>
          <planeGeometry args={[width * 0.66, height * 0.62]} />
          <meshStandardMaterial
            color="#fff8e6"
            emissive={color}
            emissiveIntensity={0.5}
            roughness={0.25}
            metalness={0.3}
            transparent
            opacity={0.85}
          />
        </mesh>
        <mesh position={[0, 0.35, 0.06]}>
          <boxGeometry args={[0.06, height * 0.62, 0.02]} />
          <meshStandardMaterial color="#3a2a20" metalness={0.6} roughness={0.35} />
        </mesh>
        {/* Griff */}
        <mesh position={[side === -1 ? width * 0.38 : -width * 0.38, -0.1, 0.1]}>
          <boxGeometry args={[0.07, 0.62, 0.08]} />
          <meshStandardMaterial color="#ffd43b" metalness={0.75} roughness={0.28} />
        </mesh>
      </group>
    </group>
  );
}

function HallDoor({
  topic,
  index,
  total,
  completed,
  suggested,
  hovered,
  open,
  onHover,
  onSelect,
}: {
  topic: Topic;
  index: number;
  total: number;
  completed: boolean;
  suggested: boolean;
  hovered: boolean;
  open: boolean;
  onHover: (index: number | null) => void;
  onSelect: (topicId: string) => void;
}) {
  const slot = useMemo(() => getDoorSlot(index, total), [index, total]);
  const color = topic.color;

  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );

  const setCursor = (value: string) => {
    document.body.style.cursor = value;
  };

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover(index);
    setCursor('pointer');
  };
  const onOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover(null);
    setCursor('');
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setCursor('');
    onSelect(topic.id);
  };

  // Die Gruppe sitzt auf dem Boden an der Tür; die Tür selbst beginnt bei y=0.
  return (
    <group position={slot.doorPosition} rotation={[0, slot.rotationY, 0]}>
      {/* Rahmen in Themenfarbe */}
      {[-1.72, 1.72].map((x) => (
        <mesh key={x} position={[x, (DOOR_HEIGHT + 0.35) / 2, 0.06]}>
          <boxGeometry args={[0.34, DOOR_HEIGHT + 0.35, 0.55]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={hovered ? 0.75 : 0.3} roughness={0.45} metalness={0.15} />
        </mesh>
      ))}
      <mesh position={[0, DOOR_HEIGHT + 0.2, 0.06]}>
        <boxGeometry args={[3.78, 0.4, 0.55]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={hovered ? 0.75 : 0.3} roughness={0.45} metalness={0.15} />
      </mesh>
      {/* Sockel */}
      <mesh position={[0, 0.09, 0.2]}>
        <boxGeometry args={[3.9, 0.18, 0.9]} />
        <meshStandardMaterial color="#d99a5e" roughness={0.7} metalness={0.2} />
      </mesh>

      {/* Leuchtendes Portal / offener Durchgang */}
      <mesh position={[0, DOOR_HEIGHT / 2, -0.02]}>
        <planeGeometry args={[DOOR_WIDTH, DOOR_HEIGHT]} />
        <meshBasicMaterial color="#ffe9bf" transparent opacity={0.82} depthWrite={false} side={2} />
      </mesh>
      <mesh position={[0, DOOR_HEIGHT / 2, -0.01]}>
        <planeGeometry args={[DOOR_WIDTH, DOOR_HEIGHT]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={open ? 0.34 : completed ? (hovered ? 0.58 : 0.44) : hovered ? 0.38 : 0.26}
          depthWrite={false}
          side={2}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, DOOR_HEIGHT / 2, 0]}>
        <planeGeometry args={[DOOR_WIDTH * 0.92, DOOR_HEIGHT * 0.94]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={hovered ? 0.32 : completed ? 0.24 : 0.12}
          blending={2 /* THREE.AdditiveBlending */}
          depthWrite={false}
          side={2}
          toneMapped={false}
        />
      </mesh>
      {/* Helle Lichtkante im Portal */}
      <mesh position={[0, DOOR_HEIGHT / 2, 0.012]}>
        <planeGeometry args={[DOOR_WIDTH * 0.26, DOOR_HEIGHT * 0.72]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={hovered ? 0.14 : completed ? 0.08 : 0.03}
          blending={2}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* Animierte Türflügel: öffnen sich vor der Durchfahrt */}
      <DoorLeaf open={open} color={color} x={-DOOR_WIDTH / 2} side={-1} width={DOOR_WIDTH / 2 - 0.03} height={DOOR_HEIGHT - 0.04} />
      <DoorLeaf open={open} color={color} x={DOOR_WIDTH / 2} side={1} width={DOOR_WIDTH / 2 - 0.03} height={DOOR_HEIGHT - 0.04} />

      {/* Schild mit Titel */}
      <mesh position={[0, 5.78, 0.28]}>
        <boxGeometry args={[3.85, 1.2, 0.18]} />
        <meshStandardMaterial color="#fffdf6" roughness={0.55} metalness={0.25} />
      </mesh>
      <mesh position={[-1.78, 5.78, 0.38]}>
        <boxGeometry args={[0.08, 0.92, 0.05]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <Text
        position={[0.04, 5.78, 0.39]}
        font={FONT_INTER}
        fontSize={0.31}
        maxWidth={3.2}
        lineHeight={1.16}
        textAlign="center"
        anchorX="center"
        anchorY="middle"
        color={hovered ? '#ffffff' : '#1a140e'}
        outlineWidth={0.006}
        outlineColor="#fffdf6"
      >
        {topic.title}
      </Text>

      {/* Status: abgeschlossen (goldener Diamant) / vorgeschlagen (Pfeil) */}
      {completed && (
        <mesh position={[0, 6.62, 0.34]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.24, 0.24, 0.12]} />
          <meshStandardMaterial color="#f5c542" emissive="#f5c542" emissiveIntensity={1.1} metalness={0.4} roughness={0.3} />
        </mesh>
      )}
      {!completed && suggested && (
        <mesh position={[0, 6.68, 0.34]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.22, 0.4, 4]} />
          <meshStandardMaterial color="#f5c542" emissive="#f5c542" emissiveIntensity={1.3} />
        </mesh>
      )}

      {/* Klickfläche (unsichtbar) */}
      <mesh
        position={[0, 3.4, 0.55]}
        onPointerOver={onOver}
        onPointerOut={onOut}
        onClick={onClick}
      >
        <planeGeometry args={[4.3, 7.1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} side={2} />
      </mesh>
    </group>
  );
}

function PlenaryPortal({ onNavigate, open }: { onNavigate: (to: string) => void; open: boolean }) {
  const pos = useMemo(() => plenaryPortalPosition(), []);
  const rotation = (-PLENARY_PORTAL_ANGLE_DEG * Math.PI) / 180;
  const colX = PORTAL_CLEAR_WIDTH / 2 + PORTAL_COLUMN / 2;
  const gold = (
    <meshStandardMaterial
      color="#ffd43b"
      emissive="#f5c542"
      emissiveIntensity={0.45}
      metalness={0.55}
      roughness={0.35}
    />
  );
  return (
    <group position={pos} rotation={[0, rotation, 0]}>
      {/* Schwelle: schließt den Boden zwischen Halle und Korridor, bündig mit dem Hallenboden */}
      <mesh position={[0, -0.035, 0]} receiveShadow>
        <boxGeometry args={[4.9, 0.1, 1.7]} />
        <meshStandardMaterial color="#e8cda0" roughness={0.78} metalness={0.05} />
      </mesh>
      {/* Rahmen: zwei Ständer + Sturz zwischen den Ständern, volle Wandstärke, leicht vorstehend */}
      {[-colX, colX].map((x) => (
        <mesh key={x} position={[x, PORTAL_OUTER_TOP / 2, 0]}>
          <boxGeometry args={[PORTAL_COLUMN, PORTAL_OUTER_TOP, PORTAL_DEPTH]} />
          {gold}
        </mesh>
      ))}
      <mesh position={[0, PORTAL_CLEAR_HEIGHT + PORTAL_BEAM / 2, 0]}>
        <boxGeometry args={[PORTAL_CLEAR_WIDTH, PORTAL_BEAM, PORTAL_DEPTH]} />
        {gold}
      </mesh>
      {/* Licht im Durchgang (gedämpft, wenn die Flügel offen sind) */}
      <mesh position={[0, PORTAL_CLEAR_HEIGHT / 2, 0.02]}>
        <planeGeometry args={[PORTAL_CLEAR_WIDTH, PORTAL_CLEAR_HEIGHT]} />
        <meshBasicMaterial
          color="#ffd88a"
          transparent
          opacity={open ? 0.14 : 0.6}
          depthWrite={false}
          side={2}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, PORTAL_CLEAR_HEIGHT / 2, 0.035]}>
        <planeGeometry args={[PORTAL_CLEAR_WIDTH * 0.8, PORTAL_CLEAR_HEIGHT * 0.9]} />
        <meshBasicMaterial
          color="#fff0c8"
          transparent
          opacity={open ? 0.06 : 0.22}
          blending={2}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* Türflügel: passen exakt in die klare Öffnung, öffnen nach außen durch die Wandöffnung */}
      <DoorLeaf
        open={open}
        color="#f5c542"
        x={-PORTAL_CLEAR_WIDTH / 2}
        side={-1}
        width={PORTAL_CLEAR_WIDTH / 2}
        height={PORTAL_CLEAR_HEIGHT - 0.02}
      />
      <DoorLeaf
        open={open}
        color="#f5c542"
        x={PORTAL_CLEAR_WIDTH / 2}
        side={1}
        width={PORTAL_CLEAR_WIDTH / 2}
        height={PORTAL_CLEAR_HEIGHT - 0.02}
      />
      {/* Schild auf der Wandfläche über dem Rahmen */}
      <mesh position={[0, 6.27, 0.36]}>
        <boxGeometry args={[4.6, 1.0, 0.16]} />
        <meshStandardMaterial color="#fffdf6" roughness={0.5} metalness={0.3} />
      </mesh>
      <Text
        position={[0, 6.29, 0.46]}
        font={FONT_FRAUNCES}
        fontSize={0.46}
        anchorX="center"
        anchorY="middle"
        color="#1a140e"
      >
        Plenarsaal
      </Text>
      <mesh
        position={[0, 3.9, 0.5]}
        onClick={(e) => {
          e.stopPropagation();
          onNavigate('/plenarsaal');
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        <planeGeometry args={[4.6, 7.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} side={2} />
      </mesh>
    </group>
  );
}

/** Eingangshalle: heller Stein, Säulen, Lichtschacht und halbrunde Türwand. */
export const Hall = memo(function Hall({
  topics,
  completed,
  suggestedId,
  shadows,
  onNavigate,
}: {
  topics: Topic[];
  completed: Set<string>;
  suggestedId?: string;
  shadows: boolean;
  onNavigate: (to: string) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const openDoors = useWorld((s) => s.openDoors);

  const openings = useMemo(() => buildOpenings(topics.length), [topics.length]);
  const segments = useMemo(() => buildWallSegments(openings), [openings]);

  const columnAngles = useMemo(() => {
    const centers = [
      ...hallDoorAnglesDeg(topics.length),
      PLENARY_PORTAL_ANGLE_DEG,
    ].sort((a, b) => a - b);
    const mids: number[] = [];
    for (let i = 1; i < centers.length; i++) {
      const a = centers[i - 1];
      const b = centers[i];
      if (a !== undefined && b !== undefined && b - a > 8) mids.push((a + b) / 2);
    }
    return mids;
  }, [topics.length]);

  const oculusFloor = useMemo(() => [0, 0.02, -7.5] as const, []);

  return (
    <group>
      {/* Boden */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[HALL_CENTER[0], 0, HALL_CENTER[2]]} receiveShadow>
        <circleGeometry args={[16.3, 56]} />
        <meshStandardMaterial color="#f1d4a4" roughness={0.72} metalness={0.14} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -7.4]}>
        <circleGeometry args={[7.6, 48]} />
        <meshStandardMaterial color="#ffe9c4" roughness={0.6} metalness={0.18} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -7.4]}>
        <ringGeometry args={[7.55, 7.72, 56]} />
        <meshBasicMaterial color="#ff5ca8" transparent opacity={0.55} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -7.4]}>
        <ringGeometry args={[3.6, 3.68, 48]} />
        <meshBasicMaterial color="#7a5a3a" transparent opacity={0.32} />
      </mesh>

      {/* Halbrunde Wand */}
      {segments.map((seg, i) => (
        <WallSegment key={seg.key} seg={seg} alt={i % 2 === 1} />
      ))}

      {/* Rückwand mit Durchgang zum Vorplatz */}
      <mesh position={[-10.0, 4.9, 1.6]}>
        <boxGeometry args={[13.3, 9.8, 0.45]} />
        <meshStandardMaterial color="#ffd9a0" roughness={0.85} />
      </mesh>
      <mesh position={[10.0, 4.9, 1.6]}>
        <boxGeometry args={[13.3, 9.8, 0.45]} />
        <meshStandardMaterial color="#ffd9a0" roughness={0.85} />
      </mesh>
      <mesh position={[0, 8.2, 1.6]}>
        <boxGeometry args={[6.7, 3.2, 0.45]} />
        <meshStandardMaterial color="#ffd9a0" roughness={0.85} />
      </mesh>
      {[-16.45, 16.45].map((x) => (
        <mesh key={x} position={[x, 4.9, -0.95]}>
          <boxGeometry args={[0.45, 9.8, 5.2]} />
          <meshStandardMaterial color="#f2bd80" roughness={0.86} />
        </mesh>
      ))}

      {/* Decke */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[HALL_CENTER[0], 9.8, HALL_CENTER[2]]}>
        <circleGeometry args={[16.35, 56]} />
        <meshStandardMaterial color="#9edcff" roughness={0.9} />
      </mesh>

      {/* Lichtschacht / Oculus */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 9.74, -7.4]}>
        <circleGeometry args={[3.1, 36]} />
        <meshBasicMaterial color="#fff0cf" />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 9.72, -7.4]}>
        <ringGeometry args={[3.12, 3.45, 40]} />
        <meshBasicMaterial color="#f5c542" transparent opacity={0.6} />
      </mesh>
      <mesh position={[0, 4.85, -7.4]}>
        <cylinderGeometry args={[2.6, 6.0, 9.6, 28, 1, true]} />
        <meshBasicMaterial
          color="#ffe5b0"
          transparent
          opacity={0.075}
          depthWrite={false}
          side={2}
          blending={2}
        />
      </mesh>
      <mesh position={[0, 4.85, -7.4]}>
        <cylinderGeometry args={[1.3, 3.2, 9.6, 24, 1, true]} />
        <meshBasicMaterial
          color="#fff2d2"
          transparent
          opacity={0.06}
          depthWrite={false}
          side={2}
          blending={2}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[oculusFloor[0], oculusFloor[1], oculusFloor[2]]}>
        <circleGeometry args={[5.2, 36]} />
        <meshBasicMaterial color="#ffe0a8" transparent opacity={0.1} blending={2} depthWrite={false} />
      </mesh>

      {/* Säulen zwischen den Türen */}
      {columnAngles.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const r = 13.1;
        const x = HALL_CENTER[0] + Math.sin(rad) * r;
        const z = HALL_CENTER[2] - Math.cos(rad) * r;
        return (
          <group key={deg} position={[x, 0, z]}>
            <mesh position={[0, 4.15, 0]} castShadow={shadows}>
              <cylinderGeometry args={[0.36, 0.42, 8.3, 16]} />
              <meshStandardMaterial color="#fffdf6" roughness={0.78} />
            </mesh>
            <mesh position={[0, 8.42, 0]}>
              <boxGeometry args={[1.1, 0.4, 1.1]} />
              <meshStandardMaterial color="#fff2d6" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.22, 0]}>
              <boxGeometry args={[1.05, 0.44, 1.05]} />
              <meshStandardMaterial color="#ffd9a0" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.9, 0]}>
              <cylinderGeometry args={[0.54, 0.48, 0.5, 16]} />
              <meshStandardMaterial color="#ffe9bf" roughness={0.82} />
            </mesh>
          </group>
        );
      })}

      {/* Türen */}
      {topics.map((topic, i) => (
        <HallDoor
          key={topic.id}
          topic={topic}
          index={i}
          total={topics.length}
          completed={completed.has(topic.id)}
          suggested={suggestedId === topic.id}
          hovered={hovered === i}
          open={openDoors.includes(`door:${topic.id}`)}
          onHover={setHovered}
          onSelect={(id) => onNavigate(`/raum/${id}`)}
        />
      ))}

      {/* Seitenportal zum Plenarsaal */}
      <PlenaryPortal onNavigate={onNavigate} open={openDoors.includes('plenary')} />

      {/* Licht */}
      <pointLight position={[0, 7.3, -8]} color="#ffe3bd" intensity={26} distance={36} decay={2} />
      <pointLight position={[0, 4.2, -15]} color="#ffd7a2" intensity={10} distance={22} decay={2} />
    </group>
  );
});
