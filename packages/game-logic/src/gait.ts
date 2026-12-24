/**
 * Reine Gait-Helfer für den 3D-Showdown (deterministisch, ohne DOM/Three).
 *
 * Ein vollständiger Zyklus besteht aus zwei Schritten (links + rechts). Die
 * Schrittphase wird im 3D-Stadium aus der tatsächlich zurückgelegten Strecke
 * gespeist (`phase += dist / cycleLenWorld`), nicht aus der Zeit. Dadurch ruht
 * ein Standphase-Fuß relativ zum Boden exakt still (kein Gleiten).
 *
 * Alle lokalen Längen sind Modell-Einheiten (vor der Figuren-Skalierung);
 * `scale` rechnet in Weltmeter um.
 */

export interface GaitCycleParams {
  /** 0 = Schritt/Gehen, 1 = Sprint */
  runBlend: number;
  /** Anteil des Zyklus, in dem ein Fuß am Boden steht (Standphase) */
  duty: number;
  /** Lokale Strecke, die ein Fuß während seiner Standphase nach hinten wandert */
  strideLocal: number;
  /** Maximale lokale Fußhebung im Schwung */
  liftLocal: number;
  /** Lokale Strecke eines vollen Zyklus (zwei Schritte) */
  cycleLenLocal: number;
  /** Weltstrecke eines vollen Zyklus */
  cycleLenWorld: number;
}

export interface GaitFootSample {
  /** Phase innerhalb dieses Fußes [0,1) */
  s: number;
  /** Versatz entlang der Bewegungsrichtung (lokal, + = vorne) */
  along: number;
  /** Fußhebung über dem Boden (lokal) */
  lift: number;
  /** true, solange der Fuß in der Luft schwingt */
  swing: boolean;
  /** Fußneigung (Toe down positiv, Radiant) */
  pitch: number;
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/** Weicher Übergang Gehen → Laufen anhand der tatsächlichen Boden-Geschwindigkeit. */
export function gaitRunBlend(speed: number): number {
  return smoothstep((speed - 1.5) / (4.0 - 1.5));
}

/** Zyklus-Parameter für eine Figuren-Skalierung und Geschwindigkeit. */
export function gaitCycleParams(
  speed: number,
  scale: number,
  runBlend: number = gaitRunBlend(speed),
): GaitCycleParams {
  const rb = clamp01(runBlend);
  const duty = lerp(0.62, 0.32, rb);
  // Standphase-Strecke bleibt in der Reichweite der kurzen Karikatur-Beine.
  const strideLocal = lerp(0.46, 0.54, rb);
  const liftLocal = lerp(0.055, 0.115, rb);
  const cycleLenLocal = strideLocal / duty;
  const s = scale > 0.01 ? scale : 1;
  return {
    runBlend: rb,
    duty,
    strideLocal,
    liftLocal,
    cycleLenLocal,
    cycleLenWorld: cycleLenLocal * s,
  };
}

/**
 * Fußposition im lokalen Zyklus. Während der Standphase (`!swing`) wandert
 * `along` linear von +stride/2 nach −stride/2, mit Steigung
 * d(along)/d(phase) = −cycleLenLocal. Zusammen mit
 * `d(phase)/d(dist) = 1/cycleLenWorld = 1/(cycleLenLocal·scale)` ist die
 * Weltgeschwindigkeit des Standfußes relativ zum Boden null.
 */
export function gaitFootSample(
  phase: number,
  foot: 'left' | 'right',
  params: GaitCycleParams,
): GaitFootSample {
  const offset = foot === 'right' ? 0 : 0.5;
  let s = (phase + offset) % 1;
  if (s < 0) s += 1;
  const half = params.strideLocal * 0.5;
  if (s < params.duty) {
    const u = s / params.duty;
    return {
      s,
      along: half - params.strideLocal * u,
      lift: 0,
      swing: false,
      pitch: 0,
    };
  }
  const u = (s - params.duty) / (1 - params.duty);
  const ease = smoothstep(u);
  const liftWave = Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
  return {
    s,
    along: -half + params.strideLocal * ease,
    lift: liftWave * params.liftLocal,
    swing: true,
    // Zehenspitzen im Schwung leicht nach unten, bei der Landung wieder flach.
    pitch: Math.sin(Math.PI * u) * 0.22,
  };
}
