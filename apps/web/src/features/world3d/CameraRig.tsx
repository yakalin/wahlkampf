/**
 * Geführte Kamera-Schiene der 3D-Welt.
 *
 * - Keine freie Steuerung: die Kamera fährt zwischen festen Station-Presets.
 * - Beim Stationswechsel: physisch sinnvolle Route durch Türen/Gänge,
 *   Bogenlängen-Parametrisierung (getPointAt) mit lokalem Geschwindigkeitsprofil
 *   (langsamer in der Halle, in Kurven und bei Blickrichtungswechseln),
 *   sanfter Blickführung (vorausschauend entlang der Kurve, beim Verlassen von
 *   Räumen rückwärts-pull-out mit weichem Zielübergang) und harter Begrenzung der
 *   Drehgeschwindigkeit (≤ 70°/s), dynamischer FOV-Kick beim Passieren von Türen.
 * - Unterbrechbar: neues Ziel während der Fahrt → neue Kurve ab aktueller Position.
 * - Im Stand: leichtes Idle-Schweben + subtiler Maus-Parallax (nur Desktop/Feinzeiger).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ContentBundle } from '@wk/content-schema';
import { plenarySeatsFov } from '../plenary3d/layout';
import { useImmersion } from '../room/immersion/store';
import {
  buildTravelPath,
  getDoorSlot,
  HALL_CENTER,
  HALL_DOOR_RADIUS,
  hallFovDeg,
  roomLocalToWorld,
  stationKey,
  stationPreset,
  topicSlotIndex,
  travelDoorIds,
  travelGates,
  type Vec3,
} from './layout';
import { roomViewFor } from './rooms/viewpoints';
import { useWorld, type Station } from './store';
import { useWorldTour } from './useWorldTour';
import { notifyCameraArrived, notifyCameraPlayable, pulseDoorFlash } from './transition';

const BASE_FOV = 56;
const MAX_FOV_KICK = 9;

/* Kamerafahrt: Geschwindigkeit & Blickdrehung (Runde 7) */
const TRAVEL_SAMPLES = 80;
const TRAVEL_MAX_SPEED = 17; // Korridor/gerade Strecke (Einheiten/s)
const TRAVEL_HALL_SPEED = 10; // in der Eingangshalle bewusst langsam
const MAX_YAW_RATE = (70 * Math.PI) / 180; // harte Obergrenze der Blickdrehung (rad/s)
const PLAN_YAW_RATE = MAX_YAW_RATE * 0.85; // Planungsreserve für das Geschwindigkeitsprofil
const PLAN_TANGENT_RATE = 1.8; // rad/s, ab der eine Kurve die Fahrt verlangsamt

/**
 * Ruhe-FOV je Station: die Halle braucht je Türzahl und Seitenverhältnis ein weites
 * Objektiv (alle Türen im Bild), die Sitze-Ansicht ebenfalls (abhängig vom Seitenverhältnis).
 */
function restFovFor(station: Station, aspect: number, doorCount: number): number {
  if (station.kind === 'plenary' && station.view === 'seats') return plenarySeatsFov(aspect);
  if (station.kind === 'hall') return hallFovDeg(aspect, doorCount);
  return BASE_FOV;
}

interface TravelGate {
  u: number;
}

interface Travel {
  curve: THREE.CatmullRomCurve3;
  length: number;
  duration: number;
  /** Zeitpunkt der Fertigstellung der Zielszene; null = Kamera wartet noch am Startpunkt. */
  startedAt: number | null;
  /** Zeitpunkt der Fahrtvorbereitung (Sicherheitsnetz, falls die Szene nie fertig meldet). */
  createdAt: number;
  /** Ein Warmlauf-Frame mit der montierten Zielszene wurde bereits gerendert. */
  warmedUp: boolean;
  elapsed: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startQuat: THREE.Quaternion;
  endQuat: THREE.Quaternion;
  startFov: number;
  endFov: number;
  targetStation: Station;
  targetKey: string;
  gates: TravelGate[];
  /** kumulierte Sollzeit je Kurven-Sample (Arc-Length-Parameter u = i / N) */
  timeTable: Float32Array;
  /** Soll-Blickrichtung je Kurven-Sample */
  quatTable: THREE.Quaternion[];
  lastE: number;
  /** Wanduhr-Zeit des letzten Fahrt-Frames (für die Drehgeschwindigkeits-Grenze) */
  lastFrameAt: number;
}

/**
 * Plant die Kamerafahrt entlang der Kurve (u = Bogenlängenanteil 0..1):
 * - Blickführung: vorausschauend entlang der Kurve (mit weichem Übergang zum Endziel);
 *   zeigt die Kurve am Start fast in die Gegenrichtung (Raum verlassen), wird die Kamera
 *   rückwärts herausgezogen und das Blickziel weich vom alten zum neuen Ziel geführt –
 *   so entsteht kein 180°-Schwenk in der Halle.
 * - Geschwindigkeitsprofil: in der Halle, in Kurven und dort, wo sich die Blickrichtung
 *   dreht, langsamer; sanfte Beschleunigung am Start und Abbremsen am Ziel.
 */
function planTravel(params: {
  curve: THREE.CatmullRomCurve3;
  length: number;
  startPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  startQuat: THREE.Quaternion;
  endPos: THREE.Vector3;
  endTarget: THREE.Vector3;
  endQuat: THREE.Quaternion;
}): { duration: number; timeTable: Float32Array; quatTable: THREE.Quaternion[] } {
  const { curve, length, startPos, startTarget, startQuat, endPos, endTarget, endQuat } = params;
  const N = TRAVEL_SAMPLES;
  const ds = Math.max(0.001, length / N);
  const worldUp = new THREE.Vector3(0, 1, 0);
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const targetPoint = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  // Startet die Kurve gegenüber der aktuellen Blickrichtung? → rückwärts herausziehen.
  const aheadStartU = Math.min(1, 4 / Math.max(1, length));
  curve.getPointAt(aheadStartU, look);
  const pathDir = look.clone().sub(startPos).normalize();
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(startQuat);
  const startAngle = Math.acos(Math.max(-1, Math.min(1, forward.dot(pathDir))));
  const pullOut = startAngle > Math.PI * 0.55;

  const positions: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const quatTable: THREE.Quaternion[] = [];

  const aheadDist = Math.min(5.5, length * 0.25);
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    curve.getPointAt(u, pos);
    curve.getTangentAt(u, tangent);
    positions.push(pos.clone());
    tangents.push(tangent.clone().normalize());

    if (i === 0) {
      quatTable.push(startQuat.clone());
      continue;
    }
    if (i === N) {
      quatTable.push(endQuat.clone());
      continue;
    }

    let q: THREE.Quaternion;
    if (pullOut) {
      const s = smoothstep(0.03, 0.94, u);
      targetPoint.copy(startTarget).lerp(endTarget, s);
      mat.lookAt(positions[i]!, targetPoint, worldUp);
      q = new THREE.Quaternion().setFromRotationMatrix(mat);
    } else {
      const aheadU = Math.min(1, u + aheadDist / Math.max(1, length));
      curve.getPointAt(aheadU, look);
      const endBlend = smoothstep(0.68, 0.96, u);
      look.lerp(endTarget, endBlend);
      mat.lookAt(positions[i]!, look, worldUp);
      q = new THREE.Quaternion().setFromRotationMatrix(mat);
      // Anfangsrichtung weich in die Kurvenblickrichtung überführen.
      const inBlend = smoothstep(0, 0.12, u);
      if (inBlend < 1) q = startQuat.clone().slerp(q, inBlend);
    }
    quatTable.push(q);
  }
  // Exakte Start-/Endwerte.
  quatTable[0] = startQuat.clone();
  mat.lookAt(endPos, endTarget, worldUp);
  quatTable[N] = endQuat.clone();

  // Lokale Geschwindigkeitsgrenzen je Sample.
  const speeds = new Float32Array(N + 1);
  const rampU = Math.min(0.22, 3.5 / Math.max(1, length));
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const p = positions[i]!;
    const dx = p.x - HALL_CENTER[0];
    const dz = p.z - HALL_CENTER[2];
    const inHall = Math.hypot(dx, dz) < HALL_DOOR_RADIUS + 2.5;
    let v = inHall ? TRAVEL_HALL_SPEED : TRAVEL_MAX_SPEED;

    if (i > 0) {
      const dTheta = quatTable[i - 1]!.angleTo(quatTable[i]!);
      if (dTheta > 1e-5) v = Math.min(v, (ds * PLAN_YAW_RATE) / dTheta);
      const dTan = tangents[i - 1]!.angleTo(tangents[i]!);
      if (dTan > 1e-5) v = Math.min(v, (ds * PLAN_TANGENT_RATE) / dTan);
    }
    // Sanftes Anfahren/Abbremsen an den Enden.
    const ramp = 0.22 + 0.78 * Math.min(smoothstep(0, rampU, u), smoothstep(0, rampU, 1 - u));
    speeds[i] = Math.max(1.5, v * ramp);
  }

  const timeTable = new Float32Array(N + 1);
  timeTable[0] = 0;
  for (let i = 1; i <= N; i++) {
    const vAvg = Math.max(1, (speeds[i - 1]! + speeds[i]!) / 2);
    timeTable[i] = timeTable[i - 1]! + ds / vAvg;
  }
  let duration = timeTable[N]!;
  if (duration < 1.25) {
    // Sehr kurze Fahrten (z. B. Ansichtswechsel im Plenarsaal) nicht abrupt.
    const scale = 1.25 / Math.max(0.001, duration);
    for (let i = 1; i <= N; i++) timeTable[i] = timeTable[i]! * scale;
    duration = 1.25;
  }
  return { duration, timeTable, quatTable };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const toVec = ([x, y, z]: Vec3) => new THREE.Vector3(x, y, z);

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function detectGateUs(curve: THREE.CatmullRomCurve3, gates: Vec3[]): TravelGate[] {
  if (gates.length === 0) return [];
  const samples = 140;
  const point = new THREE.Vector3();
  const found: TravelGate[] = [];
  for (const gate of gates) {
    const target = toVec(gate);
    let bestU = -1;
    let bestDist = Infinity;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      curve.getPointAt(u, point);
      const dx = point.x - target.x;
      const dz = point.z - target.z;
      const d = Math.hypot(dx, dz);
      if (d < bestDist) {
        bestDist = d;
        bestU = u;
      }
    }
    if (bestU >= 0.02 && bestU <= 0.985 && bestDist < 4.2) {
      found.push({ u: bestU });
    }
  }
  return found;
}

/**
 * Rechteck des Raumpanels + Modus/Seite + Unterkante der Kopfzeile (für die
 * Bildkomposition): Im Fokus-Modus zentriert die Kamera die Requisite im freien
 * Bereich gegenüber dem Panel (Desktop: linke/rechte Seite, mobil: Streifen oben).
 */
function readRoomPanelRect(): {
  left: number;
  top: number;
  width: number;
  height: number;
  headerBottom: number;
  mode: string | null;
  side: string | null;
} | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>('.wk-room-panel');
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const header = document.querySelector<HTMLElement>('.wk-room-top');
  const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    headerBottom,
    mode: el.dataset.mode ?? null,
    side: el.dataset.side ?? null,
  };
}

export default function CameraRig({ bundle }: { bundle: ContentBundle }) {
  const { camera: rawCamera, invalidate } = useThree();
  const camera = rawCamera as THREE.PerspectiveCamera;
  const station = useWorld((s) => s.station);
  const setTravelling = useWorld((s) => s.setTravelling);
  const setCameraReady = useWorld((s) => s.setCameraReady);
  const setOpenDoors = useWorld((s) => s.setOpenDoors);
  const { orderedTopics } = useWorldTour(bundle);

  const orderedTopicIds = useMemo(() => orderedTopics.map((t) => t.id), [orderedTopics]);
  const orderedTopicIdsRef = useRef(orderedTopicIds);
  orderedTopicIdsRef.current = orderedTopicIds;

  const stationRef = useRef<Station>(station);
  stationRef.current = station;
  const prevStationRef = useRef<Station>({ kind: 'none' });
  const currentKeyRef = useRef<string>('none');

  const basePos = useRef(new THREE.Vector3(0, 3.1, -2.1));
  const baseTarget = useRef(new THREE.Vector3(0, 2.9, -17.5));
  const currentTarget = useRef(new THREE.Vector3(0, 2.9, -17.5));
  const travelRef = useRef<Travel | null>(null);
  const initializedRef = useRef(false);

  const pointerRef = useRef({ x: 0, y: 0 });
  const smoothRef = useRef({ x: 0, y: 0 });
  const lastWallFrameRef = useRef(0);

  // Phasenkamera im Themenraum: gedämpfte Fahrt zwischen lokalen Blickpunkten,
  // erst nach der Ankunftsfahrt aktiv (während Travel/Ankunft bleibt die Schiene).
  const phaseCamRef = useRef({
    active: false,
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
    fov: BASE_FOV,
  });
  const roomPoseRef = useRef<{
    key: string;
    position: THREE.Vector3;
    target: THREE.Vector3;
    fov: number;
  } | null>(null);

  const tmp = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      forward: new THREE.Vector3(),
      worldUp: new THREE.Vector3(0, 1, 0),
      lookObj: new THREE.Object3D(),
      mat: new THREE.Matrix4(),
      quat: new THREE.Quaternion(),
      quat2: new THREE.Quaternion(),
      dir: new THREE.Vector3(),
      framedTarget: new THREE.Vector3(),
      viewDir: new THREE.Vector3(),
      viewRight: new THREE.Vector3(),
      viewUp: new THREE.Vector3(),
    }),
    [],
  );

  const getRoomPose = (topicId: string, aspect: number) => {
    const imm = useImmersion.getState();
    const synced = imm.topicId === topicId;
    const phase = synced ? imm.phase : 'idle';
    const sceneIndex = synced ? imm.sceneIndex : 0;
    const activeHotspot = synced ? imm.activeHotspot : null;
    const narrow = aspect > 0 && aspect < 0.85;
    const orderedIds = orderedTopicIdsRef.current;
    const key = `${topicId}|${phase}|${sceneIndex}|${activeHotspot ?? ''}|${narrow ? 1 : 0}|${orderedIds.join(',')}`;
    let pose = roomPoseRef.current;
    if (!pose || pose.key !== key) {
      const total = Math.max(1, orderedIds.length);
      const slot = getDoorSlot(topicSlotIndex(topicId, orderedIds), total);
      const topic = bundle.topics.find((t) => t.id === topicId);
      const local = roomViewFor(
        topicId,
        { phase, sceneIndex, activeHotspot },
        topic?.hotspots ?? [],
        { narrow },
      );
      pose = {
        key,
        position: toVec(roomLocalToWorld(slot, local.position)),
        target: toVec(roomLocalToWorld(slot, local.target)),
        fov: local.fov ?? BASE_FOV,
      };
      roomPoseRef.current = pose;
    }
    const portraitBoost =
      aspect > 0 && aspect < 0.85 ? Math.min(14, (0.85 - aspect) * 32) : 0;
    return {
      pose,
      fov: pose.fov + portraitBoost,
    };
  };

  // Maus-Parallax (nur Feinzeiger/Desktop)
  useEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const reduced = prefersReducedMotion();
    if (!finePointer || reduced) return;
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
      pointerRef.current.x = Math.max(-1, Math.min(1, nx));
      pointerRef.current.y = Math.max(-1, Math.min(1, ny));
      invalidate();
    };
    const onLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
      invalidate();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [invalidate]);

  // Stationswechsel → Fahrt starten (oder beim ersten Mal direkt setzen)
  useEffect(() => {
    const ids = orderedTopicIdsRef.current;
    const preset = stationPreset(station, ids);
    const endPos = toVec(preset.position);
    const endTarget = toVec(preset.target);
    const key = stationKey(station);

    const snapToStation = () => {
      basePos.current.copy(endPos);
      baseTarget.current.copy(endTarget);
      currentTarget.current.copy(endTarget);
      camera.position.copy(endPos);
      camera.fov = restFovFor(station, camera.aspect, ids.length);
      camera.updateProjectionMatrix();
      camera.lookAt(endTarget);
      camera.updateMatrixWorld();
      travelRef.current = null;
      phaseCamRef.current.active = false;
      prevStationRef.current = station;
      currentKeyRef.current = key;
    };

    if (!initializedRef.current) {
      initializedRef.current = true;
      snapToStation();
      setCameraReady(true);
      setTravelling(false);
      invalidate();
      return;
    }

    if (key === currentKeyRef.current) {
      // Kein echter Stationswechsel (z. B. Re-Render mit gleicher Station).
      prevStationRef.current = station;
      return;
    }

    const from = prevStationRef.current;
    currentKeyRef.current = key;
    prevStationRef.current = station;

    const reduced = prefersReducedMotion();
    if (station.kind === 'none' || from.kind === 'none' || reduced) {
      snapToStation();
      notifyCameraPlayable();
      if (useWorld.getState().travelling) notifyCameraArrived();
      setTravelling(false);
      invalidate();
      return;
    }

    const startPos: Vec3 = [camera.position.x, camera.position.y, camera.position.z];
    const waypoints = buildTravelPath(from, station, startPos, ids);
    const vectors = waypoints.map(toVec);
    if (vectors.length < 2) {
      snapToStation();
      notifyCameraPlayable();
      if (useWorld.getState().travelling) notifyCameraArrived();
      invalidate();
      return;
    }

    const curve = new THREE.CatmullRomCurve3(vectors, false, 'centripetal', 0.5);
    const length = Math.max(0.01, curve.getLength());

    // Start-/Endblickrichtung und geplante Fahrt (Geschwindigkeitsprofil + Blickführung).
    const startQuat = camera.quaternion.clone();
    const endQuat = new THREE.Quaternion();
    const lookMat = new THREE.Matrix4();
    lookMat.lookAt(endPos, endTarget, tmp.worldUp);
    endQuat.setFromRotationMatrix(lookMat);
    const plan = planTravel({
      curve,
      length,
      startPos: camera.position.clone(),
      startTarget: currentTarget.current.clone(),
      startQuat,
      endPos,
      endTarget,
      endQuat,
    });

    // Türen öffnen (vorherige offene Türen für Durchfahrten behalten)
    const newDoors = travelDoorIds(from, station, ids);
    const openDoors = Array.from(new Set([...useWorld.getState().openDoors, ...newDoors]));
    setOpenDoors(openDoors);

    // Tore für FOV-Kick / Lichtblitz
    const gates = detectGateUs(curve, travelGates(from, station, ids));
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();

    travelRef.current = {
      curve,
      length,
      duration: plan.duration,
      startedAt: null,
      createdAt: now,
      warmedUp: false,
      elapsed: 0,
      startPos: camera.position.clone(),
      endPos,
      startTarget: currentTarget.current.clone(),
      endTarget,
      startQuat,
      endQuat,
      startFov: camera.fov,
      endFov: restFovFor(station, camera.aspect, ids.length),
      targetStation: station,
      targetKey: key,
      gates,
      timeTable: plan.timeTable,
      quatTable: plan.quatTable,
      lastE: 0,
      lastFrameAt: now,
    };
    setTravelling(true);
    invalidate();
  }, [station, camera, invalidate, setTravelling, setCameraReady, setOpenDoors]);

  // Aufräumen nur beim echten Unmount (nicht bei jedem Stationswechsel)
  useEffect(
    () => () => {
      if (initializedRef.current) {
        initializedRef.current = false;
        travelRef.current = null;
        notifyCameraPlayable();
        useWorld.getState().setCameraReady(false);
        if (useWorld.getState().travelling) {
          notifyCameraArrived();
        } else {
          useWorld.getState().setTravelling(false);
        }
      }
    },
    [],
  );

  useFrame((state, rawDelta) => {
    const delta = Math.min(0.06, Math.max(0.001, rawDelta));
    // Kamerafahrt und Phasen-Führung laufen nach Wanduhr-Zeit (auch bei niedriger Bildrate),
    // damit sie auf langsamen/softwaregerenderten Geräten nicht in die Länge gezogen werden.
    const wallNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const wallDelta =
      lastWallFrameRef.current > 0
        ? (wallNow - lastWallFrameRef.current) / 1000
        : rawDelta;
    lastWallFrameRef.current = wallNow;
    const camDelta = Math.min(0.5, Math.max(0.001, wallDelta));
    const t = state.clock.elapsedTime;
    const reduced = prefersReducedMotion();

    // Parallax weich nachführen
    const lerp = 1 - Math.exp(-delta * 3.6);
    smoothRef.current.x += (pointerRef.current.x - smoothRef.current.x) * lerp;
    smoothRef.current.y += (pointerRef.current.y - smoothRef.current.y) * lerp;
    const px = reduced ? 0 : smoothRef.current.x;
    const py = reduced ? 0 : smoothRef.current.y;

    const travel = travelRef.current;
    if (travel) {
      phaseCamRef.current.active = false;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (travel.startedAt === null) {
        // Erst losfahren, wenn die Zielszene (und ggf. Hallen-Brücke) fertig kompiliert ist –
        // die Kamera bleibt solange ruhig auf der Quellansicht stehen.
        const readyKey = useWorld.getState().readyStationKey;
        if (readyKey !== travel.targetKey && now - travel.createdAt <= 1700) return;
        if (!travel.warmedUp) {
          // Ein Warmlauf-Frame mit montierter Zielszene an der Quellposition: Shader-Links,
          // Geometrie-Uploads und der erste Zeichenaufruf laufen noch unter dem Wipe, nicht
          // während die Kamera schon fährt.
          travel.warmedUp = true;
          invalidate();
          return;
        }
        travel.startedAt = now;
        travel.lastFrameAt = now;
        notifyCameraPlayable();
      }
      travel.elapsed = Math.max(0, (now - travel.startedAt) / 1000);
      // Echte Wanduhr-Zeit zwischen zwei Frames (unabhängig von R3F-Clock-Deltas).
      const rotDt = Math.min(1, Math.max(0.001, (now - travel.lastFrameAt) / 1000));
      travel.lastFrameAt = now;

      // Fortschritt aus dem geplanten Zeitprofil (u = Bogenlängenanteil) und
      // interpolierte Soll-Blickrichtung.
      let u: number;
      if (travel.elapsed >= travel.duration) {
        u = 1;
        tmp.quat.copy(travel.endQuat);
      } else {
        const tt = travel.timeTable;
        let lo = 0;
        let hi = tt.length - 1;
        while (lo + 1 < hi) {
          const mid = (lo + hi) >> 1;
          if ((tt[mid] ?? 0) <= travel.elapsed) lo = mid;
          else hi = mid;
        }
        const t0 = tt[lo] ?? 0;
        const t1 = tt[hi] ?? t0;
        const f = t1 > t0 ? Math.max(0, Math.min(1, (travel.elapsed - t0) / (t1 - t0))) : 1;
        const lastIdx = tt.length - 1;
        u = (lo + f) / lastIdx;
        tmp.quat.copy(travel.quatTable[lo] ?? travel.startQuat).slerp(
          travel.quatTable[hi] ?? travel.endQuat,
          f,
        );
      }

      // Position entlang der Bogenlänge (keine Ruckler an Wegpunkten).
      travel.curve.getPointAt(u, tmp.pos);
      camera.position.copy(tmp.pos);

      // Blickdrehung mit harter Winkelgeschwindigkeits-Grenze (≤ 70°/s).
      const angleDiff = camera.quaternion.angleTo(tmp.quat);
      if (angleDiff > 1e-4) {
        const maxStep = MAX_YAW_RATE * rotDt;
        if (angleDiff <= maxStep) {
          camera.quaternion.copy(tmp.quat);
        } else {
          tmp.quat2.copy(camera.quaternion).slerp(tmp.quat, maxStep / angleDiff);
          camera.quaternion.copy(tmp.quat2);
        }
      }

      // Dynamischer FOV-Kick beim Passieren von Türen + kurzer Lichtblitz.
      let kick = 0;
      for (const gate of travel.gates) {
        const d = (u - gate.u) / 0.075;
        if (Math.abs(d) < 3) kick += MAX_FOV_KICK * Math.exp(-d * d);
        if (travel.lastE < gate.u && u >= gate.u && u > 0.001) {
          pulseDoorFlash();
        }
      }
      travel.lastE = Math.max(travel.lastE, u);
      const fov =
        travel.startFov +
        (travel.endFov - travel.startFov) * smoothstep(0.08, 0.88, u) +
        Math.min(MAX_FOV_KICK * 1.4, kick);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }

      camera.getWorldDirection(tmp.dir);
      currentTarget.current.copy(camera.position).addScaledVector(tmp.dir, 10);

      const atEnd =
        travel.elapsed >= travel.duration && camera.quaternion.angleTo(travel.endQuat) < 0.012;
      if (atEnd) {
        travelRef.current = null;
        camera.position.copy(travel.endPos);
        camera.fov = restFovFor(
          travel.targetStation,
          camera.aspect,
          orderedTopicIdsRef.current.length,
        );
        camera.updateProjectionMatrix();
        camera.quaternion.copy(travel.endQuat);
        camera.updateMatrixWorld();
        basePos.current.copy(travel.endPos);
        baseTarget.current.copy(travel.endTarget);
        currentTarget.current.copy(travel.endTarget);
        phaseCamRef.current.active = false;
        notifyCameraArrived();
        invalidate();
      }
      return;
    }

    // Themenraum: Phasenkamera (nach Ankunft; bei reduzierter Bewegung als Schnitt).
    // Sie liest Phase/Szene/Hotspot aus dem Immersions-Store und fährt gedämpft zu den
    // lokalen Blickpunkten; die Ankunftsfahrt oben bleibt davon unberührt.
    const currentStation = stationRef.current;
    let roomPhaseFov: number | null = null;
    if (currentStation.kind === 'room') {
      const { pose, fov } = getRoomPose(currentStation.topicId, camera.aspect);
      const cam = phaseCamRef.current;
      if (!cam.active) {
        cam.active = true;
        cam.pos.copy(basePos.current);
        cam.target.copy(baseTarget.current);
        cam.fov = camera.fov;
      }

      // Bildkomposition: Im großen Modus bleibt die Blickrichtung der Raumpose
      // (das Panel darf die Szene überdecken). Im Fokus-Modus rückt die Requisite
      // in die Mitte des freien Bereichs gegenüber dem Panel.
      tmp.framedTarget.copy(pose.target);
      const W = typeof window !== 'undefined' ? window.innerWidth : 0;
      const H = typeof window !== 'undefined' ? window.innerHeight : 0;
      const rect = readRoomPanelRect();
      if (rect && W > 0 && H > 0 && rect.mode === 'focus') {
        tmp.viewDir.copy(pose.target).sub(pose.position);
        const dist = tmp.viewDir.length();
        if (dist > 0.001) {
          tmp.viewDir.multiplyScalar(1 / dist);
          tmp.viewRight.crossVectors(tmp.viewDir, tmp.worldUp).normalize();
          tmp.viewUp.crossVectors(tmp.viewRight, tmp.viewDir).normalize();
          const tanHalfY = Math.tan((fov * Math.PI) / 360);
          const tanHalfX = tanHalfY * (W / H);
          const gap = 12;
          let xPx = W / 2;
          let yPx = H / 2;
          if (W >= 1024) {
            const freeTop = rect.headerBottom + gap;
            const freeBottom = H;
            let freeLeft = 0;
            let freeRight = W;
            if (rect.side === 'right') freeRight = Math.max(freeLeft + 1, rect.left - gap);
            else if (rect.side === 'left') freeLeft = Math.min(freeRight - 1, rect.left + rect.width + gap);
            xPx = (freeLeft + freeRight) / 2;
            yPx = (Math.max(rect.headerBottom, freeTop) + freeBottom) / 2;
          } else {
            // Mobil: 3D-Streifen zwischen Kopfzeile und unterem Sheet.
            const freeTop = Math.max(0, rect.headerBottom);
            const freeBottom = Math.max(freeTop + 1, rect.top - 6);
            xPx = W / 2;
            yPx = (freeTop + freeBottom) / 2;
          }
          const ndcX = (2 * xPx) / W - 1;
          const ndcY = 1 - (2 * yPx) / H;
          if (Math.abs(ndcX) > 0.01) {
            tmp.framedTarget.addScaledVector(tmp.viewRight, -dist * tanHalfX * ndcX);
          }
          if (Math.abs(ndcY) > 0.01) {
            tmp.framedTarget.addScaledVector(tmp.viewUp, -dist * tanHalfY * ndcY);
          }
        }
      }

      if (reduced) {
        // Reduzierte Bewegung: Schnitt statt gedämpfter Fahrt.
        cam.pos.copy(pose.position);
        cam.target.copy(tmp.framedTarget);
        cam.fov = fov;
        basePos.current.copy(cam.pos);
        baseTarget.current.copy(cam.target);
        roomPhaseFov = cam.fov;
      } else {
        const k = 1 - Math.exp(-camDelta * 2.3);
        cam.pos.lerp(pose.position, k);
        cam.target.lerp(tmp.framedTarget, k);
        cam.fov += (fov - cam.fov) * k;
        basePos.current.copy(cam.pos);
        baseTarget.current.copy(cam.target);
        roomPhaseFov = cam.fov;
        if (
          cam.pos.distanceToSquared(pose.position) > 1e-5 ||
          cam.target.distanceToSquared(tmp.framedTarget) > 1e-5 ||
          Math.abs(cam.fov - fov) > 0.01
        ) {
          // Während der gedämpften Fahrt flüssig weiterrendern (frameloop = demand).
          invalidate();
        }
      }
    } else if (phaseCamRef.current.active) {
      phaseCamRef.current.active = false;
    }

    // Stand: leichtes Idle-Schweben + Maus-Parallax
    const bobX = reduced ? 0 : Math.sin(t * 0.34) * 0.05;
    const bobY = reduced ? 0 : Math.sin(t * 0.52) * 0.04;
    const bobZ = reduced ? 0 : Math.cos(t * 0.29) * 0.05;

    tmp.forward.copy(baseTarget.current).sub(basePos.current).normalize();
    tmp.right.crossVectors(tmp.forward, tmp.worldUp).normalize();
    tmp.up.crossVectors(tmp.right, tmp.forward).normalize();

    tmp.pos
      .copy(basePos.current)
      .addScaledVector(tmp.right, px * 0.3 + bobX)
      .addScaledVector(tmp.up, py * 0.18 + bobY);
    tmp.pos.z += bobZ;

    tmp.look
      .copy(baseTarget.current)
      .addScaledVector(tmp.right, px * 0.45)
      .addScaledVector(tmp.up, py * 0.3);

    camera.position.copy(tmp.pos);
    camera.lookAt(tmp.look);
    // Ruhe-FOV der aktuellen Station (auch nach Resize/Seitenverhältnis-Wechsel) weich nachführen.
    // Im Raum gilt zusätzlich der Phasen-FOV (inkl. Hochformat-Ausgleich).
    const restFov =
      roomPhaseFov ??
      restFovFor(stationRef.current, camera.aspect, orderedTopicIdsRef.current.length);
    if (Math.abs(camera.fov - restFov) > 0.01) {
      const nextFov = reduced
        ? restFov
        : camera.fov + (restFov - camera.fov) * (1 - Math.exp(-delta * 4));
      camera.fov = Math.abs(nextFov - restFov) < 0.05 ? restFov : nextFov;
      camera.updateProjectionMatrix();
    }
    currentTarget.current.copy(tmp.look);
  });

  return null;
}

