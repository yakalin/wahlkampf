/**
 * deportation_flight – Satire-Requisite: „REMIGRATION AIR“.
 * Ein Fantasie-Charterflieger (keine echte Airline, kein Logo) fliegt dröhnend ein,
 * schwebt tief, öffnet Kabinentür + Gangway, zieht Koffer und Boarding-Pässe hinein
 * (ohne Mini-Gegner-Figuren) und hebt wieder ab. Rein visuell – Ausgang/Platzierung
 * kommen aus dem Script.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from '../assets';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from '../stage';
import { makeCanvasTexture, makeTextPlate, roundedRect, useStageAspect } from './helpers';

/* Layout in Frame-Koordinaten (Frame +z zeigt zur Kamera, +x nach rechts). */
const LANDSCAPE = { x: 2.04, y: 0.86, z: -0.28, yaw: 0.2, scale: 0.68 };
const PORTRAIT = { x: 0, y: 2.22, z: -0.55, yaw: 0.14, scale: 0.6 };

const DOOR_X = 1.12;
const DOOR_Y = -0.04;
const DOOR_Z = 0.326;

const easeOutCubic = (u: number): number => 1 - Math.pow(1 - u, 3);
const smooth = (u: number): number => u * u * (3 - 2 * u);
const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);

/** Extrudiertes Profil in der XZ-Ebene (Dicke mittig in Y). */
function makeExtrudeXZ(
  points: Array<[number, number]>,
  thickness: number,
  yCenter: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, steps: 1 });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yCenter, 0);
  geo.computeVertexNormals();
  return geo;
}

export const DeportationFlight = memo(function DeportationFlight({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const aspect = useStageAspect();
  const portrait = aspect < 0.85;
  const frameRef = useRef<THREE.Group>(null);
  const planeRef = useRef<THREE.Group>(null);
  const doorRef = useRef<THREE.Group>(null);
  const stairsRef = useRef<THREE.Group>(null);
  const gearRef = useRef<THREE.Group>(null);
  const signRef = useRef<THREE.Group>(null);
  const turbineRefs = useRef<Array<THREE.Group | null>>([]);
  const ringRefs = useRef<Array<THREE.Mesh | null>>([]);
  const cardRefs = useRef<Array<THREE.Mesh | null>>([]);
  const suitcaseRef = useRef<THREE.Group>(null);

  /* ---------------- Texturen ---------------- */

  const decalTex = useMemo(
    () =>
      makeCanvasTexture(1280, 250, (ctx) => {
        ctx.clearRect(0, 0, 1280, 250);
        // Fensterreihe
        ctx.lineWidth = 4;
        for (let i = 0; i < 9; i++) {
          const x = 76 + i * 134;
          ctx.fillStyle = '#22395c';
          roundedRect(ctx, x, 20, 62, 46, 13);
          ctx.fill();
          ctx.strokeStyle = '#eef3fa';
          ctx.stroke();
          ctx.fillStyle = 'rgba(160, 210, 255, 0.28)';
          roundedRect(ctx, x + 8, 26, 20, 16, 6);
          ctx.fill();
        }
        // Aufschrift – automatisch passend skaliert, damit nichts abgeschnitten wird
        const text = 'REMIGRATION AIR';
        let size = 124;
        ctx.font = `900 ${size}px Inter, system-ui, sans-serif`;
        while (ctx.measureText(text).width > 1140 && size > 42) {
          size -= 4;
          ctx.font = `900 ${size}px Inter, system-ui, sans-serif`;
        }
        ctx.fillStyle = '#1b2f4f';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 640, 146);
        // Zierstreifen
        ctx.fillStyle = '#d9483b';
        ctx.fillRect(56, 216, 1168, 12);
        ctx.fillStyle = '#274b86';
        ctx.fillRect(56, 202, 1168, 6);
      }),
    [],
  );
  const cockpitTex = useMemo(
    () =>
      makeCanvasTexture(256, 96, (ctx) => {
        ctx.clearRect(0, 0, 256, 96);
        ctx.fillStyle = '#1b2a44';
        roundedRect(ctx, 8, 8, 110, 80, 20);
        ctx.fill();
        roundedRect(ctx, 138, 8, 110, 80, 20);
        ctx.fill();
        ctx.fillStyle = 'rgba(125, 190, 255, 0.35)';
        roundedRect(ctx, 26, 20, 42, 28, 10);
        ctx.fill();
        roundedRect(ctx, 156, 20, 42, 28, 10);
        ctx.fill();
      }),
    [],
  );
  const tailTex = useMemo(
    () => makeTextPlate('RA', { width: 256, height: 256, color: '#fff7ec', fontSize: 156, radius: 0 }),
    [],
  );
  const stairTex = useMemo(
    () => makeTextPlate('EINSTEIGEN', { width: 384, height: 96, background: '#fff7e6', border: '#274b86', color: '#1b2f4f', fontSize: 40, radius: 10 }),
    [],
  );
  const ticketTex = useMemo(
    () =>
      makeCanvasTexture(256, 128, (ctx) => {
        ctx.clearRect(0, 0, 256, 128);
        ctx.fillStyle = '#fffaf0';
        roundedRect(ctx, 4, 4, 248, 120, 14);
        ctx.fill();
        ctx.strokeStyle = '#274b86';
        ctx.lineWidth = 6;
        roundedRect(ctx, 10, 10, 236, 108, 10);
        ctx.stroke();
        ctx.fillStyle = '#d9483b';
        ctx.fillRect(126, 18, 12, 92);
        ctx.fillStyle = '#1b2f4f';
        ctx.font = '900 30px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TICKET', 66, 62);
        ctx.font = '700 18px Inter, system-ui, sans-serif';
        ctx.fillText('AIR', 194, 52);
        ctx.fillText('003', 194, 78);
      }),
    [],
  );
  useEffect(
    () => () => {
      decalTex.dispose();
      cockpitTex.dispose();
      tailTex.dispose();
      stairTex.dispose();
      ticketTex.dispose();
    },
    [decalTex, cockpitTex, tailTex, stairTex, ticketTex],
  );

  /* ---------------- Eigene Geometrien (sauber, ohne Z-Fighting) ---------------- */

  const customGeos = useMemo(() => {
    // Rumpf als ein sauberes Rotationsprofil (Nase rund, Heck spitz zulaufend)
    const fuselage = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.012, -1.9),
        new THREE.Vector2(0.055, -1.86),
        new THREE.Vector2(0.1, -1.74),
        new THREE.Vector2(0.16, -1.52),
        new THREE.Vector2(0.23, -1.28),
        new THREE.Vector2(0.29, -1.08),
        new THREE.Vector2(0.32, -0.94),
        new THREE.Vector2(0.32, 1.28),
        new THREE.Vector2(0.315, 1.42),
        new THREE.Vector2(0.3, 1.54),
        new THREE.Vector2(0.255, 1.68),
        new THREE.Vector2(0.18, 1.81),
        new THREE.Vector2(0.09, 1.91),
        new THREE.Vector2(0.0, 1.945),
      ],
      28,
    );
    fuselage.rotateZ(-Math.PI / 2);
    fuselage.computeVertexNormals();

    // Durchgehende, gepfeilte Tragfläche (ein Teil, tief am Rumpf)
    const wing = makeExtrudeXZ(
      [
        [0.42, 0],
        [0.34, 0.32],
        [0.1, 1.02],
        [-0.06, 1.6],
        [-0.38, 1.6],
        [-0.42, 0.92],
        [-0.48, 0.34],
        [-0.48, -0.34],
        [-0.42, -0.92],
        [-0.38, -1.6],
        [-0.06, -1.6],
        [0.1, -1.02],
        [0.34, -0.32],
      ],
      0.075,
      -0.23,
    );
    const stabilizer = makeExtrudeXZ(
      [
        [-1.16, 0],
        [-1.28, 0.74],
        [-1.52, 0.74],
        [-1.78, 0],
        [-1.52, -0.74],
        [-1.28, -0.74],
      ],
      0.052,
      0.12,
    );
    const finShape = new THREE.Shape();
    finShape.moveTo(-1.02, 0.1);
    finShape.lineTo(-1.5, 0.98);
    finShape.lineTo(-1.82, 0.98);
    finShape.lineTo(-1.8, 0.1);
    finShape.closePath();
    const fin = new THREE.ExtrudeGeometry(finShape, { depth: 0.09, bevelEnabled: false, steps: 1 });
    fin.translate(0, 0, -0.045);

    const intakeRing = new THREE.TorusGeometry(0.15, 0.022, 8, 22);
    return { fuselage, wing, stabilizer, fin, intakeRing };
  }, []);
  useEffect(
    () => () => {
      customGeos.fuselage.dispose();
      customGeos.wing.dispose();
      customGeos.stabilizer.dispose();
      customGeos.fin.dispose();
      customGeos.intakeRing.dispose();
    },
    [customGeos],
  );

  /* ---------------- Animation ---------------- */

  useFrame((_, delta) => {
    const v = world.victory;
    const frame = frameRef.current;
    if (!frame) return;
    if (!v || v.template !== 'deportation_flight') {
      frame.visible = false;
      return;
    }
    frame.visible = true;
    const t = world.time - v.startSec;
    const orbit = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = orbit;

    const L = portrait ? PORTRAIT : LANDSCAPE;
    const plane = planeRef.current;
    if (!plane) return;
    plane.scale.setScalar(L.scale);

    let px = L.x;
    let py = L.y;
    let pz = L.z;
    let yaw = L.yaw;
    let pitch = 0;
    let roll = 0;
    if (t < 0.95) {
      // Dröhnender Anflug von links oben
      const u = clamp01(t / 0.95);
      const e = easeOutCubic(u);
      const ey = smooth(u);
      const fromX = portrait ? -4.2 : -6.4;
      const fromY = portrait ? 3.6 : 3.1;
      const fromZ = L.z - 1.1;
      px = fromX + (L.x - fromX) * e;
      py = fromY + (L.y - fromY) * ey + Math.sin(t * 23) * 0.03 * (1 - e);
      pz = fromZ + (L.z - fromZ) * e;
      pitch = 0.22 * (1 - e);
      yaw = L.yaw - 0.14 * (1 - e);
      plane.visible = true;
    } else if (t < 3.62) {
      // Tiefes Schweben
      py = L.y + Math.sin((t - 0.95) * 3.1) * 0.032;
      pitch = Math.sin(t * 2.2) * 0.012;
      roll = Math.sin(t * 1.7) * 0.018;
      plane.visible = true;
    } else if (t < 5.68) {
      // Abflug nach rechts oben (steigt erst an, beschleunigt dann hinaus)
      const u = clamp01((t - 3.78) / 1.9);
      const e = Math.pow(u, 2.2);
      const toX = portrait ? 4.6 : 7.2;
      const toY = portrait ? 3.7 : 3.55;
      px = L.x + (toX - L.x) * e;
      py = L.y + (toY - L.y) * smooth(u) + Math.sin(u * Math.PI) * 0.26;
      pz = L.z + (-1.45 - L.z) * e;
      yaw = L.yaw - 0.26 * e;
      pitch = 0.3 * smooth(u);
      roll = -0.1 * Math.sin(u * Math.PI);
      plane.visible = true;
    } else {
      plane.visible = false;
    }
    plane.position.set(px, py, pz);
    plane.rotation.set(roll, yaw, pitch);

    // Tür + Gangway
    const open = clamp01((t - 1.02) / 0.3) * (1 - clamp01((t - 3.4) / 0.24));
    if (doorRef.current) doorRef.current.rotation.x = -1.72 * smooth(open);
    const gang = clamp01((t - 1.04) / 0.42) * (1 - clamp01((t - 3.38) / 0.26));
    if (stairsRef.current) {
      stairsRef.current.visible = gang > 0.01;
      stairsRef.current.rotation.x = 2.05 * (1 - easeOutCubic(gang));
      stairsRef.current.position.y = -0.2 + Math.sin(Math.PI * gang) * 0.06;
    }
    if (signRef.current) signRef.current.visible = gang > 0.55 && !portrait;

    // Fahrwerk nur beim Anflug sichtbar, dann einfahren
    if (gearRef.current) {
      const g = 1 - clamp01((t - 0.78) / 0.2);
      gearRef.current.visible = g > 0.04;
      gearRef.current.scale.set(1, Math.max(0.02, g), 1);
    }

    const spin = Math.min(delta, 0.06) * 30;
    for (const trb of turbineRefs.current) if (trb) trb.rotation.x += spin;

    // Einsteige-Windwirbel an der Tür / Gangway
    const boarding = clamp01((t - 1.35) / 0.25) * (1 - clamp01((t - 3.2) / 0.3));
    for (let i = 0; i < 3; i++) {
      const ring = ringRefs.current[i];
      if (!ring) continue;
      ring.visible = boarding > 0.02;
      if (!ring.visible) continue;
      const phase = ((t * 1.5 + i * 0.33) % 1 + 1) % 1;
      ring.position.set(DOOR_X + 0.02, DOOR_Y - 0.04 - phase * 0.34, DOOR_Z + 0.22 + phase * 0.5);
      ring.rotation.z = t * (3.4 + i * 0.7) + i * 1.7;
      ring.scale.setScalar(0.5 + phase * 0.55);
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.opacity = boarding * Math.sin(phase * Math.PI) * 0.42;
    }

    // Boarding-Pässe wirbeln die Treppe hoch in die Kabine
    for (let i = 0; i < 3; i++) {
      const card = cardRefs.current[i];
      if (!card) continue;
      const start = 1.5 + i * 0.42;
      const u = (t - start) / 0.85;
      if (u < 0 || u > 1) {
        card.visible = false;
        continue;
      }
      card.visible = true;
      const e = smooth(clamp01(u));
      card.position.set(
        DOOR_X + Math.sin(e * Math.PI * 2.2 + i * 1.7) * 0.26,
        -0.92 + e * 0.84 + Math.sin(e * Math.PI) * 0.24,
        1.32 - e * 0.78 + Math.cos(e * Math.PI * 1.6 + i) * 0.14,
      );
      card.rotation.set(t * (5 + i * 1.3), t * (6.5 - i), t * (4.4 + i));
      const sc = 0.3 * Math.min(1, u * 5) * Math.min(1, (1 - u) * 5);
      card.scale.setScalar(Math.max(0.001, sc));
    }

    // Ein Koffer wird die Gangway hinaufgezogen
    const suitcase = suitcaseRef.current;
    if (suitcase) {
      const u = (t - 1.82) / 0.72;
      if (u < 0 || u > 1) {
        suitcase.visible = false;
      } else {
        suitcase.visible = true;
        const e = smooth(clamp01(u));
        const x = DOOR_X + Math.sin(e * Math.PI * 1.5) * 0.2;
        const y = -1.06 + e * 0.94 + Math.sin(e * Math.PI) * 0.12;
        const z = 1.46 - e * 1.02;
        suitcase.position.set(x, y, z);
        suitcase.rotation.set(e * 3.2, e * 2.1, e * 1.4);
        const sc = (u > 0.84 ? 1 - (u - 0.84) / 0.16 : 1) * Math.min(1, u * 6);
        suitcase.scale.setScalar(Math.max(0.001, sc));
      }
    }
  });

  const engineZs = [0.82, -0.82];

  return (
    <group ref={frameRef} visible={false}>
      <group ref={planeRef} position={[LANDSCAPE.x, LANDSCAPE.y, LANDSCAPE.z]} scale={LANDSCAPE.scale}>
        {/* Rumpf */}
        <mesh geometry={customGeos.fuselage} castShadow={false}>
          <meshStandardMaterial color="#f3f6fa" roughness={0.38} metalness={0.18} />
        </mesh>

        {/* Seitenbeschriftung + Fenster (eine saubere Dekal-Fläche je Seite) */}
        <mesh position={[-0.15, 0.04, 0.3245]}>
          <planeGeometry args={[2.15, 0.42]} />
          <meshBasicMaterial map={decalTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[-0.15, 0.04, -0.3245]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[2.15, 0.42]} />
          <meshBasicMaterial map={decalTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>

        {/* Cockpit-Scheiben (tangential auf der Nase) */}
        <mesh position={[1.55, 0.102, 0.277]} rotation={[-0.35, 0, 0]}>
          <planeGeometry args={[0.32, 0.13]} />
          <meshBasicMaterial map={cockpitTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[1.55, 0.102, -0.277]} rotation={[-0.35, Math.PI, 0]}>
          <planeGeometry args={[0.32, 0.13]} />
          <meshBasicMaterial map={cockpitTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>

        {/* Tragfläche (durchgehend, tief angesetzt) */}
        <mesh geometry={customGeos.wing}>
          <meshStandardMaterial color="#e2e9f2" roughness={0.42} metalness={0.22} />
        </mesh>
        {/* Winglets */}
        {[1.6, -1.6].map((z) => (
          <mesh key={z} geometry={geoms.box} position={[-0.24, -0.13, z]} rotation={[0, 0, -0.28]} scale={[0.3, 0.2, 0.045]}>
            <meshStandardMaterial color="#274b86" roughness={0.42} metalness={0.25} />
          </mesh>
        ))}

        {/* Triebwerke unter den Flügeln */}
        {engineZs.map((z, i) => (
          <group key={z} position={[0.04, -0.44, z]}>
            {/* Pylon */}
            <mesh geometry={geoms.box} position={[0.0, 0.15, 0]} scale={[0.3, 0.2, 0.08]}>
              <meshStandardMaterial color="#c6d1e0" roughness={0.45} metalness={0.3} />
            </mesh>
            {/* Gondel */}
            <mesh geometry={geoms.cylinder} rotation={[0, 0, Math.PI / 2]} scale={[0.15, 0.62, 0.15]}>
              <meshStandardMaterial color="#cbd5e2" roughness={0.35} metalness={0.4} />
            </mesh>
            {/* Einlassring */}
            <mesh geometry={customGeos.intakeRing} position={[0.31, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <meshStandardMaterial color="#8fa0b6" roughness={0.3} metalness={0.55} />
            </mesh>
            {/* dunkler Einlass */}
            <mesh geometry={geoms.cylinder} position={[0.3, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.126, 0.03, 0.126]}>
              <meshStandardMaterial color="#1d2635" roughness={0.35} metalness={0.35} />
            </mesh>
            {/* Lüfterrad */}
            <group
              ref={(el) => {
                turbineRefs.current[i] = el;
              }}
              position={[0.325, 0, 0]}
            >
              <mesh geometry={geoms.cone} rotation={[0, 0, -Math.PI / 2]} scale={[0.055, 0.1, 0.055]}>
                <meshStandardMaterial color="#d9e1ec" roughness={0.3} metalness={0.5} />
              </mesh>
              {[0, 1, 2].map((b) => (
                <mesh
                  key={b}
                  geometry={geoms.box}
                  rotation={[((b / 3) * Math.PI * 2) + 0.2, 0, 0]}
                  scale={[0.018, 0.21, 0.032]}
                >
                  <meshStandardMaterial color="#7d8ea5" roughness={0.35} metalness={0.5} />
                </mesh>
              ))}
            </group>
            {/* Schubdüse */}
            <mesh geometry={geoms.cone} position={[-0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.11, 0.26, 0.11]}>
              <meshStandardMaterial color="#6f7f94" roughness={0.4} metalness={0.5} />
            </mesh>
          </group>
        ))}

        {/* Leitwerk */}
        <mesh geometry={customGeos.stabilizer}>
          <meshStandardMaterial color="#e7edf5" roughness={0.42} metalness={0.22} />
        </mesh>
        <mesh geometry={customGeos.fin}>
          <meshStandardMaterial color="#d9483b" roughness={0.42} metalness={0.15} />
        </mesh>
        <mesh position={[-1.55, 0.56, 0.047]}>
          <planeGeometry args={[0.3, 0.3]} />
          <meshBasicMaterial map={tailTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[-1.55, 0.56, -0.047]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.3, 0.3]} />
          <meshBasicMaterial map={tailTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>

        {/* Fahrwerk (nur Anflug) */}
        <group ref={gearRef}>
          {[
            [1.02, 0],
            [-0.2, 0.55],
            [-0.2, -0.55],
          ].map(([x, z], i) => (
            <group key={i} position={[x ?? 0, 0, z ?? 0]}>
              <mesh geometry={geoms.box} position={[0, -0.45, 0]} scale={[0.045, 0.4, 0.045]}>
                <meshStandardMaterial color="#5c6779" roughness={0.5} metalness={0.4} />
              </mesh>
              <mesh geometry={geoms.cylinder} position={[0, -0.65, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.09, 0.055, 0.09]}>
                <meshStandardMaterial color="#1b2230" roughness={0.75} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Kabinentür: Rahmen, Öffnung mit warmem Licht, nach oben aufklappende Klappe */}
        <mesh position={[DOOR_X, DOOR_Y, 0.322]}>
          <planeGeometry args={[0.3, 0.4]} />
          <meshBasicMaterial color="#ffd98a" toneMapped={false} transparent opacity={0.85} depthWrite={false} />
        </mesh>
        <mesh geometry={geoms.box} position={[DOOR_X, DOOR_Y - 0.225, DOOR_Z]} scale={[0.36, 0.035, 0.024]}>
          <meshStandardMaterial color="#e7edf5" roughness={0.4} metalness={0.25} />
        </mesh>
        <mesh geometry={geoms.box} position={[DOOR_X, DOOR_Y + 0.215, DOOR_Z]} scale={[0.36, 0.03, 0.024]}>
          <meshStandardMaterial color="#e7edf5" roughness={0.4} metalness={0.25} />
        </mesh>
        {[-0.17, 0.17].map((dx) => (
          <mesh key={dx} geometry={geoms.box} position={[DOOR_X + dx, DOOR_Y, DOOR_Z]} scale={[0.035, 0.43, 0.024]}>
            <meshStandardMaterial color="#e7edf5" roughness={0.4} metalness={0.25} />
          </mesh>
        ))}
        <group ref={doorRef} position={[DOOR_X, DOOR_Y + 0.21, DOOR_Z + 0.025]}>
          <mesh geometry={geoms.box} position={[0, -0.21, 0]} scale={[0.31, 0.42, 0.04]}>
            <meshStandardMaterial color="#d7e0ec" roughness={0.4} metalness={0.3} />
          </mesh>
          <mesh geometry={geoms.box} position={[0, -0.21, 0.022]} scale={[0.2, 0.09, 0.012]}>
            <meshStandardMaterial color="#274b86" roughness={0.4} metalness={0.2} />
          </mesh>
        </group>

        {/* Gangway (klappt von der Tür nach unten aus, reicht bis auf den Boden) */}
        <group ref={stairsRef} position={[DOOR_X, -0.2, DOOR_Z]} rotation={[2.05, 0, 0]}>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh
              key={i}
              geometry={geoms.box}
              position={[0, -0.06 - i * 0.12, 0.12 + i * 0.16]}
              scale={[0.36, 0.05, 0.19]}
            >
              <meshStandardMaterial color={i % 2 === 0 ? '#cfd8e4' : '#b9c5d4'} roughness={0.5} metalness={0.35} />
            </mesh>
          ))}
          {[-0.19, 0.19].map((x) => (
            <mesh key={x} geometry={geoms.box} position={[x, -0.54, 0.76]} rotation={[0.644, 0, 0]} scale={[0.045, 0.055, 1.68]}>
              <meshStandardMaterial color="#8e9db2" roughness={0.45} metalness={0.45} />
            </mesh>
          ))}
        </group>

        {/* Einstiegsschild am Fuß der Gangway */}
        <group ref={signRef} position={[DOOR_X, -0.96, 1.7]} visible={false}>
          <mesh geometry={geoms.cylinder} position={[0, -0.22, 0]} scale={[0.022, 0.5, 0.022]}>
            <meshStandardMaterial color="#8e9db2" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[0.78, 0.2]} />
            <meshBasicMaterial map={stairTex} transparent depthWrite={false} toneMapped={false} />
          </mesh>
        </group>

        {/* Windwirbel an der offenen Tür */}
        {[0, 1, 2].map((i) => (
          <mesh
            key={i}
            ref={(el) => {
              ringRefs.current[i] = el;
            }}
            visible={false}
          >
            <torusGeometry args={[0.27, 0.015, 6, 24, Math.PI * 1.55]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        ))}

        {/* Boarding-Pässe */}
        {[0, 1, 2].map((i) => (
          <mesh
            key={i}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            visible={false}
          >
            <planeGeometry args={[0.44, 0.22]} />
            <meshBasicMaterial map={ticketTex} transparent side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}

        {/* Koffer */}
        <group ref={suitcaseRef} visible={false}>
          <mesh geometry={geoms.box} scale={[0.4, 0.28, 0.2]}>
            <meshStandardMaterial color="#7c4d2e" roughness={0.55} metalness={0.08} />
          </mesh>
          <mesh geometry={geoms.box} position={[0, 0, 0.102]} scale={[0.08, 0.28, 0.012]}>
            <meshStandardMaterial color="#d9b25f" roughness={0.4} metalness={0.4} />
          </mesh>
          <mesh geometry={geoms.torus} position={[0, 0.18, 0]} rotation={[0, Math.PI / 2, 0]} scale={[0.07, 0.07, 0.045]}>
            <meshStandardMaterial color="#2b2118" roughness={0.5} />
          </mesh>
        </group>
      </group>
    </group>
  );
});
