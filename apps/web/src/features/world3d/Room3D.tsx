import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Topic } from '@wk/content-schema';
import { useImmersion } from '../room/immersion/store';
import { getDoorSlot } from './layout';
import { ThemedProps, propVariantForTopic } from './props';
import { RoomAmbience } from './rooms/ambience';
import { RoomProgress } from './rooms/progress';
import { RoomHotspotProvider } from './rooms/shared';

function CorridorAccents({ color, length }: { color: string; length: number }) {
  const stripLength = Math.max(2, length - 3);
  return (
    <>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 1.47, 3.25, -length / 2]}>
          <boxGeometry args={[0.05, 0.08, stripLength]} />
          <meshBasicMaterial color={color} transparent opacity={0.5} />
        </mesh>
      ))}
    </>
  );
}

function RoomAccents({ color }: { color: string }) {
  return (
    <>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 5.86, 4.1, -31.75]}>
          <boxGeometry args={[0.08, 0.14, 13.6]} />
          <meshBasicMaterial color={color} transparent opacity={0.45} />
        </mesh>
      ))}
    </>
  );
}

/** Ein Themenraum hinter seiner Hallentür: Gang + Raum mit Themenfarbe, Leinwand und Requisiten. */
export const Room3D = memo(function Room3D({
  topic,
  index,
  total,
}: {
  topic: Topic;
  index: number;
  total: number;
}) {
  const slot = getDoorSlot(index, total);
  const color = topic.color;
  const variant = propVariantForTopic(topic.id);
  const letter = (topic.title.trim().charAt(0) || '?').toUpperCase();

  // Lichtstimmung je Phase/Szene: sanft verschobene Lichtpunkte statt Kamerafahrt.
  const phase = useImmersion((s) => s.phase);
  const sceneIndex = useImmersion((s) => s.sceneIndex);
  const roomLightRef = useRef<THREE.PointLight>(null);
  const warmLightRef = useRef<THREE.PointLight>(null);
  const lightPos = useMemo(() => new THREE.Vector3(0, 6.4, -31), []);
  const warmPos = useMemo(() => new THREE.Vector3(0, 4.2, -37.4), []);
  const lightTarget = useMemo(() => new THREE.Vector3(0, 6.4, -31), []);
  const warmTarget = useMemo(() => new THREE.Vector3(0, 4.2, -37.4), []);

  useFrame((_, delta) => {
    const dt = Math.min(0.25, delta);
    const quiz = phase === 'quiz';
    const theses = phase === 'theses' || phase === 'weight';
    const done = phase === 'done';
    lightTarget.set(
      0,
      quiz ? 6.0 : theses ? 6.5 : 6.4,
      quiz ? -33.5 : theses ? -29.5 : done ? -34.5 : -31,
    );
    warmTarget.set(
      phase === 'intro' ? Math.sin(sceneIndex * 1.15) * 0.7 : 0,
      quiz ? 4.0 : done ? 4.0 : 4.2,
      quiz ? -37.0 : done ? -36.7 : -37.4,
    );
    lightPos.x = THREE.MathUtils.damp(lightPos.x, lightTarget.x, 1.8, dt);
    lightPos.y = THREE.MathUtils.damp(lightPos.y, lightTarget.y, 1.8, dt);
    lightPos.z = THREE.MathUtils.damp(lightPos.z, lightTarget.z, 1.8, dt);
    warmPos.x = THREE.MathUtils.damp(warmPos.x, warmTarget.x, 1.8, dt);
    warmPos.y = THREE.MathUtils.damp(warmPos.y, warmTarget.y, 1.8, dt);
    warmPos.z = THREE.MathUtils.damp(warmPos.z, warmTarget.z, 1.8, dt);
    if (roomLightRef.current) {
      roomLightRef.current.position.copy(lightPos);
      const target = quiz ? 21 : theses ? 15.5 : done ? 24 : 18;
      roomLightRef.current.intensity = THREE.MathUtils.damp(roomLightRef.current.intensity, target, 2.4, dt);
    }
    if (warmLightRef.current) {
      warmLightRef.current.position.copy(warmPos);
      const target = quiz ? 10 : theses ? 7 : done ? 12 : 8;
      warmLightRef.current.intensity = THREE.MathUtils.damp(warmLightRef.current.intensity, target, 2.4, dt);
    }
  });

  const corridorLength = slot.corridorLength;
  const corridorStripCount = Math.max(2, Math.round(corridorLength / 5));
  const corridorStrips = Array.from(
    { length: corridorStripCount },
    (_, i) => (-corridorLength * (i + 0.5)) / corridorStripCount,
  );

  return (
    <group position={slot.doorPosition} rotation={[0, slot.rotationY, 0]}>
      {/* Gang von der Hallentür in den Raum (Länge je Raum gestaffelt) */}
      <mesh position={[0, -0.06, -corridorLength / 2]}>
        <boxGeometry args={[3.1, 0.12, corridorLength]} />
        <meshStandardMaterial color="#f1d4a4" roughness={0.8} metalness={0.12} />
      </mesh>
      <mesh position={[0, 3.92, -corridorLength / 2]}>
        <boxGeometry args={[3.3, 0.18, corridorLength]} />
        <meshStandardMaterial color="#9edcff" roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 1.62, 1.95, -corridorLength / 2]}>
          <boxGeometry args={[0.24, 4.0, corridorLength]} />
          <meshStandardMaterial color="#ffe9c4" roughness={0.85} />
        </mesh>
      ))}
      {corridorStrips.map((z) => (
        <mesh key={z} position={[0, 3.78, z]}>
          <boxGeometry args={[1.5, 0.06, 0.12]} />
          <meshBasicMaterial color={color} transparent opacity={0.75} />
        </mesh>
      ))}
      <CorridorAccents color={color} length={corridorLength} />

      {/* Raum: gleichen lokalen Koordinaten (Leinwand z≈−38.9); der Ursprung ist mit dem
          gestaffelten Gang nach außen verschoben. */}
      <group position={[0, 0, -slot.roomOriginOffset]}>
      {/* Raumhülle */}
      <mesh position={[0, -0.06, -31.75]}>
        <boxGeometry args={[12.4, 0.12, 15.6]} />
        <meshStandardMaterial color="#f7dfb4" roughness={0.78} metalness={0.14} />
      </mesh>
      <mesh position={[0, 8.52, -31.75]}>
        <boxGeometry args={[12.6, 0.24, 15.6]} />
        <meshStandardMaterial color="#9edcff" roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 6.16, 4.2, -31.75]}>
          <boxGeometry args={[0.3, 8.4, 15.6]} />
          <meshStandardMaterial color="#ffe6bd" roughness={0.86} />
        </mesh>
      ))}
      {/* Wandpaneele */}
      {[-1, 1].flatMap((side) =>
        [-27.5, -31.5, -35.5].map((z) => (
          <mesh key={`${side}-${z}`} position={[side * 5.98, 4.1, z]} rotation={[0, side * -Math.PI / 2, 0]}>
            <planeGeometry args={[2.9, 5.6]} />
            <meshStandardMaterial
              color="#fff2d6"
              emissive={color}
              emissiveIntensity={0.1}
              roughness={0.7}
              metalness={0.15}
              side={2}
            />
          </mesh>
        )),
      )}

      {/* Eingangswand um den Gang */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 3.85, 4.2, -24.05]}>
          <boxGeometry args={[4.65, 8.4, 0.3]} />
          <meshStandardMaterial color="#ffd9a0" roughness={0.86} />
        </mesh>
      ))}
      <mesh position={[0, 6.25, -24.05]}>
        <boxGeometry args={[3.1, 4.3, 0.3]} />
        <meshStandardMaterial color="#ffd9a0" roughness={0.86} />
      </mesh>

      {/* Stirnwand + große Leinwand */}
      <mesh position={[0, 4.2, -39.65]}>
        <boxGeometry args={[12.6, 8.4, 0.3]} />
        <meshStandardMaterial color="#ffd9a0" roughness={0.85} />
      </mesh>
      <mesh position={[0, 3.45, -39.36]}>
        <boxGeometry args={[10.7, 5.65, 0.28]} />
        <meshStandardMaterial color="#1a140e" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 3.45, -39.2]}>
        <planeGeometry args={[10.15, 5.1]} />
        <meshStandardMaterial
          color="#24507c"
          emissive={color}
          emissiveIntensity={0.42}
          roughness={0.28}
          metalness={0.1}
        />
      </mesh>
      {[-5.25, 5.25].map((x) => (
        <mesh key={x} position={[x, 3.45, -39.14]}>
          <boxGeometry args={[0.1, 5.15, 0.06]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={`wall-${side}`} position={[side * 5.97, 4.2, -31.75]}>
          <boxGeometry args={[0.06, 6.4, 0.12]} />
          <meshBasicMaterial color={color} transparent opacity={0.55} />
        </mesh>
      ))}
      <mesh position={[0, 0.045, -31.9]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[10.4, 13.2]} />
        <meshBasicMaterial color={color} transparent opacity={0.055} blending={2} depthWrite={false} />
      </mesh>

      <RoomAccents color={color} />

      <RoomHotspotProvider hotspots={topic.hotspots} color={color}>
        <ThemedProps variant={variant} color={color} letter={letter} />
      </RoomHotspotProvider>
      <RoomAmbience variant={variant} />
      <RoomProgress color={color} />

      {/* Raumlicht in Themenfarbe (Intensität/Position je Phase sanft verschoben) */}
      <pointLight
        ref={roomLightRef}
        position={[0, 6.4, -31]}
        color={color}
        intensity={18}
        distance={26}
        decay={2}
      />
      <pointLight
        ref={warmLightRef}
        position={[0, 4.2, -37.4]}
        color="#ffe6c4"
        intensity={8}
        distance={15}
        decay={2}
      />
      </group>
    </group>
  );
});
