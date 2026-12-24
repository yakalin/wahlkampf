/**
 * Sichtbarer Raumfortschritt in 3D (Runde 6): Je beantworteter These leuchtet ein
 * neutraler Balken an den beiden Seitenwänden auf – unabhängig davon, was geantwortet
 * wurde (keine Wertung, jeder Antwortwert zählt gleich).
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useImmersion } from '../../room/immersion/store';

function ProgressLamp({
  position,
  color,
  lit,
  pulse,
}: {
  position: [number, number, number];
  color: string;
  lit: boolean;
  pulse: boolean;
}) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const litRef = useRef(lit);
  litRef.current = lit;
  const pulseRef = useRef(pulse);
  pulseRef.current = pulse;
  const dark = useMemo(() => new THREE.Color('#2a2118'), []);
  const bright = useMemo(() => new THREE.Color(color), [color]);

  useFrame((state, delta) => {
    const mat = matRef.current;
    if (!mat) return;
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    const target = litRef.current
      ? 1.55 + (pulseRef.current ? Math.sin(t * 3 + position[1]) * 0.45 : 0)
      : 0.05;
    mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, Math.max(0.05, target), 5, dt);
    const factor = Math.min(1, Math.max(0, mat.emissiveIntensity / 1.1));
    mat.color.copy(dark).lerp(bright, factor);
  });

  return (
    <mesh position={position}>
      <boxGeometry args={[0.12, 0.34, 0.82]} />
      <meshStandardMaterial
        ref={matRef}
        color="#2a2118"
        emissive={color}
        emissiveIntensity={0.05}
        roughness={0.45}
        metalness={0.15}
      />
    </mesh>
  );
}

export function RoomProgress({ color }: { color: string }) {
  const total = useImmersion((s) => s.thesisTotal);
  const answered = useImmersion((s) => s.answeredCount);
  const phase = useImmersion((s) => s.phase);
  const count = Math.max(1, Math.min(8, total || 5));
  const spacing = 0.62;
  const yStart = 3.64 - ((count - 1) * spacing) / 2;
  const frameHeight = count * spacing + 0.34;
  const frameCenterY = 3.64;

  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          {/* dunkler Rahmen an der Seitenwand */}
          <mesh position={[side * 5.94, frameCenterY, -35.9]}>
            <boxGeometry args={[0.06, frameHeight, 1.06]} />
            <meshStandardMaterial color="#1a140e" roughness={0.6} metalness={0.25} />
          </mesh>
          {Array.from({ length: count }, (_, i) => (
            <ProgressLamp
              key={i}
              position={[side * 5.87, yStart + i * spacing, -35.9]}
              color={color}
              lit={i < answered}
              pulse={phase === 'done'}
            />
          ))}
        </group>
      ))}
    </group>
  );
}
