import { memo, useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { FighterRuntime, ShowdownWorld } from './stage';
import type { StageQuality } from './resolve';
import { BUILD_WIDTH, RIG_DIMS } from './rig';
import { sampleFighterPose } from './moves';
import { createFighterMaterials, disposeFighterMaterials } from './materials';
import { useStageGeometries } from './assets';
import { MODEL_SCALE } from './resolve';
import { CaricatureHead } from './caricatureHead';

interface FighterRigProps {
  runtime: FighterRuntime;
  world: ShowdownWorld;
  quality: StageQuality;
}

export const FighterRig = memo(function FighterRig({ runtime, world, quality }: FighterRigProps) {
  const geoms = useStageGeometries();
  const data = runtime.data;
  const app = data.appearance;
  const logo = data.logoOnly;
  const cast = quality === 'high';
  const w = BUILD_WIDTH[app.build] ?? 1;

  const mats = useMemo(() => createFighterMaterials(data), [data]);
  useEffect(() => () => disposeFighterMaterials(mats), [mats]);

  const rootRef = useRef<THREE.Group>(null);
  const pelvisRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const armRRef = useRef<THREE.Group>(null);
  const forearmRRef = useRef<THREE.Group>(null);
  const armLRef = useRef<THREE.Group>(null);
  const forearmLRef = useRef<THREE.Group>(null);
  const legRRef = useRef<THREE.Group>(null);
  const shinRRef = useRef<THREE.Group>(null);
  const legLRef = useRef<THREE.Group>(null);
  const shinLRef = useRef<THREE.Group>(null);
  const footRRef = useRef<THREE.Group>(null);
  const footLRef = useRef<THREE.Group>(null);
  const shortRef = useRef<HTMLDivElement>(null);
  const chestRef = useRef<HTMLDivElement>(null);
  const pilotRef = useRef<THREE.Group>(null);
  const alphaRef = useRef({ name: -1, short: -1, chest: -1 });

  const height = app.height || 1;
  const totalScale = height * MODEL_SCALE;
  const labelLift = (runtime.index % 3) * 0.2;

  const setOpacity = (
    el: HTMLDivElement | null,
    key: 'name' | 'short' | 'chest',
    value: number,
  ) => {
    if (!el) return;
    const prev = alphaRef.current[key];
    if (Math.abs(prev - value) < 0.03) return;
    alphaRef.current[key] = value;
    el.style.opacity = value <= 0.01 ? '0' : value >= 0.97 ? '1' : value.toFixed(2);
  };

  useFrame((state) => {
    const root = rootRef.current;
    if (!root) return;
    const pose = runtime.ragdoll ? null : sampleFighterPose(runtime, world.time);
    if (!pose) {
      root.visible = false;
      setOpacity(shortRef.current, 'short', 0);
      setOpacity(chestRef.current, 'chest', 0);
      return;
    }
    root.visible = true;
    const s = totalScale;
    const cos = Math.cos(runtime.yaw);
    const sin = Math.sin(runtime.yaw);
    const lx = pose.offset.x * s;
    const lz = pose.offset.z * s;
    root.position.set(
      runtime.pos.x + lx * cos + lz * sin,
      pose.offset.y * s + runtime.yHop,
      runtime.pos.z - lx * sin + lz * cos,
    );
    root.rotation.set(0, runtime.yaw + pose.offset.yaw, 0);

    const setRot = (obj: THREE.Group | null, r: [number, number, number]) => {
      if (obj) obj.rotation.set(r[0], r[1], r[2]);
    };
    setRot(pelvisRef.current, pose.rot.pelvis);
    setRot(torsoRef.current, pose.rot.torso);
    setRot(headRef.current, pose.rot.head);
    setRot(armRRef.current, pose.rot.armR);
    setRot(forearmRRef.current, pose.rot.forearmR);
    setRot(armLRef.current, pose.rot.armL);
    setRot(forearmLRef.current, pose.rot.forearmL);
    setRot(legRRef.current, pose.rot.legR);
    setRot(shinRRef.current, pose.rot.shinR);
    setRot(legLRef.current, pose.rot.legL);
    setRot(shinLRef.current, pose.rot.shinL);
    setRot(footRRef.current, pose.footR ?? [0, 0, 0]);
    setRot(footLRef.current, pose.footL ?? [0, 0, 0]);

    const stagePose = runtime.action.type === 'victory' || runtime.action.type === 'triumph';
    const showLabels = runtime.action.type !== 'getup' && runtime.action.type !== 'down' && !stagePose;
    if (pilotRef.current) pilotRef.current.visible = runtime.showPilotGear;
    const dist = state.camera.position.distanceTo(root.position);
    const near = dist < 6.4;
    setOpacity(shortRef.current, 'short', showLabels ? (near ? 0.85 : 1) : 0);
    setOpacity(chestRef.current, 'chest', showLabels ? (logo || near ? 1 : 0) : 0);
  });

  const shoulderX = RIG_DIMS.shoulderX * w;
  const hipX = RIG_DIMS.hipX * w;
  const labelFont = 'Inter Variable, Inter, system-ui, sans-serif';
  const arcadeFont = '"Press Start 2P", ui-monospace, monospace';

  const torsoMat = logo
    ? mats.outfit
    : app.outfit === 'shirt'
      ? mats.shirt
      : mats.outfit;
  const sleeveMat = logo ? mats.outfit : app.outfit === 'shirt' ? mats.shirt : mats.outfit;
  const forearmMat = logo ? mats.shirt : app.outfit === 'shirt' ? mats.skin : mats.outfit;

  const chestLabelStyle: CSSProperties = {
    pointerEvents: 'none',
    userSelect: 'none',
    fontFamily: arcadeFont,
    fontSize: logo ? 'clamp(10px, 1vw, 14px)' : 'clamp(7px, 0.62vw, 9px)',
    lineHeight: 1,
    padding: logo ? '0.35em 0.5em' : '0.25em 0.45em',
    borderRadius: logo ? '999px' : '4px',
    color: data.textColor,
    background: data.color,
    border: '1.5px solid rgba(255,255,255,0.75)',
    boxShadow: '0 2px 8px rgba(0,0,0,0.45)',
    whiteSpace: 'nowrap',
    letterSpacing: '0.02em',
    opacity: 0,
    transition: 'opacity 0.18s linear',
  };

  return (
    <group ref={rootRef} scale={[totalScale, totalScale, totalScale]}>
      {/* Parteikürzel über dem Kopf (kompakt, damit die Arena lesbar bleibt) */}
      <Html
        position={[0, 1.86 + labelLift, 0]}
        center
        pointerEvents="none"
        zIndexRange={[6, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          ref={shortRef}
          aria-hidden="true"
          style={{
            pointerEvents: 'none',
            userSelect: 'none',
            fontFamily: arcadeFont,
            fontSize: 'clamp(7px, 0.68vw, 10px)',
            lineHeight: 1,
            color: data.textColor,
            background: data.color,
            border: '1.5px solid rgba(255,255,255,0.65)',
            borderRadius: '5px',
            padding: '2px 6px',
            whiteSpace: 'nowrap',
            boxShadow: '0 1px 6px rgba(0,0,0,0.5)',
            opacity: 0,
            transition: 'opacity 0.15s linear',
          }}
        >
          {data.short}
        </div>
      </Html>
      {/* Parteikürzel auf der Brust (Namensschild) */}
      <Html
        position={[0, 0.92, 0.25]}
        center
        pointerEvents="none"
        zIndexRange={[5, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <div ref={chestRef} aria-hidden="true" style={chestLabelStyle}>
          {data.short}
        </div>
      </Html>

      {/* Becken */}
      <group ref={pelvisRef} position={[0, RIG_DIMS.pelvisY, 0]}>
        <mesh
          geometry={geoms.sphere}
          material={logo ? mats.outfit : mats.accent}
          position={[0, 0.02, 0]}
          scale={[0.215 * w, 0.16, 0.18]}
          castShadow={cast}
        />
        <mesh
          geometry={geoms.box}
          material={mats.white}
          position={[0, 0.085, 0.005]}
          scale={[0.32 * w, 0.045, 0.29]}
        />

        {/* Torso */}
        <group ref={torsoRef}>
          <mesh
            geometry={geoms.sphere}
            material={torsoMat}
            position={[0, 0.24, 0]}
            scale={[0.235 * w, 0.265, 0.19]}
            castShadow={cast}
          />
          {!logo && (app.outfit === 'suit' || app.outfit === 'blazer') && (
            <>
              <mesh
                geometry={geoms.sphere}
                material={mats.shirt}
                position={[0, 0.285, 0.15]}
                scale={[0.085 * w, 0.19, 0.06]}
              />
              <mesh
                geometry={geoms.box}
                material={mats.pants}
                position={[-0.07 * w, 0.31, 0.17]}
                scale={[0.055, 0.22, 0.035]}
                rotation={[0.08, 0, 0.32]}
              />
              <mesh
                geometry={geoms.box}
                material={mats.pants}
                position={[0.07 * w, 0.31, 0.17]}
                scale={[0.055, 0.22, 0.035]}
                rotation={[0.08, 0, -0.32]}
              />
              {app.tie && (
                <>
                  <mesh
                    geometry={geoms.box}
                    material={mats.tie}
                    position={[0, 0.34, 0.185]}
                    scale={[0.045, 0.05, 0.03]}
                  />
                  <mesh
                    geometry={geoms.box}
                    material={mats.tie}
                    position={[0, 0.24, 0.192]}
                    scale={[0.042, 0.17, 0.025]}
                    rotation={[0.05, 0, 0]}
                  />
                </>
              )}
              <mesh
                geometry={geoms.sphere}
                material={mats.gold}
                position={[0, 0.11, 0.17]}
                scale={[0.026, 0.026, 0.02]}
              />
            </>
          )}
          {!logo && (app.outfit === 'sweater' || app.outfit === 'shirt') && (
            <mesh
              geometry={geoms.torus}
              material={mats.shirt}
              position={[0, 0.43, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={[0.145 * w, 0.145 * w, 0.07]}
            />
          )}
          {logo && (
            <>
              <mesh
                geometry={geoms.torus}
                material={mats.accent}
                position={[0, 0.26, 0.165]}
                scale={[0.1, 0.1, 0.06]}
              />
              <mesh
                geometry={geoms.box}
                material={mats.accent}
                position={[0, 0.36, 0.17]}
                scale={[0.16, 0.03, 0.03]}
              />
              <mesh
                geometry={geoms.box}
                material={mats.accent}
                position={[0, 0.16, 0.17]}
                scale={[0.16, 0.03, 0.03]}
              />
            </>
          )}
          {!logo && app.outfit === 'sweater' && app.tie && (
            <mesh
              geometry={geoms.box}
              material={mats.tie}
              position={[0, 0.3, 0.185]}
              scale={[0.035, 0.16, 0.022]}
            />
          )}
          {!logo && app.accessory === 'pocket_square' && (
            <mesh
              geometry={geoms.box}
              material={mats.white}
              position={[0.105 * w, 0.34, 0.176]}
              scale={[0.045, 0.06, 0.022]}
              rotation={[0, 0, -0.15]}
            />
          )}
          {!logo && app.accessory === 'scarf' && (
            <>
              <mesh
                geometry={geoms.torus}
                material={mats.accent}
                position={[0, 0.44, 0.01]}
                rotation={[Math.PI / 2, 0, 0]}
                scale={[0.17 * w, 0.17 * w, 0.12]}
              />
              <mesh
                geometry={geoms.box}
                material={mats.accent}
                position={[0.11 * w, 0.27, 0.175]}
                scale={[0.075, 0.26, 0.045]}
                rotation={[0.05, 0, -0.1]}
              />
            </>
          )}
          {!logo && app.accessory === 'necklace' && (
            <>
              <mesh
                geometry={geoms.torus}
                material={mats.gold}
                position={[0, 0.37, 0.15]}
                rotation={[1.15, 0, 0]}
                scale={[0.105 * w, 0.12, 0.035]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.gold}
                position={[0, 0.27, 0.195]}
                scale={[0.032, 0.038, 0.02]}
              />
            </>
          )}
          {!logo && app.accessory === 'pearls' && (
            <>
              {Array.from({ length: 11 }, (_, i) => {
                const u = i / 10 - 0.5;
                const t = 1 - (2 * u) * (2 * u);
                return (
                  <mesh
                    key={i}
                    geometry={geoms.sphereLow}
                    material={mats.pearl}
                    position={[u * 0.235 * w, 0.398 - 0.056 * t, 0.142 + 0.052 * t]}
                    scale={[0.0175, 0.0175, 0.0175]}
                    castShadow={cast}
                  />
                );
              })}
            </>
          )}

          {/* Kopf */}
          <group ref={headRef} position={[0, RIG_DIMS.headPivotY, 0]}>
            <CaricatureHead
              app={app}
              logo={logo}
              mats={mats}
              geoms={geoms}
              cast={cast}
              pilotRef={pilotRef}
            />
          </group>

          {/* Arme */}
          <group ref={armRRef} position={[shoulderX, RIG_DIMS.shoulderY, 0]}>
            <mesh
              geometry={geoms.armUpper}
              material={sleeveMat}
              position={[0, -0.125, 0]}
              castShadow={cast}
            />
            <mesh
              geometry={geoms.sphere}
              material={sleeveMat}
              position={[0, 0, 0]}
              scale={[0.085, 0.085, 0.085]}
            />
            <group ref={forearmRRef} position={[0, -RIG_DIMS.upperArmLen, 0]}>
              <mesh
                geometry={geoms.armLower}
                material={forearmMat}
                position={[0, -0.12, 0]}
                castShadow={cast}
              />
              <mesh
                geometry={geoms.cylinder}
                material={mats.cuff}
                position={[0, -0.205, 0]}
                scale={[0.095, 0.075, 0.095]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.glove}
                position={[0, RIG_DIMS.gloveY, 0.015]}
                scale={[0.135, 0.145, 0.155]}
                castShadow={cast}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.glove}
                position={[-0.085, RIG_DIMS.gloveY + 0.01, 0.07]}
                scale={[0.062, 0.075, 0.075]}
              />
            </group>
          </group>
          <group ref={armLRef} position={[-shoulderX, RIG_DIMS.shoulderY, 0]}>
            <mesh
              geometry={geoms.armUpper}
              material={sleeveMat}
              position={[0, -0.125, 0]}
              castShadow={cast}
            />
            <mesh
              geometry={geoms.sphere}
              material={sleeveMat}
              position={[0, 0, 0]}
              scale={[0.085, 0.085, 0.085]}
            />
            <group ref={forearmLRef} position={[0, -RIG_DIMS.upperArmLen, 0]}>
              <mesh
                geometry={geoms.armLower}
                material={forearmMat}
                position={[0, -0.12, 0]}
                castShadow={cast}
              />
              <mesh
                geometry={geoms.cylinder}
                material={mats.cuff}
                position={[0, -0.205, 0]}
                scale={[0.095, 0.075, 0.095]}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.glove}
                position={[0, RIG_DIMS.gloveY, 0.015]}
                scale={[0.135, 0.145, 0.155]}
                castShadow={cast}
              />
              <mesh
                geometry={geoms.sphere}
                material={mats.glove}
                position={[0.085, RIG_DIMS.gloveY + 0.01, 0.07]}
                scale={[0.062, 0.075, 0.075]}
              />
            </group>
          </group>
        </group>

        {/* Beine */}
        <group ref={legRRef} position={[hipX, 0, 0.02]}>
          <mesh
            geometry={geoms.legThigh}
            material={mats.pants}
            position={[0, -0.135, 0]}
            castShadow={cast}
          />
          <group ref={shinRRef} position={[0, -RIG_DIMS.thighLen, 0]}>
            <mesh
              geometry={geoms.legShin}
              material={mats.pants}
              position={[0, -0.13, 0]}
              castShadow={cast}
            />
            <group ref={footRRef} position={[0, -0.29, 0]}>
              <mesh
                geometry={geoms.box}
                material={mats.shoe}
                position={[0, -0.01, 0.065]}
                scale={[0.15, 0.1, 0.26]}
                castShadow={cast}
              />
              <mesh
                geometry={geoms.box}
                material={mats.white}
                position={[0, -0.052, 0.065]}
                scale={[0.155, 0.024, 0.265]}
              />
            </group>
          </group>
        </group>
        <group ref={legLRef} position={[-hipX, 0, 0.02]}>
          <mesh
            geometry={geoms.legThigh}
            material={mats.pants}
            position={[0, -0.135, 0]}
            castShadow={cast}
          />
          <group ref={shinLRef} position={[0, -RIG_DIMS.thighLen, 0]}>
            <mesh
              geometry={geoms.legShin}
              material={mats.pants}
              position={[0, -0.13, 0]}
              castShadow={cast}
            />
            <group ref={footLRef} position={[0, -0.29, 0]}>
              <mesh
                geometry={geoms.box}
                material={mats.shoe}
                position={[0, -0.01, 0.065]}
                scale={[0.15, 0.1, 0.26]}
                castShadow={cast}
              />
              <mesh
                geometry={geoms.box}
                material={mats.white}
                position={[0, -0.052, 0.065]}
                scale={[0.155, 0.024, 0.265]}
              />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
});
