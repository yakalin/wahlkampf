/**
 * Feste, deterministische Bildschirm-/Weltanordnung der Lobby-Figuren auf dem Vorplatz.
 *
 * Die Kamera am Vorplatz steht fest (`ENTRANCE_CAMERA`, FOV 56). Die Slots werden in
 * Bildschirmkoordinaten (Referenz 1400×900, relativ zur Bildschirmmitte) entworfen und
 * auf die Bodenebene (y = -0.9) projiziert. Die Figuren-Skalierung gleicht die Perspektive
 * aus, damit auch hinten stehende Figuren gut lesbar bleiben (Comic-Forced-Perspective).
 * Namensschilder werden in Bildschirm-Pixeln genannt und danach kollisionsfrei
 * übereinander gestapelt (versetzte Höhen), damit sich nichts überlappt.
 */
import { ENTRANCE_CAMERA } from '../layout';
import type { LabelEntry, SlotSpec } from './types';

export const GROUND_Y = -0.9;
export const REF_H = 900;
const REF_W = 1400;
const VFOV_RAD = (56 * Math.PI) / 180;
const TAN_Y = Math.tan(VFOV_RAD / 2);
const TAN_X = TAN_Y * (REF_W / REF_H);

type V3 = readonly [number, number, number];

function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function normalize(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

const CAM: V3 = ENTRANCE_CAMERA.position;
const FWD = normalize(sub(ENTRANCE_CAMERA.target, CAM));
const RIGHT = normalize(cross(FWD, [0, 1, 0]));
const UP = cross(RIGHT, FWD);

/** Bodenpunkt (y = GROUND_Y) für NDC-Koordinaten (sx, sy) der Referenzkamera. */
function groundPoint(sx: number, sy: number): V3 {
  const dir = normalize([
    FWD[0] + sx * TAN_X * RIGHT[0] + sy * TAN_Y * UP[0],
    FWD[1] + sx * TAN_X * RIGHT[1] + sy * TAN_Y * UP[1],
    FWD[2] + sx * TAN_X * RIGHT[2] + sy * TAN_Y * UP[2],
  ]);
  const t = (GROUND_Y - CAM[1]) / dir[1];
  return [CAM[0] + dir[0] * t, GROUND_Y, CAM[2] + dir[2] * t];
}

/**
 * Welche Höhe Y hat der Punkt (x, Y, z), der im Referenzbild auf der Höhe `yDown`
 * (Pixel relativ zur Bildschirmmitte, nach unten positiv) erscheint?
 */
export function worldYAtScreenYDown(x: number, z: number, yDown: number): number {
  const k = (-yDown * TAN_Y) / (REF_H / 2);
  const vx = x - CAM[0];
  const vz = z - CAM[2];
  const aU = vx * UP[0] + vz * UP[2];
  const aF = vx * FWD[0] + vz * FWD[2];
  const dy = (k * aF - aU) / (UP[1] - k * FWD[1]);
  return CAM[1] + dy;
}

const COLS = 10;
const ROWS = 4;
const PIXEL_PITCH = 86; // horizontaler Abstand der Spalten im 900er-Referenzbild
const FEET_TOP_PX = 698; // hinterste Reihe (Boden, Pixel von oben im Referenzbild)
const FEET_BOTTOM_PX = 881; // vorderste Reihe
const FIG_PX = 108; // Figurenhöhe auf dem 900er-Referenzbild (inkl. höchster Frisur)
/** Höchster lokaler Punkt der Figur (Dutt) – Normierung der Figurenhöhe. */
export const FIGURE_LOCAL_TOP = 1.02;
const LABEL_GAP_PX = 2;
const BASE_PLATE_H_PX = 25.2;

function buildSlots(): SlotSpec[] {
  const out: SlotSpec[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const index = out.length;
      const pixelX = (c - (COLS - 1) / 2) * PIXEL_PITCH;
      const sx = pixelX / (REF_W / 2);
      const pixelY =
        FEET_TOP_PX + (r / Math.max(1, ROWS - 1)) * (FEET_BOTTOM_PX - FEET_TOP_PX);
      const syFeet = 1 - (2 * pixelY) / REF_H;
      const p = groundPoint(sx, syFeet);
      const depth = Math.max(0.5, dot(sub(p, CAM), FWD));
      const pxToWorld = (2 * TAN_Y * depth) / REF_H;
      const syHead = syFeet + (2 * FIG_PX) / REF_H;
      const headY = worldYAtScreenYDown(p[0], p[2], -syHead * (REF_H / 2));
      const worldHeight = Math.max(0.4, (headY - GROUND_Y) / FIGURE_LOCAL_TOP);
      const syLabel = syHead + (2 * (LABEL_GAP_PX + BASE_PLATE_H_PX / 2)) / REF_H;
      out.push({
        index,
        row: r,
        col: c,
        x: p[0],
        z: p[2],
        worldHeight,
        screenX: pixelX,
        baseLabelYDown: -syLabel * (REF_H / 2),
        pxToWorld,
      });
    }
  }
  return out;
}

export const SLOTS: readonly SlotSpec[] = buildSlots();
export const CROWD_CAPACITY = SLOTS.length;

/**
 * Zuweisungsreihenfolge der Plätze: vordere Reihe zuerst, innerhalb der Reihe
 * von der Mitte nach außen – so stehen wenige Personen zentral und viele füllen
 * geordnete Reihen.
 */
export const SLOT_ORDER: readonly number[] = (() => {
  const centerCols = [4, 5, 3, 6, 2, 7, 1, 8, 0, 9];
  const order: number[] = [];
  for (let r = ROWS - 1; r >= 0; r--) {
    for (const c of centerCols) order.push(r * COLS + c);
  }
  return order;
})();

/* ------------------------------------------------------------------ */
/* Namensschilder                                                      */
/* ------------------------------------------------------------------ */

const LABEL_FONT_PX = 20;
const PAD_X_PX = 7;
const MIN_PLATE_W_PX = 44;
const MAX_PREFERRED_W_PX = 78;
const LABEL_BORDER_PX = 2.6;
const LABEL_SHADOW_PX = 3.2;

/** Ungefähre Textbreite in Referenz-Pixeln (DejaVuSans-Bold, großzügig gerundet). */
export function estimateTextWidthPx(text: string, fontPx: number): number {
  let em = 0;
  for (const ch of text) {
    if (ch === ' ') em += 0.36;
    else if ('ijlI.,:;!|\'`'.includes(ch)) em += 0.36;
    else if ('frt()[]-'.includes(ch)) em += 0.45;
    else if ('mwMW@'.includes(ch)) em += 0.94;
    else if (ch >= 'A' && ch <= 'Z') em += 0.78;
    else if (ch >= '0' && ch <= '9') em += 0.72;
    else if (ch > '\u00a0') em += 0.68; // Umlaute/Unicode etwas breiter
    else em += 0.68;
  }
  return em * fontPx;
}

function overlapRects(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return Math.abs(ax - bx) < (aw + bw) / 2 && Math.abs(ay - by) < (ah + bh) / 2;
}

export interface LabelRequest {
  id: string;
  name: string;
  connected: boolean;
  slot: number;
}

/**
 * Berechnet kollisionsfreie Namensschild-Positionen: Grundposition mittig über dem Kopf,
 * bei Überlappung (lange Namen/enge Reihen) wird das Schild schrittweise nach oben
 * versetzt. Deterministisch und stabil für gleiche Eingaben.
 */
export function layoutLabels(requests: readonly LabelRequest[]): LabelEntry[] {
  interface Working {
    req: LabelRequest;
    slot: SlotSpec;
    x: number;
    z: number;
    baseY: number;
    w: number;
    h: number;
    rectW: number;
    rectH: number;
    fontPx: number;
    plateW: number;
    plateH: number;
    lift: number;
  }
  const working: Working[] = [];
  for (const req of requests) {
    const slot = SLOTS[req.slot];
    if (!slot) continue;
    let fontPx = LABEL_FONT_PX;
    let textW = estimateTextWidthPx(req.name, fontPx);
    let plateW = Math.max(MIN_PLATE_W_PX, textW + PAD_X_PX * 2);
    if (plateW > MAX_PREFERRED_W_PX && textW > 1) {
      const scale = Math.max(0.62, (MAX_PREFERRED_W_PX - PAD_X_PX * 2) / textW);
      fontPx *= scale;
      textW = estimateTextWidthPx(req.name, fontPx);
      plateW = Math.max(MIN_PLATE_W_PX, textW + PAD_X_PX * 2);
    }
    const plateH = Math.max(23, fontPx * 1.26);
    working.push({
      req,
      slot,
      x: slot.screenX,
      z: slot.z,
      baseY: slot.baseLabelYDown,
      w: plateW,
      h: plateH,
      rectW: plateW + LABEL_BORDER_PX * 2 + 2,
      rectH: plateH + LABEL_BORDER_PX * 2 + 2,
      fontPx,
      plateW,
      plateH,
      lift: 0,
    });
  }

  // Vordere (tiefere) Zeilen zuerst platzieren, dann nach oben ausweichen.
  working.sort((a, b) => b.baseY - a.baseY || a.x - b.x || a.req.id.localeCompare(b.req.id));

  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
  const TOP_LIMIT = -330;
  for (const item of working) {
    let lift = 0;
    let placedY = item.baseY;
    for (let guard = 0; guard < 260; guard++) {
      placedY = item.baseY - lift;
      const hits = placed.some((p) =>
        overlapRects(item.x, placedY, item.rectW, item.rectH, p.x, p.y, p.w, p.h),
      );
      if (!hits) break;
      if (placedY - 2 < TOP_LIMIT) break;
      lift += 2;
    }
    item.lift = lift;
    placed.push({ x: item.x, y: placedY, w: item.rectW, h: item.rectH });
  }

  const out: LabelEntry[] = [];
  for (const item of working) {
    const yDown = item.baseY - item.lift;
    const worldY = worldYAtScreenYDown(item.slot.x, item.slot.z, yDown);
    const s = item.slot.pxToWorld;
    out.push({
      id: item.req.id,
      name: item.req.name,
      connected: item.req.connected,
      slot: item.req.slot,
      x: item.slot.x,
      z: item.z,
      worldY,
      width: item.plateW * s,
      height: item.plateH * s,
      border: LABEL_BORDER_PX * s,
      shadow: LABEL_SHADOW_PX * s,
      fontWorld: item.fontPx * s,
      fontPx: item.fontPx,
      plateWpx: item.plateW,
      plateHpx: item.plateH,
      liftPx: item.lift,
    });
  }
  // Renderreihenfolge stabil halten (nach Slot), unabhängig von der Kollisionssortierung.
  out.sort((a, b) => a.slot - b.slot);
  return out;
}
