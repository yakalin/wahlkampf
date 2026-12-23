import { memo, useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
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

      {showKind('entrance') && <Entrance shadows={shadows} />}
      {showKind('hall') && (
        <Hall
          topics={orderedTopics}
          completed={completedSet}
          suggestedId={suggested?.id}
          shadows={shadows}
          onNavigate={onNavigate}
        />
      )}
      {orderedTopics.map((topic, i) =>
        showRoom(topic.id) ? (
          <Room3D key={topic.id} topic={topic} index={i} total={orderedTopics.length} />
        ) : null,
      )}
      {showKind('plenary') && <Plenary />}

      <CameraRig bundle={bundle} />
      <IdleFrames quality={quality} />

      {quality === 'high' && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.55} luminanceThreshold={0.68} luminanceSmoothing={0.28} mipmapBlur />
          <Vignette eskil={false} offset={0.22} darkness={0.5} />
        </EffectComposer>
      )}
    </>
  );
});
