/**
 * Deterministisches Aussehen der Lobby-Figuren aus der Teilnehmer-ID.
 * Bewusst neutrale, gemischte Kleidungsfarben – keine Parteifarben oder -symbole.
 */
import * as THREE from 'three';
import type { Appearance } from './types';

const SKIN_TONES = [
  '#f1d0b0', '#e8c1a0', '#d4a37f', '#b5815d', '#8d5e42', '#6f4832',
  '#5a3a27', '#f5d9c0',
] as const;

const HAIR_TONES = [
  '#1f1a17', '#2a211b', '#3d2f24', '#4a3b2c', '#6b5138',
  '#8a7a68', '#b9b5ad', '#d6cfc2', '#8a4b2a',
] as const;

/** Neutrale, gemischte Alltagskleidung (kein Parteibezug). */
const CLOTHES_TONES = [
  '#e07a5f', '#3d8a8a', '#c9a227', '#7c6bb0', '#5b8c5a', '#d17b9a',
  '#4f6d8f', '#b5653f', '#5e6772', '#a74f5c', '#6a8f9e', '#8a7a5c',
  '#c67d4a', '#6b7f5e', '#9a6d8f', '#4a7c82',
] as const;

const TROUSER_TONES = [
  '#39404d', '#4a4137', '#2f3a45', '#5b5148', '#3f3b55', '#414a42',
] as const;

function hashString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, list: readonly T[], fallback: T): T {
  const idx = Math.min(list.length - 1, Math.max(0, Math.floor(rng() * list.length)));
  return list[idx] ?? fallback;
}

function dimColor(input: string): THREE.Color {
  const c = new THREE.Color(input);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(
    hsl.h,
    hsl.s * 0.2,
    Math.min(0.8, hsl.l * 0.5 + 0.3),
    THREE.SRGBColorSpace,
  );
}

export function appearanceForId(id: string): Appearance {
  const seed = hashString(id);
  const rng = mulberry32(seed);
  const skinHex = pick(rng, SKIN_TONES, SKIN_TONES[0]);
  const hairHex = pick(rng, HAIR_TONES, HAIR_TONES[0]);
  const bodyHex = pick(rng, CLOTHES_TONES, CLOTHES_TONES[0]);
  const trousersHex = pick(rng, TROUSER_TONES, TROUSER_TONES[0]);
  const styleRoll = rng();
  const hairStyle: 0 | 1 | 2 | 3 =
    styleRoll < 0.44 ? 0 : styleRoll < 0.66 ? 1 : styleRoll < 0.88 ? 2 : 3;
  return {
    skin: new THREE.Color(skinHex),
    hair: new THREE.Color(hairHex),
    body: new THREE.Color(bodyHex),
    trousers: new THREE.Color(trousersHex),
    skinDim: dimColor(skinHex),
    hairDim: dimColor(hairHex),
    bodyDim: dimColor(bodyHex),
    trousersDim: dimColor(trousersHex),
    hairStyle,
    widthFactor: 0.92 + rng() * 0.16,
    phase: rng() * Math.PI * 2,
    speed: 0.7 + rng() * 0.65,
    wavePeriod: 6.5 + rng() * 6.5,
    waveOffset: rng() * 8,
    waveSide: rng() < 0.5 ? 0 : 1,
    seed,
  };
}
