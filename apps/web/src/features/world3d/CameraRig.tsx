/**
 * Geführte Kamera-Schiene der 3D-Welt.
 *
 * - Keine freie Steuerung: die Kamera fährt zwischen festen Station-Presets.
 * - Beim Stationswechsel: physisch sinnvolle Route durch Türen/Gänge,
 *   Bogenlängen-Parametrisierung (getPointAt) mit sanftem easeInOutCubic,
 *   konstante Geschwindigkeit entlang der Kurve, separate Blickrichtungs-Glättung
 *   (Quaternion-Slerp), kurze Vordreh-Phase zur Tür beim Verlassen von Räumen,
 *   dynamischer FOV-Kick beim Passieren von Türen.
 * - Unterbrechbar: neues Ziel während der Fahrt → neue Kurve ab aktueller Position.
 * - Im Stand: leichtes Idle-Schweben + subtiler Maus-Parallax (nur Desktop/Feinzeiger).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ContentBundle } from '@wk/content-schema';
import { useSolo } from '../../lib/soloStore';
import { getTourTopics } from '../hall/tour';
import { plenarySeatsFov } from '../plenary3d/layout';
import { useImmersion } from '../room/immersion/store';
import {
  buildTravelPath,
  getDoorSlot,
  pathLength,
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
import { notifyCameraArrived, notifyCameraPlayable, pulseDoorFlash } from './transition';

const BASE_FOV = 56;
const MAX_FOV_KICK = 9;

/** Ruhe-FOV je Station: die Sitze-Ansicht braucht ein weites Objektiv (abhängig vom Seitenverhältnis). */
function restFovFor(station: Station, aspect: number): number {
  if (station.kind === 'plenary' && station.view === 'seats') return plenarySeatsFov(aspect);
  return BASE_FOV;
}

interface TravelGate {
  u: number;
}

interface Travel {
  curve: THREE.CatmullRomCurve3;
  length: number;
  duration: number;
  turnDuration: number;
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
  startFov: number;
  endFov: number;
  targetStation: Station;
  targetKey: string;
  gates: TravelGate[];
  lastE: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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

/** Rechteck der Raum-Seitenspalte bzw. des unteren Sheets (für die Bildkomposition). */
function readRoomPanelRect(): { left: number; top: number; width: number; height: number } | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>('.wk-room-panel');
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

export default function CameraRig({ bundle }: { bundle: ContentBundle }) {
  const { camera: rawCamera, invalidate } = useThree();
  const camera = rawCamera as THREE.PerspectiveCamera;
  const station = useWorld((s) => s.station);
  const setTravelling = useWorld((s) => s.setTravelling);
  const setCameraReady = useWorld((s) => s.setCameraReady);
  const setOpenDoors = useWorld((s) => s.setOpenDoors);
  const tourOrder = useSolo((s) => s.tourOrder);

  const orderedTopicIds = useMemo(
    () => getTourTopics(bundle, tourOrder).map((t) => t.id),
    [bundle, tourOrder],
  );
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
      dir: new THREE.Vector3(),
      camDir: new THREE.Vector3(),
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
      hotspotOpen: Boolean(activeHotspot),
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
      camera.fov = restFovFor(station, camera.aspect);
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
    const nominal = Math.max(1.2, Math.min(3.4, 1.05 + length * 0.058));

    // Vordreh-Phase, wenn die Kamera zunächst deutlich in eine andere Richtung schaut
    // (z. B. beim Verlassen eines Raums: erst zur Tür drehen, dann fahren).
    camera.getWorldDirection(tmp.camDir);
    const aheadU = Math.min(1, 5 / Math.max(1, length));
    curve.getPointAt(aheadU, tmp.look);
    tmp.dir.copy(tmp.look).sub(camera.position).normalize();
    const angle = Math.acos(Math.max(-1, Math.min(1, tmp.camDir.dot(tmp.dir))));
    const turnDuration =
      angle > 0.32 ? Math.min(0.62, nominal * 0.42, (angle / Math.PI) * 0.75) : 0;
    const duration = Math.max(nominal, turnDuration + 0.8);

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
      duration,
      turnDuration,
      startedAt: null,
      createdAt: now,
      warmedUp: false,
      elapsed: 0,
      startPos: camera.position.clone(),
      endPos,
      startTarget: currentTarget.current.clone(),
      endTarget,
      startFov: camera.fov,
      endFov: restFovFor(station, camera.aspect),
      targetStation: station,
      targetKey: key,
      gates,
      lastE: 0,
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
    // Für die Kamerafahrt zählt echte Wanduhr-Zeit (auch bei niedriger Bildrate), damit sie
    // nicht auf langsamen/softwaregerenderten Geräten in die Länge gezogen wird.
    const travelDelta = Math.min(1, Math.max(0.001, rawDelta));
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
        notifyCameraPlayable();
      }
      travel.elapsed = Math.max(0, (now - travel.startedAt) / 1000);
      const moveElapsed = Math.max(0, travel.elapsed - travel.turnDuration);
      const moveDuration = Math.max(0.05, travel.duration - travel.turnDuration);
      const moveRaw = Math.min(1, moveElapsed / moveDuration);
      const e = easeInOutCubic(moveRaw);

      // Position entlang der Bogenlänge (keine Ruckler an Wegpunkten).
      travel.curve.getPointAt(e, tmp.pos);

      // Blickziel: vorausschauend entlang der Kurve, gegen Ende weich zum Endziel.
      const aheadU = Math.min(1, e + 5.5 / Math.max(1, travel.length));
      travel.curve.getPointAt(aheadU, tmp.look);
      const endBlend = smoothstep(0.66, 0.95, e);
      tmp.look.lerp(travel.endTarget, endBlend);

      // Separate Blickrichtungs-Glättung per Quaternion-Slerp.
      tmp.mat.lookAt(tmp.pos, tmp.look, tmp.worldUp);
      tmp.quat.setFromRotationMatrix(tmp.mat);
      const inTurn = travel.turnDuration > 0 && travel.elapsed < travel.turnDuration;
      const rate = inTurn ? 6.0 : 3.0 + 3.5 * smoothstep(0.78, 1, moveRaw);
      const alpha = 1 - Math.exp(-travelDelta * rate);
      camera.quaternion.slerp(tmp.quat, alpha);
      camera.position.copy(tmp.pos);

      // Dynamischer FOV-Kick beim Passieren von Türen + kurzer Lichtblitz.
      let kick = 0;
      for (const gate of travel.gates) {
        const d = (e - gate.u) / 0.075;
        if (Math.abs(d) < 3) kick += MAX_FOV_KICK * Math.exp(-d * d);
        if (travel.lastE < gate.u && e >= gate.u && e > 0.001) {
          pulseDoorFlash();
        }
      }
      travel.lastE = Math.max(travel.lastE, e);
      const fov =
        travel.startFov +
        (travel.endFov - travel.startFov) * smoothstep(0.08, 0.88, e) +
        Math.min(MAX_FOV_KICK * 1.4, kick);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }

      currentTarget.current.copy(tmp.look);

      if (moveRaw >= 1) {
        travelRef.current = null;
        camera.position.copy(travel.endPos);
        camera.fov = restFovFor(travel.targetStation, camera.aspect);
        camera.updateProjectionMatrix();
        camera.lookAt(travel.endTarget);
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

    // Themenraum: Phasenkamera (nach Ankunft, nicht bei prefers-reduced-motion).
    // Sie liest Phase/Szene/Hotspot aus dem Immersions-Store und dampft zu den
    // lokalen Blickpunkten; die Ankunftsfahrt oben bleibt davon unberührt.
    const currentStation = stationRef.current;
    let roomPhaseFov: number | null = null;
    if (currentStation.kind === 'room' && !reduced) {
      const { pose, fov, hotspotOpen } = getRoomPose(currentStation.topicId, camera.aspect);
      const cam = phaseCamRef.current;
      if (!cam.active) {
        cam.active = true;
        cam.pos.copy(basePos.current);
        cam.target.copy(baseTarget.current);
        cam.fov = camera.fov;
      }

      // Bildkomposition: Requisite nicht hinter der Seitenspalte (Desktop) bzw.
      // dem unteren Sheet (Mobil) verstecken.
      tmp.framedTarget.copy(pose.target);
      const W = typeof window !== 'undefined' ? window.innerWidth : 0;
      const H = typeof window !== 'undefined' ? window.innerHeight : 0;
      const rect = readRoomPanelRect();
      if (rect && W > 0 && H > 0) {
        tmp.viewDir.copy(pose.target).sub(pose.position);
        const dist = tmp.viewDir.length();
        if (dist > 0.001) {
          tmp.viewDir.multiplyScalar(1 / dist);
          tmp.viewRight.crossVectors(tmp.viewDir, tmp.worldUp).normalize();
          tmp.viewUp.crossVectors(tmp.viewRight, tmp.viewDir).normalize();
          const tanHalf = Math.tan((fov * Math.PI) / 360);
          if (rect.left > W * 0.35 && rect.left < W * 0.95) {
            // Seitenspalte rechts: Blickziel nach rechts versetzen → Requisite rückt
            // in die sichtbare linke Bildfläche.
            const shift = (W - rect.left) / W;
            tmp.framedTarget.addScaledVector(
              tmp.viewRight,
              dist * tanHalf * camera.aspect * shift,
            );
          } else if (rect.top > H * 0.12 && rect.top < H * 0.85 && rect.width > W * 0.6) {
            // Unteres Sheet (Mobil): Blickziel nach unten → Requisite rückt in den
            // sichtbaren oberen Streifen. Ist die Sprechblase offen (unteres Ende des
            // Streifens), rückt die Requisite noch etwas höher, damit beides sichtbar bleibt.
            const centerFactor = hotspotOpen ? 0.34 : 0.5;
            const shift = (H - 2 * centerFactor * rect.top) / H;
            tmp.framedTarget.addScaledVector(tmp.viewUp, -dist * tanHalf * shift);
          }
        }
      }

      const k = 1 - Math.exp(-delta * 2.6);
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
    const restFov = roomPhaseFov ?? restFovFor(stationRef.current, camera.aspect);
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

