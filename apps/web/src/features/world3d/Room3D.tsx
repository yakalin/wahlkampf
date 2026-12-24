import { memo } from 'react';
import type { Topic } from '@wk/content-schema';
import { getDoorSlot } from './layout';
import { ThemedProps, propVariantForTopic } from './props';

function AccentStrips({ color }: { color: string }) {
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 1.47, 3.25, -12]}>
            <boxGeometry args={[0.05, 0.08, 21]} />
            <meshBasicMaterial color={color} transparent opacity={0.5} />
          </mesh>
          <mesh position={[side * 5.86, 4.1, -31.75]}>
            <boxGeometry args={[0.08, 0.14, 13.6]} />
            <meshBasicMaterial color={color} transparent opacity={0.45} />
          </mesh>
        </group>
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

  return (
    <group position={slot.doorPosition} rotation={[0, slot.rotationY, 0]}>
      {/* Gang von der Hallentür in den Raum */}
      <mesh position={[0, -0.06, -12]}>
        <boxGeometry args={[3.1, 0.12, 24]} />
        <meshStandardMaterial color="#1a2030" roughness={0.8} metalness={0.12} />
      </mesh>
      <mesh position={[0, 3.92, -12]}>
        <boxGeometry args={[3.3, 0.18, 24]} />
        <meshStandardMaterial color="#121826" roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 1.62, 1.95, -12]}>
          <boxGeometry args={[0.24, 4.0, 24]} />
          <meshStandardMaterial color="#1c2334" roughness={0.85} />
        </mesh>
      ))}
      {[-4, -9, -14, -19, -23].map((z) => (
        <mesh key={z} position={[0, 3.78, z]}>
          <boxGeometry args={[1.5, 0.06, 0.12]} />
          <meshBasicMaterial color={color} transparent opacity={0.75} />
        </mesh>
      ))}

      {/* Raumhülle */}
      <mesh position={[0, -0.06, -31.75]}>
        <boxGeometry args={[12.4, 0.12, 15.6]} />
        <meshStandardMaterial color="#161c2c" roughness={0.78} metalness={0.14} />
      </mesh>
      <mesh position={[0, 8.52, -31.75]}>
        <boxGeometry args={[12.6, 0.24, 15.6]} />
        <meshStandardMaterial color="#0d1322" roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 6.16, 4.2, -31.75]}>
          <boxGeometry args={[0.3, 8.4, 15.6]} />
          <meshStandardMaterial color="#131a2b" roughness={0.86} />
        </mesh>
      ))}
      {/* Wandpaneele */}
      {[-1, 1].flatMap((side) =>
        [-27.5, -31.5, -35.5].map((z) => (
          <mesh key={`${side}-${z}`} position={[side * 5.98, 4.1, z]} rotation={[0, side * -Math.PI / 2, 0]}>
            <planeGeometry args={[2.9, 5.6]} />
            <meshStandardMaterial
              color="#18223a"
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
          <meshStandardMaterial color="#151c2d" roughness={0.86} />
        </mesh>
      ))}
      <mesh position={[0, 6.25, -24.05]}>
        <boxGeometry args={[3.1, 4.3, 0.3]} />
        <meshStandardMaterial color="#151c2d" roughness={0.86} />
      </mesh>

      {/* Stirnwand + große Leinwand */}
      <mesh position={[0, 4.2, -39.65]}>
        <boxGeometry args={[12.6, 8.4, 0.3]} />
        <meshStandardMaterial color="#0e1525" roughness={0.85} />
      </mesh>
      <mesh position={[0, 3.45, -39.36]}>
        <boxGeometry args={[10.7, 5.65, 0.28]} />
        <meshStandardMaterial color="#060a14" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 3.45, -39.2]}>
        <planeGeometry args={[10.15, 5.1]} />
        <meshStandardMaterial
          color="#0c1a30"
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

      <AccentStrips color={color} />

      <ThemedProps variant={variant} color={color} letter={letter} />

      {/* Raumlicht in Themenfarbe */}
      <pointLight position={[0, 6.4, -31]} color={color} intensity={42} distance={26} decay={2} />
      <pointLight position={[0, 4.2, -37.4]} color="#ffe6c4" intensity={12} distance={15} decay={2} />
    </group>
  );
});
