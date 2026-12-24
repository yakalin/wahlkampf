import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import type { ContentBundle } from '@wk/content-schema';
import CameraRig from './CameraRig';
import { Entrance } from './Entrance';
import { FrameInsetSync } from './FrameInsetSync';
import { LobbyCrowd } from './LobbyCrowd';
import { Hall } from './Hall';
import { Plenary } from './Plenary';
import { Room3D } from './Room3D';
import { SkyDome, Stars } from './Sky';
import { useWorld, type Station, type WorldQuality } from './store';
import { stationKey } from './layout';
import { useWorldTour } from './useWorldTour';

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
 * Die komplette zusammenhängende Welt: Vorplatz, Halle, Themenräume, Plenarsaal.
 *
 * Übergänge (Runde 6): Während einer Kamerafahrt bleiben Quellzone, Zielzone und – sofern die
 * Route durch die Halle führt – die Halle als Brücke gemountet und sichtbar. Früher wurden
 * Zonen per Kameraposition ein-/ausgeblendet; das riss zwischen zwei Räumen bzw.
 * Raum → Plenarsaal Lücken auf (nur Himmel) und ließ durch die wechselnde Lichtanzahl
 * ständig Shader-Programme neu kompilieren. Jetzt wird die Zielszene vor dem Fahrtbeginn
 * fertig kompiliert (`readyStationKey`), und die CameraRig startet erst danach.
 */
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
  const { orderedTopics, completed: completedSet, suggested } = useWorldTour(bundle);
  const interactive = useWorld((s) => s.interactive);
  const station = useWorld((s) => s.station);
  const travelling = useWorld((s) => s.travelling);
  const setReadyStationKey = useWorld((s) => s.setReadyStationKey);

  // Quellzone merken, solange die Fahrt läuft; danach bleibt nur noch die aktive Zone.
  const activeKey = stationKey(station);
  const currentRef = useRef<Station>(station);
  const previousRef = useRef<Station>(station);
  if (stationKey(currentRef.current) !== activeKey) {
    previousRef.current = currentRef.current;
    currentRef.current = station;
  }
  const previous = previousRef.current;
  const travellingFromOther = travelling && stationKey(previous) !== activeKey;

  const showEntrance =
    station.kind === 'entrance' || (travellingFromOther && previous.kind === 'entrance');
  // Halle ist aktive Zone, Quellzone – oder die Brücke, wenn die Route zwischen zwei
  // Nicht-Hallen-Zonen durch die Halle führt (Raum ↔ Raum, Raum ↔ Plenarsaal, Vorplatz ↔ …).
  const plenaryToPlenary = station.kind === 'plenary' && previous.kind === 'plenary';
  const showHall =
    station.kind === 'hall' ||
    (travellingFromOther && (previous.kind === 'hall' || !plenaryToPlenary));
  const showPlenary =
    station.kind === 'plenary' || (travellingFromOther && previous.kind === 'plenary');
  const showRoom = (topicId: string) =>
    (station.kind === 'room' && station.topicId === topicId) ||
    (travellingFromOther && previous.kind === 'room' && previous.topicId === topicId);

  // Host-Präsentation: Türen/Portale nicht anklickbar
  const handleNavigate = useMemo(
    () => (interactive ? onNavigate : () => {}),
    [interactive, onNavigate],
  );

  const shadows = quality === 'high';

  // Zielzone samt Brücke vor der Kamerafahrt fertig kompilieren. `gl.compile` erfasst auch
  // noch nicht im Sichtfeld liegende Materialien; `compileAsync` wartet zusätzlich auf das
  // Linken der Shader (KHR_parallel_shader_compile). Die CameraRig hält die Kamera bis
  // `readyStationKey` gesetzt ist am Startpunkt fest.
  // Beim allerersten Mount (Kamera noch nicht bereit) wird erst nach dem ersten Paint
  // kompiliert, damit der Seitenaufbau nicht durch die Kompilierung blockiert wird.
  useLayoutEffect(() => {
    let cancelled = false;
    let timer = 0;
    let raf = 0;
    setReadyStationKey(null);
    const finish = () => {
      if (!cancelled) setReadyStationKey(activeKey);
    };
    const compile = () => {
      if (cancelled) return;
      try {
        const renderer = gl as THREE.WebGLRenderer & {
          compileAsync?: (s: THREE.Scene, c: THREE.Camera) => Promise<unknown>;
        };
        if (typeof renderer.compileAsync === 'function') {
          void Promise.resolve(renderer.compileAsync.call(gl, scene, camera)).then(finish, finish);
        } else {
          gl.compile(scene, camera);
          finish();
        }
      } catch {
        finish();
      }
      // Sicherheitsnetz, falls die Kompilierung auf einem exotischen Renderer nie auflöst.
      timer = window.setTimeout(finish, 1500);
    };
    if (!useWorld.getState().cameraReady) {
      raf = requestAnimationFrame(compile);
    } else {
      compile();
    }
    invalidate();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [activeKey, quality, gl, scene, camera, invalidate, setReadyStationKey]);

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

      {showEntrance && <Entrance shadows={shadows} />}
      {/* Runde 10: Teilnehmende der Gruppen-Lobby als Figuren auf dem Vorplatz */}
      {showEntrance && <LobbyCrowd quality={quality} />}
      {showHall && (
        <Hall
          topics={orderedTopics}
          completed={completedSet}
          suggestedId={suggested?.id}
          shadows={shadows}
          onNavigate={handleNavigate}
        />
      )}
      {orderedTopics.map((topic, i) =>
        showRoom(topic.id) ? (
          <Room3D key={topic.id} topic={topic} index={i} total={orderedTopics.length} />
        ) : null,
      )}
      {showPlenary && <Plenary />}

      <CameraRig bundle={bundle} />
      {/* nach der CameraRig: rückt das Bild neben belegte Panel-Ränder */}
      <FrameInsetSync />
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
