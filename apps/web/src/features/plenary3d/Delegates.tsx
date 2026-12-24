/**
 * Sitzende Abgeordnete auf Hemizykel- und Regierungsbänken (InstancedMesh, deterministisch).
 *
 * - Neutral: gedeckte Anzugfarben, variierte Haut-/Haarfarben, vereinzelt Unterlagen/Laptops.
 * - Reveal (`seatColoring`): Oberkörper/Arme (und leicht die Sitzlehne) werden entlang des
 *   Halbrunds blockweise nach Parteifarbe eingefärbt; die Welle läuft von Block zu Block (~1,2 s).
 * - `prefers-reduced-motion`: sofortige Einfärbung, keine Idle-Bewegung.
 * - Idle (nur high, ohne reduced motion): leichtes Kopfdrehen und Blättern auf dem Pult.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { makeRng } from './geometry';
import {
  assignSeatBlocks,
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

const SWEEP_TOTAL = 1.2;
const BLOCK_FADE = 0.34;
const BLOCK_STAGGER = 0.12;
const NEUTRAL_FADE = 0.35;
const FALLBACK_SEAT_BACK = new THREE.Color('#5a63b5');
const BACK_SHADE = new THREE.Color('#1b2230');

interface DelegateSpec {
  /** Index im Sitz-Array (für Sitzlehnen-Einfärbung) */
  seatIndex: number;
  kind: 'seat' | 'gov';
  angleDeg: number;
  /** Sitztransformation (Ursprung = Sitzmitte) */
  seatMatrix: THREE.Matrix4;
  /** Sitztransformation mit leichter Personengrößen-Variation */
  personMatrix: THREE.Matrix4;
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
    const personMatrix = seatMatrix
      .clone()
      .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));

    const body = new THREE.Color(pick(rng, NEUTRAL_SUITS, NEUTRAL_SUITS[0]));

    const role = rng();
    const hasLaptop = role < 0.2;
    const hasPaper = !hasLaptop && role < 0.78;

    out.push({
      seatIndex: i,
      kind: s.kind,
      angleDeg: seatAngleDeg(s.x, s.z),
      seatMatrix,
      personMatrix,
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

export interface DelegatesProps {
  seats: SeatSpec[];
  /** hohe Qualität: detailliertere Geometrie, Arme, Haare, Pultdetails, Idle */
  high: boolean;
  /** leichte Idle-Bewegung (nur high und ohne reduced motion) */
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
    const armLeft = limbMatrix(
      new THREE.Vector3(-0.19, 0.62, 0.0),
      new THREE.Vector3(-0.16, 0.4, -0.31),
    );
    const armRight = limbMatrix(
      new THREE.Vector3(0.19, 0.62, 0.0),
      new THREE.Vector3(0.16, 0.4, -0.31),
    );
    return { torso, head, hair, armLeft, armRight };
  }, []);

  /* ------------------------ Pult-Details (statisch) ----------------------- */
  const deskItems = useMemo(() => {
    const papers: Array<{ base: THREE.Matrix4; phase: number; speed: number }> = [];
    const laptops: Array<{ base: THREE.Matrix4; screen: THREE.Matrix4 }> = [];
    const localMat = new THREE.Matrix4();
    const rotY = new THREE.Matrix4();
    const rotX = new THREE.Matrix4();
    for (const d of delegates) {
      if (d.hasPaper) {
        rotY.makeRotationY(d.paperTilt);
        localMat.makeTranslation(d.paperDx, 0.347, -0.335).multiply(rotY);
        papers.push({
          base: new THREE.Matrix4().multiplyMatrices(d.seatMatrix, localMat),
          phase: d.phase,
          speed: d.speed,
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
        laptops.push({ base, screen });
      }
    }
    return { papers, laptops };
  }, [delegates]);

  /* ----------------------- Farbzustand + Zeitachse ------------------------ */
  const colorState = useMemo(() => {
    const baseBack = (seatIndex: number): THREE.Color =>
      (seatBaseColors?.[seatIndex] ?? FALLBACK_SEAT_BACK).clone();
    const current = delegates.map((d) => d.bodyColor.clone());
    const from = delegates.map((d) => d.bodyColor.clone());
    const target = delegates.map((d) => d.bodyColor.clone());
    const backCurrent = delegates.map((d) => baseBack(d.seatIndex));
    const backFrom = delegates.map((d) => baseBack(d.seatIndex));
    const backTarget = delegates.map((d) => baseBack(d.seatIndex));
    return { current, from, target, backCurrent, backFrom, backTarget };
  }, [delegates, seatBaseColors]);

  const timelineRef = useRef<{
    active: boolean;
    startAt: number;
    delays: Float32Array;
    durations: Float32Array;
  } | null>(null);

  const coloringRef = useRef(seatColoring);
  coloringRef.current = seatColoring;

  const signature = seatColoring
    ? `${seatColoring.key}\u0000${seatColoring.parties
        .map((p) => `${p.partyId}:${p.color}:${p.share}`)
        .join('|')}`
    : 'neutral';

  /* ------------------------ Initiale Matrizen/Farben ---------------------- */
  useLayoutEffect(() => {
    const n = delegates.length;
    if (n === 0) return;
    const torso = torsoRef.current;
    const head = headRef.current;
    const hair = hairRef.current;
    const arms = armsRef.current;
    const tmpLocal = new THREE.Matrix4();
    const tmpWorld = new THREE.Matrix4();

    for (let i = 0; i < n; i++) {
      const d = delegates[i];
      if (!d) continue;

      if (torso) {
        tmpWorld.multiplyMatrices(d.personMatrix, local.torso);
        torso.setMatrixAt(i, tmpWorld);
        torso.setColorAt(i, d.bodyColor);
      }
      if (head) {
        tmpWorld.multiplyMatrices(d.personMatrix, local.head);
        head.setMatrixAt(i, tmpWorld);
        head.setColorAt(i, d.skinColor);
      }
      if (hair) {
        if (d.hasHair) {
          tmpWorld.multiplyMatrices(d.personMatrix, local.hair);
        } else {
          tmpLocal.makeScale(0.001, 0.001, 0.001);
          tmpWorld.multiplyMatrices(d.personMatrix, tmpLocal);
        }
        hair.setMatrixAt(i, tmpWorld);
        hair.setColorAt(i, d.hairColor);
      }
      if (arms) {
        tmpWorld.multiplyMatrices(d.personMatrix, local.armLeft);
        arms.setMatrixAt(i * 2, tmpWorld);
        arms.setColorAt(i * 2, d.bodyColor);
        tmpWorld.multiplyMatrices(d.personMatrix, local.armRight);
        arms.setMatrixAt(i * 2 + 1, tmpWorld);
        arms.setColorAt(i * 2 + 1, d.bodyColor);
      }
    }

    if (torso) {
      torso.instanceMatrix.needsUpdate = true;
      if (torso.instanceColor) torso.instanceColor.needsUpdate = true;
      torso.computeBoundingSphere();
    }
    if (head) {
      head.instanceMatrix.needsUpdate = true;
      if (head.instanceColor) head.instanceColor.needsUpdate = true;
      head.computeBoundingSphere();
    }
    if (hair) {
      hair.instanceMatrix.needsUpdate = true;
      if (hair.instanceColor) hair.instanceColor.needsUpdate = true;
      hair.computeBoundingSphere();
    }
    if (arms) {
      arms.instanceMatrix.needsUpdate = true;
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
  }, [delegates, high, local, deskItems]);

  const applyMeshColors = () => {
    const n = delegates.length;
    const torso = torsoRef.current;
    const arms = armsRef.current;
    const back = backRef?.current ?? null;
    if (torso) {
      for (let i = 0; i < n; i++) {
        const c = colorState.current[i];
        if (c) torso.setColorAt(i, c);
      }
      if (torso.instanceColor) torso.instanceColor.needsUpdate = true;
    }
    if (arms) {
      for (let i = 0; i < n; i++) {
        const c = colorState.current[i];
        if (!c) continue;
        arms.setColorAt(i * 2, c);
        arms.setColorAt(i * 2 + 1, c);
      }
      if (arms.instanceColor) arms.instanceColor.needsUpdate = true;
    }
    if (back) {
      for (let i = 0; i < n; i++) {
        const d = delegates[i];
        const c = colorState.backCurrent[i];
        if (d && c) back.setColorAt(d.seatIndex, c);
      }
      if (back.instanceColor) back.instanceColor.needsUpdate = true;
    }
  };

  useEffect(() => {
    const n = delegates.length;
    if (n === 0) {
      timelineRef.current = null;
      return;
    }
    const coloring = coloringRef.current;
    const parties = coloring?.parties ?? [];
    const assignment = assignSeatBlocks(
      delegates.map((d) => d.angleDeg),
      parties.map((p) => p.share),
    );
    const partyCloth = parties.map((p) => clothingColor(p.color));
    const partyBack = parties.map((p) => backColor(p.color));
    const partyCount = parties.length;
    const total = coloring ? SWEEP_TOTAL : NEUTRAL_FADE;
    const blockFade = coloring ? BLOCK_FADE : NEUTRAL_FADE;
    const blockStagger = coloring ? BLOCK_STAGGER : 0;
    const startRange = coloring ? Math.max(0, total - blockFade - blockStagger) : 0;

    const delays = new Float32Array(n);
    const durations = new Float32Array(n);
    let anyChange = false;

    for (let i = 0; i < n; i++) {
      const d = delegates[i];
      const cur = colorState.current[i];
      const from = colorState.from[i];
      const target = colorState.target[i];
      const bCur = colorState.backCurrent[i];
      const bFrom = colorState.backFrom[i];
      const bTarget = colorState.backTarget[i];
      if (!d || !cur || !from || !target || !bCur || !bFrom || !bTarget) continue;

      from.copy(cur);
      bFrom.copy(bCur);
      const block = coloring ? (assignment.blockBySeat[i] ?? -1) : -1;
      const cloth = block >= 0 ? partyCloth[block] : undefined;
      const backTint = block >= 0 ? partyBack[block] : undefined;
      if (cloth) target.copy(cloth);
      else target.copy(d.bodyColor);

      const baseBack = seatBaseColors?.[d.seatIndex] ?? FALLBACK_SEAT_BACK;
      if (backTint) bTarget.copy(backTint);
      else bTarget.copy(baseBack);

      if (!cur.equals(target)) anyChange = true;

      if (reducedMotion) {
        delays[i] = 0;
        durations[i] = 0;
      } else if (coloring) {
        if (block >= 0) {
          const blockStart =
            partyCount <= 1 ? 0 : (block / (partyCount - 1)) * startRange;
          const offset = assignment.offsetInBlock[i] ?? 0;
          delays[i] = Math.max(0, blockStart + offset * blockStagger);
          durations[i] = blockFade;
        } else {
          delays[i] = 0;
          durations[i] = blockFade;
        }
      } else {
        delays[i] = 0;
        durations[i] = NEUTRAL_FADE;
      }
    }

    if (reducedMotion) {
      for (let i = 0; i < n; i++) {
        const target = colorState.target[i];
        const bTarget = colorState.backTarget[i];
        const cur = colorState.current[i];
        const bCur = colorState.backCurrent[i];
        if (target && cur) cur.copy(target);
        if (bTarget && bCur) bCur.copy(bTarget);
      }
      timelineRef.current = null;
      applyMeshColors();
      return;
    }

    if (!anyChange) {
      timelineRef.current = null;
      applyMeshColors();
      return;
    }

    timelineRef.current = {
      active: true,
      startAt: performance.now() / 1000,
      delays,
      durations,
    };
  }, [signature, delegates, reducedMotion, seatBaseColors]);

  /* ------------------------------ Frame-Loop ------------------------------ */
  const scratch = useMemo(
    () => ({
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      rot: new THREE.Matrix4(),
      local: new THREE.Matrix4(),
      world: new THREE.Matrix4(),
    }),
    [],
  );

  useFrame(() => {
    const now = performance.now() / 1000;
    const n = delegates.length;

    // Farbwelle
    const tl = timelineRef.current;
    if (tl && tl.active && n > 0) {
      let allDone = true;
      for (let i = 0; i < n; i++) {
        const start = tl.startAt + (tl.delays[i] ?? 0);
        const dur = tl.durations[i] ?? 0;
        const t =
          dur <= 0
            ? now >= start
              ? 1
              : 0
            : Math.min(1, Math.max(0, (now - start) / dur));
        if (t < 1) allDone = false;
        const eased = t * t * (3 - 2 * t);
        const cur = colorState.current[i];
        const from = colorState.from[i];
        const target = colorState.target[i];
        if (cur && from && target) {
          if (t >= 1) cur.copy(target);
          else cur.copy(from).lerp(target, eased);
        }
        const bCur = colorState.backCurrent[i];
        const bFrom = colorState.backFrom[i];
        const bTarget = colorState.backTarget[i];
        if (bCur && bFrom && bTarget) {
          if (t >= 1) bCur.copy(bTarget);
          else bCur.copy(bFrom).lerp(bTarget, eased);
        }
      }
      applyMeshColors();
      if (allDone) tl.active = false;
    }

    // Idle: Kopfdrehen + leichtes Blättern (nur high, ohne reduced motion)
    if (animateIdle && n > 0) {
      const head = headRef.current;
      const hair = hairRef.current;
      if (head) {
        for (let i = 0; i < n; i++) {
          const d = delegates[i];
          if (!d) continue;
          const yaw =
            Math.sin(now * d.speed * 0.55 + d.phase) * 0.16 +
            Math.sin(now * d.speed * 0.23 + d.phase * 1.7) * 0.06;
          const nod = Math.sin(now * d.speed * 0.41 + d.phase * 0.9) * 0.035;
          scratch.euler.set(nod, yaw, 0);
          scratch.rot.makeRotationFromEuler(scratch.euler);
          scratch.local.multiplyMatrices(local.head, scratch.rot);
          scratch.world.multiplyMatrices(d.personMatrix, scratch.local);
          head.setMatrixAt(i, scratch.world);
          if (hair && d.hasHair) {
            scratch.local.multiplyMatrices(local.hair, scratch.rot);
            scratch.world.multiplyMatrices(d.personMatrix, scratch.local);
            hair.setMatrixAt(i, scratch.world);
          }
        }
        head.instanceMatrix.needsUpdate = true;
        if (hair) hair.instanceMatrix.needsUpdate = true;
      }

      const paper = paperRef.current;
      if (paper && deskItems.papers.length > 0) {
        for (let i = 0; i < deskItems.papers.length; i++) {
          const p = deskItems.papers[i];
          if (!p) continue;
          const angle = Math.sin(now * p.speed * 0.55 + p.phase) * 0.11;
          scratch.rot.makeRotationX(angle);
          scratch.world.multiplyMatrices(p.base, scratch.rot);
          paper.setMatrixAt(i, scratch.world);
        }
        paper.instanceMatrix.needsUpdate = true;
      }
    }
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
