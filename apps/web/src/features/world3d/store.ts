/**
 * Globale Steuerung der 3D-Welt (stilisierter Bundestag).
 *
 * Die Welt ist EIN persistenter <Canvas> hinter allen Routen (siehe WorldCanvas). Routen setzen nur
 * die gewünschte "Station"; die Kamera fährt dann auf einer festen Schiene dorthin.
 * Inhalte (Intro, Thesen, Ergebnisse) liegen als HTML darüber.
 */
import { create } from 'zustand';
import type { SeatColoring } from '../plenary3d/PlenaryHall';

export type Station =
  | { kind: 'entrance' } // Vorplatz / Eingang (Landingpage)
  | { kind: 'hall' } // Eingangshalle mit Türen zu den Themenräumen
  | { kind: 'room'; topicId: string } // Themenraum
  | { kind: 'plenary'; view: 'arrival' | 'arena' | 'board' | 'seats' } // Plenarsaal: Einzug, Wahlkampf-Ring, Anzeigetafel, Sitze
  | { kind: 'none' }; // keine Welt (z. B. Teilnehmer-Handy, Methodik-Seiten)

export type WorldQuality = 'high' | 'low';

/**
 * Runde 10: Der Gruppen-Host steuert die Welt ohne URL-Wechsel. Statt der Solo-Tour
 * (localStorage) gelten dann die Themen der Session in Plan-Reihenfolge.
 */
export interface WorldTourOverride {
  /** Themen-IDs in Reihenfolge (bestimmt Türen/Räume) */
  topicIds: string[];
  /** bereits durchlaufene Themen (Fortschritt an den Türen) */
  completed: string[];
}

/**
 * Von HTML-Panels belegte Bildränder (Anteile 0–1 der Canvas-Breite/-Höhe). Die Welt rendert
 * ihr Bild dann verkleinert in den freien Bereich, damit nichts Wichtiges verdeckt wird.
 */
export interface FrameInset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Teilnehmende als Figuren auf dem Vorplatz (nur Lobby; Nicknames NIE mit Antworten verknüpft). */
export interface CrowdMember {
  id: string;
  name: string;
  connected: boolean;
}

export interface WorldState {
  station: Station;
  /** 3D aktiv? false bei reduzierter Bewegung, fehlendem WebGL oder manueller Abschaltung → 2D-Fallback */
  enabled: boolean;
  /** vom Nutzer erzwungen (null = automatisch) */
  userPreference: boolean | null;
  quality: WorldQuality;
  /** true, solange die Kamera zu einer neuen Station fährt (HTML-Overlays können darauf warten) */
  travelling: boolean;
  /** true, sobald die Kamera-Rig die Anfangsposition gesetzt hat (Steuerung für Übergänge) */
  cameraReady: boolean;
  /**
   * Stationsschlüssel (`stationKey`), deren 3D-Szene vollständig gemountet und vorkompiliert ist.
   * Die CameraRig wartet beim Fahrtbeginn darauf, damit die Zielzone nie unfertig angefahren wird.
   */
  readyStationKey: string | null;
  /** aktuell geöffnete Türen/Portale (Schlüssel: `door:<topicId>` | `plenary`) */
  openDoors: string[];
  /** Runde 4: Einfärbung der Abgeordneten im Plenarsaal (Reveal Gesamt/je Raum), null = neutral */
  plenaryColoring: SeatColoring | null;
  setPlenaryColoring(c: SeatColoring | null): void;
  /** Runde 10: Themen/Fortschritt vom Gruppen-Host (null = Solo-Tour aus soloStore) */
  tourOverride: WorldTourOverride | null;
  setTourOverride(o: WorldTourOverride | null): void;
  /** false = reine Präsentation (Host): Türen/Portale sind nicht anklickbar */
  interactive: boolean;
  setInteractive(v: boolean): void;
  /** Lobby-Figuren auf dem Vorplatz (leer = keine) */
  crowd: CrowdMember[];
  setCrowd(c: CrowdMember[]): void;
  /** belegte Bildränder (null = Vollbild) */
  frameInset: FrameInset | null;
  setFrameInset(i: FrameInset | null): void;
  setStation(s: Station): void;
  setEnabled(v: boolean): void;
  setUserPreference(v: boolean | null): void;
  setQuality(q: WorldQuality): void;
  setTravelling(v: boolean): void;
  setCameraReady(v: boolean): void;
  setReadyStationKey(k: string | null): void;
  setOpenDoors(doors: string[]): void;
}

export const useWorld = create<WorldState>()((set) => ({
  station: { kind: 'none' },
  enabled: false,
  userPreference: null,
  quality: 'high',
  travelling: false,
  cameraReady: false,
  readyStationKey: null,
  openDoors: [],
  plenaryColoring: null,
  setPlenaryColoring: (plenaryColoring) => set({ plenaryColoring }),
  tourOverride: null,
  setTourOverride: (tourOverride) => set({ tourOverride }),
  interactive: true,
  setInteractive: (interactive) => set({ interactive }),
  crowd: [],
  setCrowd: (crowd) => set({ crowd }),
  frameInset: null,
  setFrameInset: (frameInset) => set({ frameInset }),
  setStation: (station) => set({ station }),
  setEnabled: (enabled) => set({ enabled }),
  setUserPreference: (userPreference) => set({ userPreference }),
  setQuality: (quality) => set({ quality }),
  setTravelling: (travelling) => set({ travelling }),
  setCameraReady: (cameraReady) => set({ cameraReady }),
  setReadyStationKey: (readyStationKey) => set({ readyStationKey }),
  setOpenDoors: (openDoors) => set({ openDoors }),
}));

/** Hook für Routen: setzt beim Mount die Station. */
export { useStation } from './useStation';
