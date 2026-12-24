import type * as THREE from 'three';

/** Deterministisches Aussehen einer Lobby-Figur (aus der Teilnehmer-ID abgeleitet). */
export interface Appearance {
  /** normale Farben (verbunden) */
  skin: THREE.Color;
  hair: THREE.Color;
  body: THREE.Color;
  trousers: THREE.Color;
  /** ausgegraute Farben (nicht verbunden) */
  skinDim: THREE.Color;
  hairDim: THREE.Color;
  bodyDim: THREE.Color;
  trousersDim: THREE.Color;
  /** 0 = kurz, 1 = Dutt, 2 = lang, 3 = Glatze */
  hairStyle: 0 | 1 | 2 | 3;
  /** leichte Körperbreiten-Variation */
  widthFactor: number;
  phase: number;
  speed: number;
  wavePeriod: number;
  waveOffset: number;
  waveSide: 0 | 1;
  seed: number;
}

/** Fester Vorplatz-Slot (Weltkoordinaten + abgeleitete Bildschirmwerte). */
export interface SlotSpec {
  index: number;
  row: number;
  col: number;
  x: number;
  z: number;
  /** Figurenhöhe in Welteinheiten (Kopf bis Fuß), so gewählt dass alleFiguren
   *  auf dem Referenzbildschirm ähnlich groß erscheinen. */
  worldHeight: number;
  /** horizontale Bildschirmposition relativ zur Mitte in Referenz-Pixeln (Höhe 900) */
  screenX: number;
  /** Basisposition des Namensschilds (Mitte) relativ zur Bildschirmmitte (nach unten positiv) */
  baseLabelYDown: number;
  /** Welt-Einheiten pro Referenz-Pixel in dieser Tiefe */
  pxToWorld: number;
}

/** Gerendertes Namensschild-Layout (nach Kollisionsauflösung). */
export interface LabelEntry {
  id: string;
  name: string;
  connected: boolean;
  slot: number;
  x: number;
  z: number;
  worldY: number;
  width: number;
  height: number;
  border: number;
  shadow: number;
  fontWorld: number;
  fontPx: number;
  plateWpx: number;
  plateHpx: number;
  liftPx: number;
}

/** Laufzeitzustand eines Lobby-Mitglieds (nicht reaktiv, für useFrame). */
export interface MemberRuntime {
  id: string;
  name: string;
  connected: boolean;
  slot: number;
  appearance: Appearance;
  worldHeight: number;
  /** Aufplopp-Zeitpunkt (performance.now()/1000) */
  spawnAt: number;
  /** Beginn der Entfernen-Animation oder null */
  removeAt: number | null;
}
