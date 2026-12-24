/**
 * Gemeinsamer Plenarsaal (Tour-Welt + Showdown-Bühne). Lokales Koordinatensystem:
 * Ursprung = Mitte des Rings auf Bodenhöhe, +Y oben, −Z Richtung Präsidium/Stirnwand,
 * +Z Richtung Besucher-/Kameraseite. Einheiten ≈ Meter.
 *
 * Winkel in den 3D-Helfern werden von +Z aus gemessen (x = r·sin θ, z = r·cos θ).
 */
export const PLENARY_RING_RADIUS = 4.4;
/** Freie Bodenfläche um den Ring (keine Sitze/Möbel innerhalb) */
export const PLENARY_FREE_RADIUS = 7;

export type Vec3 = [number, number, number];

/**
 * Gesamtmaße und Grundriss des Saals (lokal, ohne Three-Import nutzbar).
 * Der Saal ist annähernd rund (Ø 44 m), mit Halbrund-Sitzreihen von ±116° um +Z.
 */
export const PLENARY_SIZE = {
  /** Radius des begehbaren Bodens */
  floorRadius: 22.2,
  /** Radius der runden Saalwand */
  wallRadius: 22,
  /** Höhe der Saalwand bis zum Kuppelansatz */
  wallHeight: 11.5,
  /** Aufbauhöhe der Glaskuppel über der Wand */
  domeHeight: 9.2,
  diameter: 44,
  /** Anzahl Sitzreihen (high / low) */
  seatRowsHigh: 11,
  seatRowsLow: 8,
  /** Innenradius der ersten Sitzreihe */
  seatInnerRadius: 8.5,
  /** Außenradius der letzten Sitzreihe */
  seatOuterRadius: 18.6,
  /** Halber Öffnungswinkel des Sitzhalbrunds ab +Z (Grad) */
  seatArcDeg: 116,
  /** Innenradius der umlaufenden Besuchertribüne */
  galleryRadius: 19.35,
  /** Fußbodenhöhe der unteren Besuchertribüne */
  galleryHeight: 5.25,
  /** Höhe der oberen Tribüne */
  upperGalleryHeight: 8.55,
  /** Fußbodenhöhe des Präsidiums */
  presidiumHeight: 1.25,
  /** Spiegelkegel in der Kuppel */
  mirrorConeBottomY: 12.2,
  mirrorConeTopY: 17.8,
  mirrorConeBottomRadius: 0.65,
  mirrorConeTopRadius: 4.9,
  /** Teppich-Oval in der freien Mitte */
  ringCarpetRadius: 6.9,
} as const;

/** Rednerpult (zentral vor dem Präsidium), Bodenhöhe. */
export const PLENARY_PODIUM_POSITION: Vec3 = [0, 0, -13.3];
/** Präsidium (Pult mit 3 Plätzen), Oberkante Podest links/rechts der Mitte. */
export const PLENARY_PRESIDIUM_POSITION: Vec3 = [0, 1.25, -18.1];
/** Stenografentisch zwischen Rednerpult und freier Mitte. */
export const PLENARY_STENOGRAPHER_POSITION: Vec3 = [0, 0, -15.1];
/** Eckpunkte der Regierungsbänke (links/rechts, 2 Reihen, podestiert). */
export const PLENARY_GOVERNMENT_BENCHES: readonly Vec3[] = [
  [-10.5, 0.55, -11.6],
  [10.5, 0.55, -11.6],
];

/** Winkel der Seitenwand-Anzeigetafel (Grad ab +Z, positiv = +X-Seite). */
export const PLENARY_BOARD_ANGLE_DEG = 100;
/** Anzeigetafel/Projektion an der rechten Seitenwand (über der Tribüne). */
export const PLENARY_BOARD_POSITION: Vec3 = [21.0, 8.9, -3.7];
/** Drehung der Tafel, sodass ihre Front (+Z lokal) zur Saalmitte zeigt. */
export const PLENARY_BOARD_ROTATION_Y = (PLENARY_BOARD_ANGLE_DEG * Math.PI) / 180 - Math.PI;
/** Empfohlene Maße der projizierten Fläche (Breite × Höhe). */
export const PLENARY_BOARD_SIZE = { width: 7.6, height: 3.6 } as const;

/** Seitentür für den Einzug (Winkel ab +Z, Grad, positive = +X-Seite). */
export const PLENARY_ENTRANCE_ANGLE_DEG = 67;
/**
 * Halbe Winkelbreite des freien Eingangsgangs um die Einzugstür (Grad).
 * Durch den Gang werden Sitzreihen, Pulte, Tribünenboden und Publikum in diesem
 * Sektor ausgespart, damit die Tür in einer freien Wand und die Kamerafahrt
 * Korridor → Saal ohne Geometrie-Kontakt erfolgen kann.
 */
export const PLENARY_ENTRANCE_BAY_DEG = 7.0;
/** Punkt unmittelbar innerhalb der Einzugstür (Bodenhöhe). */
export const PLENARY_ENTRANCE_POSITION: Vec3 = [
  20.2 * Math.sin((PLENARY_ENTRANCE_ANGLE_DEG * Math.PI) / 180),
  0,
  20.2 * Math.cos((PLENARY_ENTRANCE_ANGLE_DEG * Math.PI) / 180),
];
/** Blickrichtung beim Einzug in den Saal (zur Saalmitte). */
export const PLENARY_ENTRANCE_TARGET: Vec3 = [0, 2.4, -8.0];

export interface PlenaryCameraSpot {
  position: Vec3;
  target: Vec3;
  label: string;
}

/**
 * Runde 5: Erhöhte Kamera über Präsidium/Rednerpult (lokales −Z) mit Blick über das
 * gesamte Halbrund, sodass alle Abgeordneten beider Saalseiten im Bild sind.
 */
export const PLENARY_SEATS_CAMERA = {
  position: [0, 14.6, -18.7] as Vec3,
  target: [0, 0.8, 3.6] as Vec3,
};

/** Index der Sitze-Ansicht in PLENARY_CAMERA_SPOTS (Vorschau). */
export const PLENARY_SEATS_SPOT_INDEX = 6;

/**
 * Horizontaler halber Öffnungswinkel, den die Sitze-Kamera abdecken muss, damit das
 * komplette Halbrund inkl. äußerer Sitze und Regierungsbänke sichtbar ist.
 */
const PLENARY_SEATS_HALF_HFOV_DEG = 51;

/**
 * Vertikales Sichtfeld (Grad) für die Sitze-Ansicht in Abhängigkeit vom Seitenverhältnis
 * (Breite/Höhe): Querformat bleibt bei ~70°, schmale/hochkantige Viewports bekommen ein
 * weiteres Objektiv (bis 120°), damit möglichst alle Sitze im Bild bleiben.
 */
export function plenarySeatsFov(aspect: number): number {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.2 ? aspect : 16 / 9;
  const halfH = (PLENARY_SEATS_HALF_HFOV_DEG * Math.PI) / 180;
  const vertical = (2 * Math.atan(Math.tan(halfH) / safeAspect) * 180) / Math.PI;
  return Math.max(56, Math.min(120, vertical));
}

/**
 * Kuratierte Kamera-Positionen (lokal, inkl. Blickziel) für Tour, Showdown und Vorschau.
 * 0 = Totale von der Besucherseite, 1 = Präsidium/Rednerpult, 2 = Kuppel/Spiegelkegel,
 * 3 = Blick von der Tribüne, 4 = Seitenblick, 5 = Blick in den Ring,
 * 6 = Sitze-Ansicht von erhöht über dem Präsidium.
 */
export const PLENARY_CAMERA_SPOTS: readonly PlenaryCameraSpot[] = [
  {
    position: [0, 7.0, 18.6],
    target: [0, 3.1, -8.0],
    label: 'Totale von der Besucherseite',
  },
  {
    position: [0, 3.4, 0.5],
    target: [0, 2.2, -16.0],
    label: 'Präsidium & Rednerpult',
  },
  {
    position: [-7.2, 2.4, 9.2],
    target: [0, 14.2, 0.5],
    label: 'Kuppel mit Spiegelkegel',
  },
  {
    position: [13.2, 8.7, 12.6],
    target: [0, 1.6, -9.0],
    label: 'Blick von der Tribüne',
  },
  {
    position: [-13.8, 7.4, 12.0],
    target: [0, 2.3, -10.0],
    label: 'Seitenblick',
  },
  {
    position: [0, 3.9, 9.8],
    target: [0, 1.3, 0],
    label: 'Blick in den Ring',
  },
  {
    position: PLENARY_SEATS_CAMERA.position,
    target: PLENARY_SEATS_CAMERA.target,
    label: 'Alle Sitze von erhöht über dem Präsidium',
  },
];

/** Rechnet lokale Polarkoordinaten (Winkel von +Z, x = r sin θ, z = r cos θ) in eine Position um. */
export function plenaryPolar(radius: number, angleDeg: number, y = 0): Vec3 {
  const a = (angleDeg * Math.PI) / 180;
  return [radius * Math.sin(a), y, radius * Math.cos(a)];
}
