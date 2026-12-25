/**
 * Lokale Blickpunkte der Themenräume (Runde 6b).
 *
 * Die Kamera bleibt im Raum geführt, aber nicht starr: Je nach Phase (Intro, Quiz,
 * Thesen, Gewichtung, Abschluss) und ausgewähltem Hotspot fährt sie gedämpft zu
 * wenigen festen Blickpunkten. Alle Koordinaten sind lokal zum Raum
 * (x rechts, y hoch, z negativ = tief im Raum; Ursprung am Hallentor – siehe layout.ts
 * und Room3D.tsx/props.tsx). Die Umrechnung in die Welt macht die CameraRig.
 *
 * Die Requisiten-Anker sind absichtlich Daten: Neue Requisiten/Hotspots bekommen
 * hier einen Blickpunkt, ohne Kamera-Logik anzufassen.
 */
import type { RoomPhase } from '../../room/immersion/store';
import type { Vec3 } from '../layout';
import { WOHNEN_SPEC } from './topics/wohnen';
import { GESUNDHEIT_SPEC } from './topics/gesundheit';
import { EUROPA_SPEC } from './topics/europa';

export interface RoomViewpoint {
  position: Vec3;
  target: Vec3;
  /** optionaler vertikaler Bildwinkel; Standard ist der Ruhe-FOV der Raumkamera (56°) */
  fov?: number;
}

export interface RoomViewState {
  phase: RoomPhase;
  sceneIndex: number;
  activeHotspot: string | null;
}

export interface HotspotAnchor {
  /** Blickpunkt (Mitte der Requisite) in lokalen Raumkoordinaten */
  point: Vec3;
  /** Abstand der Kamera davor (Standard 5.4) */
  distance?: number;
  /** Seitlicher Versatz in Richtung Raummitte als Anteil des Abstands (Standard 0.26) */
  inset?: number;
}

export interface RoomSpec {
  /** Requisite für die Quiz-Nahaufnahme */
  quiz: string;
  /** Hotspot-Schlüssel → Ankerpunkt */
  hotspots: Record<string, HotspotAnchor>;
  wide?: RoomViewpoint;
  theses?: RoomViewpoint;
}

/** Totale des Raums: sieht Leinwand, Boden und alle Requisiten. */
export const ROOM_WIDE_VIEW: RoomViewpoint = {
  position: [0, 3.35, -25.1],
  target: [0, 2.65, -36.3],
  fov: 62,
};

/** Blick Richtung Rednerpult/Leinwand (Thesenphase). */
export const ROOM_THESES_VIEW: RoomViewpoint = {
  position: [0, 3.0, -26.3],
  target: [0, 3.15, -38.8],
  fov: 62,
};

/**
 * Thesen-Blick auf schmalen Hochformat-Schirmen: leicht von links auf die Leinwand,
 * damit eine Requisite im Vordergrund mit im Bild bleibt (bei voller Breite wäre nur
 * die Wand zu sehen).
 */
export const ROOM_THESES_VIEW_NARROW: RoomViewpoint = {
  position: [-2.9, 3.0, -25.4],
  target: [-1.5, 3.05, -38.8],
  fov: 62,
};

/**
 * Ankerpunkte der Requisiten (Mitte des jeweiligen Objekts, lokale Raumkoordinaten).
 * Die Positionen entsprechen den Gruppen in `props.tsx` (inkl. Unterobjekten wie
 * der Kaffeetasse auf dem Schreibtisch).
 */
const ROOM_SPECS: Record<string, RoomSpec> = {
  klima: {
    quiz: 'wind',
    hotspots: {
      wind: { point: [-4.35, 3.0, -35.2], distance: 8.0, inset: 0.38 },
      solar: { point: [4.35, 1.15, -32.6], distance: 5.0 },
      grid: { point: [-4.6, 2.45, -32.3], distance: 7.0 },
    },
  },
  wirtschaft: {
    quiz: 'chart',
    hotspots: {
      chart: { point: [-4.5, 1.8, -35.2], distance: 6.5 },
      coins: { point: [3.9, 1.0, -35.0], distance: 4.8 },
      euro: { point: [4.8, 1.55, -36.9], distance: 6.0 },
    },
  },
  migration: {
    quiz: 'globe',
    hotspots: {
      globe: { point: [-4.25, 2.7, -36.2], distance: 8.0 },
      suitcase: { point: [4.35, 0.9, -35.4], distance: 5.2 },
      board: { point: [-4.55, 2.4, -32.5], distance: 7.5 },
    },
  },
  rente: {
    quiz: 'clock',
    hotspots: {
      clock: { point: [-4.25, 3.05, -36.1], distance: 7.8 },
      stairs: { point: [3.85, 1.25, -35.45], distance: 6.0 },
      piggy: { point: [-2.55, 0.7, -34.0], distance: 4.2 },
    },
  },
  digitales: {
    quiz: 'monitor',
    hotspots: {
      servers: { point: [-4.45, 2.1, -35.7], distance: 8.0 },
      monitor: { point: [3.75, 1.35, -35.55], distance: 5.8 },
      // Kleine Tasse auf dem Schreibtisch: näher heran, leicht von links.
      coffee: { point: [3.02, 0.98, -35.55], distance: 3.2, inset: 0.22 },
    },
  },
  sicherheit: {
    quiz: 'shield',
    hotspots: {
      shield: { point: [-4.3, 3.25, -37.0], distance: 8.0 },
      helm: { point: [4.4, 1.55, -35.5], distance: 5.5 },
      tower: { point: [4.45, 2.75, -32.7], distance: 7.8 },
    },
  },
  // Runde 12: neue Räume – Specs liegen bei den Requisiten (rooms/topics/<id>.tsx)
  wohnen: WOHNEN_SPEC,
  gesundheit: GESUNDHEIT_SPEC,
  europa: EUROPA_SPEC,
};

/**
 * Nahaufnahme einer Requisite: Kamera davor, leicht zur Raummitte versetzt, damit
 * man die Requisite plastisch von vorn/schräg sieht. `margin` weitet den Abstand
 * etwas (z. B. für die Quiz-Nahaufnahme). Auf schmalen Hochformat-Schirmen wird der
 * Abstand vergrößert, weil der sichtbare Bühnenstreifen nur ca. 38 % der Höhe hat.
 */
function hotspotView(anchor: HotspotAnchor, margin: number, narrow: boolean): RoomViewpoint {
  const dist = (anchor.distance ?? 5.4) * margin * (narrow ? 1.5 : 1);
  const inset = anchor.inset ?? 0.26;
  const [x, y, z] = anchor.point;
  const sign = x >= 0 ? -1 : 1;
  return clampCameraInsideRoom({
    position: [x + sign * dist * inset, y + dist * 0.1, z + dist * 0.9],
    target: [x, y, z],
  });
}

/** Kamera nicht hinter die Raumrückwand schieben (lange Brennweiten auf Schmalformat). */
function clampCameraInsideRoom(view: RoomViewpoint): RoomViewpoint {
  const z = Math.min(-25.0, view.position[2]);
  if (z === view.position[2]) return view;
  return { ...view, position: [view.position[0], view.position[1], z] };
}

export interface RoomViewOptions {
  /** Schmaler Hochformat-Bildschirm (z. B. Handy im Hochformat) → weitere Blicke */
  narrow?: boolean;
}

/** Gibt es für diesen Raum/Requisite einen Ankerpunkt? */
export function roomHotspotAnchor(topicId: string, prop: string): Vec3 | null {
  return ROOM_SPECS[topicId]?.hotspots[prop]?.point ?? null;
}

/** Auf welcher Bildseite liegt die Requisite? (für das Panel auf der Gegenseite) */
export function roomHotspotSide(topicId: string, prop: string): 'left' | 'right' | null {
  const point = ROOM_SPECS[topicId]?.hotspots[prop]?.point;
  if (!point) return null;
  if (point[0] < -0.15) return 'left';
  if (point[0] > 0.15) return 'right';
  return null;
}

/** Requisite, die die Quiz-Nahaufnahme des Raums zeigt. */
export function roomQuizProp(topicId: string): string | null {
  return ROOM_SPECS[topicId]?.quiz ?? null;
}

/**
 * Aktueller Blickpunkt des Raums. Priorität:
 * 1. aktiver Hotspot → Fokus auf genau diese Requisite
 * 2. Quiz → Nahaufnahme der Quiz-Requisite
 * 3. Thesen/Gewichtung → Blick Richtung Pult/Leinwand
 * 4. Intro → Blickpunkt der Szenen-Requisite (ohne Requisite: Totale/Leinwand)
 * 5. sonst (idle/done) → Totale
 */
export function roomViewFor(
  topicId: string,
  state: RoomViewState,
  hotspots: ReadonlyArray<{ prop: string; scene: number }>,
  options: RoomViewOptions = {},
): RoomViewpoint {
  const spec = ROOM_SPECS[topicId];
  const narrow = Boolean(options.narrow);
  const wide = spec?.wide ?? ROOM_WIDE_VIEW;
  const theses = spec?.theses ?? ROOM_THESES_VIEW;

  if (state.activeHotspot && spec) {
    const anchor = spec.hotspots[state.activeHotspot];
    if (anchor) return hotspotView(anchor, 1, narrow);
  }

  if (state.phase === 'quiz' && spec) {
    const anchor = spec.hotspots[spec.quiz] ?? Object.values(spec.hotspots)[0];
    if (anchor) return hotspotView(anchor, 1.12, narrow);
  }

  if (state.phase === 'theses' || state.phase === 'weight') {
    return narrow ? ROOM_THESES_VIEW_NARROW : theses;
  }

  if (state.phase === 'intro' && spec) {
    const refProp = hotspots.find((h) => h.scene === state.sceneIndex)?.prop;
    const anchor = refProp ? spec.hotspots[refProp] : undefined;
    if (anchor) {
      // Automatische Führung: Jede Szene mit verknüpfter Requisite bekommt einen
      // eigenen Kamera-Blickpunkt – die Kamera fährt sanft zur Requisite, die dann
      // im oberen Bildbereich über dem Info-Panel steht.
      return hotspotView(anchor, narrow ? 1.25 : 1.2, narrow);
    }
    // Szenen ohne Requisite: Totale auf Raum/Leinwand.
    if (narrow) return wide;
  }

  if (narrow && spec) {
    const quizAnchor = spec.hotspots[spec.quiz] ?? Object.values(spec.hotspots)[0];
    if (quizAnchor) return hotspotView(quizAnchor, 1.55, true);
  }

  return wide;
}
