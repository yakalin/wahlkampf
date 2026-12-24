/**
 * Choreografierte Übergänge der 3D-Tour.
 *
 * Ablauf bei `travelTo(path, station)`:
 *   1. aktuelles Overlay blendet aus (~250 ms, CSS-Klasse an <html>)
 *   2. Kamera-Rig fährt auf einer physischen Schiene (Tür öffnet vorher, Kurve mit
 *      Bogenlängen-Parametrisierung) zur Zielstation
 *   3. erst NACH Ankunft (travelling === false) wird die Route gewechselt und das neue
 *      Overlay gleitet über ~400 ms herein
 *
 * 2D-Fallback / prefers-reduced-motion: sofortige Navigation ohne Wartezeit.
 * Browser-Zurück/Vorwärts läuft über denselben Mechanismus (useStation startet die Fahrt).
 */
import { useCallback, useLayoutEffect } from 'react';
import { create } from 'zustand';
import { stationKey } from './layout';
import { useWorld, type Station } from './store';

interface TravelUiState {
  /** true, solange Overlay ausgeblendet ist (Fade-out / Fahrt / Routewechsel) */
  overlayHidden: boolean;
  pendingPath: string | null;
  hideOverlay(): void;
  showOverlay(): void;
  setPendingPath(path: string | null): void;
}

export const useTravelUi = create<TravelUiState>()((set) => ({
  overlayHidden: false,
  pendingPath: null,
  hideOverlay: () => set({ overlayHidden: true }),
  showOverlay: () => set({ overlayHidden: false }),
  setPendingPath: (pendingPath) => set({ pendingPath }),
}));

let navigatorFn: ((to: string) => void) | null = null;
let startTimer: number | null = null;
let startRaf1 = 0;
let startRaf2 = 0;
let revealRaf1 = 0;
let revealRaf2 = 0;
let doorTimer: number | null = null;
let awaitingLocationReveal = false;
let revealFallbackTimer: number | null = null;

const routePreloaders: Record<string, () => Promise<unknown>> = {
  '/': () => import('../../routes/Landing'),
  '/tour': () => import('../../routes/Hall'),
  '/ergebnis': () => import('../../routes/Results'),
  '/plenarsaal': () => import('../../routes/Plenary'),
};

function prefetchPath(path: string) {
  const p = path.split('?')[0] ?? path;
  if (p.startsWith('/raum/')) {
    void import('../../routes/Room').catch(() => {});
    return;
  }
  const loader = routePreloaders[p];
  if (loader) void loader().catch(() => {});
}

function clearTimers() {
  if (startTimer !== null) {
    window.clearTimeout(startTimer);
    startTimer = null;
  }
  if (doorTimer !== null) {
    window.clearTimeout(doorTimer);
    doorTimer = null;
  }
  if (startRaf1) cancelAnimationFrame(startRaf1);
  if (startRaf2) cancelAnimationFrame(startRaf2);
  startRaf1 = 0;
  startRaf2 = 0;
  if (revealRaf1) cancelAnimationFrame(revealRaf1);
  if (revealRaf2) cancelAnimationFrame(revealRaf2);
  if (revealFallbackTimer !== null) {
    window.clearTimeout(revealFallbackTimer);
    revealFallbackTimer = null;
  }
  revealRaf1 = 0;
  revealRaf2 = 0;
  awaitingLocationReveal = false;
}

/** Wird von WorldCanvas registriert, damit Übergänge auch außerhalb von Routen navigieren können. */
export function setTravelNavigator(fn: ((to: string) => void) | null) {
  navigatorFn = fn;
}

function syncOverlayClass() {
  const hidden = useTravelUi.getState().overlayHidden;
  document.documentElement.classList.toggle('wk-overlay-hidden', hidden);
}

/**
 * Weicher Papier-/Comic-Wipe über der 3D-Bühne: erscheint nur, wenn die Zielszene auf einem
 * langsamen Gerät länger als ~320 ms zum Kompilieren/Rendern braucht, und verschwindet,
 * sobald der erste Fahrt-Frame fertig ist. Auf schnellen Geräten unsichtbar.
 */
function setTravelCover(on: boolean) {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  if (on && !el.classList.contains('wk-3d')) return;
  el.classList.toggle('wk-travel-cover-on', on);
}

/** Blendet den Übergangs-Wipe ein (nur bei aktiver 3D-Welt). */
export function showTravelCover(): void {
  setTravelCover(true);
}

/** Blendet den Übergangs-Wipe aus (2D-Fallback, Snap, Ende der Fahrt). */
export function hideTravelCover(): void {
  setTravelCover(false);
}

/** Die Zielszene ist fertig gerendert – Wipe ausblenden und Kamera-Fahrt freigeben. */
export function notifyCameraPlayable(): void {
  setTravelCover(false);
}

/** Blendet das aktuelle Overlay aus und startet danach (nach ~220 ms) die Kamerafahrt. */
export function travelToStation(
  station: Station,
  opts: { path?: string; delay?: number; clearPending?: boolean } = {},
): void {
  const world = useWorld.getState();
  const path = opts.path;
  if (opts.clearPending) useTravelUi.getState().setPendingPath(null);

  // 2D-Fallback / reduzierte Bewegung: sofort, ohne Wartezeit.
  if (!world.enabled) {
    hideTravelCover();
    if (path && navigatorFn) {
      prefetchPath(path);
      navigatorFn(path);
    } else world.setStation(station);
    return;
  }

  const sameStation = stationKey(world.station) === stationKey(station);

  if (sameStation && !world.travelling) {
    // Kein Kamerapfad nötig (z. B. Ergebnis → Plenarsaal mit identischer Ansicht).
    hideTravelCover();
    useTravelUi.getState().setPendingPath(null);
    if (path && navigatorFn) navigatorFn(path);
    return;
  }

  if (sameStation && world.travelling) {
    // Fahrt zu genau dieser Station läuft bereits (z. B. Doppelklick): nicht neu starten
    // und den Wipe nicht erneut einblenden.
    if (path) {
      prefetchPath(path);
      useTravelUi.getState().setPendingPath(path);
    }
    return;
  }

  if (path) prefetchPath(path);
  const ui = useTravelUi.getState();
  if (path) ui.setPendingPath(path);
  if (!ui.overlayHidden) {
    ui.hideOverlay();
    syncOverlayClass();
  }

  // Noch nicht bereit (allererste Initialisierung): direkt setzen.
  if (!world.cameraReady) {
    world.setStation(station);
    if (path && navigatorFn) {
      clearTimers();
      revealRaf1 = requestAnimationFrame(() => {
        revealRaf2 = requestAnimationFrame(() => {
          const u = useTravelUi.getState();
          u.setPendingPath(null);
          u.showOverlay();
          syncOverlayClass();
          navigatorFn?.(path);
        });
      });
    }
    return;
  }

  // Ab hier wird wirklich eine Kamera-Fahrt vorbereitet: Wipe einblenden, damit langsame
  // Geräte beim Kompilieren/Mounten keinen leeren Himmel sehen, sondern einen weichen
  // Papier-Wipe (siehe world.css).
  showTravelCover();

  const start = () => {
    startTimer = null;
    const w = useWorld.getState();
    if (stationKey(w.station) === stationKey(station) && !w.travelling) {
      finishWithoutTravel();
      return;
    }
    // Station setzen + travelling synchron; CameraRig übernimmt die Kurve.
    useWorld.setState({ station, travelling: true });
  };

  // Erst nach einem echten Paint (zwei rAF) die Station wechseln: So ist der Papier-Wipe
  // sicher sichtbar, bevor React die Zielszene mountet/kompiliert (kein Himmel-Blitz).
  const scheduleStart = () => {
    startTimer = null;
    if (startRaf1) cancelAnimationFrame(startRaf1);
    if (startRaf2) cancelAnimationFrame(startRaf2);
    startRaf1 = requestAnimationFrame(() => {
      startRaf1 = 0;
      startRaf2 = requestAnimationFrame(() => {
        startRaf2 = 0;
        start();
      });
    });
  };

  if (world.travelling) {
    // Unterbrechung: weich umlenken (keine erneute Fade-Wartezeit, aber ein Paint für den Wipe).
    scheduleStart();
    return;
  }

  const delay = opts.delay ?? 220;
  if (startTimer !== null) window.clearTimeout(startTimer);
  if (delay <= 0) {
    scheduleStart();
  } else {
    startTimer = window.setTimeout(scheduleStart, delay);
  }
}

function finishWithoutTravel() {
  hideTravelCover();
  revealOverlay();
}

/** Von der CameraRig aufgerufen, sobald die Fahrt beendet ist (travelling=false). */
export function notifyCameraArrived(): void {
  hideTravelCover();
  const ui = useTravelUi.getState();
  const pendingPath = ui.pendingPath;
  useWorld.getState().setTravelling(false);
  useTravelUi.getState().setPendingPath(null);
  if (pendingPath && navigatorFn) {
    prefetchPath(pendingPath);
    awaitingLocationReveal = true;
    navigatorFn(pendingPath);
    // Sicherheitsnetz: falls die Route (gleicher Pfad) keinen Location-Wechsel meldet.
    if (revealFallbackTimer !== null) window.clearTimeout(revealFallbackTimer);
    revealFallbackTimer = window.setTimeout(() => {
      revealFallbackTimer = null;
      if (awaitingLocationReveal) {
        awaitingLocationReveal = false;
        revealOverlay();
      }
    }, 650);
  } else {
    revealOverlay();
  }
}

/**
 * Wird von WorldCanvas bei jedem Location-Wechsel aufgerufen (nach dem Commit der neuen Route).
 * Erst dann wird das Overlay nach der Ankunft eingeblendet.
 */
export function notifyLocationCommitted(): void {
  if (!awaitingLocationReveal) return;
  awaitingLocationReveal = false;
  if (revealFallbackTimer !== null) {
    window.clearTimeout(revealFallbackTimer);
    revealFallbackTimer = null;
  }
  revealOverlay();
}

function revealOverlay() {
  if (revealRaf1) cancelAnimationFrame(revealRaf1);
  if (revealRaf2) cancelAnimationFrame(revealRaf2);
  // Zwei Frames warten, damit die neue Route mit ausgeblendetem Overlay gemountet ist
  // und die CSS-Einblend-Transition (~400 ms) sichtbar greifen kann.
  revealRaf1 = requestAnimationFrame(() => {
    revealRaf2 = requestAnimationFrame(() => {
      revealRaf1 = 0;
      revealRaf2 = 0;
      const ui = useTravelUi.getState();
      ui.showOverlay();
      syncOverlayClass();
      const doors = useWorld.getState().openDoors;
      if (doors.length > 0) {
        if (doorTimer !== null) window.clearTimeout(doorTimer);
        doorTimer = window.setTimeout(() => {
          doorTimer = null;
          useWorld.getState().setOpenDoors([]);
        }, 650);
      }
    });
  });
}

/** Beendet eine laufende Fahrt sofort (z. B. beim Abschalten von 3D). */
export function cancelTravelAndArrive(): void {
  clearTimers();
  hideTravelCover();
  if (useWorld.getState().travelling || useTravelUi.getState().pendingPath) {
    notifyCameraArrived();
  }
}

/** Hook für Routen/Overlays: in der Tour navigieren (3D: choreografiert, 2D: sofort). */
export function useTravelNavigate(): (path: string, station: Station) => void {
  // Die globale Navigation wird zentral von WorldCanvas registriert (immer gemountet).
  return useCallback((path: string, station: Station) => {
    travelToStation(station, { path });
  }, []);
}

/**
 * true, sobald die Route an ihrer Station angekommen ist und das Overlay sichtbar ist.
 * Im 2D-Fallback immer true.
 */
export function useArrived(station: Station): boolean {
  const enabled = useWorld((s) => s.enabled);
  const travelling = useWorld((s) => s.travelling);
  const current = useWorld((s) => s.station);
  const hidden = useTravelUi((s) => s.overlayHidden);
  if (!enabled) return true;
  return !travelling && !hidden && stationKey(current) === stationKey(station);
}

/** Für Routen: setzt die Station – bei Wechseln (z. B. Browser-Zurück) wird eine Fahrt gestartet. */
export function useSetStation(station: Station) {
  const key = JSON.stringify(station);
  useLayoutEffect(() => {
    const target = JSON.parse(key) as Station;
    const world = useWorld.getState();

    if (stationKey(world.station) === stationKey(target)) return;

    if (world.enabled && world.cameraReady) {
      // Direkte Routenänderung (Browser-Zurück/Vorwärts, manueller Link): Fahrt starten.
      travelToStation(target, { delay: 0, clearPending: true });
    } else {
      world.setStation(target);
    }
  }, [key]);
}

/** Blendet das Overlay sofort wieder ein (z. B. beim Umschalten auf 3D aus). */
export function forceRevealOverlay(): void {
  clearTimers();
  hideTravelCover();
  awaitingLocationReveal = false;
  if (revealFallbackTimer !== null) {
    window.clearTimeout(revealFallbackTimer);
    revealFallbackTimer = null;
  }
  useTravelUi.getState().setPendingPath(null);
  useTravelUi.getState().showOverlay();
  syncOverlayClass();
  document.documentElement.classList.remove('wk-door-flash');
}

export { syncOverlayClass };

let flashTimer: number | null = null;
/** Kurzer, dezenter Licht-/Vignette-Impuls beim Durchqueren einer Tür. */
export function pulseDoorFlash(): void {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  if (!el.classList.contains('wk-3d')) return;
  el.classList.add('wk-door-flash');
  if (flashTimer !== null) window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    flashTimer = null;
    el.classList.remove('wk-door-flash');
  }, 190);
}
