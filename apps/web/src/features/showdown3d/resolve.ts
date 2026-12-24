import type { Appearance, VictoryTemplate } from '@wk/content-schema';
import type { ResolvedFighter } from '../showdown/Arena';

/**
 * Interne Fighter-Daten der 3D-Bühne. `ResolvedFighter` bleibt kompatibel zur
 * bestehenden 2D-Arena / ResultBoard; `appearance` steuert die prozedurale Karikatur.
 */
export interface StagedFighter extends ResolvedFighter {
  appearance: Appearance;
  /** Sieger-Animation aus dem Content (`fighter.victory`) */
  victory: {
    template: VictoryTemplate;
    caption: string;
    shout?: string;
    shout_source?: string;
    satire?: boolean;
  };
}

export const FALLBACK_APPEARANCE: Appearance = {
  height: 1,
  build: 'average',
  skin: '#f1c7a5',
  hair_style: 'short',
  hair_color: '#4a3b2c',
  glasses: 'none',
  facial_hair: 'none',
  outfit: 'suit',
  outfit_color: '#2b3445',
  shirt_color: '#f2f2f2',
  tie: false,
  accessory: 'none',
};

/** Stabile, günstige Hash-Funktion für deterministische Details (Partikel, Phasen). */
export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministischer PRNG (mulberry32) für rein kosmetische Zufälle. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Startplätze in der Ringmitte: leichte Bogenformation, alle zur Kamera gewandt. */
export function homeSlots(count: number): Array<{ x: number; z: number }> {
  if (count <= 0) return [];
  if (count === 1) return [{ x: 0, z: 0.2 }];
  if (count === 2) {
    return [
      { x: -1.35, z: 0.15 },
      { x: 1.35, z: 0.15 },
    ];
  }
  const spacing = count <= 4 ? Math.min(1.9, 5.4 / (count - 1)) : Math.min(1.45, 5.6 / (count - 1));
  const out: Array<{ x: number; z: number }> = [];
  const mid = (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    const x = (i - mid) * spacing;
    const depth = count <= 4 ? (i % 2 === 0 ? 0.55 : -0.55) : i % 2 === 0 ? 0.85 : -0.65;
    out.push({ x, z: depth });
  }
  return out;
}

export function cameraFacingYaw(x: number, z: number): number {
  // Charaktermodell schaut in +Z; Kamera steht bei +Z.
  return Math.atan2(0 - x, 9 - z);
}

/** Prüft, ob ein WebGL-Kontext grundsätzlich verfügbar ist. */
export function detectWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl');
    if (!gl) return false;
    const lose = (gl as WebGLRenderingContext).getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export type StageQuality = 'high' | 'low';

/**
 * Qualitätsstufe: High nur auf Geräten mit echter GPU und genug Kernen.
 * Software-Renderer (SwiftShader/llvmpipe) laufen ohne Schatten/Postprocessing.
 */
export function detectStageQuality(): StageQuality {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return 'low';
  try {
    const nav = navigator as Navigator & { deviceMemory?: number; hardwareConcurrency?: number };
    if ((nav.hardwareConcurrency ?? 8) <= 2) return 'low';
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return 'low';
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return 'low';
    const ctx = gl as WebGLRenderingContext;
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext
      ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(ctx.getParameter(ctx.RENDERER) ?? '');
    const lose = ctx.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) return 'low';
    if (/Mobi|Android/i.test(navigator.userAgent) && (nav.hardwareConcurrency ?? 8) <= 4) return 'low';
    return 'high';
  } catch {
    return 'low';
  }
}

/** Ring-Innenraum (Halbe Breite) für Kollisions- und Klemmlogik. */
export const RING_HALF = 4.5;
export const RING_SAFE = 3.55;

/** Modell-Grundskalierung: Bobblehead-Figuren etwas größer für bessere Lesbarkeit im Ring. */
export const MODEL_SCALE = 1.2;

export function clampToRing(x: number, z: number, margin = 0.65): { x: number; z: number } {
  const max = RING_HALF - margin;
  const r = Math.hypot(x, z);
  if (r > max) {
    const k = max / r;
    return { x: x * k, z: z * k };
  }
  return { x, z };
}
