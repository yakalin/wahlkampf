import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import type { ContentBundle } from '@wk/content-schema';
import { useSolo } from '../../lib/soloStore';
import { getNextSuggestion, getTourTopics } from '../hall/tour';
import CameraRig from './CameraRig';
import { Entrance } from './Entrance';
import { Hall } from './Hall';
import { Plenary } from './Plenary';
import { Room3D } from './Room3D';
import { SkyDome, Stars } from './Sky';
import { useWorld, type Station, type WorldQuality } from './store';
import { HALL_CENTER, HALL_DOOR_RADIUS, getDoorSlot, ROOM_CORRIDOR_LENGTH, ROOM_HALF_WIDTH } from './layout';

/** Synchronisiert den Frameloop: während Kamerafahrten durchgehend, sonst bedarfsgesteuert. */
function FrameloopSync() {
  const travelling = useWorld((s) => s.travelling);
  const setFrameloop = useThree((s) => s.setFrameloop);
  useEffect(() => {
    setFrameloop(travelling ? 'always' : 'demand');
  }, [travelling, setFrameloop]);
  return null;
}

/** Hält die Nachfrage-Render-Schleife in Bewegung (Idle-Schweben, Parallax-Glättung, Hover). */
function IdleFrames({ quality }: { quality: WorldQuality }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const ms = quality === 'low' ? 70 : 40;
    const id = window.setInterval(() => {
      if (!document.hidden) invalidate();
    }, ms);
    return () => window.clearInterval(id);
  }, [invalidate, quality]);
  return null;
}

/**
 * Blendet Szenen aus, sobald sie für die aktuelle Kameraposition nicht mehr sichtbar sind
 * (z. B. Zielraum weit voraus oder alter Raum hinter der Kamera). Spart Draw-Calls.
 */
function SceneGate({
  test,
  children,
}: {
  test: (pos: { x: number; y: number; z: number }) => boolean;
  children: ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const visible = test(camera.position);
    if (g.visible !== visible) g.visible = visible;
  });
  return <group ref={ref}>{children}</group>;
}

function roomVisible(slot: ReturnType<typeof getDoorSlot>, pos: { x: number; y: number; z: number }) {
  const dx = pos.x - slot.doorPosition[0];
  const dz = pos.z - slot.doorPosition[2];
  const along = dx * slot.outward[0] + dz * slot.outward[2];
  const lateral = Math.abs(dx * slot.outward[2] - dz * slot.outward[0]);
  if (along > -8 && along < ROOM_CORRIDOR_LENGTH + 20) {
    return lateral < (along > ROOM_CORRIDOR_LENGTH - 1 ? ROOM_HALF_WIDTH + 10 : 9);
  }
  return Math.hypot(dx, dz) < 12;
}

/** Die komplette zusammenhängende Welt: Vorplatz, Halle, Themenräume, Plenarsaal. */
export const World = memo(function World({
  quality,
  bundle,
  onNavigate,
}: {
  quality: WorldQuality;
  bundle: ContentBundle;
  onNavigate: (to: string) => void;
}) {
  const { gl, scene, camera, invalidate } = useThree();
  const completedTopics = useSolo((s) => s.completedTopics);
  const tourOrder = useSolo((s) => s.tourOrder);
  const station = useWorld((s) => s.station);
  const travelling = useWorld((s) => s.travelling);

  // Nur die aktuelle Szene (während Kamerafahrten zusätzlich die vorherige) rendern –
  // hält die Draw-Calls und Lichtquellen klein (besonders auf schwachen Geräten).
  const activeKind = station.kind;
  const activeRoomId = station.kind === 'room' ? station.topicId : null;
  const currentRef = useRef<{ kind: Station['kind']; roomId: string | null }>({
    kind: activeKind,
    roomId: activeRoomId,
  });
  const previousRef = useRef<{ kind: Station['kind']; roomId: string | null }>({
    kind: activeKind,
    roomId: activeRoomId,
  });
  if (currentRef.current.kind !== activeKind || currentRef.current.roomId !== activeRoomId) {
    previousRef.current = currentRef.current;
    currentRef.current = { kind: activeKind, roomId: activeRoomId };
  }
  const showKind = (kind: Station['kind']) =>
    activeKind === kind || (travelling && previousRef.current.kind === kind);
  const showRoom = (topicId: string) =>
    (activeKind === 'room' && activeRoomId === topicId) ||
    (travelling && previousRef.current.kind === 'room' && previousRef.current.roomId === topicId);

  const orderedTopics = useMemo(() => getTourTopics(bundle, tourOrder), [bundle, tourOrder]);
  const completedSet = useMemo(() => new Set(completedTopics), [completedTopics]);
  const suggested = useMemo(
    () => getNextSuggestion(bundle, orderedTopics, completedTopics),
    [bundle, orderedTopics, completedTopics],
  );

  const shadows = quality === 'high';

  // Shader der neu eingeblendeten Zielszene frühzeitig kompilieren, damit beim ersten
  // Betreten kein Ruckler durch Material-Kompilierung entsteht.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        gl.compile(scene, camera);
      } catch {
        /* nicht kritisch */
      }
      invalidate();
    });
    return () => cancelAnimationFrame(id);
  }, [station, quality, gl, scene, camera, invalidate]);

  return (
    <>
      <SkyDome />
      <Stars />

      <hemisphereLight args={['#a9c0f0', '#2a2018', 0.78]} />
      <ambientLight intensity={0.32} color="#c9dcff" />
      <directionalLight
        position={[-38, 34, 28]}
        intensity={1.45}
        color="#ffd4a2"
        castShadow={shadows}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={1}
        shadow-camera-far={160}
        shadow-bias={-0.0006}
      />
      <directionalLight position={[26, 18, 12]} intensity={0.38} color="#8fb4ff" />

      {showKind('entrance') && (
        <SceneGate test={(p) => p.z > -3.5}>
          <Entrance shadows={shadows} />
        </SceneGate>
      )}
      {showKind('hall') && (
        <SceneGate
          test={(p) =>
            p.z < 2.5 &&
            Math.hypot(p.x - HALL_CENTER[0], p.z - HALL_CENTER[2]) < (p.z > -22 ? HALL_DOOR_RADIUS + 9 : 8)
          }
        >
          <Hall
            topics={orderedTopics}
            completed={completedSet}
            suggestedId={suggested?.id}
            shadows={shadows}
            onNavigate={onNavigate}
          />
        </SceneGate>
      )}
      {orderedTopics.map((topic, i) =>
        showRoom(topic.id) ? (
          <SceneGate
            key={topic.id}
            test={(p) => roomVisible(getDoorSlot(i, orderedTopics.length), p)}
          >
            <Room3D topic={topic} index={i} total={orderedTopics.length} />
          </SceneGate>
        ) : null,
      )}
      {showKind('plenary') && (
        <SceneGate test={(p) => p.x > 8.5}>
          <Plenary />
        </SceneGate>
      )}

      <CameraRig bundle={bundle} />
      <FrameloopSync />
      <IdleFrames quality={quality} />

      {quality === 'high' && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.42} luminanceThreshold={0.7} luminanceSmoothing={0.28} mipmapBlur />
          <Vignette eskil={false} offset={0.22} darkness={0.5} />
        </EffectComposer>
      )}
    </>
  );
});
