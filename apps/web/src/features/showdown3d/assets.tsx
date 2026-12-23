import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';

/**
 * Pro Canvas einmal erzeugte, geteilte Geometrien. Werden beim Unmount des
 * Canvas vollständig disposed (kein Leak bei Route-/Phasenwechsel).
 */
export interface StageGeometries {
  sphere: THREE.SphereGeometry;
  sphereLow: THREE.SphereGeometry;
  box: THREE.BoxGeometry;
  cylinder: THREE.CylinderGeometry;
  cylinderRope: THREE.CylinderGeometry;
  torus: THREE.TorusGeometry;
  torusArc: THREE.TorusGeometry;
  hairCap: THREE.SphereGeometry;
  armUpper: THREE.CapsuleGeometry;
  armLower: THREE.CapsuleGeometry;
  legThigh: THREE.CapsuleGeometry;
  legShin: THREE.CapsuleGeometry;
  torso: THREE.CapsuleGeometry;
  plane: THREE.PlaneGeometry;
  cone: THREE.ConeGeometry;
}

export function createStageGeometries(): StageGeometries {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const sphere = new THREE.SphereGeometry(1, 24, 18);
  const sphereLow = new THREE.SphereGeometry(1, 12, 9);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
  const cylinderRope = new THREE.CylinderGeometry(1, 1, 1, 8);
  const torus = new THREE.TorusGeometry(1, 0.16, 8, 22);
  const torusArc = new THREE.TorusGeometry(1, 0.2, 8, 18, Math.PI);
  const hairCap = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const armUpper = new THREE.CapsuleGeometry(0.068, 0.12, 5, 12);
  const armLower = new THREE.CapsuleGeometry(0.062, 0.12, 5, 12);
  const legThigh = new THREE.CapsuleGeometry(0.092, 0.09, 5, 12);
  const legShin = new THREE.CapsuleGeometry(0.08, 0.1, 5, 12);
  const torso = new THREE.CapsuleGeometry(0.22, 0.14, 6, 16);
  const plane = new THREE.PlaneGeometry(1, 1);
  const cone = new THREE.ConeGeometry(1, 1, 28, 1, true);
  return {
    box,
    sphere,
    sphereLow,
    cylinder,
    cylinderRope,
    torus,
    torusArc,
    hairCap,
    armUpper,
    armLower,
    legThigh,
    legShin,
    torso,
    plane,
    cone,
  };
}

export function disposeStageGeometries(g: StageGeometries): void {
  for (const value of Object.values(g)) {
    (value as THREE.BufferGeometry).dispose();
  }
}

const StageGeometriesContext = createContext<StageGeometries | null>(null);

export function StageAssetsProvider({ children }: { children: ReactNode }) {
  const geoms = useMemo(() => createStageGeometries(), []);
  useEffect(() => () => disposeStageGeometries(geoms), [geoms]);
  return <StageGeometriesContext.Provider value={geoms}>{children}</StageGeometriesContext.Provider>;
}

export function useStageGeometries(): StageGeometries {
  const ctx = useContext(StageGeometriesContext);
  if (!ctx) throw new Error('useStageGeometries muss innerhalb von StageAssetsProvider genutzt werden');
  return ctx;
}
