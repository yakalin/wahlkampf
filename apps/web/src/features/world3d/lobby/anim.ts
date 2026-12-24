/**
 * Zeitbasierte Animation der Lobby-Figuren (kein Zustand nötig):
 * Aufploppen mit Überschwinger + Hüpfer, Idle-Wippen, gelegentliches Winken
 * und Umschauen, kurzes Schrumpfen beim Entfernen.
 */
import type { MemberRuntime } from './types';

export const SPAWN_DURATION = 0.62;
export const REMOVE_DURATION = 0.38;

export function nowSeconds(): number {
  return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
}

export function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

export function smoothStep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function easeOutBack(u: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = u - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

function easeInCubic(u: number): number {
  const t = clamp01(u);
  return t * t * t;
}

export interface PopState {
  /** false = nicht mehr zeichnen (Entfernen abgeschlossen) */
  alive: boolean;
  popScale: number;
  /** zusätzlicher Hüpfer in Welteinheiten */
  hopWorld: number;
}

export function computePop(
  member: MemberRuntime,
  now: number,
  reducedMotion: boolean,
): PopState {
  let popScale = 1;
  let hopWorld = 0;
  if (member.removeAt != null) {
    const rt = (now - member.removeAt) / REMOVE_DURATION;
    if (rt >= 1) return { alive: false, popScale: 0, hopWorld: 0 };
    if (!reducedMotion) {
      const u = clamp01(rt);
      popScale = Math.max(0.001, 1 - easeInCubic(u));
      hopWorld = member.worldHeight * 0.06 * Math.sin(Math.PI * u);
    } else {
      popScale = 0;
    }
  }
  if (!reducedMotion) {
    const st = now - member.spawnAt;
    if (st < SPAWN_DURATION) {
      const u = clamp01(st / SPAWN_DURATION);
      popScale *= Math.max(0.001, easeOutBack(u));
    }
    const hu = (now - member.spawnAt) / 0.46;
    if (hu > 0 && hu < 1) {
      const u = clamp01(hu);
      hopWorld += member.worldHeight * 0.14 * Math.sin(Math.PI * u);
    }
  }
  return { alive: true, popScale, hopWorld };
}

export interface IdleState {
  bobWorld: number;
  swayRoll: number;
  lookYaw: number;
  waveEnv: number;
  wavePhase: number;
  waveSide: 0 | 1;
}

export function computeIdle(
  member: MemberRuntime,
  now: number,
  reducedMotion: boolean,
): IdleState {
  const a = member.appearance;
  if (reducedMotion) {
    return { bobWorld: 0, swayRoll: 0, lookYaw: 0, waveEnv: 0, wavePhase: 0, waveSide: a.waveSide };
  }
  const t = now * a.speed;
  const phase = a.phase;
  const bobWorld = member.worldHeight * 0.012 * Math.sin(t * 1.5 + phase);
  const swayRoll = 0.018 * Math.sin(t * 0.9 + phase * 2);

  // Gelegentliches Umschauen (weiche Pulse, langsam wechselnde Richtung)
  const lp = Math.sin(t * 0.27 + phase * 5.3);
  let lookYaw = 0;
  if (lp > 0.62) {
    const p = smoothStep(0.62, 0.95, lp);
    const dir = Math.sin(now * 0.13 + phase * 17) >= 0 ? 1 : -1;
    lookYaw = p * 0.42 * dir;
  }
  lookYaw += 0.04 * Math.sin(t * 0.8 + phase * 4);

  // Begrüßungswinken direkt nach dem Aufploppen + gelegentliches Winken
  let waveEnv = 0;
  let waveT = 0;
  const st = now - member.spawnAt;
  if (st >= 0.28 && st < 2.15) {
    const gt = st - 0.28;
    const gd = 1.85;
    const env = smoothStep(0, 0.22, gt) * smoothStep(0, 0.35, gd - gt);
    if (env > waveEnv) {
      waveEnv = env;
      waveT = gt;
    }
  }
  const cyc = (((now + a.waveOffset) % a.wavePeriod) + a.wavePeriod) % a.wavePeriod;
  const wd = 1.45;
  if (cyc < wd) {
    const env = smoothStep(0, 0.28, cyc) * smoothStep(0, 0.38, wd - cyc);
    if (env > waveEnv) {
      waveEnv = env;
      waveT = cyc;
    }
  }
  const wavePhase = waveT * Math.PI * 2 * 1.65;
  return { bobWorld, swayRoll, lookYaw, waveEnv, wavePhase, waveSide: a.waveSide };
}
