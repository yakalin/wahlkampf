/**
 * Geführte Kamera-Schiene der 3D-Welt.
 *
 * - Keine freie Steuerung: die Kamera fährt zwischen festen Station-Presets.
 * - Beim Stationswechsel: weiche Fahrt entlang einer Catmull-Rom-Kurve über die
 *   Routen-Wegpunkte (durch Türen/Korridore), ca. 1.5–3 s, cubic ease-in-out.
 * - Im Stand: leichtes Idle-Schweben + subtiler Maus-Parallax (nur Desktop/Feinzeiger).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ContentBundle } from '@wk/content-schema';
import { useSolo } from '../../lib/soloStore';
import { getTourTopics } from '../hall/tour';
import {
  buildTravelPath,
  pathLength,
  stationKey,
  stationPreset,
  type Vec3,
} from './layout';
import { useWorld, type Station } from './store';

interface Travel {
  curve: THREE.CatmullRomCurve3;
  duration: number;
  elapsed: number;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  endPos: THREE.Vector3;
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

export default function CameraRig({ bundle }: { bundle: ContentBundle }) {
  const { camera, invalidate } = useThree();
  const station = useWorld((s) => s.station);
  const setTravelling = useWorld((s) => s.setTravelling);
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

  const tmp = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      forward: new THREE.Vector3(),
      worldUp: new THREE.Vector3(0, 1, 0),
    }),
    [],
  );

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

    if (!initializedRef.current) {
      initializedRef.current = true;
      currentKeyRef.current = key;
      prevStationRef.current = station;
      basePos.current.copy(endPos);
      baseTarget.current.copy(endTarget);
      currentTarget.current.copy(endTarget);
      camera.position.copy(endPos);
      camera.lookAt(endTarget);
      camera.updateMatrixWorld();
      invalidate();
      return;
    }

    if (key === currentKeyRef.current) {
      prevStationRef.current = station;
      return;
    }

    const from = prevStationRef.current;
    prevStationRef.current = station;
    currentKeyRef.current = key;

    const reduced = prefersReducedMotion();
    if (station.kind === 'none' || from.kind === 'none' || reduced) {
      basePos.current.copy(endPos);
      baseTarget.current.copy(endTarget);
      currentTarget.current.copy(endTarget);
      camera.position.copy(endPos);
      camera.lookAt(endTarget);
      travelRef.current = null;
      setTravelling(false);
      invalidate();
      return;
    }

    const startPos: Vec3 = [camera.position.x, camera.position.y, camera.position.z];
    const waypoints = buildTravelPath(from, station, startPos, ids);
    const vectors = waypoints.map(toVec);
    if (vectors.length < 2) {
      basePos.current.copy(endPos);
      baseTarget.current.copy(endTarget);
      currentTarget.current.copy(endTarget);
      camera.position.copy(endPos);
      camera.lookAt(endTarget);
      setTravelling(false);
      invalidate();
      return;
    }

    const curve = new THREE.CatmullRomCurve3(vectors, false, 'centripetal', 0.5);
    const length = pathLength(waypoints);
    const duration = Math.max(1.45, Math.min(3.0, 1.25 + length * 0.035));

    travelRef.current = {
      curve,
      duration,
      elapsed: 0,
      startTarget: currentTarget.current.clone(),
      endTarget,
      endPos,
    };
    setTravelling(true);
    invalidate();
  }, [station, camera, invalidate, setTravelling]);

  // Aufräumen beim Unmount
  useEffect(
    () => () => {
      travelRef.current = null;
      setTravelling(false);
    },
    [setTravelling],
  );

  useFrame((state, rawDelta) => {
    const delta = Math.min(0.05, Math.max(0.001, rawDelta));
    // Für die Kamerafahrt zählt echte Zeit (auch bei niedriger Bildrate), damit sie nicht
    // auf langsamen/softwaregerenderten Geräten in die Länge gezogen wird.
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
      travel.elapsed += travelDelta;
      const u = Math.min(1, travel.elapsed / travel.duration);
      const e = easeInOutCubic(u);

      travel.curve.getPoint(e, tmp.pos);

      // Blickziel: zunächst dem Kurvenverlauf voraus, dann weich zum Endziel.
      const aheadU = Math.min(1, e + 0.14);
      travel.curve.getPoint(aheadU, tmp.look);
      const endBlend = smoothstep(0.55, 1, e);
      tmp.look.lerp(travel.endTarget, endBlend);
      const startBlend = smoothstep(0, 0.16, e);
      tmp.look.lerpVectors(travel.startTarget, tmp.look, startBlend);

      camera.position.copy(tmp.pos);
      camera.lookAt(tmp.look);
      currentTarget.current.copy(tmp.look);

      if (u >= 1) {
        travelRef.current = null;
        basePos.current.copy(travel.endPos);
        baseTarget.current.copy(travel.endTarget);
        currentTarget.current.copy(travel.endTarget);
        camera.position.copy(travel.endPos);
        camera.lookAt(travel.endTarget);
        setTravelling(false);
        invalidate();
      }
      return;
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
    currentTarget.current.copy(tmp.look);
  });

  return null;
}
