/**
 * Gemeinsame 3D-Bausteine der Raum-Immersion (Runde 6):
 * - Hotspot-Kontext: Zuordnung Requisite → Intro-Szene (aus dem Content-Pack)
 * - HotspotTarget: klickbare Requisite (Raycast) + schwebender Entdecken-Marker
 */
import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Hotspot } from '@wk/content-schema';
import { useImmersion } from '../../room/immersion/store';

export type Vec3 = [number, number, number];

interface RoomHotspotContextValue {
  hotspots: Hotspot[];
  color: string;
}

const RoomHotspotContext = createContext<RoomHotspotContextValue>({
  hotspots: [],
  color: '#ffd43b',
});

export function RoomHotspotProvider({
  hotspots,
  color,
  children,
}: {
  hotspots: Hotspot[];
  color: string;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ hotspots, color }), [hotspots, color]);
  return <RoomHotspotContext.Provider value={value}>{children}</RoomHotspotContext.Provider>;
}

function HotspotMarker({
  position,
  color,
  active,
  discovered,
}: {
  position: Vec3;
  color: string;
  active: boolean;
  discovered: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const scaleRef = useRef(1);
  const camera = useThree((s) => s.camera);
  const worldPos = useMemo(() => new THREE.Vector3(), []);

  const materials = useMemo(
    () => ({
      ring: new THREE.MeshBasicMaterial({
        color: '#ffd43b',
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      core: new THREE.MeshStandardMaterial({
        color: '#ffd43b',
        emissive: '#ff9d00',
        emissiveIntensity: 1.0,
        roughness: 0.3,
        metalness: 0.15,
      }),
    }),
    [],
  );

  const baseColor = useMemo(() => new THREE.Color(), []);
  const targetColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const dt = Math.min(0.25, delta);
    const t = state.clock.elapsedTime;
    const g = groupRef.current;
    if (g) {
      g.position.y = position[1] + Math.sin(t * 2.1 + position[0]) * 0.07;
      g.rotation.y = t * (active ? 2.4 : 1.1);
      // In Nahaufnahmen (z. B. Kaffeetasse) den Marker nicht riesig wirken lassen:
      // seine Weltgröße an den Kameraabstand koppeln.
      g.getWorldPosition(worldPos);
      const proximity = Math.min(1, Math.max(0.35, camera.position.distanceTo(worldPos) / 5.5));
      const targetScale = (active ? 1.38 : discovered ? 0.86 : 1) * proximity;
      scaleRef.current = THREE.MathUtils.damp(scaleRef.current, targetScale, 8, dt);
      g.scale.setScalar(scaleRef.current);
    }
    if (ringRef.current) {
      const pulse = (t * (active ? 1.5 : 0.85)) % 1;
      const s = 0.8 + pulse * 0.9;
      ringRef.current.scale.setScalar(s);
      materials.ring.opacity = (1 - pulse) * (active ? 0.95 : 0.65);
      ringRef.current.rotation.x = Math.PI / 2;
    }
    if (coreRef.current) {
      coreRef.current.rotation.x = t * 0.7;
      coreRef.current.rotation.z = t * 0.4;
    }
    targetColor.set(discovered && !active ? color : '#ffd43b');
    baseColor.copy(materials.core.color);
    baseColor.lerp(targetColor, Math.min(1, dt * 8));
    materials.core.color.copy(baseColor);
    materials.core.emissive.set(active ? '#ffd43b' : discovered ? color : '#ff9d00');
    materials.core.emissiveIntensity = THREE.MathUtils.damp(
      materials.core.emissiveIntensity,
      active ? 2.2 : discovered ? 0.75 : 1.05,
      6,
      dt,
    );
  });

  return (
    <group ref={groupRef} position={position}>
      <mesh ref={coreRef} material={materials.core}>
        <octahedronGeometry args={[0.17, 0]} />
      </mesh>
      <mesh ref={ringRef} material={materials.ring}>
        <torusGeometry args={[0.28, 0.032, 8, 24]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <torusGeometry args={[0.2, 0.022, 6, 20]} />
        <meshBasicMaterial color="#fff6e0" transparent opacity={active ? 0.95 : 0.55} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Umschließt eine Requisite: nur wenn für `propKey` ein Hotspot im Content definiert ist,
 * wird sie klickbar und bekommt einen schwebenden Marker. `position` ist die Position der
 * Requisite im Raum, `marker` die Marker-Position relativ dazu.
 */
export function HotspotTarget({
  propKey,
  position = [0, 0, 0],
  marker = [0, 2.5, 0],
  showMarker = true,
  children,
}: {
  propKey: string;
  position?: Vec3;
  marker?: Vec3;
  showMarker?: boolean;
  children: ReactNode;
}) {
  const { hotspots, color } = useContext(RoomHotspotContext);
  const hotspot = hotspots.find((h) => h.prop === propKey);
  const active = useImmersion((s) => s.activeHotspot === propKey);
  const phase = useImmersion((s) => s.phase);
  const sceneIndex = useImmersion((s) => s.sceneIndex);
  const discovered = useImmersion((s) => s.discovered.includes(propKey));
  const toggleHotspot = useImmersion((s) => s.toggleHotspot);
  // Automatische Führung: In der Intro-Szene mit verknüpfter Requisite hebt sich
  // der Marker hervor, ohne dass geklickt werden muss.
  const guided = phase === 'intro' && hotspot?.scene === sceneIndex;
  const highlighted = active || guided;

  if (!hotspot) {
    return (
      <group position={position}>{children}</group>
    );
  }

  const setCursor = (cursor: string) => {
    if (typeof document !== 'undefined') document.body.style.cursor = cursor;
  };

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        toggleHotspot(propKey);
        setCursor('auto');
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setCursor('pointer');
      }}
      onPointerOut={() => setCursor('auto')}
    >
      {children}
      {showMarker && (
        <HotspotMarker position={marker} color={color} active={highlighted} discovered={discovered} />
      )}
    </group>
  );
}
