/**
 * Persistenter Hintergrund-Canvas der 3D-Welt (fixed, hinter dem Inhalt).
 *
 * - Aktivierung: `userPreference ?? (WebGL2 verfügbar && !prefers-reduced-motion && !(Mobile && deviceMemory < 4))`
 * - Umschalter „3D an/aus“ unten links (auch im 2D-Fallback sichtbar, sofern WebGL2 geht)
 * - `enabled=false` oder Station `none` → kein Canvas (2D-Fallback bleibt voll funktionsfähig)
 * - Performance: dpr [1, 1.5], frameloop „always“ nur während Kamerafahrten, sonst „demand“;
 *   Qualitätsstufe „low“ (Mobile/schwache Geräte/Software-GL): kein Postprocessing, keine Schatten.
 */
import { Suspense, useEffect, useRef, useState } from 'react';
import {
  createRoot as createThreeRoot,
  events as r3fEvents,
  extend as extendThree,
  type ReconcilerRoot,
} from '@react-three/fiber';
import * as THREE from 'three';
import { useWorld, type WorldQuality } from './store';
import { useContent } from '../../lib/content';
import { usePlainLanguageStore } from '../../lib/plainLanguage';
import { useLocation, useNavigate } from 'react-router';
import { HALL_CAMERA } from './layout';
import { cancelTravelAndArrive, forceRevealOverlay, notifyLocationCommitted, setTravelNavigator, syncOverlayClass, useTravelNavigate } from './transition';
import { stationForPath } from './TravelLink';
import { World } from './World';
import './world.css';

interface Capabilities {
  supported: boolean;
  autoEnabled: boolean;
  lowTier: boolean;
}

let capsCache: Capabilities | null = null;

function detectCapabilities(): Capabilities {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, autoEnabled: false, lowTier: true };
  }

  let supported = false;
  let softwareRenderer = false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    if (gl) {
      supported = true;
      try {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
        softwareRenderer = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
      } catch {
        softwareRenderer = false;
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    supported = false;
  }

  const reduced =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  const lowTier = softwareRenderer || mobile || memory < 4 || cores <= 4;
  const autoEnabled = supported && !reduced && !(mobile && memory < 4);
  return { supported, autoEnabled, lowTier };
}

function getCapabilities(): Capabilities {
  if (!capsCache) capsCache = detectCapabilities();
  return capsCache;
}

function useCapabilities(): Capabilities {
  const [caps, setCaps] = useState<Capabilities>(getCapabilities);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      capsCache = detectCapabilities();
      setCaps(capsCache);
    };
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return caps;
}

/**
 * Minimaler R3F-Host umgeht die Suspense-Gate-Logik von <Canvas>: Der WebGL-Root wird
 * direkt auf dem <canvas> erzeugt und über ResizeObserver an die Fenstergröße gekoppelt.
 */
function WorldHost({
  quality,
  frameloop,
  bundle,
  onNavigate,
}: {
  quality: WorldQuality;
  frameloop: 'always' | 'demand';
  bundle: ReturnType<typeof useContent>['bundle'];
  onNavigate: (to: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<ReconcilerRoot<HTMLCanvasElement> | null>(null);
  const qualityRef = useRef(quality);
  qualityRef.current = quality;
  const frameloopRef = useRef(frameloop);
  frameloopRef.current = frameloop;
  const bundleRef = useRef(bundle);
  bundleRef.current = bundle;
  const navigateRef = useRef(onNavigate);
  navigateRef.current = onNavigate;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    let root: ReconcilerRoot<HTMLCanvasElement>;
    extendThree(THREE as unknown as Parameters<typeof extendThree>[0]);
    try {
      root = createThreeRoot(canvas);
    } catch (err) {
      console.warn('[world3d] WebGL-Initialisierung fehlgeschlagen', err);
      return;
    }
    rootRef.current = root;

    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      return {
        width: Math.max(1, Math.round(rect.width || window.innerWidth)),
        height: Math.max(1, Math.round(rect.height || window.innerHeight)),
        top: 0,
        left: 0,
      };
    };

    const q = qualityRef.current;
    root
      .configure({
        size: measure(),
        shadows: q === 'high',
        frameloop: frameloopRef.current,
        dpr: [1, 1.5],
        gl: {
          antialias: q === 'high',
          powerPreference: 'high-performance',
          alpha: false,
          stencil: false,
        },
        camera: {
          fov: 56,
          near: 0.1,
          far: 520,
          position: HALL_CAMERA.position,
        },
        events: r3fEvents,
        onCreated: (state) => {
          // Tageslicht-Comic: neutrale Tonwertkurve, etwas hellere Belichtung, blauer Fallback-Himmel
          state.gl.toneMapping = THREE.NeutralToneMapping;
          state.gl.toneMappingExposure = 1.18;
          state.gl.setClearColor('#58b6f5');
          state.scene.background = new THREE.Color('#58b6f5');
          state.events.connect?.(wrap);
        },
      })
      .then(() => {
        if (rootRef.current !== root) return;
        root.render(
          <Suspense fallback={null}>
            <World quality={qualityRef.current} bundle={bundleRef.current} onNavigate={(to) => navigateRef.current(to)} />
          </Suspense>,
        );
      })
      .catch((err) => {
        console.warn('[world3d] WebGL-Konfiguration fehlgeschlagen', err);
      });

    let resizeTimer = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (rootRef.current !== root) return;
        root.configure({ size: measure() }).catch(() => {});
      }, 40);
    });
    ro.observe(wrap);

    return () => {
      window.clearTimeout(resizeTimer);
      ro.disconnect();
      rootRef.current = null;
      try {
        root.unmount();
      } catch {
        /* bereits freigegeben */
      }
    };
  }, []);

  // Qualitätswechsel (nur selten): Szene mit neuer Qualitätsstufe rendern
  useEffect(() => {
    rootRef.current?.render(
      <Suspense fallback={null}>
        <World quality={quality} bundle={bundle} onNavigate={(to) => navigateRef.current(to)} />
      </Suspense>,
    );
  }, [quality, bundle]);

  return (
    <div ref={wrapRef} className="wk-r3f-host" aria-hidden="true">
      <canvas ref={canvasRef} tabIndex={-1} />
    </div>
  );
}

export default function WorldCanvas() {
  const station = useWorld((s) => s.station);
  const enabled = useWorld((s) => s.enabled);
  const userPreference = useWorld((s) => s.userPreference);
  const setUserPreference = useWorld((s) => s.setUserPreference);
  const setEnabled = useWorld((s) => s.setEnabled);
  const setQuality = useWorld((s) => s.setQuality);
  const quality = useWorld((s) => s.quality);
  const travelling = useWorld((s) => s.travelling);

  const caps = useCapabilities();
  const { bundle, plainLanguageAvailable } = useContent();
  const plainPreference = usePlainLanguageStore((s) => s.preference);
  const plainOverride = usePlainLanguageStore((s) => s.sessionOverride);
  const setPlainPreference = usePlainLanguageStore((s) => s.setPreference);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [langLeft, setLangLeft] = useState<number | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const travelTo = useTravelNavigate();

  // Route ist nach der Ankunft tatsächlich gemountet → Overlay jetzt erst einblenden.
  useEffect(() => {
    notifyLocationCommitted();
  }, [location.key]);

  // Übergangs-Manager kann global navigieren (Route wechselt erst NACH Ankunft).
  useEffect(() => {
    setTravelNavigator(navigate);
    syncOverlayClass();
    return () => setTravelNavigator(null);
  }, [navigate]);

  // 3D-Entscheidung + Qualitätsstufe in den Store spiegeln
  useEffect(() => {
    setEnabled(userPreference ?? caps.autoEnabled);
    setQuality(caps.lowTier ? 'low' : 'high');
  }, [userPreference, caps, setEnabled, setQuality]);

  const effectiveQuality: WorldQuality = caps.lowTier ? 'low' : quality;
  const sceneActive = enabled && caps.supported && station.kind !== 'none';

  // HTML-Overlays / Pointer-Pass-Through nur bei aktiver 3D-Szene
  useEffect(() => {
    document.documentElement.classList.toggle('wk-3d', sceneActive);
    if (!sceneActive) {
      cancelTravelAndArrive();
      forceRevealOverlay();
    }
    return () => {
      document.documentElement.classList.remove('wk-3d');
    };
  }, [sceneActive]);

  const showToggle = caps.supported && station.kind !== 'none';
  // Einfache Sprache: nur im Solo-Rundgang (im Gruppenmodus entscheidet der Host)
  const soloRoute = stationForPath(location.pathname) !== null;
  const showLangToggle = plainLanguageAvailable && soloRoute && plainOverride === null;

  // Sprach-Schalter rechts neben den 3D-Schalter setzen (folgt dessen Position/Breite)
  useEffect(() => {
    if (!showLangToggle) return;
    const update = () => {
      const r = toggleRef.current?.getBoundingClientRect();
      setLangLeft(r && r.width > 0 ? Math.round(r.right + 8) : null);
    };
    update();
    const id = window.setInterval(update, 500);
    window.addEventListener('resize', update);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', update);
    };
  }, [showLangToggle, showToggle]);

  return (
    <>
      {sceneActive && (
        <div className="wk-world-layer" aria-hidden="true">
          <WorldHost
            quality={effectiveQuality}
            frameloop={travelling ? 'always' : 'demand'}
            bundle={bundle}
            onNavigate={(to) => {
              const target = stationForPath(to);
              if (target) travelTo(to, target);
              else navigate(to);
            }}
          />
          {/* Weicher Papier-Wipe als Fallback, falls die Zielszene auf langsamen Geräten
              länger zum Kompilieren/ersten Rendern braucht (verzögert sichtbar, siehe world.css). */}
          <div className="wk-travel-cover" aria-hidden="true" />
        </div>
      )}

      {showToggle && (
        <button
          ref={toggleRef}
          type="button"
          className="wk-3d-toggle"
          aria-pressed={enabled}
          aria-label={`3D-Ansicht ${enabled ? 'ausschalten' : 'einschalten'}`}
          title="3D-Ansicht umschalten"
          onClick={() => setUserPreference(!enabled)}
        >
          <span className="wk-3d-toggle-dot" aria-hidden="true" />
          <span>3D {enabled ? 'an' : 'aus'}</span>
        </button>
      )}

      {showLangToggle && (
        <button
          type="button"
          className="wk-3d-toggle wk-lang-toggle"
          style={langLeft !== null ? { left: langLeft } : undefined}
          aria-pressed={plainPreference}
          aria-label={`Einfache Sprache ${plainPreference ? 'ausschalten' : 'einschalten'}`}
          title="Kürzere Sätze und einfache Wörter"
          onClick={() => setPlainPreference(!plainPreference)}
        >
          <span className="wk-3d-toggle-dot" aria-hidden="true" />
          <span>Einfache Sprache {plainPreference ? 'an' : 'aus'}</span>
        </button>
      )}
    </>
  );
}
