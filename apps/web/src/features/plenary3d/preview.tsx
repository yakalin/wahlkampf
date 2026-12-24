/**
 * Eigenständige Vorschau des gemeinsamen Plenarsaals (Dev: /plenary-preview.html).
 *
 * URL-Parameter:
 *   ?cam=0..6          Kamera-Spot aus PLENARY_CAMERA_SPOTS (6 = Sitze von oben)
 *   &quality=high|low  Qualitätsstufe
 *   &ring=0|1          Ringfläche hervorheben
 *   &crowd=0|1         Publikum an/aus
 *   &coloring=aus|demo|alt  Reveal-Einfärbung der Abgeordneten (Demo-Sitzverteilung)
 *   &hud=0|1           Bedienleiste einblenden (Standard: 1)
 *   &fov=<grad>        FOV überschreiben (nur Debug)
 */
import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { PlenaryHall, type SeatColoring } from './PlenaryHall';
import {
  PLENARY_CAMERA_SPOTS,
  PLENARY_SEATS_SPOT_INDEX,
  plenarySeatsFov,
} from './layout';

const params = new URLSearchParams(window.location.search);
const spotCount = PLENARY_CAMERA_SPOTS.length;

type ColoringMode = 'aus' | 'demo' | 'alt';

const DEMO_PARTIES = [
  { partyId: 'cdu-csu', color: '#000000', short: 'CDU/CSU' },
  { partyId: 'afd', color: '#009EE0', short: 'AfD' },
  { partyId: 'spd', color: '#E3000F', short: 'SPD' },
  { partyId: 'gruene', color: '#46962B', short: 'Grüne' },
  { partyId: 'linke', color: '#BE3075', short: 'Linke' },
] as const;

function demoColoring(mode: ColoringMode): SeatColoring | null {
  if (mode === 'aus') return null;
  const parties =
    mode === 'demo'
      ? DEMO_PARTIES.map((p, i) => ({
          partyId: p.partyId,
          color: p.color,
          share: [34, 22, 18, 16, 10][i] ?? 0,
        }))
      : [
          // Andere Reihenfolge/Verteilung, um die Umfärbe-Welle zu prüfen
          { partyId: 'gruene', color: '#46962B', share: 34 },
          { partyId: 'spd', color: '#E3000F', share: 24 },
          { partyId: 'linke', color: '#BE3075', share: 20 },
          { partyId: 'cdu-csu', color: '#000000', share: 14 },
          { partyId: 'afd', color: '#009EE0', share: 8 },
        ];
  return { key: mode, parties };
}

function parseColoring(raw: string | null): ColoringMode {
  if (raw === 'demo' || raw === 'alt') return raw;
  return 'aus';
}

function clampCam(v: number): number {
  return Math.max(0, Math.min(spotCount - 1, Number.isFinite(v) ? Math.round(v) : 0));
}

function App() {
  const [cam, setCam] = useState(() => clampCam(parseInt(params.get('cam') ?? '0', 10)));
  const [quality, setQuality] = useState<'high' | 'low'>(() =>
    params.get('quality') === 'low' ? 'low' : 'high',
  );
  const [ring, setRing] = useState(() => params.get('ring') === '1');
  const [crowd, setCrowd] = useState<boolean | undefined>(() =>
    params.get('crowd') === null ? undefined : params.get('crowd') !== '0',
  );
  const [coloringMode, setColoringMode] = useState<ColoringMode>(() =>
    parseColoring(params.get('coloring')),
  );
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1400,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const coloring = useMemo(() => demoColoring(coloringMode), [coloringMode]);
  const hud = params.get('hud') !== '0';

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const baseSpot = PLENARY_CAMERA_SPOTS[cam] ?? PLENARY_CAMERA_SPOTS[0]!;
  // Optionaler Freiflug für Debug/Screenshots: ?px=..&py=..&pz=..&tx=..&ty=..&tz=..
  const num = (key: string): number | null => {
    const raw = params.get(key);
    if (raw === null) return null;
    const v = Number(raw);
    return Number.isFinite(v) ? v : null;
  };
  const customPos = [num('px'), num('py'), num('pz')] as const;
  const customTarget = [num('tx'), num('ty'), num('tz')] as const;
  const customFov = num('fov');
  const aspect = viewport.w / Math.max(1, viewport.h);
  const fov =
    customFov !== null
      ? Math.max(10, Math.min(160, customFov))
      : cam === PLENARY_SEATS_SPOT_INDEX
        ? plenarySeatsFov(aspect)
        : 52;
  const spot =
    customPos.every((v) => v !== null) || customTarget.every((v) => v !== null)
      ? {
          label: 'Freie Kamera',
          position: (customPos.every((v) => v !== null)
            ? (customPos as [number, number, number])
            : baseSpot.position) as [number, number, number],
          target: (customTarget.every((v) => v !== null)
            ? (customTarget as [number, number, number])
            : baseSpot.target) as [number, number, number],
        }
      : baseSpot;

  useEffect(() => {
    const next = new URLSearchParams(window.location.search);
    next.set('cam', String(cam));
    next.set('quality', quality);
    next.set('ring', ring ? '1' : '0');
    if (crowd !== undefined) next.set('crowd', crowd ? '1' : '0');
    else next.delete('crowd');
    if (coloringMode === 'aus') next.delete('coloring');
    else next.set('coloring', coloringMode);
    window.history.replaceState(null, '', `${window.location.pathname}?${next.toString()}`);
  }, [cam, quality, ring, crowd, coloringMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setCam((c) => (c + 1) % spotCount);
      else if (e.key === 'ArrowLeft') setCam((c) => (c - 1 + spotCount) % spotCount);
      else if (e.key === 'r' || e.key === 'R') setRing((v) => !v);
      else if (e.key === 'q' || e.key === 'Q') setQuality((q) => (q === 'high' ? 'low' : 'high'));
      else if (e.key === 'c' || e.key === 'C')
        setColoringMode((m) => (m === 'aus' ? 'demo' : m === 'demo' ? 'alt' : 'aus'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas
        key={`${cam}-${quality}-${fov.toFixed(2)}`}
        shadows={quality === 'high'}
        dpr={[1, 1.5]}
        camera={{ fov, near: 0.1, far: 200, position: spot.position }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
        onCreated={({ gl }) => {
          gl.setClearColor('#0b1220');
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.04;
        }}
      >
        <color attach="background" args={['#0c1322']} />
        <PlenaryHall quality={quality} ring={ring} crowd={crowd} seatColoring={coloring} />
        <OrbitControls makeDefault target={spot.target} enableDamping dampingFactor={0.08} maxDistance={45} minDistance={1.5} />
      </Canvas>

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
          <span
            style={{
              padding: '6px 10px',
              borderRadius: 999,
              background: 'rgba(10,16,30,0.72)',
              border: '1px solid rgba(255,255,255,0.14)',
              backdropFilter: 'blur(6px)',
            }}
          >
            Kamera {cam + 1}/{spotCount}: {spot.label}
          </span>
          {PLENARY_CAMERA_SPOTS.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCam(i)}
              style={{
                padding: '6px 10px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.18)',
                background: i === cam ? '#3f5fa8' : 'rgba(10,16,30,0.72)',
                color: '#e7edf9',
                cursor: 'pointer',
                fontSize: 12,
              }}
              title={s.label}
            >
              {i}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setRing((v) => !v)}
            style={btn(ring)}
          >
            Ringfläche {ring ? 'an' : 'aus'}
          </button>
          <button
            type="button"
            onClick={() => setQuality((q) => (q === 'high' ? 'low' : 'high'))}
            style={btn(false)}
          >
            Qualität: {quality}
          </button>
          <button
            type="button"
            onClick={() => setCrowd(crowd === false ? true : false)}
            style={btn(crowd !== false)}
          >
            Publikum {crowd === false ? 'aus' : 'an'}
          </button>
          <button
            type="button"
            onClick={() =>
              setColoringMode((m) => (m === 'aus' ? 'demo' : m === 'demo' ? 'alt' : 'aus'))
            }
            style={btn(coloringMode !== 'aus')}
          >
            Einfärbung: {coloringMode}
          </button>
          <span style={{ opacity: 0.65, marginLeft: 'auto' }}>
            Ziehen: Orbit · Rad: Zoom · ←/→: Kamera · R: Ring · Q: Qualität · C: Einfärbung
          </span>
        </div>
      )}
    </div>
  );
}

function btn(active: boolean): React.CSSProperties {
  return {
    padding: '6px 10px',
    borderRadius: 999,
    border: '1px solid rgba(255,255,255,0.18)',
    background: active ? '#3f5fa8' : 'rgba(10,16,30,0.72)',
    color: '#e7edf9',
    cursor: 'pointer',
    fontSize: 12,
  };
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
