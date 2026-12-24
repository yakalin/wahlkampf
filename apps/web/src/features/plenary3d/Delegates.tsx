/**
 * Sitzende Abgeordnete auf Hemizykel- und Regierungsbänken (InstancedMesh, deterministisch).
 *
 * - Neutral: gedeckte Anzugfarben, variierte Haut-/Haarfarben, vereinzelt Unterlagen/Laptops.
 * - Reveal (`seatColoring`): Jede Figur hat eine Partei-Identität (Kleidungsfarbe). Bei einem
 *   Wechsel der Sitzverteilung (Gesamt ↔ Raum) bleibt sitzen, wer seine Partei behält;
 *   Figuren schrumpfender Parteien wechseln (mit Farbwechsel) zu wachsenden Parteien und
 *   hüpfen gestaffelt über die Reihen zu ihrem neuen Sitz (aufstehen → laufen/hüpfen →
 *   hinsetzen, ~2,6 s gesamt). Die Zuordnung Figuren → Zielsitze plant `planSeatChange`
 *   deterministisch mit möglichst kurzen Wegen. Bleibende Figuren reagieren vereinzelt
 *   mit Nicken/Applaudieren.
 * - `prefers-reduced-motion`: sofortige Umsetzung/Einfärbung ohne Lauf, keine Idle-Bewegung.
 * - Idle (nur high, ohne reduced motion): leichtes Kopfdrehen, Blättern und gelegentlich
 *   Aufstehen/Strecken, Zeitunglesen, Applaudieren oder Umsehen.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { makeRng } from './geometry';
import {
  planSeatChange,
  seatAngleDeg,
  type SeatColoring,
  type SeatSpec,
} from './seating';

const NEUTRAL_SUITS = [
  '#2f3a4a', '#3b4250', '#4a4f5e', '#2c3440', '#4c4658', '#38423c',
  '#54483f', '#3a3f4c', '#464a55', '#2e3d52', '#5a5563', '#424b45',
] as const;
const SKIN_TONES = [
  '#f1d0b0', '#e8c1a0', '#d4a37f', '#b5815d', '#8d5e42', '#6f4832',
  '#5a3a27', '#f5d9c0',
] as const;
const HAIR_TONES = [
  '#1f1a17', '#2a211b', '#3d2f24', '#4a3b2c', '#6b5138',
  '#8a7a68', '#b9b5ad', '#d6cfc2', '#8a4b2a',
] as const;

const NEUTRAL_FADE = 0.35;
const FALLBACK_SEAT_BACK = new THREE.Color('#5a63b5');
const BACK_SHADE = new THREE.Color('#1b2230');

/** Gesamtfenster für das Umsetzen beim Wechsel der Sitzverteilung (Sekunden). */
const TOTAL_MOVE_WINDOW = 2.6;
const MAX_IDLE_GESTURES = 10;
const MAX_REACTIONS = 22;

/* Gesten-Codes (Int8 im Runtime-Zustand) */
const G_NONE = 0;
const G_LOOK = 1;
const G_NOD = 2;
const G_CLAP = 3;
const G_STRETCH = 4;
const G_READ = 5;

interface DelegateSpec {
  /** Index im Sitz-Array (für Sitzlehnen-Einfärbung) */
  seatIndex: number;
  kind: 'seat' | 'gov';
  angleDeg: number;
  /** Sitztransformation (Ursprung = Sitzmitte) */
  seatMatrix: THREE.Matrix4;
  position: THREE.Vector3;
  yaw: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  bodyColor: THREE.Color;
  skinColor: THREE.Color;
  hairColor: THREE.Color;
  hasHair: boolean;
  hasPaper: boolean;
  hasLaptop: boolean;
  paperDx: number;
  paperTilt: number;
  laptopDx: number;
  laptopTilt: number;
  phase: number;
  speed: number;
  seed: number;
}

interface FigureRuntime {
  /** aktueller/logischer Ziel-Slot */
  slot: number;
  partyId: string | null;
  color: THREE.Color;
  colorFrom: THREE.Color;
  colorTo: THREE.Color;
  colorStart: number;
  colorDur: number;
  colorActive: boolean;
  /* Lauf-Animation */
  moving: boolean;
  moveFrom: number;
  moveTo: number;
  moveStart: number;
  moveDur: number;
  moveHops: number;
  moveArc: number;
  /* Geste (Idle oder Reaktion) */
  gestureKind: number;
  gestureStart: number;
  gestureDur: number;
  idleNext: number;
  seed: number;
}

interface BackRuntime {
  current: THREE.Color;
  from: THREE.Color;
  to: THREE.Color;
  start: number;
  dur: number;
  active: boolean;
}

function pick<T>(rng: () => number, list: readonly T[], fallback: T): T {
  const idx = Math.min(list.length - 1, Math.max(0, Math.floor(rng() * list.length)));
  return list[idx] ?? fallback;
}

function buildDelegates(seats: SeatSpec[]): DelegateSpec[] {
  const rng = makeRng(0x5eeda11);
  const out: DelegateSpec[] = [];
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    if (!s) continue;
    if (s.kind !== 'seat' && s.kind !== 'gov') continue;

    const scale = 0.94 + rng() * 0.12;
    tmpPos.set(s.x, s.y, s.z);
    tmpEuler.set(0, s.yaw, 0);
    tmpQuat.setFromEuler(tmpEuler);
    const seatMatrix = new THREE.Matrix4().compose(tmpPos, tmpQuat, one);

    const body = new THREE.Color(pick(rng, NEUTRAL_SUITS, NEUTRAL_SUITS[0]));

    const role = rng();
    const hasLaptop = role < 0.2;
    const hasPaper = !hasLaptop && role < 0.78;
    // Zwei deterministische Zufallszahlen für spätere Idle-/Weg-Variation
    const seedA = Math.floor(rng() * 0xffffffff) >>> 0;
    const seedB = Math.floor(rng() * 0xffffffff) >>> 0;
    const seed = (seedA ^ seedB) >>> 0;

    out.push({
      seatIndex: i,
      kind: s.kind,
      angleDeg: seatAngleDeg(s.x, s.z),
      seatMatrix,
      position: new THREE.Vector3(s.x, s.y, s.z),
      yaw: s.yaw,
      x: s.x,
      y: s.y,
      z: s.z,
      scale,
      bodyColor: body,
      skinColor: new THREE.Color(pick(rng, SKIN_TONES, SKIN_TONES[0])),
      hairColor: new THREE.Color(pick(rng, HAIR_TONES, HAIR_TONES[0])),
      hasHair: rng() > 0.14,
      hasPaper,
      hasLaptop,
      paperDx: (rng() - 0.5) * 0.16,
      paperTilt: (rng() - 0.5) * 0.55,
      laptopDx: (rng() - 0.5) * 0.1,
      laptopTilt: (rng() - 0.5) * 0.3,
      phase: rng() * Math.PI * 2,
      speed: 0.55 + rng() * 0.85,
      seed,
    });
  }
  return out;
}

function limbMatrix(from: THREE.Vector3, to: THREE.Vector3): THREE.Matrix4 {
  const dir = to.clone().sub(from);
  dir.normalize();
  const mid = from.clone().add(to).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  return new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
}

/** Hebt sehr dunkle Parteifarben (z. B. Schwarz) leicht an, damit Blöcke sichtbar bleiben. */
function clothingColor(input: string): THREE.Color {
  const color = new THREE.Color();
  try {
    color.set(input);
  } catch {
    color.set('#6b7280');
  }
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.l < 0.24) color.setHSL(hsl.h, hsl.s, 0.24, THREE.SRGBColorSpace);
  return color;
}

function backColor(input: string): THREE.Color {
  return clothingColor(input).lerp(BACK_SHADE, 0.25);
}

function hash01(a: number, b: number): number {
  let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function nextSeed(fig: FigureRuntime): number {
  fig.seed = (Math.imul(fig.seed, 1664525) + 1013904223) >>> 0;
  return fig.seed / 4294967296;
}

function smoothStep01(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export interface DelegatesProps {
  seats: SeatSpec[];
  /** hohe Qualität: detailliertere Geometrie, Arme, Haare, Pultdetails, Idle */
  high: boolean;
  /** leichte Idle-Bewegung + Gesten (nur high und ohne reduced motion) */
  animateIdle: boolean;
  seatColoring?: SeatColoring | null;
  reducedMotion: boolean;
  /** Instanz-Mesh der Sitzlehnen (für dezente Mit-Einfärbung) */
  backRef?: RefObject<THREE.InstancedMesh | null>;
  /** Basis-Sitzlehnenfarben (Index = Sitz-Array) */
  seatBaseColors?: THREE.Color[];
}

export function Delegates({
  seats,
  high,
  animateIdle,
  seatColoring,
  reducedMotion,
  backRef,
  seatBaseColors,
}: DelegatesProps) {
  const delegates = useMemo(() => buildDelegates(seats), [seats]);
  const invalidate = useThree((s) => s.invalidate);

  const torsoRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const hairRef = useRef<THREE.InstancedMesh>(null);
  const armsRef = useRef<THREE.InstancedMesh>(null);
  const paperRef = useRef<THREE.InstancedMesh>(null);
  const laptopBaseRef = useRef<THREE.InstancedMesh>(null);
  const laptopScreenRef = useRef<THREE.InstancedMesh>(null);

  /* ------------------------------ Geometrien ------------------------------ */
  const torsoGeom = useMemo(
    () =>
      high
        ? new THREE.CapsuleGeometry(0.17, 0.26, 4, 8)
        : new THREE.CapsuleGeometry(0.175, 0.26, 2, 5),
    [high],
  );
  const headGeom = useMemo(
    () => new THREE.IcosahedronGeometry(0.125, high ? 1 : 0),
    [high],
  );
  const hairGeom = useMemo(
    () => new THREE.SphereGeometry(0.134, high ? 8 : 5, high ? 6 : 4, 0, Math.PI * 2, 0, 1.92),
    [high],
  );
  const armGeom = useMemo(() => new THREE.CapsuleGeometry(0.052, 0.28, 2, 6), []);
  const paperGeom = useMemo(() => new THREE.BoxGeometry(0.24, 0.012, 0.18), []);
  const laptopBaseGeom = useMemo(() => new THREE.BoxGeometry(0.3, 0.018, 0.21), []);
  const laptopScreenGeom = useMemo(() => new THREE.BoxGeometry(0.3, 0.2, 0.016), []);

  useEffect(
    () => () => {
      torsoGeom.dispose();
      headGeom.dispose();
      hairGeom.dispose();
      armGeom.dispose();
      paperGeom.dispose();
      laptopBaseGeom.dispose();
      laptopScreenGeom.dispose();
    },
    [
      torsoGeom,
      headGeom,
      hairGeom,
      armGeom,
      paperGeom,
      laptopBaseGeom,
      laptopScreenGeom,
    ],
  );

  /* --------------------------- lokale Matrizen ---------------------------- */
  const local = useMemo(() => {
    const torso = new THREE.Matrix4()
      .makeTranslation(0, 0.4, 0.02)
      .multiply(new THREE.Matrix4().makeScale(1.12, 1, 0.78));
    const head = new THREE.Matrix4()
      .makeTranslation(0, 0.81, -0.015)
      .multiply(new THREE.Matrix4().makeScale(0.95, 1.08, 0.95));
    const hair = new THREE.Matrix4()
      .makeTranslation(0, 0.826, 0.0)
      .multiply(new THREE.Matrix4().makeScale(1.0, 0.97, 1.05));
    const hiddenHair = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001);
    const armLeft = limbMatrix(
      new THREE.Vector3(-0.19, 0.62, 0.0),
      new THREE.Vector3(-0.16, 0.4, -0.31),
    );
    const armRight = limbMatrix(
      new THREE.Vector3(0.19, 0.62, 0.0),
      new THREE.Vector3(0.16, 0.4, -0.31),
    );
    return { torso, head, hair, hiddenHair, armLeft, armRight };
  }, []);

  /* --------------------------- Slots & Figuren ----------------------------- */
  const slotMatrices = useMemo(() => delegates.map((d) => d.seatMatrix), [delegates]);
  const slotPositions = useMemo(() => delegates.map((d) => d.position), [delegates]);
  const slotYaws = useMemo(() => delegates.map((d) => d.yaw), [delegates]);
  const slotAngles = useMemo(() => delegates.map((d) => d.angleDeg), [delegates]);
  const scaleMatrices = useMemo(
    () => delegates.map((d) => new THREE.Matrix4().makeScale(d.scale, d.scale, d.scale)),
    [delegates],
  );
  const runtime = useMemo<FigureRuntime[]>(
    () =>
      delegates.map((d, i) => ({
        slot: i,
        partyId: null,
        color: d.bodyColor.clone(),
        colorFrom: d.bodyColor.clone(),
        colorTo: d.bodyColor.clone(),
        colorStart: 0,
        colorDur: 0,
        colorActive: false,
        moving: false,
        moveFrom: i,
        moveTo: i,
        moveStart: 0,
        moveDur: 0,
        moveHops: 1,
        moveArc: 0,
        gestureKind: G_NONE,
        gestureStart: 0,
        gestureDur: 0,
        idleNext: -1,
        seed: d.seed,
      })),
    [delegates],
  );

  const backBaseColors = useMemo(
    () =>
      delegates.map((d) =>
        (seatBaseColors?.[d.seatIndex] ?? FALLBACK_SEAT_BACK).clone(),
      ),
    [delegates, seatBaseColors],
  );
  const backStates = useMemo<BackRuntime[]>(
    () =>
      backBaseColors.map((c) => ({
        current: c.clone(),
        from: c.clone(),
        to: c.clone(),
        start: 0,
        dur: 0,
        active: false,
      })),
    [backBaseColors],
  );

  /* ------------------------ Pult-Details (statisch) ----------------------- */
  const deskItems = useMemo(() => {
    const papers: Array<{
      base: THREE.Matrix4;
      raised: THREE.Matrix4;
      phase: number;
      speed: number;
      slot: number;
    }> = [];
    const laptops: Array<{ base: THREE.Matrix4; screen: THREE.Matrix4; slot: number }> = [];
    const paperBySlot = new Int32Array(delegates.length).fill(-1);
    const localMat = new THREE.Matrix4();
    const rotY = new THREE.Matrix4();
    const rotX = new THREE.Matrix4();
    const rotRead = new THREE.Matrix4().makeRotationX(-1.0);
    for (let i = 0; i < delegates.length; i++) {
      const d = delegates[i];
      if (!d) continue;
      if (d.hasPaper) {
        rotY.makeRotationY(d.paperTilt);
        localMat.makeTranslation(d.paperDx, 0.347, -0.335).multiply(rotY);
        const base = new THREE.Matrix4().multiplyMatrices(d.seatMatrix, localMat);
        // Zeitung hochgehalten (Idle-Geste „Zeitung lesen“)
        localMat
          .makeTranslation(d.paperDx * 0.4, 0.63, -0.3)
          .multiply(rotY)
          .multiply(rotRead);
        const raised = new THREE.Matrix4().multiplyMatrices(d.seatMatrix, localMat);
        paperBySlot[i] = papers.length;
        papers.push({
          base,
          raised,
          phase: d.phase,
          speed: d.speed,
          slot: i,
        });
      } else if (d.hasLaptop) {
        rotY.makeRotationY(d.laptopTilt);
        localMat.makeTranslation(d.laptopDx, 0.349, -0.335).multiply(rotY);
        const base = new THREE.Matrix4().multiplyMatrices(d.seatMatrix, localMat);
        rotX.makeRotationX(-0.24);
        localMat
          .makeTranslation(d.laptopDx, 0.444, -0.445)
          .multiply(rotY)
          .multiply(rotX);
        const screen = new THREE.Matrix4().multiplyMatrices(d.seatMatrix, localMat);
        laptops.push({ base, screen, slot: i });
      }
    }
    return { papers, laptops, paperBySlot };
  }, [delegates]);

  /* --------------------------- Scratch-Objekte ---------------------------- */
  const scratch = useMemo(
    () => ({
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      quat: new THREE.Quaternion(),
      pos: new THREE.Vector3(),
      scaleV: new THREE.Vector3(),
      root: new THREE.Matrix4(),
      rot: new THREE.Matrix4(),
      m1: new THREE.Matrix4(),
      m2: new THREE.Matrix4(),
      mHead: new THREE.Matrix4(),
      mHair: new THREE.Matrix4(),
      limb: new THREE.Matrix4(),
      dirV: new THREE.Vector3(),
      midV: new THREE.Vector3(),
      limbQ: new THREE.Quaternion(),
      scaleArm: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
    }),
    [],
  );

  /* ----------------------------- Zeichenhelfer ---------------------------- */
  const composeRoot = (
    out: THREE.Matrix4,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    roll: number,
    scale: number,
  ) => {
    scratch.euler.set(pitch, yaw, roll, 'YXZ');
    scratch.quat.setFromEuler(scratch.euler);
    scratch.pos.set(x, y, z);
    scratch.scaleV.setScalar(scale);
    out.compose(scratch.pos, scratch.quat, scratch.scaleV);
  };

  const writeTorso = (i: number, root: THREE.Matrix4) => {
    const torso = torsoRef.current;
    if (!torso) return;
    scratch.m1.multiplyMatrices(root, local.torso);
    torso.setMatrixAt(i, scratch.m1);
    torso.instanceMatrix.needsUpdate = true;
  };

  const writeHeadHair = (i: number, root: THREE.Matrix4, yaw: number, nod: number) => {
    const d = delegates[i];
    if (!d) return;
    scratch.euler.set(nod, yaw, 0);
    scratch.rot.makeRotationFromEuler(scratch.euler);
    const head = headRef.current;
    if (head) {
      scratch.mHead.multiplyMatrices(local.head, scratch.rot);
      scratch.m1.multiplyMatrices(root, scratch.mHead);
      head.setMatrixAt(i, scratch.m1);
      head.instanceMatrix.needsUpdate = true;
    }
    const hair = hairRef.current;
    if (hair) {
      if (d.hasHair) {
        scratch.mHair.multiplyMatrices(local.hair, scratch.rot);
        scratch.m2.multiplyMatrices(root, scratch.mHair);
      } else {
        scratch.m2.copy(root).multiply(local.hiddenHair);
      }
      hair.setMatrixAt(i, scratch.m2);
      hair.instanceMatrix.needsUpdate = true;
    }
  };

  const writeArmsDefault = (i: number, root: THREE.Matrix4) => {
    const arms = armsRef.current;
    if (!arms) return;
    scratch.m1.multiplyMatrices(root, local.armLeft);
    arms.setMatrixAt(i * 2, scratch.m1);
    scratch.m2.multiplyMatrices(root, local.armRight);
    arms.setMatrixAt(i * 2 + 1, scratch.m2);
    arms.instanceMatrix.needsUpdate = true;
  };

  const limbLocalInto = (
    out: THREE.Matrix4,
    fx: number,
    fy: number,
    fz: number,
    tx: number,
    ty: number,
    tz: number,
  ) => {
    scratch.dirV.set(tx - fx, ty - fy, tz - fz);
    const len = scratch.dirV.length() || 1;
    scratch.dirV.multiplyScalar(1 / len);
    scratch.midV.set((fx + tx) / 2, (fy + ty) / 2, (fz + tz) / 2);
    scratch.limbQ.setFromUnitVectors(scratch.up, scratch.dirV);
    scratch.scaleArm.set(1, len / 0.382, 1);
    out.compose(scratch.midV, scratch.limbQ, scratch.scaleArm);
  };

  const writeArmsHands = (
    i: number,
    root: THREE.Matrix4,
    lx: number,
    ly: number,
    lz: number,
    rx: number,
    ry: number,
    rz: number,
  ) => {
    const arms = armsRef.current;
    if (!arms) return;
    limbLocalInto(scratch.limb, -0.19, 0.62, 0, lx, ly, lz);
    scratch.m1.multiplyMatrices(root, scratch.limb);
    arms.setMatrixAt(i * 2, scratch.m1);
    limbLocalInto(scratch.limb, 0.19, 0.62, 0, rx, ry, rz);
    scratch.m2.multiplyMatrices(root, scratch.limb);
    arms.setMatrixAt(i * 2 + 1, scratch.m2);
    arms.instanceMatrix.needsUpdate = true;
  };

  const pushFigureColor = (i: number) => {
    const c = runtime[i]?.color;
    if (!c) return;
    const torso = torsoRef.current;
    if (torso) {
      torso.setColorAt(i, c);
      if (torso.instanceColor) torso.instanceColor.needsUpdate = true;
    }
    const arms = armsRef.current;
    if (arms) {
      arms.setColorAt(i * 2, c);
      arms.setColorAt(i * 2 + 1, c);
      if (arms.instanceColor) arms.instanceColor.needsUpdate = true;
    }
  };

  const pushBackColor = (slot: number) => {
    const back = backRef?.current;
    const d = delegates[slot];
    const bs = backStates[slot];
    if (!back || !d || !bs) return;
    back.setColorAt(d.seatIndex, bs.current);
    if (back.instanceColor) back.instanceColor.needsUpdate = true;
  };

  const drawRestFull = (i: number, now: number, withIdleHead: boolean) => {
    const d = delegates[i];
    const fig = runtime[i];
    const sm = slotMatrices[fig?.slot ?? i];
    if (!d || !fig || !sm) return;
    scratch.root.multiplyMatrices(sm, scaleMatrices[i]!);
    writeTorso(i, scratch.root);
    const yaw = withIdleHead
      ? Math.sin(now * d.speed * 0.55 + d.phase) * 0.16 +
        Math.sin(now * d.speed * 0.23 + d.phase * 1.7) * 0.06
      : 0;
    const nod = withIdleHead ? Math.sin(now * d.speed * 0.41 + d.phase * 0.9) * 0.035 : 0;
    writeHeadHair(i, scratch.root, yaw, nod);
    writeArmsDefault(i, scratch.root);
  };

  const drawHeadIdleSlot = (i: number, slot: number, now: number) => {
    const d = delegates[i];
    const sm = slotMatrices[slot];
    if (!d || !sm) return;
    scratch.root.multiplyMatrices(sm, scaleMatrices[i]!);
    const yaw =
      Math.sin(now * d.speed * 0.55 + d.phase) * 0.16 +
      Math.sin(now * d.speed * 0.23 + d.phase * 1.7) * 0.06;
    const nod = Math.sin(now * d.speed * 0.41 + d.phase * 0.9) * 0.035;
    writeHeadHair(i, scratch.root, yaw, nod);
  };

  const drawMovingFigure = (i: number, fig: FigureRuntime, rawT: number) => {
    const d = delegates[i];
    if (!d) return;
    const fromSlot = fig.moveFrom;
    const toSlot = fig.moveTo;
    const p0 = slotPositions[fromSlot];
    const p1 = slotPositions[toSlot];
    if (!p0 || !p1) return;
    const yaw0 = slotYaws[fromSlot] ?? 0;
    const yaw1 = slotYaws[toSlot] ?? 0;
    const t = Math.min(1, Math.max(0, rawT));
    const e = smoothStep01(t);
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const dist = Math.hypot(dx, dz);
    let x = p0.x + dx * e;
    let z = p0.z + dz * e;
    if (dist > 1e-4) {
      const arc = fig.moveArc * Math.sin(Math.PI * t);
      x += (-dz / dist) * arc;
      z += (dx / dist) * arc;
    }
    const env = smoothStep01(t / 0.14) * smoothStep01((1 - t) / 0.14);
    const hops = Math.max(1, fig.moveHops);
    const hopWave = Math.sin(Math.PI * t * hops);
    const y = p0.y + (p1.y - p0.y) * e + 0.24 * env + Math.abs(hopWave) * 0.085;
    let yaw = yaw0;
    if (dist > 1e-4) {
      const travelYaw = Math.atan2(-dx, -dz);
      yaw = lerpAngle(yaw0, travelYaw, smoothStep01(t / 0.16));
      yaw = lerpAngle(yaw, yaw1, smoothStep01((t - 0.82) / 0.18));
    } else {
      yaw = lerpAngle(yaw0, yaw1, e);
    }
    const roll = hopWave * 0.07 * env;
    composeRoot(scratch.root, x, y, z, yaw, 0.045 * env, roll, d.scale);
    writeTorso(i, scratch.root);
    writeHeadHair(i, scratch.root, 0, 0.04 * hopWave);
    writeArmsDefault(i, scratch.root);
  };

  const drawGestureFigure = (i: number, now: number, fig: FigureRuntime) => {
    const d = delegates[i];
    const pos = slotPositions[fig.slot];
    if (!d || !pos) return;
    const yaw0 = slotYaws[fig.slot] ?? 0;
    const dur = Math.max(0.01, fig.gestureDur);
    const t = Math.min(1, Math.max(0, (now - fig.gestureStart) / dur));
    const kind = fig.gestureKind;
    const elapsed = now - fig.gestureStart;

    let lift = 0;
    let pitch = 0;
    let roll = 0;
    let headYaw = 0;
    let headNod = 0;
    let armMode: 'default' | 'hands' = 'default';
    let lx = 0;
    let ly = 0;
    let lz = 0;

    if (kind === G_LOOK) {
      headYaw = Math.sin(t * Math.PI * 2) * 0.55;
      headNod = -0.04 + Math.sin(t * Math.PI * 3) * 0.03;
    } else if (kind === G_NOD) {
      headNod = -0.22 * (0.5 - 0.5 * Math.cos(t * Math.PI * 5));
      headYaw = Math.sin(t * Math.PI * 2) * 0.05;
    } else if (kind === G_CLAP) {
      const clapPhase = elapsed * Math.PI * 2 * 3.2;
      const open = 0.5 + 0.5 * Math.sin(clapPhase);
      lift = 0.022 * (0.5 + 0.5 * Math.sin(clapPhase * 0.5));
      headNod = -0.05 - 0.04 * open;
      armMode = 'hands';
      lx = -(0.045 + 0.13 * open);
      ly = 0.57;
      lz = -0.34;
    } else if (kind === G_STRETCH) {
      const env = smoothStep01(t / 0.22) * smoothStep01((1 - t) / 0.25);
      lift = 0.16 * env;
      pitch = 0.04 * env;
      roll = Math.sin(t * Math.PI * 2) * 0.025 * env;
      headNod = 0.16 * env;
      armMode = 'hands';
      // Hände von der Pultposition nach oben/außen strecken
      const hx = 0.16 + (0.33 - 0.16) * env;
      const hy = 0.4 + (0.98 - 0.4) * env;
      const hz = -0.31 + (-0.06 + 0.31) * env;
      lx = -hx;
      ly = hy;
      lz = hz;
    } else if (kind === G_READ) {
      headNod = -0.4;
      headYaw = Math.sin(t * Math.PI * 2) * 0.06;
      lift = 0.012;
    }

    composeRoot(scratch.root, pos.x, pos.y + lift, pos.z, yaw0, pitch, roll, d.scale);
    writeTorso(i, scratch.root);
    writeHeadHair(i, scratch.root, headYaw, headNod);
    if (armMode === 'hands') {
      const rx = -lx;
      // Arme platzsparend von der Schulter aus: rechte Hand spiegeln
      writeArmsHands(i, scratch.root, lx, ly, lz, rx, ly, lz);
    } else {
      writeArmsDefault(i, scratch.root);
    }

    if (kind === G_READ) {
      const paper = paperRef.current;
      const pi = deskItems.paperBySlot[fig.slot] ?? -1;
      const item = pi >= 0 ? deskItems.papers[pi] : undefined;
      if (paper && item) {
        const sway = Math.sin(t * Math.PI * 3) * 0.04;
        scratch.rot.makeRotationX(sway);
        scratch.m1.multiplyMatrices(item.raised, scratch.rot);
        paper.setMatrixAt(pi, scratch.m1);
        paper.instanceMatrix.needsUpdate = true;
      }
    }
  };

  /* ------------------------ Initiale Matrizen/Farben ---------------------- */
  useLayoutEffect(() => {
    const n = delegates.length;
    if (n === 0) return;
    const torso = torsoRef.current;
    const head = headRef.current;
    const hair = hairRef.current;
    const arms = armsRef.current;

    for (let i = 0; i < n; i++) {
      const d = delegates[i];
      const fig = runtime[i];
      if (!d || !fig) continue;
      if (torso) torso.setColorAt(i, fig.color);
      if (head) head.setColorAt(i, d.skinColor);
      if (hair) hair.setColorAt(i, d.hairColor);
      if (arms) {
        arms.setColorAt(i * 2, fig.color);
        arms.setColorAt(i * 2 + 1, fig.color);
      }
      drawRestFull(i, 0, false);
    }

    if (torso) {
      if (torso.instanceColor) torso.instanceColor.needsUpdate = true;
      torso.computeBoundingSphere();
    }
    if (head) {
      if (head.instanceColor) head.instanceColor.needsUpdate = true;
      head.computeBoundingSphere();
    }
    if (hair) {
      if (hair.instanceColor) hair.instanceColor.needsUpdate = true;
      hair.computeBoundingSphere();
    }
    if (arms) {
      if (arms.instanceColor) arms.instanceColor.needsUpdate = true;
      arms.computeBoundingSphere();
    }

    const paper = paperRef.current;
    if (paper) {
      deskItems.papers.forEach((p, i) => paper.setMatrixAt(i, p.base));
      paper.instanceMatrix.needsUpdate = true;
      paper.computeBoundingSphere();
    }
    const laptopBase = laptopBaseRef.current;
    if (laptopBase) {
      deskItems.laptops.forEach((l, i) => laptopBase.setMatrixAt(i, l.base));
      laptopBase.instanceMatrix.needsUpdate = true;
      laptopBase.computeBoundingSphere();
    }
    const laptopScreen = laptopScreenRef.current;
    if (laptopScreen) {
      deskItems.laptops.forEach((l, i) => laptopScreen.setMatrixAt(i, l.screen));
      laptopScreen.instanceMatrix.needsUpdate = true;
      laptopScreen.computeBoundingSphere();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delegates, high, local, deskItems, runtime, slotMatrices, scaleMatrices]);

  /* ----------------------- Farbzustand + Zeitachse ------------------------ */
  const coloringRef = useRef(seatColoring);
  coloringRef.current = seatColoring;

  const signature = seatColoring
    ? `${seatColoring.key}\u0000${seatColoring.parties
        .map((p) => `${p.partyId}:${p.color}:${p.share}`)
        .join('|')}`
    : 'neutral';

  useEffect(() => {
    const n = delegates.length;
    if (n === 0) return;
    const now = typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000;
    const coloring = coloringRef.current;
    const parties = coloring?.parties ?? [];
    const plan = planSeatChange({
      anglesDeg: slotAngles,
      parties,
      figureParty: runtime.map((f) => f.partyId),
      slotByFigure: runtime.map((f) => f.slot),
    });

    const partyCloth = new Map<string, THREE.Color>();
    const partyBack = new Map<string, THREE.Color>();
    for (const p of parties) {
      partyCloth.set(p.partyId, clothingColor(p.color));
      partyBack.set(p.partyId, backColor(p.color));
    }

    // Laufende Umzüge sofort abschließen, damit der neue Plan von einem sauberen Stand startet.
    for (let i = 0; i < n; i++) {
      const fig = runtime[i];
      if (!fig || !fig.moving) continue;
      fig.moving = false;
      fig.colorActive = false;
      fig.color.copy(fig.colorTo);
      drawRestFull(i, now, false);
      pushFigureColor(i);
    }

    let anyMove = false;
    for (let i = 0; i < n; i++) {
      const d = delegates[i];
      const fig = runtime[i];
      if (!d || !fig) continue;
      const oldSlot = fig.slot;
      const newSlot = plan.slotByFigure[i] ?? oldSlot;
      const newParty = plan.partyByFigure[i] ?? null;
      const targetColor = newParty ? (partyCloth.get(newParty) ?? d.bodyColor) : d.bodyColor;
      fig.partyId = newParty;
      fig.slot = newSlot;
      fig.colorFrom.copy(fig.color);
      fig.colorTo.copy(targetColor);
      const isMover = newSlot !== oldSlot;

      if (reducedMotion) {
        fig.moving = false;
        fig.gestureKind = G_NONE;
        fig.color.copy(targetColor);
        fig.colorActive = false;
        continue;
      }

      if (isMover) {
        const p0 = slotPositions[oldSlot];
        const p1 = slotPositions[newSlot];
        const dist = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : 1;
        const dur = Math.min(1.35, Math.max(0.65, 0.62 + dist * 0.038));
        const latestStart = Math.max(0, TOTAL_MOVE_WINDOW - dur);
        const angleFrac = Math.min(1, Math.max(0, ((slotAngles[newSlot] ?? 0) + 160) / 320));
        const wave = angleFrac * Math.max(0, latestStart - 0.35);
        const jitter = hash01(d.seed, 17) * 0.35;
        const delay = Math.min(latestStart, wave + jitter);
        fig.moving = true;
        fig.moveFrom = oldSlot;
        fig.moveTo = newSlot;
        fig.moveStart = now + delay;
        fig.moveDur = dur;
        fig.moveHops = Math.max(1, Math.min(6, Math.round(dist / 1.8)));
        fig.moveArc =
          Math.min(0.45, dist * 0.1) * (hash01(d.seed, 29) < 0.5 ? -1 : 1);
        fig.gestureKind = G_NONE;
        fig.idleNext = now + delay + dur + 2 + hash01(d.seed, 31) * 6;
        fig.colorStart = now + delay;
        fig.colorDur = Math.min(0.55, dur * 0.45);
        fig.colorActive = !fig.colorFrom.equals(fig.colorTo);
        anyMove = true;
      } else {
        fig.moving = false;
        const angleFrac = Math.min(1, Math.max(0, ((slotAngles[newSlot] ?? 0) + 160) / 320));
        const jitter = hash01(d.seed, 41) * 0.12;
        fig.colorStart = now + angleFrac * 0.9 + jitter;
        fig.colorDur = 0.34;
        fig.colorActive = !fig.colorFrom.equals(fig.colorTo);
      }
    }

    // Sitzlehnen-Farben je Slot (Block-Farbe, Welle von links nach rechts)
    const back = backRef?.current;
    for (let s = 0; s < n; s++) {
      const bs = backStates[s];
      const d = delegates[s];
      if (!bs || !d) continue;
      const req = plan.requiredBySlot[s] ?? null;
      const base = backBaseColors[s] ?? FALLBACK_SEAT_BACK;
      const target = req ? (partyBack.get(req) ?? base) : base;
      if (reducedMotion) {
        bs.current.copy(target);
        bs.from.copy(target);
        bs.to.copy(target);
        bs.active = false;
        if (back) {
          back.setColorAt(d.seatIndex, target);
          if (back.instanceColor) back.instanceColor.needsUpdate = true;
        }
      } else {
        bs.from.copy(bs.current);
        bs.to.copy(target);
        const angleFrac = Math.min(1, Math.max(0, ((slotAngles[s] ?? 0) + 160) / 320));
        bs.start = now + angleFrac * 1.0;
        bs.dur = 0.34;
        bs.active = !bs.from.equals(bs.to);
      }
    }

    if (reducedMotion) {
      // Sofortige Umsetzung: alle Figuren an ihrem Ziel-Sitz zeichnen, Farben setzen.
      for (let i = 0; i < n; i++) {
        drawRestFull(i, now, false);
        pushFigureColor(i);
      }
      invalidate();
      return;
    }

    // Kleine Reaktionen (Klatschen/Nicken) bei einem Teil der Sitzenden begleitend zum Umzug
    if (anyMove && animateIdle) {
      let reactions = 0;
      for (const i of plan.stayers) {
        if (reactions >= MAX_REACTIONS) break;
        const d = delegates[i];
        const fig = runtime[i];
        if (!d || !fig) continue;
        if (hash01(d.seed, 53) > 0.055) continue;
        if (fig.gestureKind !== G_NONE) continue;
        const kind = hash01(d.seed, 59) < 0.55 ? G_CLAP : G_NOD;
        fig.gestureKind = kind;
        fig.gestureStart = now + 0.25 + hash01(d.seed, 61) * 1.5;
        fig.gestureDur =
          kind === G_CLAP
            ? 1.0 + hash01(d.seed, 67) * 0.6
            : 0.8 + hash01(d.seed, 67) * 0.5;
        reactions++;
      }
    }

    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, delegates, reducedMotion, seatBaseColors, animateIdle]);

  /* ------------------------------ Frame-Loop ------------------------------ */
  useFrame(() => {
    const now = typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000;
    const n = delegates.length;
    if (n === 0) return;
    const paper = paperRef.current;
    const animate = animateIdle && !reducedMotion;
    let needsSmooth = false;
    let activeGestures = 0;

    // Pult-Unterlagen blättern leicht (nur high, ohne reduced motion)
    if (paper && animate && deskItems.papers.length > 0) {
      for (let i = 0; i < deskItems.papers.length; i++) {
        const p = deskItems.papers[i];
        if (!p) continue;
        const angle = Math.sin(now * p.speed * 0.55 + p.phase) * 0.11;
        scratch.rot.makeRotationX(angle);
        scratch.m1.multiplyMatrices(p.base, scratch.rot);
        paper.setMatrixAt(i, scratch.m1);
      }
      paper.instanceMatrix.needsUpdate = true;
    }

    // Figuren: Umzüge, Gesten, Idle-Kopfdrehen
    for (let i = 0; i < n; i++) {
      const d = delegates[i];
      const fig = runtime[i];
      if (!d || !fig) continue;

      if (fig.moving) {
        needsSmooth = true;
        const elapsed = now - fig.moveStart;
        if (elapsed < 0) {
          // Wartet noch auf seinen Einsatz → sitzt am alten Platz
          if (animate) drawHeadIdleSlot(i, fig.moveFrom, now);
          continue;
        }
        if (elapsed >= fig.moveDur) {
          fig.moving = false;
          drawRestFull(i, now, animate);
          continue;
        }
        drawMovingFigure(i, fig, elapsed / fig.moveDur);
        continue;
      }

      if (fig.gestureKind !== G_NONE) {
        const gEnd = fig.gestureStart + fig.gestureDur;
        if (now >= gEnd) {
          fig.gestureKind = G_NONE;
          drawRestFull(i, now, animate);
          fig.idleNext = now + 6 + nextSeed(fig) * 12;
          continue;
        }
        if (now >= fig.gestureStart) {
          activeGestures++;
          drawGestureFigure(i, now, fig);
          continue;
        }
        activeGestures++;
        if (animate) drawHeadIdleSlot(i, fig.slot, now);
        continue;
      }

      if (animate) {
        if (fig.idleNext < 0) {
          fig.idleNext = now + 1.2 + hash01(d.seed, 7) * 10;
        }
        if (now >= fig.idleNext) {
          if (activeGestures < MAX_IDLE_GESTURES) {
            const pickVal = nextSeed(fig);
            let kind: number;
            if (pickVal < 0.3) kind = G_LOOK;
            else if (pickVal < 0.5) kind = G_NOD;
            else if (pickVal < 0.68) kind = G_CLAP;
            else if (pickVal < 0.84) kind = G_STRETCH;
            else kind = G_READ;
            if (kind === G_READ && (deskItems.paperBySlot[fig.slot] ?? -1) < 0) kind = G_LOOK;
            const baseDur =
              kind === G_NOD
                ? 1.1
                : kind === G_CLAP
                  ? 1.7
                  : kind === G_STRETCH
                    ? 1.9
                    : kind === G_READ
                      ? 2.2
                      : 2.0;
            const dur = baseDur * (0.85 + nextSeed(fig) * 0.35);
            fig.gestureKind = kind;
            fig.gestureStart = now;
            fig.gestureDur = dur;
            activeGestures++;
            drawGestureFigure(i, now, fig);
            continue;
          }
          fig.idleNext = now + 0.5 + nextSeed(fig) * 0.5;
        }
        drawHeadIdleSlot(i, fig.slot, now);
      }
    }

    // Figurenfarben (Kleidung) interpolieren
    for (let i = 0; i < n; i++) {
      const fig = runtime[i];
      if (!fig || !fig.colorActive) continue;
      if (now < fig.colorStart) {
        // wartet auf Start (z. B. beim Umzug)
        if (fig.moving) needsSmooth = true;
        continue;
      }
      const u = fig.colorDur <= 0 ? 1 : Math.min(1, (now - fig.colorStart) / fig.colorDur);
      const e = u * u * (3 - 2 * u);
      fig.color.copy(fig.colorFrom).lerp(fig.colorTo, e);
      if (u >= 1) {
        fig.color.copy(fig.colorTo);
        fig.colorActive = false;
      }
      pushFigureColor(i);
      if (fig.moving) needsSmooth = true;
    }

    // Sitzlehnenfarben interpolieren
    for (let s = 0; s < n; s++) {
      const bs = backStates[s];
      if (!bs || !bs.active) continue;
      if (now < bs.start) continue;
      const u = bs.dur <= 0 ? 1 : Math.min(1, (now - bs.start) / bs.dur);
      const e = u * u * (3 - 2 * u);
      bs.current.copy(bs.from).lerp(bs.to, e);
      if (u >= 1) {
        bs.current.copy(bs.to);
        bs.active = false;
      }
      pushBackColor(s);
    }

    if (needsSmooth) invalidate();
  });

  if (delegates.length === 0) return null;
  const armCount = high ? delegates.length * 2 : 0;
  const paperCount = high ? deskItems.papers.length : 0;
  const laptopCount = high ? deskItems.laptops.length : 0;

  return (
    <group>
      <instancedMesh
        ref={torsoRef}
        args={[torsoGeom, undefined, delegates.length]}
        frustumCulled={false}
        castShadow={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.84} metalness={0.02} />
      </instancedMesh>
      <instancedMesh
        ref={headRef}
        args={[headGeom, undefined, delegates.length]}
        frustumCulled={false}
        castShadow={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.76} metalness={0.02} />
      </instancedMesh>
      {high && (
        <instancedMesh
          ref={hairRef}
          args={[hairGeom, undefined, delegates.length]}
          frustumCulled={false}
          castShadow={false}
        >
          <meshStandardMaterial color="#ffffff" roughness={0.88} metalness={0.0} />
        </instancedMesh>
      )}
      {high && armCount > 0 && (
        <instancedMesh
          ref={armsRef}
          args={[armGeom, undefined, armCount]}
          frustumCulled={false}
          castShadow={false}
        >
          <meshStandardMaterial color="#ffffff" roughness={0.84} metalness={0.02} />
        </instancedMesh>
      )}
      {paperCount > 0 && (
        <instancedMesh
          ref={paperRef}
          args={[paperGeom, undefined, paperCount]}
          frustumCulled={false}
          castShadow={false}
        >
          <meshStandardMaterial color="#e9e4d8" roughness={0.86} metalness={0.0} />
        </instancedMesh>
      )}
      {laptopCount > 0 && (
        <>
          <instancedMesh
            ref={laptopBaseRef}
            args={[laptopBaseGeom, undefined, laptopCount]}
            frustumCulled={false}
            castShadow={false}
          >
            <meshStandardMaterial color="#1c2430" roughness={0.42} metalness={0.3} />
          </instancedMesh>
          <instancedMesh
            ref={laptopScreenRef}
            args={[laptopScreenGeom, undefined, laptopCount]}
            frustumCulled={false}
            castShadow={false}
          >
            <meshStandardMaterial
              color="#24384f"
              roughness={0.35}
              metalness={0.12}
              emissive="#3e6fa8"
              emissiveIntensity={0.35}
            />
          </instancedMesh>
        </>
      )}
    </group>
  );
}

export default Delegates;
