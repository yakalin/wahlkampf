import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from './assets';
import { hashString, seededRandom } from './resolve';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from './stage';
import { DeportationFlight } from './victory/DeportationFlight';
import { HeatPumpRain } from './victory/HeatPumpRain';
import { PirateScholz } from './victory/PirateScholz';
import { MoneyRain } from './victory/MoneyRain';
import { RentCapSmash } from './victory/RentCapSmash';

const VICTORY_BURST_COLORS = ['#ffd166', '#ff9d6b', '#5cc8ff', '#f5c542'];

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* ------------------------------------------------------------------ */
/* Treffer-Bursts (rein visuell)                                       */
/* ------------------------------------------------------------------ */

const BURST_SLOTS = 6;
const BURST_SPARKS = 8;

export const ImpactFx = memo(function ImpactFx({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const groups = useRef<Array<THREE.Group | null>>([]);
  const rings = useRef<Array<THREE.Mesh | null>>([]);
  const sparks = useRef<Array<Array<THREE.Mesh | null>>>([]);
  const sparkDirs = useMemo(() => {
    const out: Array<Array<[number, number, number]>> = [];
    for (let i = 0; i < BURST_SLOTS; i++) {
      const rnd = seededRandom(hashString(`burst:${i}`));
      const dirs: Array<[number, number, number]> = [];
      for (let k = 0; k < BURST_SPARKS; k++) {
        const a = (k / BURST_SPARKS) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
        const tilt = (rnd() - 0.5) * 1.1;
        dirs.push([Math.cos(a) * Math.cos(tilt), Math.sin(a) * Math.cos(tilt), Math.sin(tilt)]);
      }
      out.push(dirs);
    }
    return out;
  }, []);

  useFrame(() => {
    const bursts = world.bursts.slice(-BURST_SLOTS);
    for (let i = 0; i < BURST_SLOTS; i++) {
      const g = groups.current[i];
      if (!g) continue;
      const burst = bursts[i];
      if (!burst) {
        g.visible = false;
        continue;
      }
      const age = world.time - burst.start;
      if (age < 0 || age > 0.7) {
        g.visible = false;
        continue;
      }
      g.visible = true;
      g.position.set(burst.x, burst.y, burst.z);
      const u = age / 0.7;
      const ring = rings.current[i];
      if (ring) {
        const sc = (burst.big ? 0.25 : 0.16) + u * (burst.big ? 1.55 : 0.85);
        ring.scale.setScalar(sc);
        ring.rotation.z = u * 1.8 + i;
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - u) * (burst.big ? 0.9 : 0.65);
        mat.color.set(burst.color);
      }
      const dirs = sparkDirs[i] ?? [];
      const slotSparks = sparks.current[i] ?? [];
      for (let k = 0; k < slotSparks.length; k++) {
        const s = slotSparks[k];
        if (!s) continue;
        const d = dirs[k] ?? [1, 0, 0];
        const dist = (burst.big ? 0.55 : 0.3) + u * (burst.big ? 1.25 : 0.6);
        s.position.set(d[0] * dist, d[1] * dist, d[2] * dist);
        s.scale.setScalar((burst.big ? 0.1 : 0.06) * (1 - u * 0.7));
        const mat = s.material as THREE.MeshBasicMaterial;
        mat.opacity = 1 - u;
        mat.color.set(k % 2 === 0 ? burst.color : '#ffffff');
      }
    }
  });

  return (
    <group>
      {Array.from({ length: BURST_SLOTS }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            groups.current[i] = el;
          }}
          visible={false}
        >
          <mesh
            ref={(el) => {
              rings.current[i] = el;
            }}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <torusGeometry args={[1, 0.07, 8, 28]} />
            <meshBasicMaterial
              color="#ffd166"
              transparent
              opacity={0.8}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          {Array.from({ length: BURST_SPARKS }, (_, k) => (
            <mesh
              key={k}
              geometry={geoms.sphereLow}
              ref={(el) => {
                const arr = sparks.current[i] ?? [];
                arr[k] = el;
                sparks.current[i] = arr;
              }}
            >
              <meshBasicMaterial
                color={VICTORY_BURST_COLORS[k % VICTORY_BURST_COLORS.length]}
                transparent
                opacity={1}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* Spotlicht / Bühne                                                   */
/* ------------------------------------------------------------------ */

const Spotlight = memo(function Spotlight({ world }: { world: ShowdownWorld }) {
  const coneRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.SpotLight>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const v = world.victory;
    const cone = coneRef.current;
    const light = lightRef.current;
    const ring = ringRef.current;
    if (!cone || !light || !ring) return;
    if (!v) {
      cone.visible = false;
      ring.visible = false;
      light.intensity = 0;
      return;
    }
    const elapsed = world.time - v.startSec;
    const fade = Math.min(1, elapsed / 0.7);
    cone.visible = true;
    ring.visible = true;
    cone.position.set(v.center.x, 4.6, v.center.z);
    cone.scale.set(2.5 + fade * 0.2, 7.6, 2.5);
    const mat = cone.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.1 * fade + (world.triumphStarted ? 0.03 : 0);
    mat.color.set(world.triumphStarted ? '#ffe7a8' : v.color);
    ring.position.set(v.center.x, 0.018, v.center.z);
    ring.scale.setScalar(1.55 + Math.sin(world.time * 2.2) * 0.08 * fade);
    const rmat = ring.material as THREE.MeshBasicMaterial;
    rmat.opacity = 0.32 * fade;
    rmat.color.set(v.color);
    light.position.set(v.center.x, 8.5, v.center.z + 1.2);
    light.target.position.set(v.center.x, 0.8, v.center.z);
    light.target.updateMatrixWorld();
    light.intensity = (280 + (world.triumphStarted ? 120 : 0)) * fade;
    light.color.set(world.triumphStarted ? '#ffe7a8' : v.color);
  });
  return (
    <group>
      <mesh ref={coneRef} visible={false} geometry={undefined}>
        <coneGeometry args={[1, 1, 28, 1, true]} />
        <meshBasicMaterial
          color="#ffe7a8"
          transparent
          opacity={0.1}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh ref={ringRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.82, 1, 40]} />
        <meshBasicMaterial
          color="#f5c542"
          transparent
          opacity={0.3}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <spotLight ref={lightRef} intensity={0} angle={0.55} penumbra={0.7} distance={22} decay={1.4} color="#ffe7a8" />
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* pilot_flyby: Propellerflugzeug + Banner                             */
/* ------------------------------------------------------------------ */

const PilotFlyby = memo(function PilotFlyby({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const camera = useThree((s) => s.camera);
  const rootRef = useRef<THREE.Group>(null);
  const propRef = useRef<THREE.Group>(null);
  const bannerGroupRef = useRef<THREE.Group>(null);
  const billboardQ = useMemo(() => new THREE.Quaternion(), []);
  const bannerMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const bannerKeyRef = useRef('');
  const bannerTex = useMemo(
    () =>
      makeCanvasTexture(512, 144, (ctx) => {
        ctx.fillStyle = '#f5c542';
        roundedRect(ctx, 4, 4, 504, 136, 26);
        ctx.fill();
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.fillStyle = '#0b1120';
        ctx.font = 'bold 56px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('WAHLKAMPF', 256, 76);
      }),
    [],
  );
  useEffect(() => () => bannerTex.dispose(), [bannerTex]);

  useFrame((_, delta) => {
    const v = world.victory;
    const root = rootRef.current;
    if (!root) return;
    if (!v || v.template !== 'pilot_flyby') {
      root.visible = false;
      return;
    }
    const t = world.time - v.startSec;
    if (t < 0.55) {
      root.visible = false;
      return;
    }
    root.visible = true;
    const a = (t - 0.55) * 1.45;
    const rx = 2.55;
    const rz = 2.15;
    const x = Math.sin(a) * rx;
    const z = Math.cos(a) * rz - 0.15;
    const y = 2.85 + Math.sin(a * 2) * 0.3;
    root.position.set(x, y, z);
    const dx = Math.cos(a) * rx;
    const dz = -Math.sin(a) * rz;
    root.rotation.set(Math.sin(a) * 0.12, Math.atan2(dx, dz), Math.sin(a * 1.0) * 0.32);
    if (propRef.current) propRef.current.rotation.z += delta * 38;
    if (bannerGroupRef.current) {
      // Banner zeigt immer zur Kamera (lesbar), hängt aber hinter dem Flugzeug
      billboardQ.copy(root.quaternion).invert().multiply(camera.quaternion);
      bannerGroupRef.current.quaternion.copy(billboardQ);
    }

    // Bannertext je nach Sieger aktualisieren
    const key = `${v.short}:${v.color}:${v.textColor}`;
    if (bannerKeyRef.current !== key) {
      bannerKeyRef.current = key;
      const canvasTex = bannerTex as THREE.CanvasTexture;
      const canvas = canvasTex.image as HTMLCanvasElement | undefined;
      const ctx = canvas?.getContext('2d');
      if (ctx && canvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = v.color;
        roundedRect(ctx, 4, 4, 504, 136, 26);
        ctx.fill();
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.fillStyle = v.textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        let fontSize = 82;
        ctx.font = `bold ${fontSize}px Inter, system-ui, sans-serif`;
        while (ctx.measureText(v.short).width > 440 && fontSize > 30) {
          fontSize -= 6;
          ctx.font = `bold ${fontSize}px Inter, system-ui, sans-serif`;
        }
        ctx.fillText(v.short, 256, 76);
        canvasTex.needsUpdate = true;
      }
    }
  });

  return (
    <group ref={rootRef} visible={false}>
      <group scale={0.74}>
      {/* Rumpf */}
      <mesh geometry={geoms.cylinder} rotation={[Math.PI / 2, 0, 0]} scale={[0.19, 0.82, 0.19]}>
        <meshStandardMaterial color="#f2ede0" roughness={0.45} metalness={0.25} />
      </mesh>
      <mesh geometry={geoms.sphere} position={[0, 0, 0.42]} scale={[0.19, 0.19, 0.24]}>
        <meshStandardMaterial color="#e8e2d2" roughness={0.4} metalness={0.2} />
      </mesh>
      {/* Cockpit */}
      <mesh geometry={geoms.sphere} position={[0, 0.13, 0.12]} scale={[0.11, 0.09, 0.2]}>
        <meshStandardMaterial color="#7fd4ff" roughness={0.15} metalness={0.4} emissive="#3d8bff" emissiveIntensity={0.35} />
      </mesh>
      {/* Tragflächen */}
      <mesh geometry={geoms.box} position={[0, 0.06, 0.02]} scale={[2.35, 0.055, 0.44]}>
        <meshStandardMaterial color="#f5c542" roughness={0.5} metalness={0.15} />
      </mesh>
      <mesh geometry={geoms.box} position={[0, 0.1, -0.55]} scale={[0.95, 0.045, 0.3]}>
        <meshStandardMaterial color="#f5c542" roughness={0.5} metalness={0.15} />
      </mesh>
      <mesh geometry={geoms.box} position={[0, 0.28, -0.62]} scale={[0.05, 0.36, 0.28]}>
        <meshStandardMaterial color="#e8e2d2" roughness={0.5} />
      </mesh>
      {/* Propeller */}
      <group ref={propRef} position={[0, 0, 0.72]}>
        <mesh geometry={geoms.box} scale={[1.15, 0.11, 0.03]}>
          <meshStandardMaterial color="#28303f" roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh geometry={geoms.box} scale={[0.14, 0.7, 0.03]} rotation={[0, 0, Math.PI / 2]}>
          <meshStandardMaterial color="#28303f" roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh geometry={geoms.sphere} scale={[0.08, 0.08, 0.08]}>
          <meshStandardMaterial color="#c8423b" roughness={0.4} metalness={0.4} />
        </mesh>
      </group>
      {/* Banner mit Parteikürzel (hinter dem Flugzeug hergezogen) */}
      <mesh geometry={geoms.cylinder} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.02, -0.98]} scale={[0.014, 0.8, 0.014]}>
        <meshStandardMaterial color="#28303f" roughness={0.6} />
      </mesh>
      <group ref={bannerGroupRef} position={[0, -0.34, -1.72]}>
        <mesh position={[0, 0, 0]}>
          <planeGeometry args={[1.65, 0.46]} />
          <meshBasicMaterial ref={bannerMatRef} map={bannerTex} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
      </group>
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* deadpan_doppelwumms: zwei Feuerwerks-Wumms                          */
/* ------------------------------------------------------------------ */

const WUMMS_TIMES = [2.0, 3.0];
const WUMMS_POSITIONS: Array<[number, number, number]> = [
  [-1.75, 1.58, -0.25],
  [1.68, 1.76, -0.18],
];
const WUMMS_SPARKS = 22;

const DoppelWumms = memo(function DoppelWumms({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const camera = useThree((s) => s.camera);
  const slotGroups = useRef<Array<THREE.Group | null>>([]);
  const slotRings = useRef<Array<THREE.Mesh | null>>([]);
  const slotTexts = useRef<Array<THREE.Mesh | null>>([]);
  const slotSparks = useRef<Array<Array<THREE.Mesh | null>>>([]);
  const firedRef = useRef<Record<string, boolean>>({});
  const textTex = useMemo(
    () =>
      makeCanvasTexture(512, 256, (ctx) => {
        ctx.clearRect(0, 0, 512, 256);
        ctx.font = '900 130px Impact, "Arial Black", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 22;
        ctx.strokeStyle = '#7a2b00';
        ctx.strokeText('WUMMS!', 256, 132);
        const g = ctx.createLinearGradient(0, 40, 0, 220);
        g.addColorStop(0, '#fff3b0');
        g.addColorStop(0.55, '#ffd166');
        g.addColorStop(1, '#ff8a3d');
        ctx.fillStyle = g;
        ctx.fillText('WUMMS!', 256, 132);
      }),
    [],
  );
  useEffect(() => () => textTex.dispose(), [textTex]);
  const dirs = useMemo(() => {
    const rnd = seededRandom(4711);
    return Array.from({ length: WUMMS_SPARKS }, (_, i) => {
      const a = (i / WUMMS_SPARKS) * Math.PI * 2 + rnd() * 0.3;
      const b = (rnd() - 0.5) * Math.PI * 0.8;
      return [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)] as [number, number, number];
    });
  }, []);

  useFrame((_, delta) => {
    const v = world.victory;
    for (let s = 0; s < 2; s++) {
      const g = slotGroups.current[s];
      if (!g) continue;
      if (!v || v.template !== 'deadpan_doppelwumms') {
        g.visible = false;
        continue;
      }
      const start = WUMMS_TIMES[s] ?? 2;
      const elapsed = world.time - v.startSec - start;
      if (elapsed < 0 || elapsed > 1.25) {
        g.visible = false;
        continue;
      }
      if (!firedRef.current[`${v.startSec}:${s}`]) {
        firedRef.current[`${v.startSec}:${s}`] = true;
        world.camera.shake = Math.max(world.camera.shake, 0.34);
      }
      g.visible = true;
      const pos = WUMMS_POSITIONS[s] ?? [0, 3, -1.2];
      const oa = (world.time - v.startSec) * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
      g.position.set(
        v.center.x + pos[0] * Math.cos(oa) + pos[2] * Math.sin(oa),
        pos[1],
        v.center.z - pos[0] * Math.sin(oa) + pos[2] * Math.cos(oa),
      );
      const u = elapsed / 1.25;
      const ring = slotRings.current[s];
      if (ring) {
        ring.scale.setScalar(0.2 + u * 2.1);
        ring.rotation.z += delta * 1.4;
        const m = ring.material as THREE.MeshBasicMaterial;
        m.opacity = (1 - u) * 0.9;
      }
      const text = slotTexts.current[s];
      if (text) {
        const pop = elapsed < 0.18 ? elapsed / 0.18 : 1;
        const bounce = elapsed < 0.42 ? 1 + Math.sin(((elapsed - 0.18) / 0.24) * Math.PI) * 0.15 : 1;
        text.scale.setScalar(0.6 + 0.45 * pop * bounce);
        text.lookAt(camera.position);
        const m = text.material as THREE.MeshBasicMaterial;
        m.opacity = Math.min(1, elapsed / 0.08) * (u > 0.65 ? Math.max(0, 1 - (u - 0.65) / 0.35) : 1);
      }
      const arr = slotSparks.current[s] ?? [];
      for (let k = 0; k < arr.length; k++) {
        const sp = arr[k];
        if (!sp) continue;
        const d = dirs[k] ?? [0, 1, 0];
        const dist = 0.3 + Math.pow(elapsed, 0.7) * 1.15;
        sp.position.set(d[0] * dist, d[1] * dist, d[2] * dist);
        sp.scale.setScalar(0.055 * (1 - u * 0.6));
        const m = sp.material as THREE.MeshBasicMaterial;
        m.opacity = Math.max(0, 1 - u * 1.1);
        m.color.set(k % 3 === 0 ? '#fff3b0' : k % 3 === 1 ? '#ff9d3d' : '#ff5f4a');
      }
    }
  });

  return (
    <group>
      {[0, 1].map((s) => (
        <group
          key={s}
          ref={(el) => {
            slotGroups.current[s] = el;
          }}
          visible={false}
        >
          <mesh ref={(el) => { slotRings.current[s] = el; }} rotation={[0, 0, 0]}>
            <ringGeometry args={[0.55, 0.72, 40]} />
            <meshBasicMaterial
              color="#ffd166"
              transparent
              opacity={0.9}
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          <mesh ref={(el) => { slotTexts.current[s] = el; }}>
            <planeGeometry args={[2.15, 1.08]} />
            <meshBasicMaterial
              map={textTex}
              transparent
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          {Array.from({ length: WUMMS_SPARKS }, (_, k) => (
            <mesh
              key={k}
              geometry={geoms.sphereLow}
              ref={(el) => {
                const arr = slotSparks.current[s] ?? [];
                arr[k] = el;
                slotSparks.current[s] = arr;
              }}
            >
              <meshBasicMaterial
                color="#ffd166"
                transparent
                opacity={1}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* kitchen_table: Küchentisch, Kaffeetasse, Windrad                    */
/* ------------------------------------------------------------------ */

const KitchenTable = memo(function KitchenTable({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const rootRef = useRef<THREE.Group>(null);
  const rotorRef = useRef<THREE.Group>(null);
  const spinRef = useRef(0);
  useFrame((_, delta) => {
    const v = world.victory;
    const root = rootRef.current;
    if (!root) return;
    if (!v || v.template !== 'kitchen_table') {
      root.visible = false;
      spinRef.current = 0;
      return;
    }
    root.visible = true;
    const elapsed = world.time - v.startSec;
    const pop = Math.min(1, elapsed / 0.35);
    const scale = 0.6 + 0.4 * pop;
    root.position.set(v.center.x, 0, v.center.z);
    root.rotation.y = elapsed * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    root.scale.setScalar(scale);
    const speed = Math.max(0, elapsed - 0.6);
    spinRef.current += delta * (2.2 + speed * 2.4);
    if (rotorRef.current) rotorRef.current.rotation.z = spinRef.current;
  });
  return (
    <group ref={rootRef} visible={false}>
      {/* Tisch */}
      <group position={[0, 0, 0.72]}>
        <mesh geometry={geoms.cylinder} position={[0, 0.62, 0]} scale={[0.46, 0.045, 0.46]}>
          <meshStandardMaterial color="#b98a55" roughness={0.6} />
        </mesh>
        <mesh geometry={geoms.cylinder} position={[0, 0.34, 0]} scale={[0.06, 0.34, 0.06]}>
          <meshStandardMaterial color="#7a5734" roughness={0.7} />
        </mesh>
        <mesh geometry={geoms.cylinder} position={[0, 0.03, 0]} scale={[0.26, 0.03, 0.26]}>
          <meshStandardMaterial color="#6b4a2c" roughness={0.7} />
        </mesh>
        {/* Kaffeetasse */}
        <mesh geometry={geoms.cylinder} position={[0.1, 0.645, 0.04]} scale={[0.17, 0.012, 0.17]}>
          <meshStandardMaterial color="#f5f1e8" roughness={0.4} />
        </mesh>
        <mesh geometry={geoms.cylinder} position={[0.1, 0.71, 0.04]} scale={[0.115, 0.085, 0.115]}>
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
        <mesh geometry={geoms.torus} position={[0.225, 0.71, 0.04]} rotation={[Math.PI / 2, 0, 0]} scale={[0.075, 0.075, 0.07]}>
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
        <mesh geometry={geoms.cylinder} position={[0.1, 0.775, 0.04]} scale={[0.092, 0.012, 0.092]}>
          <meshStandardMaterial color="#4a2c18" roughness={0.5} />
        </mesh>
      </group>
      {/* Hocker */}
      <group position={[0, 0, -0.02]}>
        <mesh geometry={geoms.cylinder} position={[0, 0.42, 0]} scale={[0.28, 0.045, 0.28]}>
          <meshStandardMaterial color="#8b5f3b" roughness={0.7} />
        </mesh>
        <mesh geometry={geoms.cylinder} position={[0, 0.21, 0]} scale={[0.05, 0.21, 0.05]}>
          <meshStandardMaterial color="#6b4a2c" roughness={0.7} />
        </mesh>
      </group>
      {/* Windrad im Hintergrund */}
      <group position={[-2.45, 0, -0.25]}>
        <mesh geometry={geoms.cylinder} position={[0, 1.15, 0]} scale={[0.07, 1.15, 0.07]}>
          <meshStandardMaterial color="#9fb4cc" roughness={0.5} metalness={0.25} />
        </mesh>
        <mesh geometry={geoms.box} position={[0, 2.32, 0.06]} scale={[0.18, 0.18, 0.36]}>
          <meshStandardMaterial color="#dce8f6" roughness={0.45} metalness={0.2} />
        </mesh>
        <group ref={rotorRef} position={[0, 2.32, 0.28]}>
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              geometry={geoms.box}
              position={[Math.sin((i / 3) * Math.PI * 2) * 0.52, Math.cos((i / 3) * Math.PI * 2) * 0.52, 0]}
              rotation={[0, 0, -(i / 3) * Math.PI * 2]}
              scale={[0.15, 1.05, 0.03]}
            >
              <meshStandardMaterial color="#eaf5ff" roughness={0.3} metalness={0.25} emissive="#b8dcff" emissiveIntensity={0.12} />
            </mesh>
          ))}
          <mesh geometry={geoms.sphere} scale={[0.12, 0.12, 0.12]}>
            <meshStandardMaterial color="#d94a3d" roughness={0.4} metalness={0.3} />
          </mesh>
        </group>
      </group>
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* alphorn: Alphorn + Bergsilhouette                                   */
/* ------------------------------------------------------------------ */

const AlphornSet = memo(function AlphornSet({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const rootRef = useRef<THREE.Group>(null);
  const mountainRef = useRef<THREE.Group>(null);
  const horn = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.06, 1.44, 0.28),
      new THREE.Vector3(0.2, 1.4, 0.42),
      new THREE.Vector3(0.46, 1.34, 0.55),
      new THREE.Vector3(0.78, 1.38, 0.62),
      new THREE.Vector3(1.0, 1.5, 0.62),
    ]);
    const tube = new THREE.TubeGeometry(curve, 26, 0.052, 8, false);
    const bell = new THREE.ConeGeometry(0.26, 0.56, 16, 1, true);
    return { tube, bell, end: new THREE.Vector3(1.0, 1.5, 0.62) };
  }, []);
  useEffect(
    () => () => {
      horn.tube.dispose();
      horn.bell.dispose();
    },
    [horn],
  );
  const mountainShape = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-3.6, 0);
    shape.lineTo(-2.55, 1.85);
    shape.lineTo(-1.85, 0.95);
    shape.lineTo(-0.75, 3.15);
    shape.lineTo(0.45, 1.35);
    shape.lineTo(1.25, 2.15);
    shape.lineTo(2.25, 0.55);
    shape.lineTo(2.85, 1.25);
    shape.lineTo(3.6, 0);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    const snow = new THREE.Shape();
    snow.moveTo(-0.75, 3.15);
    snow.lineTo(-1.2, 2.35);
    snow.lineTo(-0.9, 2.45);
    snow.lineTo(-0.7, 2.2);
    snow.lineTo(-0.42, 2.45);
    snow.lineTo(-0.27, 2.35);
    snow.closePath();
    const snowGeo = new THREE.ShapeGeometry(snow);
    return { geo, snowGeo };
  }, []);
  useEffect(
    () => () => {
      mountainShape.geo.dispose();
      mountainShape.snowGeo.dispose();
    },
    [mountainShape],
  );

  useFrame(() => {
    const v = world.victory;
    const root = rootRef.current;
    if (!root) return;
    if (!v || v.template !== 'alphorn') {
      root.visible = false;
      return;
    }
    root.visible = true;
    const elapsed = world.time - v.startSec;
    root.position.set(v.center.x, 0, v.center.z);
    root.rotation.y = elapsed * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    const m = mountainRef.current;
    if (m) {
      const rise = Math.min(1, Math.max(0, (elapsed - 0.1) / 0.85));
      const e = 1 - Math.pow(1 - rise, 3);
      m.position.y = (1 - e) * -3.4;
      m.visible = rise > 0.01;
    }
  });

  return (
    <group ref={rootRef} visible={false}>
      {/* Alphorn */}
      <mesh geometry={horn.tube}>
        <meshStandardMaterial color="#9a6a3a" roughness={0.62} metalness={0.05} />
      </mesh>
      <mesh geometry={horn.bell} position={[1.16, 1.54, 0.62]} rotation={[0, 0, Math.PI / 2]}>
        <meshStandardMaterial color="#b07a45" roughness={0.55} metalness={0.08} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geoms.cylinder} position={[0.08, 1.44, 0.28]} rotation={[Math.PI / 2, 0, 0]} scale={[0.045, 0.12, 0.045]}>
        <meshStandardMaterial color="#6e4a27" roughness={0.6} />
      </mesh>
      {/* Bergsilhouette */}
      <group ref={mountainRef} position={[0, 0, -3.25]}>
        <mesh geometry={mountainShape.geo}>
          <meshBasicMaterial color="#2c4a70" transparent opacity={0.92} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={mountainShape.snowGeo} position={[0, 0, 0.025]}>
          <meshBasicMaterial color="#e8f2ff" transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* selfie_viral: Handy + Herzen                                        */
/* ------------------------------------------------------------------ */

const HEART_COUNT = 14;

const SelfieViral = memo(function SelfieViral({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const rootRef = useRef<THREE.Group>(null);
  const hearts = useRef<Array<THREE.Group | null>>([]);
  const heartSeeds = useMemo(() => {
    const rnd = seededRandom(991);
    return Array.from({ length: HEART_COUNT }, (_, i) => ({
      phase: i / HEART_COUNT + rnd() * 0.08,
      x: (rnd() - 0.5) * 1.9,
      z: (rnd() - 0.5) * 1.2,
      sway: 0.14 + rnd() * 0.2,
      freq: 1.4 + rnd() * 1.6,
      color: i % 3 === 0 ? '#ff5d8f' : i % 3 === 1 ? '#ff8fab' : '#7fd4ff',
      scale: 0.7 + rnd() * 0.5,
    }));
  }, []);
  useFrame(() => {
    const v = world.victory;
    const root = rootRef.current;
    if (!root) return;
    if (!v || v.template !== 'selfie_viral') {
      root.visible = false;
      return;
    }
    root.visible = true;
    const elapsed = world.time - v.startSec;
    root.position.set(v.center.x, 0, v.center.z);
    root.rotation.y = elapsed * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    for (let i = 0; i < HEART_COUNT; i++) {
      const h = hearts.current[i];
      if (!h) continue;
      const s = heartSeeds[i]!;
      const life = (elapsed * 0.42 + s.phase) % 1;
      const y = 1.25 + life * 2.5;
      const x = s.x + Math.sin(elapsed * s.freq + i) * s.sway;
      const z = 0.35 + s.z + Math.cos(elapsed * s.freq * 0.7 + i) * 0.12;
      h.position.set(x, y, z);
      const pop = Math.min(1, life * 6) * Math.min(1, (1 - life) * 4);
      h.scale.setScalar(Math.max(0.001, s.scale * pop));
      h.rotation.y = Math.sin(elapsed * 1.4 + i) * 0.4;
      h.rotation.z = Math.sin(elapsed * 2.1 + i) * 0.12;
      const mat = h.children[0] as THREE.Mesh | undefined;
      const basic = mat?.material as THREE.MeshBasicMaterial | undefined;
      if (basic) basic.color.set(s.color);
    }
  });
  return (
    <group ref={rootRef} visible={false}>
      {/* Handy */}
      <group position={[0.48, 1.63, 0.56]} rotation={[-0.18, -0.25, -0.1]}>
        <mesh geometry={geoms.box} scale={[0.16, 0.3, 0.028]}>
          <meshStandardMaterial color="#12161f" roughness={0.35} metalness={0.5} />
        </mesh>
        <mesh geometry={geoms.box} position={[0, 0.01, 0.018]} scale={[0.13, 0.24, 0.01]}>
          <meshStandardMaterial color="#8fe3ff" emissive="#5cc8ff" emissiveIntensity={0.8} roughness={0.2} />
        </mesh>
        <mesh geometry={geoms.sphere} position={[0.03, 0.09, 0.03]} scale={[0.025, 0.025, 0.012]}>
          <meshStandardMaterial color="#ff5d8f" emissive="#ff3f7f" emissiveIntensity={0.6} />
        </mesh>
      </group>
      {/* Schwebende Herzen */}
      {Array.from({ length: HEART_COUNT }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            hearts.current[i] = el;
          }}
        >
          <mesh geometry={geoms.sphereLow} scale={[0.1, 0.1, 0.05]}>
            <meshBasicMaterial color="#ff5d8f" transparent opacity={0.92} depthWrite={false} />
          </mesh>
          <mesh geometry={geoms.sphereLow} position={[0.1, 0.01, 0]} scale={[0.1, 0.1, 0.05]}>
            <meshBasicMaterial color="#ff5d8f" transparent opacity={0.92} depthWrite={false} />
          </mesh>
          <mesh geometry={geoms.cone} position={[0.05, -0.11, 0]} rotation={[0, 0, Math.PI]} scale={[0.13, 0.17, 0.04]}>
            <meshBasicMaterial color="#ff5d8f" transparent opacity={0.92} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* generic_dance: Lichtkegel + Konfetti in Parteifarbe                 */
/* ------------------------------------------------------------------ */

const DANCE_CONFETTI = 90;

const GenericDance = memo(function GenericDance({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const beamARef = useRef<THREE.Mesh>(null);
  const beamBRef = useRef<THREE.Mesh>(null);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => {
    const rnd = seededRandom(2025);
    return Array.from({ length: DANCE_CONFETTI }, () => ({
      x: (rnd() - 0.5) * 4.6,
      z: (rnd() - 0.5) * 3.8,
      speed: 0.7 + rnd() * 0.9,
      phase: rnd(),
      sway: 0.3 + rnd() * 0.7,
      freq: 1.2 + rnd() * 2.4,
      spin: (rnd() - 0.5) * 9,
      tilt: rnd() * Math.PI * 2,
      scale: 0.55 + rnd() * 0.6,
    }));
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useEffect(
    () => () => {
      const mesh = meshRef.current;
      if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    [],
  );

  useFrame(() => {
    const v = world.victory;
    const beamA = beamARef.current;
    const beamB = beamBRef.current;
    const mesh = meshRef.current;
    const active = Boolean(v && v.template === 'generic_dance');
    if (beamA) {
      beamA.visible = active;
      if (active && v) {
        const t = world.time - v.startSec;
        beamA.position.set(v.center.x, 4.4, v.center.z);
        beamA.rotation.y = t * 1.1;
        const mat = beamA.material as THREE.MeshBasicMaterial;
        mat.color.set(v.color);
        mat.opacity = world.triumphStarted ? 0.13 : 0.09;
      }
    }
    if (beamB) {
      beamB.visible = active;
      if (active && v) {
        const t = world.time - v.startSec;
        beamB.position.set(v.center.x, 4.4, v.center.z);
        beamB.rotation.y = -t * 0.9 + 1.2;
        const mat = beamB.material as THREE.MeshBasicMaterial;
        mat.color.set(world.triumphStarted ? '#ffe7a8' : '#ffffff');
        mat.opacity = 0.07;
      }
    }
    if (!mesh) return;
    if (!active || !v) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const elapsed = world.time - v.startSec;
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i]!;
      const cycle = 4.2 / s.speed;
      const local = (elapsed + s.phase * cycle) % cycle;
      const u = local / cycle;
      const y = 8.6 * (1 - u) + 0.15;
      const x = v.center.x + s.x + Math.sin(elapsed * s.freq + s.phase * 9) * s.sway * 0.7;
      const z = v.center.z + s.z + Math.cos(elapsed * s.freq * 0.8 + s.phase * 7) * s.sway * 0.5;
      dummy.position.set(x, y, z);
      dummy.rotation.set(elapsed * s.spin + s.tilt, elapsed * s.spin * 0.7 + s.phase * 6, elapsed * s.spin * 0.4);
      dummy.scale.set(0.06 * s.scale, 0.115 * s.scale, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(i % 4 === 0 ? '#ffffff' : i % 4 === 1 ? '#ffe7a8' : v.color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <mesh ref={beamARef} visible={false}>
        <coneGeometry args={[1.2, 8.2, 20, 1, true]} />
        <meshBasicMaterial
          color="#f5c542"
          transparent
          opacity={0.09}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh ref={beamBRef} visible={false}>
        <coneGeometry args={[1.5, 8.2, 20, 1, true]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.07}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <instancedMesh ref={meshRef} args={[geoms.plane, undefined, DANCE_CONFETTI]} frustumCulled={false} visible={false}>
        <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} toneMapped={false} />
      </instancedMesh>
    </group>
  );
});

/* ------------------------------------------------------------------ */
/* Komposition                                                         */
/* ------------------------------------------------------------------ */

export const VictoryStage = memo(function VictoryStage({ world }: { world: ShowdownWorld }) {
  return (
    <group>
      <Spotlight world={world} />
      <PilotFlyby world={world} />
      <DoppelWumms world={world} />
      <KitchenTable world={world} />
      <AlphornSet world={world} />
      <SelfieViral world={world} />
      <GenericDance world={world} />
      {/* Runde 4: parteispezifische Satire-Animationen */}
      <DeportationFlight world={world} />
      <MoneyRain world={world} />
      <PirateScholz world={world} />
      <HeatPumpRain world={world} />
      <RentCapSmash world={world} />
    </group>
  );
});
