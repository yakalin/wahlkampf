/**
 * Eigenständige Vorschau der Themenräume (Dev: /room-preview.html).
 *
 * URL-Parameter:
 *   ?topic=<id>         Themenraum (Standard: erstes Thema des Packs)
 *   ?cam=0..6           Kamerawinkel (0 = echte Raumkamera)
 *   ?px=..&py=..&pz=..  freie lokale Kameraposition (ersetzen den Preset-Blick)
 *   &tx=..&ty=..&tz=..  freies lokales Blickziel
 *   &q=low|high         Qualität (Standard: high)
 *   &hud=0|1            Bedienleiste (Standard: 1)
 *   &shell=0|1          Raumhülle an/aus (Standard: 1)
 *   &phase=intro|quiz|theses|weight|done   Immersions-Phase (Standard: intro)
 *   &scene=<n>          0-basierte Intro-Szene (Standard: 0)
 *   &answers=<n>        beantwortete Thesen für die Fortschritts-Leuchten (Standard: 0)
 *
 * Tastatur: ←/→ Kamera wechseln, 1..6 direkt, H Hülle umschalten.
 */
import { StrictMode, Suspense, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { ContentBundle } from '@wk/content-schema';
import { fetchBundle, makeContentApi } from '../../lib/content';
import { getTourTopics } from '../hall/tour';
import { getDoorSlot, roomLocalToWorld, type Vec3 } from './layout';
import { Room3D } from './Room3D';
import { useImmersion, type RoomPhase } from '../room/immersion/store';

interface View {
  label: string;
  position: Vec3;
  target: Vec3;
}

const VIEWS: View[] = [
  { label: 'Raumkamera', position: [0, 3.05, -26.6], target: [0, 3.05, -38.6] },
  { label: 'Links vorn', position: [-4.6, 4.7, -25.6], target: [0, 2.0, -36.6] },
  { label: 'Rechts vorn', position: [4.6, 4.7, -25.6], target: [0, 2.0, -36.6] },
  { label: 'Requisiten links', position: [-0.6, 2.5, -30.6], target: [-4.3, 1.7, -36.2] },
  { label: 'Requisiten rechts', position: [0.6, 2.5, -30.6], target: [4.3, 1.7, -36.2] },
  { label: 'Mitte nah', position: [0, 2.0, -32.2], target: [0, 1.4, -36.0] },
  { label: 'Oben', position: [0, 7.7, -29.6], target: [0, 0.8, -36.2] },
];

const params = new URLSearchParams(window.location.search);

const PHASES: RoomPhase[] = ['intro', 'quiz', 'theses', 'weight', 'done'];

function parsePhase(raw: string | null): RoomPhase {
  return PHASES.includes(raw as RoomPhase) ? (raw as RoomPhase) : 'intro';
}

function parseIntParam(raw: string | null, fallback: number, min: number, max: number): number {
  const n = raw === null ? NaN : parseInt(raw, 10);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function parseVec(keys: [string, string, string]): Vec3 | null {
  const raw = keys.map((k) => params.get(k));
  if (raw.some((v) => v === null)) return null;
  const nums = raw.map((v) => Number(v));
  return nums.every((n) => Number.isFinite(n)) ? (nums as Vec3) : null;
}

function CameraSync({ position, target }: { position: Vec3; target: Vec3 }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { target?: THREE.Vector3; update?: () => void } | null;
  useEffect(() => {
    camera.position.set(...position);
    if (controls?.target) {
      controls.target.set(...target);
      controls.update?.();
    } else {
      camera.lookAt(...target);
    }
    camera.updateProjectionMatrix();
  }, [camera, controls, position, target]);
  return null;
}

function Preview({
  bundle,
  topicId,
  viewIndex,
  custom,
  phase,
  scene,
  answers,
}: {
  bundle: ContentBundle;
  topicId: string;
  viewIndex: number;
  custom: { position: Vec3; target: Vec3 } | null;
  phase: RoomPhase;
  scene: number;
  answers: number;
}) {
  const topics = useMemo(() => getTourTopics(bundle, null), [bundle]);
  const topic = topics.find((t) => t.id === topicId) ?? topics[0];
  const index = topic ? topics.indexOf(topic) : 0;
  const sync = useImmersion((s) => s.sync);

  useEffect(() => {
    if (!topic) return;
    sync({
      topicId: topic.id,
      phase,
      sceneIndex: scene,
      quizIndex: 0,
      thesisIndex: 0,
      thesisTotal: 5,
      answeredCount: answers,
    });
  }, [sync, topic, phase, scene, answers]);

  if (!topic) return null;
  const slot = getDoorSlot(index, topics.length);
  const view = custom ?? VIEWS[Math.max(0, Math.min(VIEWS.length - 1, viewIndex))] ?? VIEWS[0]!;
  const worldPos = roomLocalToWorld(slot, view.position);
  const worldTarget = roomLocalToWorld(slot, view.target);

  return (
    <>
      <color attach="background" args={['#070c18']} />
      <hemisphereLight args={['#a9c0f0', '#2a2018', 0.78]} />
      <ambientLight intensity={0.32} color="#c9dcff" />
      <directionalLight position={[-38, 34, 28]} intensity={1.45} color="#ffd4a2" />
      <directionalLight position={[26, 18, 12]} intensity={0.38} color="#8fb4ff" />
      <Room3D topic={topic} index={index} total={topics.length} />
      <CameraSync position={worldPos} target={worldTarget} />
      <OrbitControls makeDefault target={worldTarget} enableDamping dampingFactor={0.08} maxDistance={60} minDistance={1.0} />
    </>
  );
}

function App() {
  const [bundle, setBundle] = useState<ContentBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [topicId, setTopicId] = useState(params.get('topic') ?? '');
  const [viewIndex, setViewIndex] = useState(() => {
    const n = parseInt(params.get('cam') ?? '0', 10);
    return Number.isFinite(n) ? Math.max(0, Math.min(VIEWS.length - 1, n)) : 0;
  });
  const [hud, setHud] = useState(params.get('hud') !== '0');
  const [phase, setPhase] = useState<RoomPhase>(() => parsePhase(params.get('phase')));
  const [scene, setScene] = useState(() => parseIntParam(params.get('scene'), 0, 0, 20));
  const [answers, setAnswers] = useState(() => parseIntParam(params.get('answers'), 0, 0, 8));
  const activeHotspot = useImmersion((s) => s.activeHotspot);
  const discovered = useImmersion((s) => s.discovered);
  const custom = useMemo(() => {
    const position = parseVec(['px', 'py', 'pz']);
    const target = parseVec(['tx', 'ty', 'tz']);
    return position && target ? { position, target } : null;
  }, []);

  useEffect(() => {
    fetchBundle('btw2025')
      .then((b) => {
        setBundle(b);
        if (!topicId) setTopicId(b.pack.topics[0] ?? b.topics[0]?.id ?? '');
      })
      .catch((e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const topics = useMemo(() => (bundle ? getTourTopics(bundle, null) : []), [bundle]);
  const topic = topics.find((t) => t.id === topicId) ?? topics[0];
  const maxScene = Math.max(0, (topic?.intro.scenes.length ?? 1) - 1);
  const clampedScene = Math.min(scene, maxScene);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setViewIndex((i) => (i + 1) % VIEWS.length);
      else if (e.key === 'ArrowLeft') setViewIndex((i) => (i - 1 + VIEWS.length) % VIEWS.length);
      else if (/^[1-9]$/.test(e.key)) {
        const i = Number(e.key) - 1;
        if (i < VIEWS.length) setViewIndex(i);
      } else if (e.key === 'h' || e.key === 'H') setHud((v) => !v);
      else if (e.key === 'p' || e.key === 'P') {
        setPhase((p) => PHASES[(PHASES.indexOf(p) + 1) % PHASES.length] ?? 'intro');
      } else if (e.key === 's' || e.key === 'S') {
        setScene((s) => (s + 1) % Math.max(1, maxScene + 1));
      } else if (e.key === 'a' || e.key === 'A') {
        setAnswers((a) => (a + 1) % 6);
      } else if (e.key === 't' || e.key === 'T') {
        const idx = topics.findIndex((t) => t.id === topicId);
        const next = topics[(idx + 1) % Math.max(1, topics.length)];
        if (next) setTopicId(next.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [topics, topicId, maxScene]);

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      {error ? (
        <div style={{ color: '#fecaca', fontFamily: 'system-ui, sans-serif', padding: 24 }}>{error}</div>
      ) : !bundle || !topic ? (
        <div style={{ color: '#cbd5e1', fontFamily: 'system-ui, sans-serif', padding: 24 }}>Lade Raum …</div>
      ) : (
        <Canvas
          key={`${topic.id}-${viewIndex}-${custom ? 'custom' : 'preset'}`}
          camera={{ fov: 56, near: 0.1, far: 220, position: [0, 3, 0] }}
          gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.06;
          }}
        >
          <Suspense fallback={null}>
            <Preview
              bundle={bundle}
              topicId={topic.id}
              viewIndex={viewIndex}
              custom={custom}
              phase={phase}
              scene={clampedScene}
              answers={answers}
            />
          </Suspense>
        </Canvas>
      )}

      {hud && (
        <div
          style={{
            position: 'fixed',
            left: 16,
            right: 16,
            bottom: 14,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            fontFamily: 'ui-sans-serif, system-ui, sans-serif',
            fontSize: 12,
            color: '#e7edf9',
          }}
        >
          <span style={{ padding: '6px 10px', borderRadius: 999, background: 'rgba(10,16,30,0.72)' }}>
            Raum: <strong>{topic?.title ?? '–'}</strong> ({topic?.id})
          </span>
          <span style={{ padding: '6px 10px', borderRadius: 999, background: 'rgba(10,16,30,0.72)' }}>
            Blick {custom ? 'frei' : `${viewIndex + 1}/${VIEWS.length}`}: {custom ? 'px/py/pz' : VIEWS[viewIndex]?.label}
          </span>
          <span style={{ padding: '6px 10px', borderRadius: 999, background: 'rgba(10,16,30,0.72)' }}>
            Hotspots: {discovered.length}/{topic?.hotspots.length ?? 0}
            {activeHotspot ? ` · aktiv: ${activeHotspot}` : ' · klickbar im 3D'}
          </span>
          <button
            type="button"
            onClick={() => setPhase((p) => PHASES[(PHASES.indexOf(p) + 1) % PHASES.length] ?? 'intro')}
            style={{
              padding: '6px 10px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(92,200,255,0.28)',
              color: '#e7edf9',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            Phase: {phase}
          </button>
          <button
            type="button"
            onClick={() => setScene((s) => (clampedScene + 1) % (maxScene + 1))}
            style={{
              padding: '6px 10px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(92,200,255,0.28)',
              color: '#e7edf9',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            Szene: {clampedScene + 1}/{maxScene + 1}
          </button>
          <button
            type="button"
            onClick={() => setAnswers((a) => (a + 1) % 6)}
            style={{
              padding: '6px 10px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(92,200,255,0.28)',
              color: '#e7edf9',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            Thesen beantwortet: {answers}/5
          </button>
          {custom ? null : VIEWS.map((v, i) => (
            <button
              key={v.label}
              type="button"
              onClick={() => setViewIndex(i)}
              style={{
                padding: '6px 10px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.16)',
                background: i === viewIndex ? 'rgba(92,200,255,0.28)' : 'rgba(10,16,30,0.72)',
                color: '#e7edf9',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {i + 1} {v.label}
            </button>
          ))}
          {topics.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTopicId(t.id)}
              style={{
                padding: '6px 10px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.16)',
                background: t.id === topic?.id ? 'rgba(92,200,255,0.28)' : 'rgba(10,16,30,0.72)',
                color: '#e7edf9',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {t.id}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
